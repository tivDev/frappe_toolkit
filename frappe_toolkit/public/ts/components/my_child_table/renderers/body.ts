import { EVENTS } from "../constants";
import {
    formatCellValue,
    applyCellTooltip,
    normalizeCheck,
    containsTotal,
    isChecked,
    parseSelectOptions,
    getSelectPillColors,
    getColumnPlaceholder,
    isColumnMandatoryForRow,
    isColumnHidden,
    getLastVisibleColumnIndex,
} from "../utils/format";
import { computeHierarchy } from "../utils/hierarchy";
import { refreshToolbarOptions } from "../utils/toolbar-options";
import { toggleRow, updateRowSelectionUI, commitCellEdit } from "../state/actions";
import { applyVisibility } from "../subscribers/visibility.subscriber";
import { TableStore } from "../state/store";
import { EventBus } from "../bus";
import { TableColumn } from "../types";

export const MIN_ROW_HEIGHT = 24;
export const MAX_ROW_HEIGHT = 480;

/**
 * Apply or reset an explicit pixel height on a body row element and store it on the row data.
 */
export function applyRowHeight(
    tr: HTMLElement | null | undefined,
    row: Record<string, any> | null | undefined,
    height?: number | null
): number | null {
    if (!tr || !row) return null;

    if (height == null || !Number.isFinite(height) || height <= 0) {
        delete row.__rowHeight;
        tr.style.height = "";
        tr.style.minHeight = "";
        return null;
    }

    const clamped = Math.round(Math.min(MAX_ROW_HEIGHT, Math.max(MIN_ROW_HEIGHT, height)));
    row.__rowHeight = clamped;
    tr.style.height = `${clamped}px`;
    tr.style.minHeight = `${clamped}px`;
    return clamped;
}

export function setRowHeight(
    store: TableStore,
    bus: EventBus | undefined,
    rowOrIndex: Record<string, any> | number,
    height: number | null
): void {
    const row = typeof rowOrIndex === "number" ? store.originalData[rowOrIndex] : rowOrIndex;
    if (!row) return;
    const applied = applyRowHeight(row.__tr, row, height);
    bus?.emit(EVENTS.ROW_RESIZE, { row, height: applied });
}

export function resetRowHeight(
    store: TableStore,
    bus: EventBus | undefined,
    rowOrIndex: Record<string, any> | number
): void {
    setRowHeight(store, bus, rowOrIndex, null);
}

export function resetAllRowHeights(store: TableStore, bus?: EventBus): void {
    for (const row of store.originalData) {
        if (!row) continue;
        applyRowHeight(row.__tr, row, null);
    }
    bus?.emit(EVENTS.ROW_RESIZE, { row: null, rows: [], height: null });
}

export function getSelectedRowsForResize(
    store: TableStore,
    targetRow: Record<string, any>
): Record<string, any>[] {
    const selected = new Set<Record<string, any>>();

    if (store._selectedRows.size > 0 && store._selectedRows.has(targetRow)) {
        for (const row of store.originalData) {
            if (!row || (row === store.lastRow && containsTotal(row))) continue;
            const tr = row.__tr as HTMLElement | undefined;
            if (tr && tr.style.display === "none") continue;
            if (store._selectedRows.has(row)) {
                selected.add(row);
            }
        }
    }

    const range = store.getRange();
    const targetTr = targetRow.__tr as HTMLElement | undefined;
    const targetRowIndex = targetTr
        ? store._rowIndexMap.get(targetTr)
        : store.originalData.indexOf(targetRow);

    if (
        range &&
        targetRowIndex !== undefined &&
        targetRowIndex >= range.r1 &&
        targetRowIndex <= range.r2
    ) {
        for (let r = range.r1; r <= range.r2; r++) {
            const row = store.originalData[r];
            if (!row || (row === store.lastRow && containsTotal(row))) continue;
            const tr = row.__tr as HTMLElement | undefined;
            if (tr && tr.style.display === "none") continue;
            selected.add(row);
        }
    }

    if (selected.size === 0) {
        selected.add(targetRow);
    }

    return Array.from(selected);
}

