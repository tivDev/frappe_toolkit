import { EVENTS, ARROW_STEPS } from "../constants";
import { compareValues, getCollator, containsTotal } from "../utils/format";
import { buildForest, flattenForest } from "../utils/hierarchy";
import { TableStore } from "./store";
import { EventBus } from "../bus";

export function setFilter(store: TableStore, bus: EventBus, fieldname: string, value: string): void {
    if (!fieldname) return;
    if (value == null || String(value).trim() === "") {
        delete store.filters[fieldname];
    } else {
        store.filters[fieldname] = value;
    }
    resetPagination(store, bus);
    bus.emit(EVENTS.FILTER_CHANGE, { fieldname, value });
    bus.emit(EVENTS.VISIBILITY_UPDATE);
}

export function setFilterMatchCase(
    store: TableStore,
    bus: EventBus,
    fieldname: string,
    matchCase?: boolean
): void {
    if (!fieldname) return;
    const nextVal = matchCase !== undefined ? !!matchCase : !store.filterMatchCase[fieldname];
    if (nextVal) {
        store.filterMatchCase[fieldname] = true;
    } else {
        delete store.filterMatchCase[fieldname];
    }
    resetPagination(store, bus);
    bus.emit(EVENTS.FILTER_MATCH_CASE, { fieldname, matchCase: nextVal });
    bus.emit(EVENTS.VISIBILITY_UPDATE);
}

export function clearFilters(store: TableStore, bus: EventBus): void {
    if (!store.hasActiveFilters() && !store.hasAnyCaseToggle()) return;

    store.filters = {};
    store.filterMatchCase = {};

    if (store.parent) {
        store.parent.querySelectorAll<HTMLInputElement>(".easy-table-filter-input").forEach((input) => {
            if (input.value !== "") input.value = "";
        });
        store.parent.querySelectorAll<HTMLSelectElement>(".easy-table-filter-check-select").forEach((sel) => {
            if (sel.value !== "") sel.value = "";
        });
        store.parent.querySelectorAll<HTMLElement>(".easy-table-filter-case-btn").forEach((btn) => {
            btn.classList.remove("active");
            btn.setAttribute("aria-pressed", "false");
        });
    }

    resetPagination(store, bus);
    bus.emit(EVENTS.FILTER_CLEAR);
    bus.emit(EVENTS.VISIBILITY_UPDATE);
}

export function goToPage(store: TableStore, bus: EventBus, page: number): void {
    if (!store.paginationEnabled) return;
    const total = store.getTotalPages();
    const clamped = Math.max(1, Math.min(total, page));
    if (clamped === store.currentPage) return;

    store.currentPage = clamped;
    bus.emit(EVENTS.PAGE_CHANGE, { page: clamped });
    bus.emit(EVENTS.VISIBILITY_UPDATE);

    if (store.tbody) {
        requestAnimationFrame(() => {
            if (store.tbody) store.tbody.scrollTop = 0;
        });
    }
}

export function setPageSize(store: TableStore, bus: EventBus, size: number): void {
    if (!Number.isFinite(size) || size < 1) return;
    if (size === store.pageSize) return;

    store.pageSize = size;
    store.currentPage = 1;
    if (store.tbody) store.tbody.scrollTop = 0;

    bus.emit(EVENTS.PAGE_SIZE_CHANGE, { pageSize: size });
    bus.emit(EVENTS.VISIBILITY_UPDATE);
}

export function resetPagination(store: TableStore, bus: EventBus, scrollToTop: boolean = true): void {
    if (!store.paginationEnabled) return;
    store.currentPage = 1;
    if (scrollToTop && store.tbody) {
        store.tbody.scrollTop = 0;
    }
    bus.emit(EVENTS.PAGINATION_RESET);
}

export function toggleRow(store: TableStore, bus: EventBus, row: Record<string, any>): void {
    if (!store.indent_report || !row) return;

    let isCollapsed: boolean;
    if (store.collapsed.has(row)) {
        store.collapsed.delete(row);
        isCollapsed = false;
    } else {
        store.collapsed.add(row);
        isCollapsed = true;
    }

    const toggle = row.__toggleEl as HTMLElement | null;
    if (toggle) {
        toggle.innerHTML = `<i class="fa fa-chevron-${
            isCollapsed ? "right" : "down"
        }" aria-hidden="true"></i>`;
        toggle.setAttribute("aria-expanded", String(!isCollapsed));
        toggle.setAttribute(
            "aria-label",
            isCollapsed ? "Expand row" : "Collapse row"
        );
    }

    bus.emit(EVENTS.ROW_TOGGLE, { row, isCollapsed });
    bus.emit(EVENTS.VISIBILITY_UPDATE);
    bus.emit(EVENTS.CONFIG_SAVE);
}

