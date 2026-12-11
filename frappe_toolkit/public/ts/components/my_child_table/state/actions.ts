import { EVENTS, ARROW_STEPS } from "../constants";
import {
    getCollator,
    containsTotal,
    isChecked,
    applyRowDefaults,
    isColumnHidden,
    getFirstVisibleColumnIndex,
    getLastVisibleColumnIndex,
} from "../utils/format";
import { buildForest, flattenForest, computeHierarchy } from "../utils/hierarchy";
import { refreshToolbarOptions } from "../utils/toolbar-options";
import {
    startCellEdit,
    commitCellEdit,
    cancelCellEdit,
    applyCommittedCellValue,
    applyFetchFromForRow,
    parseCellValueForColumn,
} from "../renderers/editor";
import { openRowEditModal } from "../renderers/row-modal";
import { renderBody } from "../renderers/body";
import { updateTotalRow } from "../renderers/total-row";
import {
    updateSelectionStats,
    getSelectedDeleteRowIndices,
} from "../subscribers/selection.subscriber";
import {
    parseClipboardGrid,
    readTextFromClipboard,
    flashMarchingAnts,
    copySelection,
    copyRowSubtree,
} from "../utils/clipboard";
import { getSubtreeEndIndex as getSubtreeEndIndexFromUtil } from "../utils/hierarchy";
import { PasteChangeItem, PasteContext, MyContextMenuItem, TableContextMenuContext } from "../types";
import { MyContextMenu } from "../../my_contextmenu/index";
import { TableStore } from "./store";
import { EventBus } from "../bus";

export { startCellEdit, commitCellEdit, cancelCellEdit };