export function createRowResizer(
    store: TableStore,
    bus: EventBus,
    row: Record<string, any>,
    tr: HTMLElement
): HTMLElement {
    const resizer = document.createElement("span");
    resizer.className = "my-child-table-row-resizer";
    resizer.setAttribute("aria-label", `Resize row ${row.__sequence ?? ""}`.trim());
    resizer.addEventListener("pointerdown", (e) => startRowResize(store, bus, e, row, tr, resizer));
    resizer.addEventListener("dblclick", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (store._activeEdit) {
            commitCellEdit(store, bus);
        }
        const targetRows = getSelectedRowsForResize(store, row);
        for (const targetRow of targetRows) {
            applyRowHeight(targetRow.__tr, targetRow, null);
        }
        bus.emit(EVENTS.ROW_RESIZE, { row, rows: targetRows, height: null });
    });
    return resizer;
}

export function startRowResize(
    store: TableStore,
    bus: EventBus,
    event: PointerEvent,
    row: Record<string, any>,
    tr: HTMLElement,
    resizerEl: HTMLElement
): void {
    if (event.button !== 0 || !store.table) return;
    event.preventDefault();
    event.stopPropagation();

    if (store._activeEdit) {
        commitCellEdit(store, bus);
    }

    const startHeight =
        tr.getBoundingClientRect().height ||
        (typeof row.__rowHeight === "number" ? row.__rowHeight : 33);
    const targetRows = getSelectedRowsForResize(store, row);

    store._rowResizeState = {
        row,
        rows: targetRows,
        tr,
        startY: event.clientY,
        startHeight,
        resizerEl,
    };

    resizerEl.classList.add("my-child-table-row-resizer-active");
    document.body.classList.add("my-child-table-row-resizing");

    const onMove = (e: PointerEvent) => onRowResizeMove(store, e);
    const onUp = () => endRowResize(store, bus, onMove, onUp);

    store._rowResizeListeners = { onMove, onUp };
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp);
    document.addEventListener("pointercancel", onUp);
}

export function onRowResizeMove(store: TableStore, event: PointerEvent): void {
    const state = store._rowResizeState;
    if (!state) return;

    const delta = event.clientY - state.startY;
    const nextHeight = Math.round(Math.min(MAX_ROW_HEIGHT, Math.max(MIN_ROW_HEIGHT, state.startHeight + delta)));
    if (nextHeight !== Math.round(state.startHeight)) {
        state.hasResized = true;
    }
    for (const targetRow of state.rows) {
        applyRowHeight(targetRow.__tr, targetRow, nextHeight);
    }
}

export function endRowResize(
    store: TableStore,
    bus: EventBus,
    onMove?: (e: PointerEvent) => void,
    onUp?: (e: PointerEvent) => void
): void {
    if (onMove) document.removeEventListener("pointermove", onMove);
    if (onUp) {
        document.removeEventListener("pointerup", onUp);
        document.removeEventListener("pointercancel", onUp);
    }
    document.body.classList.remove("my-child-table-row-resizing");

    const state = store._rowResizeState;
    const resized = state?.hasResized === true;

    if (state?.resizerEl) {
        state.resizerEl.classList.remove("my-child-table-row-resizer-active");
    }

    store._rowResizeState = null;
    store._rowResizeListeners = null;

    if (resized && state) {
        bus.emit(EVENTS.ROW_RESIZE, {
            row: state.row,
            rows: state.rows,
            height: state.row.__rowHeight ?? null,
        });
    }
}

