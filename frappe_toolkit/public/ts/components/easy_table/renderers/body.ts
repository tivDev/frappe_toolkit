import { EVENTS } from "../constants";
import { formatCellValue, applyCellTooltip, normalizeCheck, containsTotal } from "../utils/format";
import { computeHierarchy } from "../utils/hierarchy";
import { toggleRow } from "../state/actions";
import { TableStore } from "../state/store";
import { EventBus } from "../bus";
import { TableColumn } from "../types";

export function applyCellWidth(
    cell: HTMLElement,
    column?: TableColumn,
    index?: number,
    isLast: boolean = false
): void {
    const width = Number(column?.width) || 150;

    if (isLast) {
        cell.style.flex = `1 0 ${width}px`;
        cell.style.minWidth = `${width}px`;
    } else {
        cell.style.flex = `0 0 ${width}px`;
        cell.style.minWidth = "";
    }
}

export function applyFieldAttributes(cell: HTMLElement, column?: TableColumn): void {
    if (column?.fieldname) cell.dataset.fieldname = column.fieldname;
    if (column?.fieldtype) cell.dataset.fieldtype = column.fieldtype;
}

export function applyCellDecorator(
    store: TableStore,
    cell: HTMLElement,
    value: any,
    row: Record<string, any> | null,
    column: TableColumn,
    mode: "header" | "body"
): void {
    const cfg = column && (column.cell_decorator as any);
    if (!cfg) return;

    const fn = cfg[mode];
    if (typeof fn !== "function") return;

    let result: any;
    try {
        result = fn.call(store.tableInstance || store, value, row, column, store.tableInstance || store);
    } catch {
        return;
    }

    if (result == null) return;

    if (typeof result === "string") {
        addClasses(cell, result);
        return;
    }

    if (typeof result !== "object") return;

    const hasNamedKeys =
        "styles" in result ||
        "style" in result ||
        "classname" in result ||
        "className" in result ||
        "classList" in result ||
        "attributes" in result;

    if (!hasNamedKeys) {
        applyStyles(cell, result);
        return;
    }

    const classVal =
        result.classname ||
        result.className ||
        (typeof result.classList === "string" ? result.classList : null);

    if (classVal) {
        addClasses(cell, classVal);
    } else if (Array.isArray(result.classList)) {
        result.classList.forEach((cls: any) => {
            if (cls) cell.classList.add(String(cls));
        });
    }

    const styleVal = result.styles || result.style;
    if (styleVal && typeof styleVal === "object") {
        applyStyles(cell, styleVal);
    }

    const attrs = result.attributes;
    if (attrs && typeof attrs === "object") {
        for (const key in attrs) {
            if (!Object.prototype.hasOwnProperty.call(attrs, key)) continue;
            const v = attrs[key];

            if (v == null || v === false) {
                cell.removeAttribute(key);
            } else if (v === true) {
                cell.setAttribute(key, "");
            } else {
                cell.setAttribute(key, String(v));
            }
        }
    }
}

export function applyStyles(el: HTMLElement, styles: Record<string, any>): void {
    if (!el || !styles || typeof styles !== "object") return;
    for (let [key, val] of Object.entries(styles)) {
        if (!key) continue;

        let isImportant = false;
        if (/!\s*important/i.test(key)) {
            isImportant = true;
            key = key.replace(/!\s*important/i, "").trim();
        }

        const propName = key.startsWith("--")
            ? key
            : key.replace(/([A-Z])/g, "-$1").toLowerCase();

        if (val == null || val === false) {
            el.style.removeProperty(propName);
            continue;
        }

        let strVal = String(val).trim();
        if (/!\s*important/i.test(strVal)) {
            isImportant = true;
            strVal = strVal.replace(/!\s*important/i, "").trim();
        }

        el.style.setProperty(propName, strVal, isImportant ? "important" : "");
    }
}

export function addClasses(cell: HTMLElement, classStr: string): void {
    if (!classStr) return;
    String(classStr)
        .split(/\s+/)
        .forEach((cls) => {
            if (cls) cell.classList.add(cls);
        });
}