export function expandAll(store: TableStore, bus: EventBus): void {
    if (!store.indent_report) return;

    store.collapse_all = false;
    store.collapseAll = false;
    if (store.report_table_config?.additional_settings) {
        store.report_table_config.additional_settings.collapse_all = false;
    }

    store.collapsed = new WeakSet();
    bus.emit(EVENTS.EXPAND_ALL);
    bus.emit(EVENTS.VISIBILITY_UPDATE);
    bus.emit(EVENTS.CONFIG_SAVE);
}

export function collapseAll(store: TableStore, bus: EventBus): void {
    if (!store.indent_report) return;

    store.collapse_all = true;
    store.collapseAll = true;
    if (store.report_table_config?.additional_settings) {
        store.report_table_config.additional_settings.collapse_all = true;
    }

    store.collapsed = new WeakSet();
    for (const row of store.originalData) {
        if (row && row.__hasChildren) {
            store.collapsed.add(row);
        }
    }

    bus.emit(EVENTS.COLLAPSE_ALL);
    bus.emit(EVENTS.VISIBILITY_UPDATE);
    bus.emit(EVENTS.CONFIG_SAVE);
}

export function sortRows(store: TableStore, bus: EventBus, fieldname: string, direction: "asc" | "desc"): void {
    if (store.disableSort) return;

    const scrollTop = store.tbody?.scrollTop;
    const dir = direction === "desc" ? -1 : 1;
    const collator = getCollator();
    const isSeq = fieldname === "sequence_number";
    const origMap = store._originalIndexMap;
    const rows = store.originalData;
    const n = rows.length;

    const column = store._columnByFieldname.get(fieldname) || { fieldname };

    if (!n) {
        store.sortState = { column, fieldname, direction };
        bus.emit(EVENTS.SORT_CHANGE, { fieldname, direction });
        bus.emit(EVENTS.RENDER_BODY);
        bus.emit(EVENTS.CONFIG_SAVE);
        return;
    }

    if (!store.indent_report) {
        const isNullArr = new Uint8Array(n);
        const isNumArr = new Uint8Array(n);
        const numKey = new Float64Array(n);
        const strKey: string[] = new Array(n);
        const oiKey = new Int32Array(n);

        for (let i = 0; i < n; i++) {
            const row = rows[i];
            let v = row[fieldname];
            if (isSeq && (v == null || v === "")) v = row.__sequence;

            if (v == null || v === "") {
                isNullArr[i] = 1;
                strKey[i] = "";
            } else {
                const str = typeof v === "string" ? v : String(v);
                const num = typeof v === "number" ? v : parseFloat(v);
                if (!isNaN(num) && str.trim() !== "") {
                    isNumArr[i] = 1;
                    numKey[i] = num;
                }
                strKey[i] = str;
            }
            oiKey[i] = origMap.get(row) ?? i;
        }

        const idx = new Array<number>(n);
        for (let i = 0; i < n; i++) idx[i] = i;

        const useCollator = !!collator;

        idx.sort((ia, ib) => {
            let c: number;
            const an = isNullArr[ia];
            const bn = isNullArr[ib];
            if (an) {
                c = bn ? 0 : 1;
            } else if (bn) {
                c = -1;
            } else if (isNumArr[ia] && isNumArr[ib]) {
                c = numKey[ia] - numKey[ib];
            } else if (useCollator && collator) {
                c = collator.compare(strKey[ia], strKey[ib]);
            } else {
                c = strKey[ia].localeCompare(strKey[ib], undefined, {
                    numeric: true,
                    sensitivity: "base",
                });
            }
            if (c !== 0) return c * dir;
            return oiKey[ia] - oiKey[ib];
        });

        const sorted = new Array<Record<string, any>>(n);
        for (let i = 0; i < n; i++) sorted[i] = rows[idx[i]];
        store.originalData = sorted;
    } else {

        const forest = buildForest(rows, origMap);
        const NULL_KEY = { isNull: true, isNum: false, num: 0, str: "" };

        const decorate = (nodes: any[]) => {
            for (let i = 0; i < nodes.length; i++) {
                const node = nodes[i];
                const row = node.row;

                let v = row[fieldname];
                if (isSeq && (v == null || v === "")) v = row.__sequence;

                let key: any;
                if (v == null || v === "") {
                    key = NULL_KEY;
                } else {
                    const str = String(v);
                    const num = typeof v === "number" ? v : parseFloat(v);
                    const isNum = !isNaN(num) && str.trim() !== "";
                    key = isNum
                        ? { isNull: false, isNum: true, num, str }
                        : { isNull: false, isNum: false, num: 0, str };
                }

                node._sk = key;
                node._oi = origMap.get(row) ?? 0;

                if (node.children.length) decorate(node.children);
            }
        };
        decorate(forest);

        const cmp = (a: any, b: any) => {
            const ka = a._sk;
            const kb = b._sk;

            let c: number;
            if (ka.isNull) {
                c = kb.isNull ? 0 : 1;
            } else if (kb.isNull) {
                c = -1;
            } else if (ka.isNum && kb.isNum) {
                c = ka.num - kb.num;
            } else if (collator) {
                c = collator.compare(ka.str, kb.str);
            } else {
                c = ka.str.localeCompare(kb.str, undefined, {
                    numeric: true,
                    sensitivity: "base",
                });
            }

            if (c !== 0) return c * dir;
            return a._oi - b._oi;
        };

        const sortNodes = (nodes: any[]) => {
            nodes.sort(cmp);
            for (let i = 0; i < nodes.length; i++) {
                const ch = nodes[i].children;
                if (ch.length) sortNodes(ch);
            }
        };
        sortNodes(forest);

        store.originalData = flattenForest(forest);
    }

    if (store.lastRow && containsTotal(store.lastRow)) {
        const totalIndex = store.originalData.indexOf(store.lastRow);
        if (totalIndex !== -1 && totalIndex !== store.originalData.length - 1) {
            store.originalData.splice(totalIndex, 1);
            store.originalData.push(store.lastRow);
        }
    }

    store.sortState = { column, fieldname, direction };

    bus.emit(EVENTS.SORT_CHANGE, { fieldname, direction, scrollTop });
    bus.emit(EVENTS.CONFIG_SAVE);
}