export function applyCellWidth(
    cell: HTMLElement,
    column?: TableColumn,
    index?: number,
    isLast: boolean = false
): void {
    const hidden = isColumnHidden(column);
    cell.classList.toggle("my-child-table-cell-hidden", hidden);
    cell.classList.toggle("my-child-table-cell-last-visible", !hidden && isLast);

    if (hidden) {
        cell.dataset.hidden = "1";
        cell.style.flex = "0 0 0px";
        cell.style.minWidth = "";
        cell.style.width = "";
        return;
    }

    delete cell.dataset.hidden;
    const width = Number(column?.width) || 150;

    if (isLast) {
        cell.style.flex = `1 0 ${width}px`;
        cell.style.minWidth = `${width}px`;
        cell.style.width = "";
    } else {
        cell.style.flex = `0 0 ${width}px`;
        cell.style.minWidth = "";
        cell.style.width = "";
    }
}

export function applyFieldAttributes(cell: HTMLElement, column?: TableColumn): void {
    if (column?.fieldname) cell.dataset.fieldname = column.fieldname;
    if (column?.fieldtype) cell.dataset.fieldtype = column.fieldtype;
    if (column?.reqd && cell.classList.contains("my-child-table-th")) {
        cell.dataset.reqd = "1";
    } else {
        delete cell.dataset.reqd;
    }

    if (column?.align) {
        const align = String(column.align).toLowerCase();
        cell.style.textAlign = align;
        cell.style.justifyContent =
            align === "right" ? "flex-end" : align === "center" ? "center" : "flex-start";
    }
}