export function openRowModal(store: TableStore, bus: EventBus, rowIndex: number): void {
    openRowEditModal(store, bus, rowIndex);
}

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
        store.parent.querySelectorAll<HTMLInputElement>(".my-child-table-filter-input").forEach((input) => {
            if (input.value !== "") input.value = "";
        });
        store.parent.querySelectorAll<HTMLSelectElement>(".my-child-table-filter-check-select").forEach((sel) => {
            if (sel.value !== "") sel.value = "";
        });
        store.parent.querySelectorAll<HTMLElement>(".my-child-table-filter-case-btn").forEach((btn) => {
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
    if (!row || (!store.indent_report && !row.__hasChildren)) return;
    if (!store.indent_report) {
        store.indent_report = true;
    }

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
    if (store._activeEdit) commitCellEdit(store, bus);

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
    if (store._activeEdit) commitCellEdit(store, bus);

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

    const firstColIndex = Math.max(0, getFirstVisibleColumnIndex(store.columns));
    const lastColIndex = Math.max(0, getLastVisibleColumnIndex(store.columns));
    store._selection = {
        anchorRow: first,
        anchorCol: firstColIndex,
        focusRow: last,
        focusCol: lastColIndex,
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

    if (target.closest(".my-child-table-toggle")) return;
    if (target.closest(".my-child-table-row-checkbox")) return;
    if (target.closest(".my-child-table-row-resizer")) return;
    if (target.closest(".my-child-table-cell-input")) return;
    if (target.closest(".my-child-table-cell-select")) return;
    if (target.closest("a")) return;

    const td = target.closest(".my-child-table-cell") as HTMLElement | null;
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

    if (store._activeEdit) {
        if (store._activeEdit.td === td) return;
        commitCellEdit(store, bus);
    }

    const row = store.originalData[rowIndex];
    const clickedCol = store.columns[colIndex];

    if (
        clickedCol?.fieldtype === "Check" &&
        target.closest(".my-child-table-check.is-editable") &&
        store.isCellEditable(row, clickedCol, rowIndex)
    ) {
        event.preventDefault();
        const nextVal = isChecked(row[clickedCol.fieldname]) ? 0 : 1;
        applyCommittedCellValue(store, bus, rowIndex, colIndex, nextVal);
        return;
    }

    event.preventDefault();

    if (store.table && typeof (store.table as any).focus === "function") {
        store.table.focus({ preventScroll: true });
    }

    const clickedSelectArrow = Boolean(target.closest(".my-child-table-select-arrow"));
    const clickedSelectPill = Boolean(target.closest(".my-child-table-select-pill"));
    const isEditableSelect =
        clickedCol?.fieldtype === "Select" && store.isCellEditable(row, clickedCol, rowIndex);
    const wasAlreadySingleSelected = Boolean(
        store._selection &&
            store._selection.anchorRow === rowIndex &&
            store._selection.focusRow === rowIndex &&
            store._selection.anchorCol === colIndex &&
            store._selection.focusCol === colIndex
    );

    const isSequenceCol =
        clickedCol && (clickedCol.fieldname === "sequence_number" || clickedCol.fieldname === "__row_select");
    const firstColIndex = Math.max(0, getFirstVisibleColumnIndex(store.columns));
    const lastColIndex = Math.max(0, getLastVisibleColumnIndex(store.columns));

    if (event.shiftKey && store._selection) {
        store._selection.focusRow = rowIndex;
        store._selection.focusCol = isSequenceCol ? lastColIndex : colIndex;
        if (isSequenceCol) {
            store._selection.anchorCol = firstColIndex;
        }
    } else {
        store._selection = {
            anchorRow: rowIndex,
            anchorCol: isSequenceCol ? firstColIndex : colIndex,
            focusRow: rowIndex,
            focusCol: isSequenceCol ? lastColIndex : colIndex,
        };
    }

    bus.emit(EVENTS.SELECTION_CHANGE);

    startSelectionDrag(store, bus, {
        rowIndex,
        colIndex,
        td,
        allowClickEdit:
            !event.shiftKey &&
            (store.edit_trigger === "click" ||
                (isEditableSelect && (clickedSelectArrow || (clickedSelectPill && wasAlreadySingleSelected)))),
        noDrag: isEditableSelect && clickedSelectArrow,
    });
}

export function handleCellDoubleClick(
    store: TableStore,
    bus: EventBus,
    event: MouseEvent
): void {
    const target = event.target as HTMLElement | null;
    if (!target || !target.closest) return;
    if (target.closest(".my-child-table-toggle")) return;
    if (target.closest(".my-child-table-row-checkbox")) return;
    if (target.closest(".my-child-table-row-resizer")) return;
    if (target.closest("a")) return;

    const td = target.closest(".my-child-table-cell") as HTMLElement | null;
    if (!td) return;

    const tr = td.parentElement as HTMLElement | null;
    if (!tr || tr.parentElement !== store.tbody) return;

    const colIndex = Array.prototype.indexOf.call(tr.children, td);
    const rowIndex = store._rowIndexMap.get(tr);
    if (rowIndex === undefined || colIndex < 0) return;

    const row = store.originalData[rowIndex];
    const col = store.columns[colIndex];
    if (!store.isCellEditable(row, col, rowIndex)) return;

    event.preventDefault();
    startCellEdit(store, bus, rowIndex, colIndex);
}

function startSelectionDrag(
    store: TableStore,
    bus: EventBus,
    clickMeta?: { rowIndex: number; colIndex: number; td: HTMLElement; allowClickEdit: boolean; noDrag?: boolean }
): void {
    endSelectionDrag(store);

    let dragged = false;
    const onMove = (e: MouseEvent) => {
        if (clickMeta?.noDrag) return;
        dragged = true;
        onSelectionDragMove(store, bus, e);
    };
    const onUp = (e: MouseEvent) => {
        endSelectionDrag(store);
        if (!dragged && clickMeta?.allowClickEdit) {
            const target = e.target as HTMLElement | null;
            if (target && clickMeta.td.contains(target)) {
                startCellEdit(store, bus, clickMeta.rowIndex, clickMeta.colIndex);
            }
        }
    };

    store._dragMoveHandler = onMove as any;
    store._dragUpHandler = onUp as any;

    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);

    if (store.table) store.table.classList.add("my-child-table-selecting");
}

function onSelectionDragMove(store: TableStore, bus: EventBus, event: MouseEvent): void {
    if (!store._selection) return;

    const el = document.elementFromPoint(event.clientX, event.clientY);
    if (!el || !el.closest) return;

    const td = el.closest(".my-child-table-cell") as HTMLElement | null;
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

    const firstColIndex = Math.max(0, getFirstVisibleColumnIndex(store.columns));
    const lastColIndex = Math.max(0, getLastVisibleColumnIndex(store.columns));
    const seqCol = store.columns.find((c) => c.fieldname === "sequence_number");
    const seqColIdx = seqCol ? store.columns.indexOf(seqCol) : -1;
    const isFullRowDrag =
        store._selection.anchorCol === firstColIndex &&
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
    if (store.table) store.table.classList.remove("my-child-table-selecting");
}

export function handleTableKeyDown(store: TableStore, bus: EventBus, event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (
        target &&
        (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            (target as HTMLElement).isContentEditable)
    ) {
        return;
    }

    if (store._activeEdit) return;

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

    if ((event.key === "Enter" || event.key === "F2") && store._selection) {
        const r = store._selection.focusRow;
        const c = store._selection.focusCol;
        const row = store.originalData[r];
        const col = store.columns[c];
        if (store.isCellEditable(row, col, r)) {
            event.preventDefault();
            startCellEdit(store, bus, r, c);
            return;
        }
    }

    if (event.key === " " && store._selection) {
        const r = store._selection.focusRow;
        const c = store._selection.focusCol;
        const row = store.originalData[r];
        const col = store.columns[c];
        if ((col?.fieldtype === "Check" || col?.fieldtype === "Select") && store.isCellEditable(row, col, r)) {
            event.preventDefault();
            startCellEdit(store, bus, r, c);
            return;
        }
    }

    if (event.key === "Delete" && store._selection) {
        if (clearSelectedCells(store, bus)) {
            event.preventDefault();
            return;
        }
    }

    if (event.key === "Backspace" && store._selection) {
        const r = store._selection.focusRow;
        const c = store._selection.focusCol;
        const row = store.originalData[r];
        const col = store.columns[c];
        if (col?.fieldtype === "Select") {
            if (clearSelectedCells(store, bus)) {
                event.preventDefault();
                return;
            }
        } else if (store.isCellEditable(row, col, r) && col.fieldtype !== "Check") {
            event.preventDefault();
            startCellEdit(store, bus, r, c, "");
            return;
        }
    }

    if (
        event.key.length === 1 &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        store._selection
    ) {
        const r = store._selection.focusRow;
        const c = store._selection.focusCol;
        const row = store.originalData[r];
        const col = store.columns[c];
        if (store.isCellEditable(row, col, r) && col.fieldtype !== "Check" && col.fieldtype !== "Select") {
            event.preventDefault();
            startCellEdit(store, bus, r, c, event.key);
            return;
        }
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
    let nextCol = sel.focusCol;
    if (step[1] !== 0) {
        let candidate = sel.focusCol + step[1];
        while (candidate >= 0 && candidate < colCount && isColumnHidden(store.columns[candidate])) {
            candidate += step[1];
        }
        if (candidate >= 0 && candidate < colCount) {
            nextCol = candidate;
        }
    } else if (isColumnHidden(store.columns[nextCol])) {
        const firstVisible = getFirstVisibleColumnIndex(store.columns);
        if (firstVisible >= 0) nextCol = firstVisible;
    }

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

export function updateRowSelectionUI(store: TableStore, bus?: EventBus): void {
    const selectableRows = store.originalData.filter(
        (row) => !(row === store.lastRow && containsTotal(row))
    );

    for (const row of selectableRows) {
        const tr = row.__tr as HTMLElement | undefined;
        const isSelected = store._selectedRows.has(row);
        if (tr) {
            tr.classList.toggle("my-child-table-row-checked", isSelected);
            const cb = tr.querySelector(".my-child-table-row-checkbox") as HTMLInputElement | null;
            if (cb && cb.checked !== isSelected) cb.checked = isSelected;
        }
    }

    if (store._selectAllCheckbox) {
        const allChecked =
            selectableRows.length > 0 &&
            selectableRows.every((row) => store._selectedRows.has(row));
        const someChecked =
            !allChecked && selectableRows.some((row) => store._selectedRows.has(row));
        store._selectAllCheckbox.checked = allChecked;
        store._selectAllCheckbox.indeterminate = someChecked;
    }

    const selectedRows = selectableRows.filter((r) => store._selectedRows.has(r));
    if (typeof store.on_row_select === "function") {
        try {
            store.on_row_select({ selectedRows, table: store.tableInstance });
        } catch (err) {
            console.error("[MyChildTable] on_row_select error:", err);
        }
    }
    if (bus) {
        bus.emit(EVENTS.ROW_SELECT_CHANGE, { selectedRows });
    }
}

export function selectAllRows(store: TableStore, bus: EventBus, checked: boolean): void {
    store._selectedRows.clear();
    if (checked) {
        for (const row of store.originalData) {
            if (row === store.lastRow && containsTotal(row)) continue;
            const tr = row.__tr as HTMLElement | undefined;
            if (tr && tr.style.display === "none") continue;
            store._selectedRows.add(row);
        }
    }
    updateRowSelectionUI(store, bus);
}

export function addRow(
    store: TableStore,
    bus: EventBus,
    initialValues: Record<string, any> = {},
    atIndex?: number,
    autoEdit: boolean = true
): Record<string, any> {
    if (store._activeEdit) commitCellEdit(store, bus);

    const useFrm = Boolean(
        store.auto_sync_frm &&
            store.frm &&
            store.fieldname &&
            store.child_doctype &&
            typeof frappe !== "undefined" &&
            frappe.model?.add_child
    );
    const newRow: Record<string, any> = useFrm
        ? frappe.model.add_child(store.frm.doc, store.child_doctype, store.fieldname)
        : {};
    applyRowDefaults(newRow, store.columns, store, { onlyIfMissing: false, skipTotalRow: false });
    Object.assign(newRow, initialValues);
    if (useFrm) {
        store.frm.dirty?.();
    }

    const hasTotalRow = Boolean(store.lastRow && containsTotal(store.lastRow));
    let insertIdx =
        atIndex !== undefined && atIndex >= 0 && atIndex <= store.originalData.length
            ? atIndex
            : hasTotalRow
            ? store.originalData.length - 1
            : store.originalData.length;

    if (hasTotalRow && insertIdx >= store.originalData.length) {
        insertIdx = Math.max(0, store.originalData.length - 1);
    }

    store.originalData.splice(insertIdx, 0, newRow);
    if (!hasTotalRow) {
        store.lastRow = store.originalData[store.originalData.length - 1];
    }

    if (useFrm && Array.isArray(store.frm?.doc?.[store.fieldname])) {
        const frmRows: Record<string, any>[] = store.originalData.filter(
            (r) => r && !(r === store.lastRow && containsTotal(r))
        );
        frmRows.forEach((r, idx) => {
            r.idx = idx + 1;
        });
        store.frm.doc[store.fieldname] = frmRows;
    }

    store._originalOrder = store.originalData.slice();
    store._originalIndexMap = new Map();
    store._originalOrder.forEach((r, i) => store._originalIndexMap.set(r, i));

    if (store.indent_report) {
        computeHierarchy(store.originalData);
    }

    store._selection = null;
    renderBody(store, bus);
    bus.emit(EVENTS.SELECTION_CHANGE);
    updateRowSelectionUI(store, bus);

    if (typeof store.on_row_add === "function") {
        try {
            store.on_row_add({ row: newRow, rowIndex: insertIdx, table: store.tableInstance });
        } catch (err) {
            console.error("[MyChildTable] on_row_add error:", err);
        }
    }
    bus.emit(EVENTS.ROW_ADD, { row: newRow, rowIndex: insertIdx });

    if (initialValues && typeof initialValues === "object") {
        for (const col of store.columns) {
            if (!col?.fieldname) continue;
            const val = initialValues[col.fieldname];
            if (val != null && val !== "") {
                applyFetchFromForRow(store, bus, newRow, col, val, insertIdx);
            }
        }
    }

    if (autoEdit) {
        const firstEditableCol = store.columns.findIndex((c) => store.isCellEditable(newRow, c, insertIdx));
        if (firstEditableCol >= 0) {
            requestAnimationFrame(() => {
                scrollCellIntoView(store, insertIdx, firstEditableCol);
                store._selection = {
                    anchorRow: insertIdx,
                    anchorCol: firstEditableCol,
                    focusRow: insertIdx,
                    focusCol: firstEditableCol,
                };
                bus.emit(EVENTS.SELECTION_CHANGE);
                startCellEdit(store, bus, insertIdx, firstEditableCol);
            });
        }
    }

    return newRow;
}

export function getSubtreeEndIndex(store: TableStore, parentRowIndex: number): number {
    return getSubtreeEndIndexFromUtil(store.originalData, parentRowIndex, store.lastRow);
}

/**
 * Insert a child row at the end of `parentRowIndex`'s subtree with `indent + 1`, auto-expanding the parent.
 */
export function addChildRow(
    store: TableStore,
    bus: EventBus,
    parentRowIndex: number,
    initialValues: Record<string, any> = {},
    autoEdit: boolean = true
): Record<string, any> | null {
    if (parentRowIndex < 0 || parentRowIndex >= store.originalData.length) return null;
    const parentRow = store.originalData[parentRowIndex];
    if (!parentRow || (parentRow === store.lastRow && containsTotal(parentRow))) return null;

    const parentIndent = Number(parentRow.indent) || 0;
    const insertIdx = getSubtreeEndIndex(store, parentRowIndex);

    store.collapsed.delete(parentRow);
    if (!store._hasExplicitIndentReport && !store.indent_report) {
        store.indent_report = true;
        refreshToolbarOptions(store);
    }

    const childDefaults: Record<string, any> = {
        indent: parentIndent + 1,
    };
    if (store._columnByFieldname.has("level")) {
        childDefaults.level = (Number(parentRow.level ?? parentRow.indent) || 0) + 1;
    }
    if (store._columnByFieldname.has("parent_row_code") && parentRow.row_code) {
        childDefaults.parent_row_code = parentRow.row_code;
    }
    if (store._columnByFieldname.has("parent_row_name") && (parentRow.row_name || parentRow.name)) {
        childDefaults.parent_row_name = parentRow.row_name || parentRow.name;
    }
    if (store._columnByFieldname.has("is_group") && !parentRow.is_group) {
        parentRow.is_group = 1;
        if (store.auto_sync_frm) {
            store.frm?.dirty?.();
        }
    }

    return addRow(store, bus, { ...childDefaults, ...initialValues }, insertIdx, autoEdit);
}

/**
 * Insert a sibling row immediately after `refRowIndex`'s subtree with the same `indent`.
 */
export function addSiblingRow(
    store: TableStore,
    bus: EventBus,
    refRowIndex: number,
    initialValues: Record<string, any> = {},
    autoEdit: boolean = true
): Record<string, any> | null {
    if (refRowIndex < 0 || refRowIndex >= store.originalData.length) return null;
    const refRow = store.originalData[refRowIndex];
    if (!refRow || (refRow === store.lastRow && containsTotal(refRow))) return null;

    const refIndent = Number(refRow.indent) || 0;
    const insertIdx = getSubtreeEndIndex(store, refRowIndex);

    const siblingDefaults: Record<string, any> = {
        indent: refIndent,
    };
    if (store._columnByFieldname.has("level")) {
        siblingDefaults.level = Number(refRow.level ?? refRow.indent) || 0;
    }
    if (store._columnByFieldname.has("parent_row_code") && refRow.parent_row_code) {
        siblingDefaults.parent_row_code = refRow.parent_row_code;
    }
    if (store._columnByFieldname.has("parent_row_name") && refRow.parent_row_name) {
        siblingDefaults.parent_row_name = refRow.parent_row_name;
    }

    return addRow(store, bus, { ...siblingDefaults, ...initialValues }, insertIdx, autoEdit);
}

export function deleteRows(store: TableStore, bus: EventBus, indices: number[]): Record<string, any>[] {
    if (!Array.isArray(indices) || indices.length === 0) return [];
    if (store._activeEdit) cancelCellEdit(store, bus);

    const expandedIndices: number[] = [];
    for (const rawIdx of indices) {
        if (rawIdx < 0 || rawIdx >= store.originalData.length) continue;
        expandedIndices.push(rawIdx);
        if (store.indent_report) {
            const subtreeEnd = getSubtreeEndIndex(store, rawIdx);
            for (let childIdx = rawIdx + 1; childIdx < subtreeEnd; childIdx++) {
                expandedIndices.push(childIdx);
            }
        }
    }

    const uniqueSorted = Array.from(new Set(expandedIndices))
        .filter((i) => i >= 0 && i < store.originalData.length)
        .sort((a, b) => b - a);

    const deletedRows: Record<string, any>[] = [];
    const deletedIndices: number[] = [];

    for (const idx of uniqueSorted) {
        const row = store.originalData[idx];
        if (!row) continue;
        if (row === store.lastRow && containsTotal(row)) continue;

        store.originalData.splice(idx, 1);
        store._selectedRows.delete(row);
        deletedRows.unshift(row);
        deletedIndices.unshift(idx);
    }

    if (deletedRows.length === 0) return [];

    if (store.auto_sync_frm && store.frm && store.fieldname && Array.isArray(store.frm.doc?.[store.fieldname])) {
        const deletedSet = new Set(deletedRows);
        store.frm.doc[store.fieldname] = store.frm.doc[store.fieldname].filter(
            (r: any) => !deletedSet.has(r)
        );
        store.frm.doc[store.fieldname].forEach((r: any, i: number) => {
            r.idx = i + 1;
        });
        if (typeof frappe !== "undefined" && frappe.model?.clear_doc) {
            for (const row of deletedRows) {
                if (row.doctype && row.name) {
                    try {
                        frappe.model.clear_doc(row.doctype, row.name);
                    } catch {
                        // ignore if unsaved/missing
                    }
                }
            }
        }
        store.frm.dirty?.();
    }

    store.lastRow = store.originalData[store.originalData.length - 1];
    store._originalOrder = store.originalData.slice();
    store._originalIndexMap = new Map();
    store._originalOrder.forEach((r, i) => store._originalIndexMap.set(r, i));

    if (store.indent_report) {
        computeHierarchy(store.originalData);
    }

    store._selection = null;
    renderBody(store, bus);
    bus.emit(EVENTS.SELECTION_CHANGE);
    updateRowSelectionUI(store, bus);

    if (typeof store.on_row_delete === "function") {
        try {
            store.on_row_delete({
                rows: deletedRows,
                indices: deletedIndices,
                table: store.tableInstance,
            });
        } catch (err) {
            console.error("[MyChildTable] on_row_delete error:", err);
        }
    }
    bus.emit(EVENTS.ROW_DELETE, { rows: deletedRows, indices: deletedIndices });

    return deletedRows;
}

/**
 * Delete all descendant rows under `parentRowIndex` while keeping the parent row itself.
 */
export function deleteChildRows(
    store: TableStore,
    bus: EventBus,
    parentRowIndex: number
): Record<string, any>[] {
    if (parentRowIndex < 0 || parentRowIndex >= store.originalData.length) return [];
    const parentRow = store.originalData[parentRowIndex];
    if (!parentRow || (parentRow === store.lastRow && containsTotal(parentRow))) return [];

    const subtreeEnd = getSubtreeEndIndex(store, parentRowIndex);
    if (subtreeEnd <= parentRowIndex + 1) return [];

    const childIndices: number[] = [];
    for (let i = parentRowIndex + 1; i < subtreeEnd; i++) {
        childIndices.push(i);
    }
    return deleteRows(store, bus, childIndices);
}

export function deleteSelectedRows(store: TableStore, bus: EventBus): Record<string, any>[] {
    return deleteRows(store, bus, getSelectedDeleteRowIndices(store));
}

export function deleteAllRows(store: TableStore, bus: EventBus): Record<string, any>[] {
    const allIndices: number[] = [];
    store.originalData.forEach((row, idx) => {
        if (!row || (row === store.lastRow && containsTotal(row))) return;
        allIndices.push(idx);
    });
    return deleteRows(store, bus, allIndices);
}

function resolvePasteBounds(
    store: TableStore
): { r1: number; c1: number; r2: number; c2: number; hasSelection: boolean } | null {
    const range = store.getRange();
    if (range) {
        return { ...range, hasSelection: true };
    }
    if (store.originalData.length === 0 && store.paste_add_rows) {
        const firstCol = store.columns.findIndex(
            (col) => col && col.fieldname !== "__row_select" && col.fieldname !== "sequence_number" && !col.hidden
        );
        return {
            r1: 0,
            c1: firstCol >= 0 ? firstCol : 0,
            r2: 0,
            c2: firstCol >= 0 ? firstCol : 0,
            hasSelection: false,
        };
    }
    return null;
}

export function pasteFromText(store: TableStore, bus: EventBus, text: string): PasteContext | null {
    if (!store.allow_paste || !store.editable) {
        store.tableInstance?.showAlert("Table is read-only", "orange", 3);
        return null;
    }

    const grid = parseClipboardGrid(text);
    if (!grid.length) return null;

    if (store._activeEdit) {
        commitCellEdit(store, bus);
    }

    const bounds = resolvePasteBounds(store);
    if (!bounds) {
        store.tableInstance?.showAlert("Select a cell before pasting", "orange", 3);
        return null;
    }

    const targetColIndices: number[] = [];
    for (let c = bounds.c1; c < store.columns.length; c++) {
        const col = store.columns[c];
        if (!col || col.fieldname === "__row_select" || col.hidden) continue;
        targetColIndices.push(c);
    }
    if (!targetColIndices.length) return null;

    const visibleRowIndices: number[] = [];
    for (let r = bounds.r1; r < store.originalData.length; r++) {
        const row = store.originalData[r];
        if (!row) continue;
        if (row === store.lastRow && containsTotal(row)) continue;
        if (row.__tr && row.__tr.style.display === "none") continue;
        visibleRowIndices.push(r);
    }

    const srcRows = grid.length;
    const srcCols = Math.max(...grid.map((r) => r.length));
    if (srcCols <= 0) return null;

    const selRowCount = bounds.hasSelection
        ? visibleRowIndices.filter((r) => r <= bounds.r2).length
        : 1;
    const selColCount = bounds.hasSelection
        ? targetColIndices.filter((c) => c <= bounds.c2).length
        : 1;

    let destRowCount = srcRows;
    let destColCount = srcCols;
    if (bounds.hasSelection && srcRows === 1 && srcCols === 1 && (selRowCount > 1 || selColCount > 1)) {
        destRowCount = selRowCount;
        destColCount = selColCount;
    } else if (bounds.hasSelection && srcRows === 1 && selRowCount > 1 && srcCols <= selColCount) {
        destRowCount = selRowCount;
    } else if (bounds.hasSelection && srcCols === 1 && selColCount > 1 && srcRows <= selRowCount) {
        destColCount = selColCount;
    }

    const addedRows: Record<string, any>[] = [];
    if (visibleRowIndices.length < destRowCount && store.paste_add_rows) {
        const needed = destRowCount - visibleRowIndices.length;
        for (let i = 0; i < needed; i++) {
            const newRow = addRow(store, bus, {}, undefined, false);
            addedRows.push(newRow);
            const newIdx = store.originalData.indexOf(newRow);
            if (newIdx >= 0) {
                visibleRowIndices.push(newIdx);
            }
        }
    }

    const rowLimit = Math.min(destRowCount, visibleRowIndices.length);
    const colLimit = Math.min(destColCount, targetColIndices.length);
    const changes: PasteChangeItem[] = [];
    const pastedCells: HTMLElement[] = [];
    const pendingLinkChecks: Array<Promise<{ valid: boolean }>> = [];
    let skippedCount = 0;

    let minRow = Infinity;
    let maxRow = -Infinity;
    let minCol = Infinity;
    let maxCol = -Infinity;

    for (let dr = 0; dr < rowLimit; dr++) {
        const rowIndex = visibleRowIndices[dr];
        const row = store.originalData[rowIndex];
        if (!row) continue;

        for (let dc = 0; dc < colLimit; dc++) {
            const colIndex = targetColIndices[dc];
            const col = store.columns[colIndex];
            if (!col) continue;

            const rawVal = grid[dr % srcRows]?.[dc % srcCols] ?? "";

            if (!store.isCellEditable(row, col, rowIndex)) {
                if (col.fieldname !== "sequence_number") {
                    skippedCount++;
                }
                continue;
            }

            const parsed = parseCellValueForColumn(rawVal, col, true);
            if (!parsed.valid) {
                skippedCount++;
                continue;
            }

            const oldValue = row[col.fieldname];
            let asyncLinkPromise: Promise<boolean> | null = null;
            const applied = applyCommittedCellValue(store, bus, rowIndex, colIndex, parsed.value, {
                skipSummaryRefresh: true,
                silentValidation: true,
                onAsyncLinkValidation: (promise) => {
                    asyncLinkPromise = promise;
                },
            });
            if (!applied) {
                skippedCount++;
                continue;
            }

            const td = store.rowElAt(rowIndex)?.children[colIndex] as HTMLElement | undefined;
            if (td) pastedCells.push(td);

            if (asyncLinkPromise) {
                const trackedPromise: Promise<boolean> = asyncLinkPromise;
                pendingLinkChecks.push(
                    trackedPromise.then((valid) => {
                        if (valid) {
                            changes.push({
                                rowIndex,
                                colIndex,
                                fieldname: col.fieldname,
                                value: row[col.fieldname],
                                oldValue,
                                row,
                            });
                        }
                        return { valid };
                    })
                );
            } else {
                changes.push({
                    rowIndex,
                    colIndex,
                    fieldname: col.fieldname,
                    value: row[col.fieldname],
                    oldValue,
                    row,
                });
            }

            if (rowIndex < minRow) minRow = rowIndex;
            if (rowIndex > maxRow) maxRow = rowIndex;
            if (colIndex < minCol) minCol = colIndex;
            if (colIndex > maxCol) maxCol = colIndex;
        }
    }

    if (changes.length > 0 || addedRows.length > 0 || pendingLinkChecks.length > 0) {
        updateTotalRow(store);
        updateSelectionStats(store);

        if (isFinite(minRow) && isFinite(minCol)) {
            store._selection = {
                anchorRow: minRow,
                anchorCol: minCol,
                focusRow: maxRow,
                focusCol: maxCol,
            };
            bus.emit(EVENTS.SELECTION_CHANGE);
            scrollCellIntoView(store, minRow, minCol);
        }

        if (pastedCells.length > 0) {
            flashMarchingAnts(store, pastedCells, 700);
        }
    }

    const pastedRange = isFinite(minRow)
        ? { r1: minRow, r2: maxRow, c1: minCol, c2: maxCol }
        : { r1: bounds.r1, r2: bounds.r1, c1: bounds.c1, c2: bounds.c1 };

    const context: PasteContext = {
        changes,
        addedRows,
        skippedCount,
        range: pastedRange,
        table: store.tableInstance,
    };

    const showPasteResult = (validCount: number, totalSkipped: number, hasInvalidLinks: boolean) => {
        if (validCount > 0 || addedRows.length > 0) {
            const summary =
                totalSkipped > 0
                    ? `Pasted ${validCount} cell(s) (${totalSkipped} skipped)`
                    : `Pasted ${validCount} cell(s)`;
            store.tableInstance?.showAlert(summary, hasInvalidLinks ? "orange" : "green", hasInvalidLinks ? 4 : 3);
        } else if (totalSkipped > 0) {
            store.tableInstance?.showAlert(
                `Paste skipped (${totalSkipped} read-only or invalid cell(s))`,
                "orange",
                4
            );
        }
    };

    if (pendingLinkChecks.length > 0) {
        Promise.all(pendingLinkChecks).then((results) => {
            const invalidLinks = results.filter((r) => !r.valid).length;
            updateTotalRow(store);
            updateSelectionStats(store);
            if (changes.length > 0 || addedRows.length > 0) {
                if (typeof store.on_paste === "function") {
                    try {
                        store.on_paste(context);
                    } catch (err) {
                        console.error("[MyChildTable] on_paste error:", err);
                    }
                }
                bus.emit(EVENTS.PASTE, context);
            }
            showPasteResult(changes.length, skippedCount + invalidLinks, invalidLinks > 0);
        });
    } else if (changes.length > 0 || addedRows.length > 0) {
        if (typeof store.on_paste === "function") {
            try {
                store.on_paste(context);
            } catch (err) {
                console.error("[MyChildTable] on_paste error:", err);
            }
        }
        bus.emit(EVENTS.PASTE, context);
        showPasteResult(changes.length, skippedCount, false);
    } else if (skippedCount > 0) {
        showPasteResult(0, skippedCount, false);
    }

    return context;
}

export function handleTablePaste(store: TableStore, bus: EventBus, event: ClipboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (
        target &&
        (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            (target as HTMLElement).isContentEditable)
    ) {
        return;
    }

    if (store._activeEdit) return;
    if (!store.allow_paste || !store.editable) return;

    const text = event.clipboardData?.getData("text/plain");
    if (!text) return;

    event.preventDefault();
    pasteFromText(store, bus, text);
}

export async function pasteFromClipboard(store: TableStore, bus: EventBus): Promise<PasteContext | null> {
    if (!store.allow_paste || !store.editable) {
        store.tableInstance?.showAlert("Table is read-only", "orange", 3);
        return null;
    }
    const text = await readTextFromClipboard((msg, ind, time, args) =>
        store.tableInstance?.showAlert(msg, ind, time, args)
    );
    if (!text) return null;
    return pasteFromText(store, bus, text);
}

function clearCellsInBounds(
    store: TableStore,
    bus: EventBus,
    r1: number,
    r2: number,
    c1: number,
    c2: number,
    onlyEditable: boolean
): { touched: boolean; clearedCount: number } {
    let touched = false;
    let clearedCount = 0;
    const totalRow = store.lastRow && containsTotal(store.lastRow) ? store.lastRow : null;

    for (let r = r1; r <= r2; r++) {
        const row = store.originalData[r];
        if (!row || (totalRow && row === totalRow)) continue;

        for (let c = c1; c <= c2; c++) {
            const col = store.columns[c];
            if (!col || col.fieldname === "sequence_number" || col.fieldname === "__row_select") {
                continue;
            }
            if (onlyEditable && !store.isCellEditable(row, col, r)) {
                continue;
            }

            const prevVal = row[col.fieldname];
            const emptyVal = col.fieldtype === "Check" ? 0 : "";
            const applied = applyCommittedCellValue(store, bus, r, c, emptyVal, {
                skipSummaryRefresh: true,
                silentValidation: true,
            });
            if (applied) {
                touched = true;
                const hadValue =
                    col.fieldtype === "Check"
                        ? Boolean(prevVal && prevVal !== "0")
                        : prevVal !== undefined && prevVal !== null && prevVal !== "";
                if (hadValue) {
                    clearedCount++;
                }
            }
        }
    }

    if (touched) {
        updateTotalRow(store);
        updateSelectionStats(store);
        if (store.auto_sync_frm && store.frm) {
            store.frm.dirty?.();
        }
    }
    return { touched, clearedCount };
}

export function clearSelectedCells(store: TableStore, bus: EventBus): boolean {
    const range = store.getRange();
    if (!range) return false;
    return clearCellsInBounds(store, bus, range.r1, range.r2, range.c1, range.c2, true).touched;
}

/** Clears every data cell value in the specified column across all rows. */
export function clearColumnValues(store: TableStore, bus: EventBus, colIndex: number): boolean {
    const col = store.columns[colIndex];
    if (!col || col.fieldname === "sequence_number" || col.fieldname === "__row_select") {
        return false;
    }
    if (store.originalData.length === 0) return false;

    if (store._activeEdit) {
        cancelCellEdit(store, bus);
    }

    const { touched, clearedCount } = clearCellsInBounds(
        store,
        bus,
        0,
        store.originalData.length - 1,
        colIndex,
        colIndex,
        false
    );
    if (clearedCount > 0) {
        store.tableInstance?.showAlert("Cleared {0} values from column", "blue", 3, [clearedCount]);
    }
    return touched;
}

const FRAPPE_SYSTEM_ROW_KEYS = new Set([
    "name",
    "idx",
    "creation",
    "modified",
    "modified_by",
    "owner",
    "parent",
    "parentfield",
    "parenttype",
    "doctype",
    "docstatus",
    "sequence_number",
    "__row_select",
]);

export function duplicateRow(
    store: TableStore,
    bus: EventBus,
    rowIndex: number
): Record<string, any> | null {
    const sourceRow = store.originalData[rowIndex];
    if (!sourceRow || (sourceRow === store.lastRow && containsTotal(sourceRow))) {
        return null;
    }

    const initialValues: Record<string, any> = {};
    for (const col of store.columns) {
        if (!col?.fieldname || FRAPPE_SYSTEM_ROW_KEYS.has(col.fieldname)) continue;
        if (col.fieldname.startsWith("__")) continue;
        if (Object.prototype.hasOwnProperty.call(sourceRow, col.fieldname)) {
            initialValues[col.fieldname] = sourceRow[col.fieldname];
        }
    }

    const duplicated = addRow(store, bus, initialValues, rowIndex + 1, false);
    const newIdx = store.originalData.indexOf(duplicated);
    if (newIdx >= 0) {
        const firstCol = store.columns.findIndex(
            (col) => col && col.fieldname !== "__row_select" && col.fieldname !== "sequence_number" && !col.hidden
        );
        const targetCol = firstCol >= 0 ? firstCol : 0;
        store._selection = {
            anchorRow: newIdx,
            anchorCol: targetCol,
            focusRow: newIdx,
            focusCol: targetCol,
        };
        bus.emit(EVENTS.SELECTION_CHANGE);
        scrollCellIntoView(store, newIdx, targetCol);
    }
    return duplicated;
}

function selectionHasEditableCell(store: TableStore): boolean {
    const range = store.getRange();
    if (!range) return false;
    for (let r = range.r1; r <= range.r2; r++) {
        const row = store.originalData[r];
        if (!row) continue;
        for (let c = range.c1; c <= range.c2; c++) {
            if (store.isCellEditable(row, store.columns[c], r)) return true;
        }
    }
    return false;
}

function buildDefaultContextMenuItems(
    store: TableStore,
    bus: EventBus,
    rowIndex: number,
    colIndex: number
): MyContextMenuItem[] {
    const items: MyContextMenuItem[] = [];
    const row = rowIndex >= 0 ? store.originalData[rowIndex] : null;
    const col = colIndex >= 0 ? store.columns[colIndex] : undefined;

    if (!row) {
        if (store.allow_add_row) {
            items.push({
                label: "Add Row",
                action: "add-row",
                icon: "fa fa-plus",
                on_click: () => addRow(store, bus),
            });
        }
        if (store.allow_paste && store.editable) {
            items.push({
                label: "Paste",
                action: "paste",
                icon: "fa fa-clipboard",
                shortcut: "Ctrl+V",
                on_click: () => pasteFromClipboard(store, bus),
            });
        }
        return items;
    }

    // 1. Edit Actions
    if (rowIndex >= 0 && colIndex >= 0 && store.isCellEditable(row, col, rowIndex)) {
        items.push({
            label: "Edit Cell",
            action: "edit-cell",
            icon: "fa fa-pencil",
            shortcut: "Enter",
            on_click: () => startCellEdit(store, bus, rowIndex, colIndex),
        });
    }

    if (rowIndex >= 0 && row) {
        items.push({
            label: "View Details",
            action: "edit-row-modal",
            icon: "fa fa-list-alt",
            on_click: () => openRowEditModal(store, bus, rowIndex),
        });
    }

    if (items.length > 0) {
        items.push({ divider: true });
    }

    // 2. Clipboard Actions
    items.push({
        label: "Copy",
        action: "copy",
        icon: "fa fa-clone",
        shortcut: "Ctrl+C",
        on_click: () => copySelection(store),
    });

    const hasChildren =
        store.indent_report &&
        rowIndex >= 0 &&
        getSubtreeEndIndex(store, rowIndex) > rowIndex + 1;

    if (hasChildren) {
        const subtreeCount = getSubtreeEndIndex(store, rowIndex) - rowIndex;
        items.push({
            label: `Copy All Nested (${subtreeCount})`,
            action: "copy-row-subtree",
            icon: "fa fa-clone",
            title: `Copy selected cell(s) for this row and all ${subtreeCount - 1} child rows under it`,
            on_click: () => copyRowSubtree(store, rowIndex, colIndex),
        });
    }

    if (store.allow_paste && store.editable) {
        items.push({
            label: "Paste",
            action: "paste",
            icon: "fa fa-clipboard",
            shortcut: "Ctrl+V",
            on_click: () => pasteFromClipboard(store, bus),
        });
    }

    if (store.editable && selectionHasEditableCell(store)) {
        items.push({
            label: "Clear Cell(s)",
            action: "clear-cells",
            icon: "fa fa-eraser",
            shortcut: "Del",
            on_click: () => clearSelectedCells(store, bus),
        });
    }

    if (store.allow_add_row || store.allow_delete_row) {
        items.push({ divider: true });
    }

    // 3. Row Insertion Group (Submenu)
    if (store.allow_add_row) {
        const insertSubmenu: MyContextMenuItem[] = [
            {
                label: "Insert Row Above",
                action: "insert-row-above",
                icon: "fa fa-level-up",
                on_click: () => addRow(store, bus, {}, rowIndex),
            },
            {
                label: "Insert Row Below",
                action: "insert-row-below",
                icon: "fa fa-level-down",
                on_click: () => addRow(store, bus, {}, rowIndex + 1),
            },
        ];

        if (store.indent_report) {
            insertSubmenu.push(
                {
                    label: "Add Child Row",
                    action: "add-child-row",
                    icon: "fa fa-indent",
                    on_click: () => addChildRow(store, bus, rowIndex),
                },
                {
                    label: "Add Sibling Row",
                    action: "add-sibling-row",
                    icon: "fa fa-plus-square-o",
                    on_click: () => addSiblingRow(store, bus, rowIndex),
                }
            );
        }

        insertSubmenu.push({
            label: "Duplicate Row",
            action: "duplicate-row",
            icon: "fa fa-copy",
            on_click: () => duplicateRow(store, bus, rowIndex),
        });

        items.push({
            label: "Insert Row",
            action: "insert-row-menu",
            icon: "fa fa-plus",
            submenu: insertSubmenu,
        });
    }

    // 4. Delete Group (Submenu)
    if (store.allow_delete_row) {
        const deleteSubmenu: MyContextMenuItem[] = [];

        if (rowIndex >= 0) {
            deleteSubmenu.push({
                label: "Delete Row",
                action: "delete-row",
                icon: "fa fa-trash",
                class: "is-danger",
                on_click: () => deleteRows(store, bus, [rowIndex]),
            });

            if (hasChildren) {
                deleteSubmenu.push({
                    label: "Delete Child Rows",
                    action: "delete-child-rows",
                    icon: "fa fa-trash",
                    class: "is-danger",
                    on_click: () => deleteChildRows(store, bus, rowIndex),
                });
            }
        }

        const deleteIndices = getSelectedDeleteRowIndices(store);
        if (deleteIndices.length > 1) {
            deleteSubmenu.push({
                label: `Delete Selected Rows (${deleteIndices.length})`,
                action: "delete-selected-rows",
                icon: "fa fa-trash",
                class: "is-danger",
                on_click: () => deleteRows(store, bus, deleteIndices),
            });
        }

        const totalDeletableRows = store.originalData.filter(
            (row) => row && !(row === store.lastRow && containsTotal(row))
        ).length;
        if (totalDeletableRows > 0) {
            deleteSubmenu.push({
                label: `Delete All Rows (${totalDeletableRows})`,
                action: "delete-all-rows",
                icon: "fa fa-trash-o",
                class: "is-danger",
                on_click: () => deleteAllRows(store, bus),
            });
        }

        if (deleteSubmenu.length > 0) {
            items.push({
                label: "Delete",
                action: "delete-menu",
                icon: "fa fa-trash",
                class: "is-danger",
                submenu: deleteSubmenu,
            });
        }
    }

    return items;
}

export function handleTableContextMenu(
    store: TableStore,
    bus: EventBus,
    event: MouseEvent
): void {
    if (!store.show_context_menu) return;

    const target = event.target as HTMLElement | null;
    if (!target || !target.closest) return;

    if (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable
    ) {
        return;
    }

    const inBody = Boolean(store.tbody && store.tbody.contains(target));
    if (!inBody) return;

    event.preventDefault();

    if (store._activeEdit) {
        commitCellEdit(store, bus);
    }

    const td = target.closest(".my-child-table-cell") as HTMLElement | null;
    const tr = td?.parentElement as HTMLElement | null;
    let rowIndex = -1;
    let colIndex = -1;
    let row: Record<string, any> | null = null;
    let column: any = undefined;

    if (td && tr && tr.parentElement === store.tbody) {
        const resolvedRowIdx = store._rowIndexMap.get(tr);
        const resolvedColIdx = Array.prototype.indexOf.call(tr.children, td);
        if (resolvedRowIdx !== undefined && resolvedColIdx >= 0) {
            const candidateRow = store.originalData[resolvedRowIdx];
            if (candidateRow && candidateRow === store.lastRow && containsTotal(candidateRow)) {
                return;
            }
            rowIndex = resolvedRowIdx;
            colIndex = resolvedColIdx;
            row = candidateRow || null;
            column = store.columns[colIndex];
        }
    }

    if (rowIndex >= 0 && colIndex >= 0) {
        const existingRange = store.getRange();
        const insideSelection =
            existingRange &&
            rowIndex >= existingRange.r1 &&
            rowIndex <= existingRange.r2 &&
            colIndex >= existingRange.c1 &&
            colIndex <= existingRange.c2;

        if (!insideSelection) {
            const isRowUtility =
                column && (column.fieldname === "sequence_number" || column.fieldname === "__row_select");
            const firstColIndex = Math.max(0, getFirstVisibleColumnIndex(store.columns));
            const lastColIndex = Math.max(0, getLastVisibleColumnIndex(store.columns));
            store._selection = {
                anchorRow: rowIndex,
                anchorCol: isRowUtility ? firstColIndex : colIndex,
                focusRow: rowIndex,
                focusCol: isRowUtility ? lastColIndex : colIndex,
            };
            bus.emit(EVENTS.SELECTION_CHANGE);
        }
    }

    const defaultItems = buildDefaultContextMenuItems(store, bus, rowIndex, colIndex);
    const customConfig = store.context_menu_items;
    const ctx: TableContextMenuContext = {
        row,
        rowIndex,
        colIndex,
        column,
        td,
        value: row && column?.fieldname ? row[column.fieldname] : undefined,
        selectionRange: store.getRange(),
        defaultItems,
        event,
        table: store.tableInstance,
    };

    let customItems: MyContextMenuItem[] = [];
    if (typeof customConfig === "function") {
        customItems = customConfig(ctx) || [];
    } else if (Array.isArray(customConfig)) {
        customItems = customConfig;
    }

    let finalItems: MyContextMenuItem[];
    if (store.context_menu_mode === "replace") {
        finalItems = customItems;
    } else if (customItems.length > 0 && defaultItems.length > 0) {
        finalItems = [...defaultItems, { divider: true }, ...customItems];
    } else {
        finalItems = customItems.length > 0 ? customItems : defaultItems;
    }

    if (typeof store.tableInstance?.getContextMenuItems === "function") {
        const subclassItems = store.tableInstance.getContextMenuItems({
            ...ctx,
            defaultItems: finalItems,
        });
        if (Array.isArray(subclassItems)) {
            finalItems = subclassItems;
        }
    }

    if (!finalItems.length) return;

    if (!store._contextMenu) {
        store._contextMenu = new MyContextMenu();
    }

    store._contextMenu.show_menu(event, {
        title: store.context_menu_title || "",
        items: finalItems,
    });
}