export function resetSort(store: TableStore, bus: EventBus): void {
    if (store.disableSort) return;

    const scrollTop = store.tbody?.scrollTop;
    store.originalData = store._originalOrder.slice();
    store.sortState = null;

    bus.emit(EVENTS.SORT_RESET, { scrollTop });
    bus.emit(EVENTS.CONFIG_SAVE);
}

export function clearSelection(store: TableStore, bus: EventBus): void {
    if (!store._selection && store._selectionCells.length === 0) return;
    store._selection = null;
    bus.emit(EVENTS.SELECTION_CLEAR);
}

export function selectAllCells(store: TableStore, bus: EventBus): void {
    const rows = store.originalData;
    if (!rows.length || !store.columns.length) return;

    let first = -1;
    let last = -1;

    for (let i = 0; i < rows.length; i++) {
        const tr = rows[i]?.__tr;
        if (!tr || tr.style.display === "none") continue;
        if (first === -1) first = i;
        last = i;
    }

    if (first === -1) return;

    store._selection = {
        anchorRow: first,
        anchorCol: 0,
        focusRow: last,
        focusCol: store.columns.length - 1,
    };

    bus.emit(EVENTS.SELECTION_ALL);
}

export function handleCellPointerDown(
    store: TableStore,
    bus: EventBus,
    event: PointerEvent | MouseEvent
): void {
    if (event.button !== 0) return;

    const target = event.target as HTMLElement | null;
    if (!target || !target.closest) return;

    if (target.closest(".easy-table-toggle")) return;
    if (target.closest("a")) return;

    const td = target.closest(".easy-table-cell") as HTMLElement | null;
    if (!td) return;

    const tr = td.parentElement as HTMLElement | null;
    if (
        !tr ||
        (tr.parentElement !== store.tbody &&
            tr.parentElement !== store.totalRowContainer)
    ) return;

    const colIndex = Array.prototype.indexOf.call(tr.children, td);
    const rowIndex = store._rowIndexMap.get(tr);

    if (rowIndex === undefined || colIndex < 0) return;

    event.preventDefault();

    if (store.table && typeof (store.table as any).focus === "function") {
        store.table.focus({ preventScroll: true });
    }

    const clickedCol = store.columns[colIndex];
    const isSequenceCol = clickedCol && clickedCol.fieldname === "sequence_number";
    const lastColIndex = Math.max(0, store.columns.length - 1);

    if (event.shiftKey && store._selection) {
        store._selection.focusRow = rowIndex;
        store._selection.focusCol = isSequenceCol ? lastColIndex : colIndex;
        if (isSequenceCol) {
            store._selection.anchorCol = 0;
        }
    } else {
        store._selection = {
            anchorRow: rowIndex,
            anchorCol: isSequenceCol ? 0 : colIndex,
            focusRow: rowIndex,
            focusCol: isSequenceCol ? lastColIndex : colIndex,
        };
    }

    bus.emit(EVENTS.SELECTION_CHANGE);

    startSelectionDrag(store, bus);
}

