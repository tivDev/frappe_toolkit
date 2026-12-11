import { EVENTS } from "../constants";
import { normalizeCheck, containsTotal, getOnlyText, formatCellValue, extractBarcodeText } from "../utils/format";
import { updateTotalRow } from "../renderers/total-row";
import { updateSelectionStats } from "./selection.subscriber";
import { updatePaginationUI } from "./pagination.subscriber";
import { TableStore } from "../state/store";
import { EventBus } from "../bus";
import { refreshToolbarOptions } from "../utils/toolbar-options";
import { computeHierarchy } from "../utils/hierarchy";
import { renderBody } from "../renderers/body";

export function rowMatchesFilters(store: TableStore, row: Record<string, any>): boolean {
    for (const fieldname in store.filters) {
        const filterValue = store.filters[fieldname];
        if (filterValue == null || String(filterValue).trim() === "") {
            continue;
        }

        let cellValue = row[fieldname];

        if (fieldname === "sequence_number" && (cellValue == null || cellValue === "")) {
            cellValue = row.__sequence;
        }

        if (cellValue == null) {
            return false;
        }

        const col = store._columnByFieldname.get(fieldname);

        if (col && col.fieldtype === "Check") {
            cellValue = normalizeCheck(cellValue);
        }

        const needle = String(filterValue).trim();
        let haystack = cellValue;
        let rawHaystack: string | undefined;

        if (col && (col.fieldtype === "Currency" || col.fieldtype === "Phone")) {
            haystack = getOnlyText(formatCellValue(cellValue, col, row, false)).replace(/\s+/g, " ").trim();
            rawHaystack = String(cellValue);
        } else if (col && col.fieldtype === "Barcode") {
            haystack = extractBarcodeText(cellValue);
        } else {
            haystack = String(haystack);
        }

        if (store.filterMatchCase[fieldname]) {
            if (!haystack.includes(needle) && !(rawHaystack && rawHaystack.includes(needle))) {
                return false;
            }
        } else {
            if (
                !haystack.toLowerCase().includes(needle.toLowerCase()) &&
                !(rawHaystack && rawHaystack.toLowerCase().includes(needle.toLowerCase()))
            ) {
                return false;
            }
        }
    }

    return true;
}