function invokeCellDecoratorFn(
    fn: Function,
    targetThis: any,
    ctx: {
        cell: HTMLElement;
        row: Record<string, any> | null;
        column: TableColumn;
        col: TableColumn;
        value: any;
        mode: "header" | "body";
        table: any;
        store: TableStore;
    }
): any {
    const { cell, row, column, value, mode, table, store } = ctx;
    const fnStr = fn.toString();
    const match = fnStr.match(/^[^(]*\(([^)]*)\)/);
    const params = match ? match[1].trim() : "";

    const isDestructured = params.startsWith("{");
    const isNamedCtx = /^(params|ctx|context|cellContext|event|e)\b/.test(params);

    if (isDestructured || isNamedCtx) {
        return fn.call(targetThis, ctx, row, column, table, cell);
    }

    if (/^cell\b/.test(params)) {
        return fn.call(targetThis, cell, row, column, table, value);
    }

    try {
        return fn.call(targetThis, value, row, column, table, cell);
    } catch (err) {
        try {
            return fn.call(targetThis, ctx, row, column, table, cell);
        } catch {
            throw err;
        }
    }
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

    const tableInstance = store.tableInstance || store;
    const ctx = {
        cell,
        row,
        column,
        col: column,
        value,
        mode,
        table: tableInstance,
        store,
        valueOf() {
            return value;
        },
        toString() {
            return String(value ?? "");
        },
    };

    let result: any;
    try {
        result = invokeCellDecoratorFn(fn, tableInstance, ctx);
    } catch (err) {
        console.error("[MyChildTable] cell_decorator error:", err);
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

        if (val == null || val === false || val === "") {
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

export function renderCellDisplay(
    store: TableStore,
    td: HTMLElement,
    row: Record<string, any>,
    col: TableColumn,
    rowIndex: number
): void {
    if (col.fieldname === "__row_select") {
        const isTotalRow = row === store.lastRow && containsTotal(row);
        td.innerHTML = "";
        td.classList.remove("my-child-table-editable", "my-child-table-readonly");
        if (!isTotalRow) {
            const cb = document.createElement("input");
            cb.type = "checkbox";
            cb.className = "my-child-table-row-checkbox";
            cb.checked = store._selectedRows.has(row);
            cb.setAttribute("aria-label", `Select row ${rowIndex + 1}`);
            cb.addEventListener("change", (e) => {
                e.stopPropagation();
                if (cb.checked) store._selectedRows.add(row);
                else store._selectedRows.delete(row);
                updateRowSelectionUI(store, store.tableInstance?.bus);
            });
            td.appendChild(cb);
        }
        return;
    }

    let value = row[col.fieldname];
    if (col.fieldname === "sequence_number" && value == null) {
        value = rowIndex + 1;
    }

    const isEditable = store.isCellEditable(row, col, rowIndex);
    const isReadOnlyCell = !isEditable && col.fieldname !== "sequence_number";
    const isTotalRow = row === store.lastRow && containsTotal(row);
    const isMandatoryCell = !isTotalRow && isColumnMandatoryForRow(col, row, store.frm);

    td.classList.toggle("my-child-table-editable", isEditable);
    td.classList.toggle("my-child-table-readonly", isReadOnlyCell);
    if (isReadOnlyCell) {
        td.dataset.readonly = "1";
    } else {
        delete td.dataset.readonly;
    }
    if (isMandatoryCell) {
        td.dataset.mandatory = "1";
    } else {
        delete td.dataset.mandatory;
    }

    applyCellDecorator(store, td, value, row, col, "body");

    td.querySelectorAll(".frappe-control, .my-child-table-cell-input, .my-child-table-cell-select").forEach((el) =>
        el.remove()
    );

    if (col.fieldtype === "Select" && !isTotalRow) {
        renderSelectPillCell(td, value, col, isEditable);
        applyCellTooltip(td, value, col);
        td.dataset.value = value ?? "";
        return;
    }

    td.classList.remove("my-child-table-cell-has-select-pill");
    td.querySelectorAll(".my-child-table-select-pill").forEach((el) => el.remove());

    let valueSpan = td.querySelector(".my-child-table-cell-value") as HTMLElement | null;
    if (!valueSpan) {
        valueSpan = document.createElement("span");
        valueSpan.className = "my-child-table-cell-value";
        td.appendChild(valueSpan);
    }

    const str = formatCellValue(value, col, row, isEditable);
    const placeholder =
        !isTotalRow && col.fieldname !== "sequence_number" && str === ""
            ? getColumnPlaceholder(col)
            : "";

    if (col.fieldtype === "Check") {
        delete valueSpan.dataset.placeholder;
        valueSpan.classList.remove("is-placeholder");
        valueSpan.innerHTML = str;
        delete td.dataset.textCell;
    } else if (placeholder) {
        valueSpan.textContent = "";
        valueSpan.dataset.placeholder = placeholder;
        valueSpan.classList.add("is-placeholder");
        delete td.dataset.textCell;
    } else if (!str.includes("<") && !str.includes("&")) {
        delete valueSpan.dataset.placeholder;
        valueSpan.classList.remove("is-placeholder");
        valueSpan.textContent = str;
        td.dataset.textCell = "1";
    } else {
        delete valueSpan.dataset.placeholder;
        valueSpan.classList.remove("is-placeholder");
        valueSpan.innerHTML = str;
        if (
            col.fieldtype === "Link" ||
            col.fieldtype === "Text Editor" ||
            col.fieldtype === "Code" ||
            col.fieldtype === "Phone" ||
            col.fieldtype === "Currency"
        ) {
            td.dataset.textCell = "1";
        }
    }

    applyCellTooltip(td, value, col);

    if (col.fieldname === "sequence_number") {
        row.__seqCell = td;
        row.__seqSpan = valueSpan;
        if (row === store.lastRow && containsTotal(row)) {
            td.style.color = "transparent";
        } else {
            td.style.color = "";
        }
    }

    if (col.fieldtype === "Check") {
        td.dataset.value = normalizeCheck(value);
    } else {
        td.dataset.value = value ?? "";
    }
}

function renderSelectPillCell(
    td: HTMLElement,
    value: any,
    col: TableColumn,
    isEditable: boolean
): void {
    const opts = parseSelectOptions(col.options);
    const rawStr = value == null ? "" : String(value);
    const matchedOpt = opts.find((o) => o.value === rawStr);
    const displayLabel = rawStr === "" ? "" : matchedOpt ? matchedOpt.label : rawStr;
    const pillColors = getSelectPillColors(col, value, opts);

    let pill = td.querySelector(".my-child-table-select-pill") as HTMLElement | null;
    let valueSpan = pill?.querySelector(".my-child-table-cell-value") as HTMLElement | null;
    let arrowEl = pill?.querySelector(".my-child-table-select-arrow") as HTMLElement | null;

    if (!pill || !valueSpan || !arrowEl) {
        pill = document.createElement("div");
        pill.className = "my-child-table-select-pill";

        valueSpan = document.createElement("span");
        valueSpan.className = "my-child-table-cell-value my-child-table-select-pill-label";

        arrowEl = document.createElement("span");
        arrowEl.className = "my-child-table-select-arrow";
        arrowEl.setAttribute("aria-hidden", "true");
        arrowEl.innerHTML =
            '<svg width="8" height="5" viewBox="0 0 8 5" fill="currentColor"><path d="M0.5 0.5L4 4.5L7.5 0.5H0.5Z"/></svg>';

        pill.appendChild(valueSpan);
        pill.appendChild(arrowEl);
        td.replaceChildren(pill);
    }

    pill.classList.toggle("is-empty", pillColors.isEmpty);
    pill.classList.toggle("is-editable", isEditable);
    pill.classList.toggle("is-readonly", !isEditable);

    if (pillColors.isEmpty) {
        pill.style.removeProperty("background-color");
        pill.style.removeProperty("color");
    } else {
        pill.style.backgroundColor = pillColors.bg;
        pill.style.color = pillColors.color;
    }

    arrowEl.style.display = isEditable ? "" : "none";
    valueSpan.textContent = displayLabel;

    td.classList.add("my-child-table-cell-has-select-pill");
    if (displayLabel) {
        td.dataset.textCell = "1";
    } else {
        delete td.dataset.textCell;
    }
}

export function refreshCell(store: TableStore, rowIndex: number, colIndex: number): void {
    const row = store.originalData[rowIndex];
    const col = store.columns[colIndex];
    const tr = row?.__tr as HTMLElement | undefined;
    const td = tr?.children[colIndex] as HTMLElement | undefined;
    if (!row || !col || !td) return;

    renderCellDisplay(store, td, row, col, rowIndex);
    if (store.indent_report && colIndex === getIndentColumnIndex(store)) {
        syncRowIndentCell(store, store.tableInstance?.bus, row, td);
    }
}

export function refreshRow(store: TableStore, rowIndex: number): void {
    const row = store.originalData[rowIndex];
    const tr = row?.__tr as HTMLElement | undefined;
    if (!row || !tr) return;

    const indentIndex = store.indent_report ? getIndentColumnIndex(store) : -1;
    for (let colIndex = 0; colIndex < store.columns.length; colIndex++) {
        const col = store.columns[colIndex];
        const td = tr.children[colIndex] as HTMLElement | undefined;
        if (!td || (store._activeEdit && store._activeEdit.td === td)) continue;
        renderCellDisplay(store, td, row, col, rowIndex);
        if (colIndex === indentIndex) {
            syncRowIndentCell(store, store.tableInstance?.bus, row, td);
        }
    }
}

export function refreshSelectColumnCells(store: TableStore, column: TableColumn): void {
    const colIndex = store.columns.findIndex(
        (c) => c === column || c.fieldname === column.fieldname
    );
    if (colIndex < 0) return;
    const col = store.columns[colIndex];

    for (let rowIndex = 0; rowIndex < store.originalData.length; rowIndex++) {
        const row = store.originalData[rowIndex];
        const tr = row?.__tr as HTMLElement | undefined;
        if (!row || !tr) continue;
        const td = tr.children[colIndex] as HTMLElement | undefined;
        if (!td || (store._activeEdit && store._activeEdit.td === td)) continue;
        renderCellDisplay(store, td, row, col, rowIndex);
    }
}

export function refreshHeaderDecorators(store: TableStore): void {
    if (!store._headerRow) return;

    const children = store._headerRow.children;
    for (let i = 0; i < store.columns.length; i++) {
        const col = store.columns[i];
        const th = children[i] as HTMLElement | undefined;
        if (!col || !th) continue;
        applyCellDecorator(store, th, col.label || col.fieldname || "", null, col, "header");
    }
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
                const seqCell = tr.querySelector('[data-fieldname="sequence_number"]') as HTMLElement | null;
                if (seqCell) {
                    const span = seqCell.querySelector(".my-child-table-cell-value");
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

export function getIndentColumnIndex(store: TableStore): number {
    if (store.indent_field) {
        const explicitIdx = store.columns.findIndex(
            (c) => c && c.fieldname === store.indent_field && !isColumnHidden(c)
        );
        if (explicitIdx >= 0) return explicitIdx;
    }

    const seqIdx = store.columns.findIndex((c) => c.fieldname === "sequence_number");
    const startIdx = seqIdx >= 0 ? seqIdx + 1 : 0;
    for (let i = startIdx; i < store.columns.length; i++) {
        if (!isColumnHidden(store.columns[i])) return i;
    }
    return startIdx;
}

function syncRowIndentCell(
    store: TableStore,
    bus: EventBus | undefined,
    row: Record<string, any>,
    td: HTMLElement
): void {
    const indent = row.__indent || 0;
    const basePad = 10 + indent * 20;
    if (row.__hasChildren) {
        td.style.paddingLeft = indent > 0 ? `${basePad}px` : "";
    } else {
        td.style.paddingLeft = indent > 0 ? `${basePad + 24}px` : "";
    }

    let toggle = Array.from(td.children).find(
        (c: any) => c.classList && c.classList.contains("my-child-table-toggle")
    ) as HTMLElement | undefined;

    if (row.__hasChildren) {
        if (!toggle) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "my-child-table-toggle";
            btn.addEventListener("click", (e) => {
                e.stopPropagation();
                if (bus) {
                    toggleRow(store, bus, row);
                }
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

export function reapplyIndentCells(store: TableStore, bus: EventBus): void {
    if (!store.table) return;

    const indentIndex = getIndentColumnIndex(store);
    if (indentIndex >= store.columns.length) return;

    for (const row of store.originalData) {
        const tr = row.__tr;
        if (!tr) continue;

        const colCount = Math.min(store.columns.length, tr.children.length);
        for (let i = 0; i < colCount; i++) {
            if (i === indentIndex) continue;
            const td = tr.children[i] as HTMLElement;
            if (td.style.paddingLeft) td.style.paddingLeft = "";

            const stray = Array.from(td.children).find(
                (c: any) => c.classList && c.classList.contains("my-child-table-toggle")
            );
            if (stray) stray.remove();
        }

        const td = tr.children[indentIndex] as HTMLElement;
        if (!td) continue;

        syncRowIndentCell(store, bus, row, td);
    }
}

export function createRowElement(
    store: TableStore,
    bus: EventBus,
    row: Record<string, any>,
    rowIndex: number,
    indentIndex: number,
    lastVisibleIndex: number
): HTMLElement {
    const tr = document.createElement("div");
    tr.className = "my-child-table-row";
    if (row.is_group) tr.classList.add("is-group");
    const isTotalRow = row === store.lastRow && containsTotal(row);
    if (isTotalRow) {
        tr.classList.add("my-child-table-total-row");
    } else if (typeof row.__rowHeight === "number" && row.__rowHeight > 0) {
        applyRowHeight(tr, row, row.__rowHeight);
    }
    if (store._selectedRows.has(row)) {
        tr.classList.add("my-child-table-row-checked");
    }

    tr.style.order = String(rowIndex);
    row.__seqLastShown = undefined;

    for (let index = 0; index < store.columns.length; index++) {
        const col = store.columns[index];
        const td = document.createElement("div");
        td.className = "my-child-table-cell";

        applyCellWidth(td, col, index, index === lastVisibleIndex);
        applyFieldAttributes(td, col);

        if (col.freeze) td.classList.add("my-child-table-frozen");
        td.dataset.frozen = col.freeze ? "1" : "0";

        if (col.custom_class) {
            col.custom_class.split(" ").forEach((cls: string) => {
                if (cls) td.classList.add(cls);
            });
        }

        if (index === indentIndex) {
            const indent = row.__indent || 0;
            const basePad = 10 + indent * 20;
            if (row.__hasChildren) {
                if (indent > 0) td.style.paddingLeft = `${basePad}px`;
            } else {
                if (indent > 0) td.style.paddingLeft = `${basePad + 24}px`;
            }

            if (row.__hasChildren) {
                const toggle = document.createElement("button");
                toggle.type = "button";
                toggle.className = "my-child-table-toggle";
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

        renderCellDisplay(store, td, row, col, rowIndex);

        tr.appendChild(td);
    }

    if (!isTotalRow) {
        tr.appendChild(createRowResizer(store, bus, row, tr));
    }

    row.__tr = tr;
    return tr;
}

export function renderBody(
    store: TableStore,
    bus: EventBus,
    rowsToRender?: Record<string, any>[]
): void {
    if (!store.tbody) return;

    if (store._activeEdit) {
        commitCellEdit(store, bus);
    }

    if (rowsToRender === undefined) {
        applyVisibility(store, bus);
        return;
    }

    const rows = store.originalData;
    if (!store._hasExplicitIndentReport) {
        const hasIndentData = rows.some(
            (row) =>
                row &&
                Object.prototype.hasOwnProperty.call(row, "indent") &&
                row.indent !== null &&
                row.indent !== undefined &&
                row.indent !== ""
        );
        const nextIndentReport = Boolean(
            hasIndentData ||
                store._columnByFieldname.has("indent") ||
                (store.indent_field && store._columnByFieldname.has(store.indent_field) && hasIndentData)
        );
        if (nextIndentReport !== store.indent_report) {
            store.indent_report = nextIndentReport;
            refreshToolbarOptions(store);
        }
    }
    computeHierarchy(rows);

    for (let i = 0; i < rows.length; i++) {
        rows[i].__sequence = i + 1;
    }

    const displayRows = rowsToRender;
    const renderedSet = new Set(displayRows);

    for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if (!renderedSet.has(r)) {
            r.__tr = null;
            r.__toggleEl = null;
        }
    }

    const frag = document.createDocumentFragment();
    const totalRowFrag = document.createDocumentFragment();
    const indentIndex = getIndentColumnIndex(store);
    const lastVisibleIndex = getLastVisibleColumnIndex(store.columns);

    for (let i = 0; i < displayRows.length; i++) {
        const row = displayRows[i];
        const isTotalRow = row === store.lastRow && containsTotal(row);
        const rowIndex = rows.indexOf(row);
        const tr = createRowElement(store, bus, row, rowIndex >= 0 ? rowIndex : i, indentIndex, lastVisibleIndex);
        if (isTotalRow) {
            totalRowFrag.appendChild(tr);
        } else {
            frag.appendChild(tr);
        }
    }

    if (store.lastRow && containsTotal(store.lastRow) && !renderedSet.has(store.lastRow)) {
        const totalTr = createRowElement(store, bus, store.lastRow, rows.length - 1, indentIndex, lastVisibleIndex);
        totalRowFrag.appendChild(totalTr);
    }

    const empty = document.createElement("div");
    empty.className = "my-child-table-empty";
    empty.innerHTML = `
    <img src="/assets/frappe/images/ui-states/list-empty-state.svg" alt="Generic Empty State" class="null-state">
    <span>Nothing to show</span>
    `;
    empty.style.display = displayRows.length === 0 ? "" : "none";
    empty.style.order = "2147483647";
    store._emptyEl = empty;

    store.tbody.replaceChildren(frag, empty);
    if (store.totalRowContainer) {
        store.totalRowContainer.replaceChildren(totalRowFrag);
    }

    store._selection = null;
    store._selectionCells = [];
    store.buildRowIndexMap();
}

export { isChecked };