function startSelectionDrag(store: TableStore, bus: EventBus): void {
    endSelectionDrag(store);

    const onMove = (e: MouseEvent) => onSelectionDragMove(store, bus, e);
    const onUp = () => endSelectionDrag(store);

    store._dragMoveHandler = onMove as any;
    store._dragUpHandler = onUp as any;

    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);

    if (store.table) store.table.classList.add("easy-table-selecting");
}

function onSelectionDragMove(store: TableStore, bus: EventBus, event: MouseEvent): void {
    if (!store._selection) return;

    const el = document.elementFromPoint(event.clientX, event.clientY);
    if (!el || !el.closest) return;

    const td = el.closest(".easy-table-cell") as HTMLElement | null;
    if (!td) return;

    const tr = td.parentElement as HTMLElement | null;
    if (
        !tr ||
        (tr.parentElement !== store.tbody &&
            tr.parentElement !== store.totalRowContainer)
    ) return;

    const colIndex = Array.prototype.indexOf.call(tr.children, td);
    const rowIndex = store._rowIndexMap.get(tr);

    if (rowIndex === undefined || colIndex < 0) return;

    const lastColIndex = Math.max(0, store.columns.length - 1);
    const seqCol = store.columns.find((c) => c.fieldname === "sequence_number");
    const seqColIdx = seqCol ? store.columns.indexOf(seqCol) : -1;
    const isFullRowDrag =
        store._selection.anchorCol === 0 &&
        store._selection.focusCol === lastColIndex &&
        seqColIdx >= 0;

    const targetCol = isFullRowDrag ? lastColIndex : colIndex;

    if (
        store._selection.focusRow === rowIndex &&
        store._selection.focusCol === targetCol
    ) {
        return;
    }

    store._selection.focusRow = rowIndex;
    store._selection.focusCol = targetCol;
    bus.emit(EVENTS.SELECTION_CHANGE);
}

function endSelectionDrag(store: TableStore): void {
    if (store._dragMoveHandler) {
        document.removeEventListener("mousemove", store._dragMoveHandler as any);
        store._dragMoveHandler = null;
    }
    if (store._dragUpHandler) {
        document.removeEventListener("mouseup", store._dragUpHandler as any);
        store._dragUpHandler = null;
    }
    if (store.table) store.table.classList.remove("easy-table-selecting");
}

export function handleTableKeyDown(store: TableStore, bus: EventBus, event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (
        target &&
        (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            (target as HTMLElement).isContentEditable)
    ) {
        return;
    }

    const mod = event.ctrlKey || event.metaKey;

    if (mod && (event.key === "a" || event.key === "A")) {
        event.preventDefault();
        selectAllCells(store, bus);
        return;
    }

    if (event.key === "Escape") {
        clearSelection(store, bus);
        return;
    }

    const step = ARROW_STEPS[event.key];
    if (!step) return;

    event.preventDefault();

    const rowCount = store.originalData.length;
    const colCount = store.columns.length;
    if (!rowCount || !colCount) return;

    if (!store._selection) {
        store._selection = {
            anchorRow: 0,
            anchorCol: 0,
            focusRow: 0,
            focusCol: 0,
        };
    }

    const sel = store._selection;
    const nextRow = Math.max(0, Math.min(rowCount - 1, sel.focusRow + step[0]));
    const nextCol = Math.max(0, Math.min(colCount - 1, sel.focusCol + step[1]));

    if (!event.shiftKey) {
        sel.anchorRow = nextRow;
        sel.anchorCol = nextCol;
    }
    sel.focusRow = nextRow;
    sel.focusCol = nextCol;

    bus.emit(EVENTS.SELECTION_CHANGE);
    scrollCellIntoView(store, nextRow, nextCol);
}

export function scrollCellIntoView(store: TableStore, rowIndex: number, colIndex: number): void {
    const tr = store.rowElAt(rowIndex);
    if (!tr) return;
    const td = tr.children[colIndex] as HTMLElement | null;
    if (!td) return;
    if (typeof td.scrollIntoView === "function") {
        td.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
}