export function applyHighlights(store: TableStore): void {
    if (!store.table) return;

    const active: Record<string, string> = {};
    for (const fieldname in store.filters) {
        const v = store.filters[fieldname];
        if (v != null && String(v).trim() !== "") {
            active[fieldname] = String(v).trim();
        }
    }

    for (const row of store.originalData) {
        const tr = row.__tr;
        if (!tr) continue;

        for (let i = 0; i < store.columns.length; i++) {
            const col = store.columns[i];
            const td = tr.children[i] as HTMLElement | null;
            if (!td) continue;
            if (store._activeEdit && store._activeEdit.td === td) continue;

            if (col.fieldtype === "Check") {
                const valueSpan = td.querySelector(".my-child-table-cell-value");
                if (!valueSpan) continue;

                const filterValue = active[col.fieldname];
                let matchesCheck = false;

                if (filterValue === "1" || filterValue === "0") {
                    matchesCheck = normalizeCheck(row[col.fieldname]) === filterValue;
                }

                valueSpan.classList.toggle("match-check", matchesCheck);
                continue;
            }

            if (td.dataset.textCell !== "1") continue;

            const valueSpan = td.querySelector(".my-child-table-cell-value") as HTMLElement | null;
            if (!valueSpan) continue;

            const filterValue = active[col.fieldname];

            if (col.fieldtype === "Text Editor" || col.fieldtype === "Code" || col.fieldtype === "Phone") {
                const selector =
                    col.fieldtype === "Text Editor"
                        ? ".my-child-table-text-editor"
                        : col.fieldtype === "Code"
                        ? ".my-child-table-code-cell"
                        : ".my-child-table-phone-cell";
                const editorEl =
                    (valueSpan.querySelector(selector) as HTMLElement | null) ||
                    (col.fieldtype === "Phone" ? valueSpan : null);
                if (!editorEl) continue;

                highlightTextNodes(editorEl, filterValue || "", !!store.filterMatchCase[col.fieldname]);
                td.dataset.highlightActive = filterValue ? "1" : "";
                continue;
            }

            if (col.fieldtype === "Currency") {
                const matchCase = !!store.filterMatchCase[col.fieldname];
                const displayText = valueSpan.textContent ?? "";
                const needle = (filterValue || "").trim();
                const displayCmp = matchCase ? displayText : displayText.toLowerCase();
                const needleCmp = matchCase ? needle : needle.toLowerCase();
                const rawValue = String(row[col.fieldname] ?? "");
                const rawCmp = matchCase ? rawValue : rawValue.toLowerCase();

                if (needle && !displayCmp.includes(needleCmp) && rawCmp.includes(needleCmp)) {
                    highlightTextNodes(valueSpan, "");
                    const amountEl = valueSpan.querySelector(".d-flex span:last-child") as HTMLElement | null;
                    highlightTextNodes(amountEl, amountEl?.textContent?.trim() || "", matchCase);
                    td.dataset.highlightActive = "1";
                    continue;
                }

                highlightTextNodes(valueSpan, needle, matchCase);
                td.dataset.highlightActive = needle ? "1" : "";
                continue;
            }

            const targetEl: HTMLElement =
                (valueSpan.querySelector("a") as HTMLElement | null) || valueSpan;

            if (!filterValue) {
                if (td.dataset.highlightActive === "1") {
                    const raw = targetEl.textContent ?? "";
                    targetEl.textContent = raw;
                    td.dataset.highlightActive = "";
                }
                continue;
            }

            const raw = targetEl.textContent ?? "";
            const matchCase = !!store.filterMatchCase[col.fieldname];
            const needleRaw = filterValue;
            const haystackCmp = matchCase ? raw : raw.toLowerCase();
            const needleCmp = matchCase ? needleRaw : needleRaw.toLowerCase();
            const needleLen = needleCmp.length;

            let cursor = 0;
            let searchFrom = 0;
            let anyMatch = false;

            const frag = document.createDocumentFragment();

            while (true) {
                const found = haystackCmp.indexOf(needleCmp, searchFrom);
                if (found === -1) break;
                anyMatch = true;

                if (found > cursor) {
                    frag.appendChild(document.createTextNode(raw.slice(cursor, found)));
                }

                const mark = document.createElement("mark");
                mark.className = "my-child-table-highlight";
                mark.textContent = raw.slice(found, found + needleLen);
                frag.appendChild(mark);

                cursor = found + needleLen;
                searchFrom = cursor;
            }

            if (!anyMatch) {
                if (td.dataset.highlightActive === "1") {
                    targetEl.textContent = raw;
                    td.dataset.highlightActive = "";
                }
                continue;
            }

            if (cursor < raw.length) {
                frag.appendChild(document.createTextNode(raw.slice(cursor)));
            }

            targetEl.replaceChildren(frag);
            td.dataset.highlightActive = "1";
        }
    }
}

export function highlightTextNodes(
    element: HTMLElement | null,
    filterValue: string,
    matchCase: boolean = false
): void {
    if (!element) return;

    element.querySelectorAll("mark.my-child-table-highlight").forEach((mark) => {
        mark.replaceWith(document.createTextNode(mark.textContent ?? ""));
    });
    element.normalize();

    if (!filterValue) return;

    const needle = String(filterValue).trim();
    if (!needle) return;

    const needleCmp = matchCase ? needle : needle.toLowerCase();
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const textNodes: Text[] = [];
    let node: Node | null;

    while ((node = walker.nextNode())) {
        if (node.nodeValue) {
            textNodes.push(node as Text);
        }
    }

    for (const textNode of textNodes) {
        const raw = textNode.nodeValue || "";
        const haystackCmp = matchCase ? raw : raw.toLowerCase();

        if (!haystackCmp.includes(needleCmp)) {
            continue;
        }

        const fragment = document.createDocumentFragment();
        let cursor = 0;
        let searchFrom = 0;

        while (true) {
            const found = haystackCmp.indexOf(needleCmp, searchFrom);
            if (found === -1) break;

            if (found > cursor) {
                fragment.appendChild(document.createTextNode(raw.slice(cursor, found)));
            }

            const mark = document.createElement("mark");
            mark.className = "my-child-table-highlight";
            mark.textContent = raw.slice(found, found + needle.length);
            fragment.appendChild(mark);

            cursor = found + needle.length;
            searchFrom = cursor;
        }

        if (cursor < raw.length) {
            fragment.appendChild(document.createTextNode(raw.slice(cursor)));
        }

        textNode.parentNode?.replaceChild(fragment, textNode);
    }
}

export function showEmptyState(store: TableStore, show: boolean): void {
    if (!store._emptyEl) return;
    store._emptyEl.style.display = show ? "" : "none";
}