export function refreshCellDecorators(store: TableStore): void {
    if (!store.tbody) return;

    const decoratedCols: { col: TableColumn; index: number }[] = [];
    for (let i = 0; i < store.columns.length; i++) {
        const col = store.columns[i];
        if (col && (col.cell_decorator as any) && typeof (col.cell_decorator as any).body === "function") {
            decoratedCols.push({ col, index: i });
        }
    }

    if (decoratedCols.length === 0) return;

    const rows = store.originalData;
    for (let r = 0; r < rows.length; r++) {
        const row = rows[r];
        const tr = row.__tr;
        if (!tr) continue;

        for (let k = 0; k < decoratedCols.length; k++) {
            const { col, index } = decoratedCols[k];
            const td = tr.children[index] as HTMLElement;
            if (!td) continue;

            let value = row[col.fieldname];
            if (col.fieldname === "sequence_number" && value == null) {
                value = row.__sequence;
            }
            applyCellDecorator(store, td, value, row, col, "body");
        }
    }
}

export function reorderBody(store: TableStore, bus: EventBus): void {
    if (!store.tbody || !store.table) return;

    const rows = store.originalData;
    const n = rows.length;
    const rowIndexMap = new WeakMap<HTMLElement, number>();

    for (let i = 0; i < n; i++) {
        const row = rows[i];
        const seq = i + 1;
        row.__sequence = seq;

        const displaySeq = row.sequence_number == null ? seq : row.sequence_number;
        const tr = row.__tr;
        if (!tr) continue;

        rowIndexMap.set(tr, i);
        tr.style.order = String(i);

        if (row.__seqLastShown !== displaySeq) {
            row.__seqLastShown = displaySeq;
            const s = String(displaySeq);

            if (row.__seqSpan) {
                row.__seqSpan.textContent = s;
                if (row.__seqCell) row.__seqCell.dataset.value = s;
            } else {
                const seqCell = tr.firstElementChild as HTMLElement | null;
                if (seqCell && seqCell.dataset.fieldname === "sequence_number") {
                    const span = seqCell.firstElementChild;
                    if (span) {
                        span.textContent = s;
                        seqCell.dataset.value = s;
                    }
                }
            }
        }
    }

    store._rowIndexMap = rowIndexMap;
    bus.emit(EVENTS.VISIBILITY_UPDATE);
}

export function reapplyIndentCells(store: TableStore, bus: EventBus): void {
    if (!store.table) return;

    const indentIndex = 1;
    if (indentIndex >= store.columns.length) return;

    for (const row of store.originalData) {
        const tr = row.__tr;
        if (!tr) continue;

        for (let i = 0; i < tr.children.length; i++) {
            if (i === indentIndex) continue;
            const td = tr.children[i] as HTMLElement;
            if (td.style.paddingLeft) td.style.paddingLeft = "";

            const stray = Array.from(td.children).find(
                (c: any) => c.classList && c.classList.contains("easy-table-toggle")
            );
            if (stray) stray.remove();
        }

        const td = tr.children[indentIndex] as HTMLElement;
        if (!td) continue;

        const indent = row.__indent || 0;
        td.style.paddingLeft = indent ? `${indent * 20 + 8}px` : "";

        let toggle = Array.from(td.children).find(
            (c: any) => c.classList && c.classList.contains("easy-table-toggle")
        ) as HTMLElement | undefined;

        if (row.__hasChildren) {
            if (!toggle) {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "easy-table-toggle";
                btn.addEventListener("click", (e) => {
                    e.stopPropagation();
                    toggleRow(store, bus, row);
                });
                td.insertBefore(btn, td.firstChild);
                toggle = btn;
            }

            const isCollapsed = store.collapsed.has(row);
            toggle.innerHTML = `<i class="fa fa-chevron-${isCollapsed ? "right" : "down"}" aria-hidden="true"></i>`;
            toggle.setAttribute("aria-expanded", String(!isCollapsed));
            toggle.setAttribute("aria-label", isCollapsed ? "Expand row" : "Collapse row");
            row.__toggleEl = toggle;
        } else if (toggle) {
            toggle.remove();
            row.__toggleEl = null;
        }
    }
}