export function updateStats(store: TableStore, visibleCount: number): void {
    if (store.totalRowsEl) {
        const totalRowCount = store.originalData.filter(
            (row) => row !== store.lastRow || !containsTotal(row)
        ).length;
        store.totalRowsEl.textContent = String(totalRowCount);
    }

    if (store.visibleRowsEl) {
        store.visibleRowsEl.textContent = String(visibleCount);
    }

    refreshToolbarOptions(store);
}

export function updateToggleIcons(store: TableStore): void {
    for (const row of store.originalData) {
        const toggle = row.__toggleEl as HTMLElement | null;
        if (!toggle) continue;

        const isCollapsed = store.collapsed.has(row);
        toggle.innerHTML = `<i class="fa fa-chevron-${isCollapsed ? "right" : "down"}" aria-hidden="true"></i>`;
        toggle.setAttribute("aria-expanded", String(!isCollapsed));
        toggle.setAttribute("aria-label", isCollapsed ? "Expand row" : "Collapse row");
    }
}

export function applyVisibility(store: TableStore, bus: EventBus): void {
    const rows = store.originalData;
    const n = rows.length;

    if (!n) {
        store.totalEligibleRows = 0;
        store.visibleRowCount = 0;
        store.currentPage = 1;
        renderBody(store, bus, []);
        showEmptyState(store, true);
        updateStats(store, 0);
        updateSelectionStats(store);
        updatePaginationUI(store);
        return;
    }

    computeHierarchy(rows);

    for (let i = 0; i < n; i++) {
        rows[i].__sequence = i + 1;
    }

    if (store.hasActiveFilters()) {
        for (let i = 0; i < n; i++) {
            rows[i].__matches = rowMatchesFilters(store, rows[i]);
            rows[i].__alive = rows[i].__matches;
        }
    } else {
        for (let i = 0; i < n; i++) {
            rows[i].__alive = true;
        }
    }

    updateTotalRow(store);

    const hasFilters = store.hasActiveFilters();
    let hideBelow: number | null = null;
    const eligibleRows: Record<string, any>[] = [];

    for (let i = 0; i < n; i++) {
        const row = rows[i];
        if (row === store.lastRow && containsTotal(row)) {
            continue;
        }

        const indent = row.__indent || 0;
        let show = row.__alive;

        if (!hasFilters) {
            if (hideBelow !== null && indent > hideBelow) {
                show = false;
            } else {
                hideBelow = null;
            }
        }

        if (show) {
            eligibleRows.push(row);
            if (!hasFilters && store.collapsed.has(row) && row.__hasChildren) {
                hideBelow = indent;
            }
        }
    }

    store.totalEligibleRows = eligibleRows.length;

    if (store.paginationEnabled) {
        const total = store.getTotalPages();
        if (store.currentPage > total) {
            store.currentPage = total;
        }
        if (store.currentPage < 1) {
            store.currentPage = 1;
        }
    }

    const start = store.paginationEnabled
        ? (store.currentPage - 1) * store.pageSize
        : 0;
    const end = store.paginationEnabled
        ? Math.min(start + store.pageSize, eligibleRows.length)
        : eligibleRows.length;
    const pagedRows = eligibleRows.slice(start, end);
    store.visibleRowCount = pagedRows.length;

    renderBody(store, bus, pagedRows);

    const hasTotalRow = store.lastRow && containsTotal(store.lastRow) && rows.includes(store.lastRow);
    showEmptyState(store, eligibleRows.length === 0 && (!hasTotalRow || store.hasActiveFilters()));
    updateStats(store, pagedRows.length);
    updateSelectionStats(store);
    updatePaginationUI(store);
    applyHighlights(store);
}

export function scheduleVisibilityUpdate(store: TableStore, bus: EventBus): void {
    if (store._visibilityRaf) return;
    store._visibilityRaf = requestAnimationFrame(() => {
        store._visibilityRaf = null;
        applyVisibility(store, bus);
    });
}

export function initVisibilitySubscriber(store: TableStore, bus: EventBus): void {
    bus.on(EVENTS.VISIBILITY_UPDATE, () => {
        scheduleVisibilityUpdate(store, bus);
    });

    bus.on(EVENTS.HIGHLIGHT_UPDATE, () => {
        applyHighlights(store);
    });

    bus.on(EVENTS.EXPAND_ALL, () => {
        updateToggleIcons(store);
    });

    bus.on(EVENTS.COLLAPSE_ALL, () => {
        updateToggleIcons(store);
    });
}