export function renderBody(store: TableStore, bus: EventBus): void {
    if (!store.tbody) return;

    const rows = store.originalData;
    computeHierarchy(rows);

    const frag = document.createDocumentFragment();
    const totalRowFrag = document.createDocumentFragment();
    const indentIndex = 1;

    for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
        const row = rows[rowIndex];
        const tr = document.createElement("div");
        tr.className = "easy-table-row";
        if (row.is_group) tr.classList.add("is-group");
        if (row === store.lastRow && containsTotal(row)) {
            tr.classList.add("easy-table-total-row");
        }

        tr.style.order = String(rowIndex);
        row.__sequence = rowIndex + 1;
        row.__seqLastShown = undefined;

        for (let index = 0; index < store.columns.length; index++) {
            const col = store.columns[index];
            const td = document.createElement("div");
            td.className = "easy-table-cell";

            applyCellWidth(td, col, index, index === store.columns.length - 1);
            applyFieldAttributes(td, col);

            if (col.freeze) td.classList.add("easy-table-frozen");
            td.dataset.frozen = col.freeze ? "1" : "0";

            if (col.custom_class) {
                col.custom_class.split(" ").forEach((cls: string) => {
                    if (cls) td.classList.add(cls);
                });
            }

            if (index === indentIndex) {
                const indent = row.__indent;
                if (indent) {
                    td.style.paddingLeft = `${indent * 20 + 8}px`;
                }

                if (row.__hasChildren) {
                    const toggle = document.createElement("button");
                    toggle.type = "button";
                    toggle.className = "easy-table-toggle";
                    const isCollapsed = store.collapsed.has(row);
                    toggle.innerHTML = `<i class="fa fa-chevron-${
                        isCollapsed ? "right" : "down"
                    }" aria-hidden="true"></i>`;
                    toggle.setAttribute("aria-expanded", String(!isCollapsed));
                    toggle.setAttribute(
                        "aria-label",
                        isCollapsed ? "Expand row" : "Collapse row"
                    );

                    toggle.addEventListener("click", (e) => {
                        e.stopPropagation();
                        toggleRow(store, bus, row);
                    });

                    td.appendChild(toggle);
                    row.__toggleEl = toggle;
                }
            }

            let value = row[col.fieldname];
            if (col.fieldname === "sequence_number" && value == null) {
                value = rowIndex + 1;
            }

            applyCellDecorator(store, td, value, row, col, "body");

            const valueSpan = document.createElement("span");
            valueSpan.className = "easy-table-cell-value";

            const str = formatCellValue(value, col, row);
            if (!str.includes("<") && !str.includes("&")) {
                valueSpan.textContent = str;
                td.dataset.textCell = "1";
            } else {
                valueSpan.innerHTML = str;
                if (
                    col.fieldtype === "Link" ||
                    col.fieldtype === "Text Editor" ||
                    col.fieldtype === "Currency"
                ) {
                    td.dataset.textCell = "1";
                }
            }

            applyCellTooltip(td, value, col);
            td.appendChild(valueSpan);

            if (col.fieldname === "sequence_number") {
                row.__seqCell = td;
                row.__seqSpan = valueSpan;
                if (row === store.lastRow && containsTotal(row)) {
                    td.style.color = "transparent";
                }
            }

            if (col.fieldtype === "Check") {
                td.dataset.value = normalizeCheck(value);
            } else {
                td.dataset.value = value ?? "";
            }

            tr.appendChild(td);
        }

        row.__tr = tr;
        if (row === store.lastRow && containsTotal(row)) {
            totalRowFrag.appendChild(tr);
        } else {
            frag.appendChild(tr);
        }
    }

    const empty = document.createElement("div");
    empty.className = "easy-table-empty";
    empty.innerHTML = `
    <img src="/assets/frappe/images/ui-states/list-empty-state.svg" alt="Generic Empty State" class="null-state">
    <span>Nothing to show</span>
    `;
    empty.style.display = "none";
    empty.style.order = "2147483647";
    store._emptyEl = empty;

    store.tbody.replaceChildren(frag, empty);
    if (store.totalRowContainer) {
        store.totalRowContainer.replaceChildren(totalRowFrag);
    }

    store._selection = null;
    store._selectionCells = [];
    store.buildRowIndexMap();

    bus.emit(EVENTS.VISIBILITY_UPDATE);
}

