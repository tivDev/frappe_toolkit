import { EVENTS } from "../constants";
import { applyCellWidth, applyFieldAttributes, applyCellDecorator, applyStyles, reapplyIndentCells, refreshCellDecorators } from "./body";
import { openSelectOptionColorsPopover } from "./select-colors";
import { sortRows, resetSort, selectAllRows, clearColumnValues } from "../state/actions";
import { copyColumnValues } from "../utils/clipboard";
import {
    getFirstVisibleColumnIndex,
    getLastVisibleColumnIndex,
    isColumnHidden,
} from "../utils/format";
import { TableStore } from "../state/store";
import { EventBus } from "../bus";
import { AdditionalHeaderRow, MergeHeaderCellsOptions } from "../types";

export function validateAdditionalHeaderRows(storeOrColumns: any, rows: any): void {
    if (!Array.isArray(rows) || !rows.length) return;

    let columns: any[] = [];
    if (Array.isArray(storeOrColumns)) {
        columns = storeOrColumns;
    } else if (storeOrColumns && typeof storeOrColumns === "object") {
        const store = storeOrColumns;
        if (Array.isArray(store.columns)) {
            columns = columns.concat(store.columns);
        }
        if (Array.isArray(store.report_columns)) {
            columns = columns.concat(store.report_columns);
        }
    }

    if (!columns.length) return;

    const validFieldnames = new Set<string>();
    columns.forEach((col) => {
        if (!col) return;
        if (typeof col === "string" && col) {
            validFieldnames.add(col);
            if (col.includes(":")) {
                const parts = col.split(":");
                validFieldnames.add(parts[0]);
            }
        } else if (typeof col === "object") {
            if (col.fieldname) validFieldnames.add(col.fieldname);
            if (col.id) validFieldnames.add(col.id);
            if (col.name) validFieldnames.add(col.name);
        }
    });

    validFieldnames.add("sequence_number");
    validFieldnames.add("__row_select");

    const missingErrors: string[] = [];

    rows.forEach((raw: any) => {
        const def = Array.isArray(raw) ? { cells: raw } : (raw || {});
        const rawCells = Array.isArray(def.cells) ? def.cells : [];

        rawCells.forEach((rawCell: any) => {
            if (!rawCell || typeof rawCell !== "object") return;
            const labelDesc = rawCell.label ? ` (label: "${rawCell.label}")` : "";

            if (rawCell.fieldname != null && typeof rawCell.fieldname === "string") {
                const fname = rawCell.fieldname.trim();
                if (fname && !validFieldnames.has(fname) && !validFieldnames.has(rawCell.fieldname)) {
                    missingErrors.push(
                        `Fieldname '${rawCell.fieldname}' in additional_header_rows${labelDesc} is not found in table columns.`
                    );
                }
            }

            if (rawCell.endFieldname != null && typeof rawCell.endFieldname === "string") {
                const endFname = rawCell.endFieldname.trim();
                if (endFname && !validFieldnames.has(endFname) && !validFieldnames.has(rawCell.endFieldname)) {
                    missingErrors.push(
                        `endFieldname '${rawCell.endFieldname}' in additional_header_rows${labelDesc} is not found in table columns.`
                    );
                }
            }
        });
    });

    if (missingErrors.length > 0) {
        console.warn("[MyChildTable] additional_header_rows validation:\n" + missingErrors.join("\n"));
    }
}

export function normalizeAdditionalHeaderRows(store: TableStore, rows: any): any[] {
    if (!Array.isArray(rows) || !rows.length) return [];

    validateAdditionalHeaderRows(store, rows);

    const total = store.columns.length;
    const resolvedStart =
        store._additionalHeaderStartIndex != null
            ? Number(store._additionalHeaderStartIndex)
            : getFixedLeadingCount(store);
    const startIndex = Math.min(Math.max(0, resolvedStart || 0), total);

    const fieldIndex = new Map<string, number>();
    store.columns.forEach((c, i) => {
        if (c.fieldname) fieldIndex.set(c.fieldname, i);
    });

    return rows
        .map((raw) => {
            const def = Array.isArray(raw) ? { cells: raw } : (raw || {});
            const rawCells = Array.isArray(def.cells) ? def.cells : [];
            const cells: any[] = [];
            let used = 0;

            for (let i = 0; i < startIndex; i++) {
                cells.push({
                    label: "",
                    colspan: 1,
                    align: "center",
                    _autoLeading: true,
                });
                used += 1;
            }

            rawCells.forEach((rawCell: any) => {
                const cell =
                    typeof rawCell === "string" ? { label: rawCell } : { ...rawCell };

                const referencedIndex = cell.fieldname
                    ? fieldIndex.get(cell.fieldname)
                    : undefined;
                if (
                    referencedIndex != null &&
                    referencedIndex < used &&
                    referencedIndex < startIndex
                ) {
                    const leadingCell = cells[referencedIndex];
                    if (leadingCell?._autoLeading) {
                        const rowspan = Math.floor(Number(cell.rowspan));
                        Object.assign(leadingCell, cell, {
                            colspan: 1,
                            _autoLeading: true,
                        });
                        if (Number.isFinite(rowspan) && rowspan > 1) {
                            leadingCell.rowspan = rowspan;
                        } else {
                            delete leadingCell.rowspan;
                        }
                    }
                    return;
                }

                if (used >= total) return;

                if (referencedIndex != null && referencedIndex > used) {
                    while (used < referencedIndex && used < total) {
                        cells.push({
                            label: "",
                            colspan: 1,
                            _filler: true,
                        });
                        used += 1;
                    }
                }

                if (used >= total) return;

                const endFieldname = cell.endFieldname || cell.fieldname;
                let span = Number(cell.colspan);

                if (!Number.isFinite(span) || span < 1) {
                    if (cell.fieldname && fieldIndex.has(cell.fieldname)) {
                        const start = fieldIndex.get(cell.fieldname)!;
                        const end =
                            endFieldname && fieldIndex.has(endFieldname)
                                ? fieldIndex.get(endFieldname)!
                                : start;
                        span = Math.max(1, end - start + 1);
                    } else {
                        span = 1;
                    }
                }

                if (span > total - used) span = total - used;
                if (span < 1) return;

                const rowspan = Math.floor(Number(cell.rowspan));
                const normalizedCell: any = {
                    ...cell,
                    endFieldname,
                    colspan: span,
                };

                if (Number.isFinite(rowspan) && rowspan > 1) {
                    normalizedCell.rowspan = rowspan;
                } else {
                    delete normalizedCell.rowspan;
                }

                used += span;
                cells.push(normalizedCell);
            });

            while (used < total) {
                cells.push({
                    label: "",
                    colspan: 1,
                    _filler: true,
                });
                used += 1;
            }

            return {
                classname: def.classname,
                styles: def.styles,
                attributes: def.attributes,
                cells,
            };
        })
        .filter((r) => r.cells.length);
}

export function normalizeFrozenColumns(store: TableStore): void {
    let changed = true;

    while (changed) {
        changed = false;

        for (const rowDef of store.additionalHeaderRows) {
            let startIndex = 0;
            for (const cellDef of rowDef.cells) {
                const span = cellDef.colspan || 1;
                const endIndex = Math.min(store.columns.length, startIndex + span);
                let groupFrozen = false;

                for (let i = startIndex; i < endIndex; i++) {
                    if (store.columns[i]?.freeze) {
                        groupFrozen = true;
                        break;
                    }
                }

                if (groupFrozen) {
                    for (let i = startIndex; i < endIndex; i++) {
                        const column = store.columns[i];
                        if (column && !column.freeze) {
                            column.freeze = true;
                            changed = true;
                        }
                    }
                }

                startIndex = endIndex;
            }
        }

        let shouldFreeze = false;
        for (let i = store.columns.length - 1; i >= 0; i--) {
            if (store.columns[i].freeze) {
                shouldFreeze = true;
            } else if (shouldFreeze) {
                store.columns[i].freeze = true;
                changed = true;
            }
        }
    }
}

function getAdditionalCellVisibleMetrics(
    store: TableStore,
    startIndex: number,
    span: number
): { width: number; visibleCount: number } {
    let width = 0;
    let visibleCount = 0;
    for (let k = startIndex; k < startIndex + span && k < store.columns.length; k++) {
        if (isColumnHidden(store.columns[k])) continue;
        width += store.columns[k].width || 150;
        visibleCount++;
    }
    return { width, visibleCount };
}

export function createAdditionalHeaderRow(store: TableStore, rowDef: any): HTMLElement {
    const row = document.createElement("div");
    row.className = "my-child-table-row my-child-table-header-row my-child-table-additional-header-row";

    if (rowDef.classname) {
        rowDef.classname
            .split(/\s+/)
            .filter(Boolean)
            .forEach((c: string) => row.classList.add(c));
    }
    if (rowDef.styles && typeof rowDef.styles === "object") {
        applyStyles(row, rowDef.styles);
    }
    if (rowDef.attributes && typeof rowDef.attributes === "object") {
        for (const key in rowDef.attributes) {
            const v = rowDef.attributes[key];
            if (v == null || v === false) continue;
            row.setAttribute(key, v === true ? "" : String(v));
        }
    }

    const cells = rowDef.cells;
    const cellMetrics: { width: number; visibleCount: number }[] = [];
    let scanColIndex = 0;
    let lastVisibleCellIdx = -1;
    cells.forEach((cellDef: any, i: number) => {
        const span = cellDef.colspan || 1;
        const metrics = getAdditionalCellVisibleMetrics(store, scanColIndex, span);
        cellMetrics.push(metrics);
        if (metrics.visibleCount > 0) {
            lastVisibleCellIdx = i;
        }
        scanColIndex += span;
    });

    let colIndex = 0;

    cells.forEach((cellDef: any, i: number) => {
        const span = cellDef.colspan || 1;
        const startIndex = colIndex;

        const th = document.createElement("div");
        th.className = "my-child-table-cell my-child-table-th my-child-table-th-group";
        th.dataset.colspan = String(span);
        th.dataset.startIndex = String(startIndex);

        if (cellDef._autoLeading) {
            th.classList.add("my-child-table-th-group-leading");
        }

        const { width, visibleCount } = cellMetrics[i];
        if (visibleCount === 0) {
            th.classList.add("my-child-table-cell-hidden");
            th.dataset.allHidden = "1";
            th.style.flex = "0 0 0px";
            th.style.minWidth = "";
        } else if (i === lastVisibleCellIdx) {
            th.classList.add("my-child-table-cell-last-visible");
            th.style.flex = `1 0 ${width}px`;
            th.style.minWidth = `${width}px`;
        } else {
            th.style.flex = `0 0 ${width}px`;
            th.style.minWidth = "";
        }

        const align = cellDef.align || "center";
        th.style.justifyContent =
            align === "left" ? "flex-start" : align === "right" ? "flex-end" : "center";
        th.style.textAlign = align;

        const extraClass = cellDef.classname || cellDef.class || cellDef.className;
        if (typeof extraClass === "string" && extraClass.trim()) {
            extraClass
                .split(/\s+/)
                .filter(Boolean)
                .forEach((c: string) => th.classList.add(c));
        }
        const cellStyles = cellDef.styles || cellDef.style;
        if (cellStyles && typeof cellStyles === "object") {
            applyStyles(th, cellStyles);
        }
        if (cellDef.attributes && typeof cellDef.attributes === "object") {
            for (const key in cellDef.attributes) {
                const v = cellDef.attributes[key];
                if (v == null || v === false) continue;
                th.setAttribute(key, v === true ? "" : String(v));
            }
        }

        if (store.isSpanFullyFrozen(startIndex, span)) {
            th.classList.add("my-child-table-frozen");
            th.dataset.frozen = "1";
        } else {
            th.dataset.frozen = "0";
        }

        const textLabel = cellDef.label ?? cellDef.title;
        th.textContent = textLabel == null ? "" : String(textLabel);

        if (typeof cellDef.header_cell_decorator === "function") {
            try {
                const res = cellDef.header_cell_decorator({
                    cellConfig: cellDef,
                    colIndex: startIndex,
                    rowIndex: 0,
                    table: store.tableInstance,
                    store,
                });
                if (res && typeof res === "object") {
                    const decClass = res.class || res.classname || res.className;
                    if (typeof decClass === "string") {
                        decClass.split(/\s+/).filter(Boolean).forEach((c: string) => th.classList.add(c));
                    }
                    const decStyle = res.styles || (typeof res.style === "object" ? res.style : null);
                    if (decStyle) applyStyles(th, decStyle);
                }
            } catch (err) {
                console.warn("[MyChildTable] header_cell_decorator error:", err);
            }
        }

        row.appendChild(th);
        colIndex += span;
    });

    return row;
}

export function syncAdditionalHeaderRowspans(store: TableStore): void {
    if (!store._headerRow || !store.table) return;

    for (const overlay of store._headerRowspanOverlays) {
        overlay.remove();
    }
    store._headerRowspanOverlays = [];

    const rows = [...store._additionalHeaderRowEls, store._headerRow];
    for (const row of rows) {
        for (const child of Array.from(row.children)) {
            const cell = child as HTMLElement;
            if (cell.dataset.rowspanSource === "1" || cell.dataset.rowspanCovered === "1") {
                cell.style.visibility = "";
                delete cell.dataset.rowspanSource;
                delete cell.dataset.rowspanCovered;
            }
            cell.classList.remove("my-child-table-rowspan-source");
        }
    }

    const header = store.table.querySelector(".my-child-table-header");
    if (!header || !store.additionalHeaderRows.length || rows.length < 2) {
        return;
    }

    const occupied = new Set<string>();

    for (let rowIndex = 0; rowIndex < store.additionalHeaderRows.length; rowIndex++) {
        const rowDef = store.additionalHeaderRows[rowIndex];
        let columnIndex = 0;

        for (const cellDef of rowDef.cells) {
            const colspan = Number(cellDef.colspan) || 1;
            const rowspan = Number(cellDef.rowspan) || 1;
            const startColumn = columnIndex;
            columnIndex += colspan;

            if (rowspan <= 1) continue;

            const endRowIndex = rowIndex + rowspan;
            if (endRowIndex > rows.length || endRowIndex <= rowIndex + 1) continue;

            const additionalRowsOnly = endRowIndex <= store.additionalHeaderRows.length;
            if (!additionalRowsOnly && colspan !== 1) continue;

            const coveredCells: HTMLElement[] = [];
            let canMerge = true;

            for (let coveredRowIndex = rowIndex; coveredRowIndex < endRowIndex; coveredRowIndex++) {
                const row = rows[coveredRowIndex];
                let rowCells: HTMLElement[] = [];

                if (coveredRowIndex < store._additionalHeaderRowEls.length) {
                    if (additionalRowsOnly) {
                        const endColumn = startColumn + colspan;
                        const overlappingCells = (Array.from(row.children) as HTMLElement[]).filter((candidate) => {
                            const candidateStart = Number(candidate.dataset.startIndex);
                            const candidateEnd = candidateStart + Number(candidate.dataset.colspan);
                            return candidateStart < endColumn && candidateEnd > startColumn;
                        });
                        let nextColumn = startColumn;
                        const hasExactCoverage =
                            overlappingCells.every((candidate) => {
                                const candidateStart = Number(candidate.dataset.startIndex);
                                const candidateEnd = candidateStart + Number(candidate.dataset.colspan);
                                if (candidateStart !== nextColumn || candidateEnd > endColumn) {
                                    return false;
                                }
                                nextColumn = candidateEnd;
                                return true;
                            }) && nextColumn === endColumn;

                        if (!hasExactCoverage || !overlappingCells.length) {
                            canMerge = false;
                            break;
                        }
                        rowCells = overlappingCells;
                    } else {
                        const cell = (Array.from(row.children) as HTMLElement[]).find(
                            (candidate) => Number(candidate.dataset.startIndex) === startColumn
                        );
                        if (!cell || Number(cell.dataset.colspan) !== 1) {
                            canMerge = false;
                            break;
                        }
                        rowCells = [cell];
                    }
                } else {
                    const cell = row.children[startColumn] as HTMLElement | null;
                    if (!cell) {
                        canMerge = false;
                        break;
                    }
                    rowCells = [cell];
                }

                for (const cell of rowCells) {
                    const cellStart = Number(cell.dataset.startIndex ?? startColumn);
                    const cellSpan = Number(cell.dataset.colspan) || 1;
                    const occupiedColumns = additionalRowsOnly
                        ? Array.from({ length: cellSpan }, (_, index) => cellStart + index)
                        : [startColumn];
                    const conflictingColumn = occupiedColumns.find((column) =>
                        occupied.has(`${coveredRowIndex}:${column}`)
                    );
                    if (conflictingColumn != null) {
                        canMerge = false;
                        break;
                    }
                }
                if (!canMerge) break;

                coveredCells.push(...rowCells);
            }

            if (!canMerge || coveredCells.length < 2) continue;
            if (coveredCells[0].classList.contains("my-child-table-cell-hidden")) continue;

            const source = coveredCells[0];
            source.classList.add("my-child-table-rowspan-source");
            const overlay = source.cloneNode(true) as HTMLElement;
            overlay.classList.remove("my-child-table-rowspan-source");
            overlay.classList.add("my-child-table-rowspan-overlay");
            overlay.setAttribute("aria-hidden", "true");
            overlay.style.position = "absolute";
            overlay.style.left = "0";
            overlay.style.top = "0";
            overlay.style.width = `${source.getBoundingClientRect().width}px`;
            overlay.style.height = `${
                rows[endRowIndex - 1].getBoundingClientRect().bottom - rows[rowIndex].getBoundingClientRect().top
            }px`;
            overlay.style.flex = "none";
            overlay.style.minWidth = "0";
            overlay.style.zIndex = "1";

            for (let i = 0; i < coveredCells.length; i++) {
                const cell = coveredCells[i];
                if (i > 0) cell.style.visibility = "hidden";
                cell.dataset[i === 0 ? "rowspanSource" : "rowspanCovered"] = "1";
                const cellStart = Number(cell.dataset.startIndex ?? startColumn);
                const cellSpan = Number(cell.dataset.colspan) || 1;
                for (let column = cellStart; column < cellStart + cellSpan; column++) {
                    occupied.add(`${rows.indexOf(cell.parentElement!)}:${column}`);
                }
            }

            source.appendChild(overlay);
            store._headerRowspanOverlays.push(overlay);
        }
    }
}

export function refreshAdditionalHeaderRows(store: TableStore): void {
    if (!store.table || !store._headerRow) return;

    store._headerRowspanWarnings.clear();
    for (const el of store._additionalHeaderRowEls) el.remove();
    store._additionalHeaderRowEls = [];

    if (!store._additionalHeaderRowsInput || !store._additionalHeaderRowsInput.length) {
        store.additionalHeaderRows = [];
        syncAdditionalHeaderRowspans(store);
        updateFrozenOffsets(store);
        updateLastColumnFill(store);
        syncContentWidth(store);
        syncHorizontalScroll(store);
        return;
    }

    store.additionalHeaderRows = normalizeAdditionalHeaderRows(store, store._additionalHeaderRowsInput);
    normalizeFrozenColumns(store);

    const parent = store._headerRow.parentNode!;
    for (const rowDef of store.additionalHeaderRows) {
        const rowEl = createAdditionalHeaderRow(store, rowDef);
        parent.insertBefore(rowEl, store._headerRow);
        store._additionalHeaderRowEls.push(rowEl);
    }

    updateAdditionalHeaderCellWidths(store);
    updateAdditionalHeaderFrozenState(store);
    updateLastColumnFill(store);
    updateFrozenOffsets(store);
    syncContentWidth(store);
    syncHorizontalScroll(store);
}

/**
 * Replace additional header row definitions and immediately re-normalize/re-render headers.
 */
export function setAdditionalHeaderRowsConfig(
    store: TableStore,
    rows: AdditionalHeaderRow[],
    startIndex?: number | null
): void {
    store._additionalHeaderRowsInput = Array.isArray(rows) ? [...rows] : [];
    if (startIndex !== undefined) {
        store._additionalHeaderStartIndex =
            startIndex === null
                ? null
                : Math.max(0, Math.floor(Number(startIndex) || 0));
    }
    store._headerRowspanWarnings.clear();
    store.additionalHeaderRows = normalizeAdditionalHeaderRows(store, store._additionalHeaderRowsInput);
    normalizeFrozenColumns(store);

    if (store.table && store._headerRow) {
        refreshAdditionalHeaderRows(store);
    }
}

/**
 * Append or insert an additional header row on a live table instance.
 */
export function addAdditionalHeaderRowConfig(
    store: TableStore,
    row: AdditionalHeaderRow,
    index?: number
): void {
    if (!row) return;
    const nextRows = Array.isArray(store._additionalHeaderRowsInput)
        ? [...store._additionalHeaderRowsInput]
        : [];
    if (typeof index === "number" && index >= 0 && index <= nextRows.length) {
        nextRows.splice(index, 0, row);
    } else {
        nextRows.push(row);
    }
    setAdditionalHeaderRowsConfig(store, nextRows);
}

/**
 * Remove an additional header row by index on a live table instance.
 */
export function removeAdditionalHeaderRowConfig(store: TableStore, index: number): boolean {
    if (!Array.isArray(store._additionalHeaderRowsInput)) return false;
    if (index < 0 || index >= store._additionalHeaderRowsInput.length) return false;
    const nextRows = [...store._additionalHeaderRowsInput];
    nextRows.splice(index, 1);
    setAdditionalHeaderRowsConfig(store, nextRows);
    return true;
}

/**
 * Merge header cells horizontally (`fieldname`..`endFieldname` / `colspan`) and/or vertically (`rowspan`)
 * inside an additional header row (creating the tier if needed).
 */
export function mergeAdditionalHeaderCells(
    store: TableStore,
    options: MergeHeaderCellsOptions
): void {
    if (!options) return;
    const targetRowIndex = Math.max(0, Math.floor(Number(options.rowIndex ?? 0)));
    const nextRows: AdditionalHeaderRow[] = Array.isArray(store._additionalHeaderRowsInput)
        ? store._additionalHeaderRowsInput.map((raw) =>
              Array.isArray(raw) ? { cells: [...raw] } : { ...raw, cells: [...(raw.cells || [])] }
          )
        : [];

    while (nextRows.length <= targetRowIndex) {
        nextRows.push({ cells: [] });
    }

    const rowEntry = nextRows[targetRowIndex];
    const rowObj = Array.isArray(rowEntry) ? { cells: [...rowEntry] } : rowEntry;
    nextRows[targetRowIndex] = rowObj;

    const newCell: Record<string, any> = {
        label: options.label ?? options.title ?? "",
    };
    if (options.title !== undefined) newCell.title = options.title;
    if (options.fieldname !== undefined) newCell.fieldname = options.fieldname;
    if (options.endFieldname !== undefined) newCell.endFieldname = options.endFieldname;
    if (options.colspan !== undefined) newCell.colspan = options.colspan;
    if (options.rowspan !== undefined) newCell.rowspan = options.rowspan;
    if (options.align !== undefined) newCell.align = options.align;
    if (options.classname !== undefined) newCell.classname = options.classname;
    if (options.styles !== undefined) newCell.styles = options.styles;
    if (options.style !== undefined) newCell.style = options.style;
    if (options.attributes !== undefined) newCell.attributes = options.attributes;
    if (options.header_cell_decorator !== undefined) {
        newCell.header_cell_decorator = options.header_cell_decorator;
    }

    const fieldIndex = new Map<string, number>();
    store.columns.forEach((c, idx) => {
        if (c.fieldname) fieldIndex.set(c.fieldname, idx);
    });

    if (newCell.fieldname) {
        rowObj.cells = rowObj.cells.filter((c) => c?.fieldname !== newCell.fieldname);
    }
    rowObj.cells.push(newCell);

    rowObj.cells.sort((a, b) => {
        const idxA = a?.fieldname && fieldIndex.has(a.fieldname) ? fieldIndex.get(a.fieldname)! : Infinity;
        const idxB = b?.fieldname && fieldIndex.has(b.fieldname) ? fieldIndex.get(b.fieldname)! : Infinity;
        return idxA - idxB;
    });

    setAdditionalHeaderRowsConfig(store, nextRows);
}

export function updateAdditionalHeaderCellWidths(store: TableStore): void {
    if (!store._additionalHeaderRowEls || !store._additionalHeaderRowEls.length) return;

    for (const rowEl of store._additionalHeaderRowEls) {
        const children = Array.from(rowEl.children) as HTMLElement[];
        const childMetrics: { width: number; visibleCount: number }[] = [];
        let scanColIndex = 0;
        let lastVisibleIdx = -1;

        for (let i = 0; i < children.length; i++) {
            const cell = children[i];
            const span = Number(cell.dataset.colspan) || 1;
            const metrics = getAdditionalCellVisibleMetrics(store, scanColIndex, span);
            childMetrics.push(metrics);
            if (metrics.visibleCount > 0) {
                lastVisibleIdx = i;
            }
            scanColIndex += span;
        }

        for (let i = 0; i < children.length; i++) {
            const cell = children[i];
            const { width, visibleCount } = childMetrics[i];

            if (visibleCount === 0) {
                cell.classList.add("my-child-table-cell-hidden");
                cell.classList.remove("my-child-table-cell-last-visible");
                cell.dataset.allHidden = "1";
                cell.style.flex = "0 0 0px";
                cell.style.minWidth = "";
                cell.style.width = "";
            } else {
                cell.classList.remove("my-child-table-cell-hidden");
                cell.classList.toggle("my-child-table-cell-last-visible", i === lastVisibleIdx);
                delete cell.dataset.allHidden;
                cell.style.width = "";
                if (i === lastVisibleIdx) {
                    cell.style.flex = `1 0 ${width}px`;
                    cell.style.minWidth = `${width}px`;
                } else {
                    cell.style.flex = `0 0 ${width}px`;
                    cell.style.minWidth = "";
                }
            }
        }
    }

    syncAdditionalHeaderRowspans(store);
}

export function updateAdditionalHeaderFrozenState(store: TableStore): void {
    if (!store._additionalHeaderRowEls || !store._additionalHeaderRowEls.length) return;

    for (const rowEl of store._additionalHeaderRowEls) {
        let colIndex = 0;
        for (const child of Array.from(rowEl.children)) {
            const cell = child as HTMLElement;
            const span = Number(cell.dataset.colspan) || 1;

            if (store.isSpanFullyFrozen(colIndex, span)) {
                cell.classList.add("my-child-table-frozen");
                cell.dataset.frozen = "1";
            } else {
                cell.classList.remove("my-child-table-frozen");
                cell.dataset.frozen = "0";
                cell.style.left = "";
            }

            colIndex += span;
        }
    }
}

export function createHeader(store: TableStore, bus: EventBus): HTMLElement {
    const thead = document.createElement("div");
    thead.className = "my-child-table-header";

    store._additionalHeaderRowEls = [];
    for (const rowDef of store.additionalHeaderRows) {
        const rowEl = createAdditionalHeaderRow(store, rowDef);
        thead.appendChild(rowEl);
        store._additionalHeaderRowEls.push(rowEl);
    }

    const headerRow = document.createElement("div");
    headerRow.className = "my-child-table-row my-child-table-header-row";
    store._headerRow = headerRow;
    store._selectAllCheckbox = null;
    const lastVisibleIndex = getLastVisibleColumnIndex(store.columns);

    store.columns.forEach((col, index) => {
        const th = document.createElement("div");
        th.className = "my-child-table-cell my-child-table-th";

        const isSelectCol = col.fieldname === "__row_select";
        const isSequenceCol = col.fieldname === "sequence_number";

        if (isSelectCol) {
            const selectAll = document.createElement("input");
            selectAll.type = "checkbox";
            selectAll.className = "my-child-table-select-all";
            selectAll.title = "Select all rows";
            selectAll.setAttribute("aria-label", "Select all rows");
            selectAll.addEventListener("change", (e) => {
                e.stopPropagation();
                selectAllRows(store, bus, selectAll.checked);
            });
            th.style.justifyContent = "center";
            th.appendChild(selectAll);
            store._selectAllCheckbox = selectAll;
        } else {
            const label = document.createElement("span");
            label.className = "my-child-table-th-label";
            const headerLabel = col.label != null && col.label !== "" ? String(col.label) : (col.fieldname || "");
            label.textContent = headerLabel;
            th.appendChild(label);

            if (headerLabel) {
                th.setAttribute("title", headerLabel);
            } else {
                th.removeAttribute("title");
            }
        }

        const hasColumnMenuActions =
            !store.disableSort ||
            (!isSequenceCol && !isSelectCol && !store.disableFreeze) ||
            !store.disableRemove ||
            col.fieldtype === "Select";

        if (store.disableColumnAction && col.no_menu !== true && !isSequenceCol && !isSelectCol && hasColumnMenuActions) {
            const menuBtn = document.createElement("button");
            menuBtn.type = "button";
            menuBtn.className = "my-child-table-th-menu-btn";
            menuBtn.innerHTML = `<i class="fa fa-chevron-down" aria-hidden="true"></i>`;
            menuBtn.setAttribute("aria-label", `Column options for ${col.label || col.fieldname}`);
            menuBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                e.preventDefault();
                const idx = indexOfHeaderCell(th);
                showHeaderMenu(store, bus, e, col, idx, menuBtn);
            });
            th.appendChild(menuBtn);
        }

        applyCellWidth(th, col, index, index === lastVisibleIndex);
        applyFieldAttributes(th, col);
        applyCellDecorator(store, th, col.label || col.fieldname || "", null, col, "header");

        if (col.freeze) th.classList.add("my-child-table-frozen");
        th.dataset.frozen = col.freeze ? "1" : "0";

        if (col.custom_class) {
            col.custom_class.split(" ").forEach((cls) => {
                if (cls) th.classList.add(cls);
            });
        }

        if (!isSequenceCol && !isSelectCol && !store.disableColumnMove) {
            th.setAttribute("draggable", "true");
            th.addEventListener("dragstart", (e) => onHeaderDragStart(store, e));
            th.addEventListener("dragover", (e) => onHeaderDragOver(store, e));
            th.addEventListener("dragleave", (e) => onHeaderDragLeave(store, e));
            th.addEventListener("drop", (e) => onHeaderDrop(store, bus, e));
            th.addEventListener("dragend", (e) => onHeaderDragEnd(store, e));
        }

        if (col.no_resize !== true && !isSelectCol) {
            const resizer = createResizer(store, bus, col, index);
            resizer.setAttribute("draggable", "false");
            th.appendChild(resizer);
        }

        headerRow.appendChild(th);
    });

    thead.appendChild(headerRow);

    thead.addEventListener(
        "wheel",
        (e) => {
            if (e.deltaX && store.tbody) {
                store.tbody.scrollLeft += e.deltaX;
            }
        },
        { passive: true }
    );

    return thead;
}

export function indexOfHeaderCell(th: HTMLElement): number {
    const row = th.parentElement;
    if (!row) return -1;
    return Array.prototype.indexOf.call(row.children, th);
}

export function showHeaderMenu(
    store: TableStore,
    bus: EventBus,
    _event: MouseEvent,
    column: any,
    index: number,
    anchorEl: HTMLElement
): void {
    closeHeaderMenu(store);
    if (!store.disableColumnAction) return;

    const isSequenceCol = column.fieldname === "sequence_number" || column.fieldname === "__row_select";
    const showSort = !store.disableSort;
    const showFreeze = !isSequenceCol && !store.disableFreeze;
    const showRemove = !store.disableRemove;

    const menu = document.createElement("div");
    menu.className = "my-child-table-header-menu";

    const makeItem = (label: string, onClick: () => void) => {
        const el = document.createElement("div");
        el.className = "my-child-table-header-menu-item";
        el.textContent = label;
        el.setAttribute("role", "menuitem");
        el.addEventListener("click", (e) => {
            e.stopPropagation();
            if (!store.disableColumnAction) return;
            closeHeaderMenu(store);
            onClick();
        });
        return el;
    };

    const appendSeparator = () => {
        const separator = document.createElement("div");
        separator.className = "my-child-table-header-menu-sep";
        menu.appendChild(separator);
    };

    menu.appendChild(makeItem("Copy column values", () => copyColumnValues(store, index)));
    if (!isSequenceCol) {
        menu.appendChild(makeItem("Clear column values", () => clearColumnValues(store, bus, index)));
    }
    if (!isSequenceCol && column.fieldtype === "Select") {
        menu.appendChild(
            makeItem("Option colors", () => openSelectOptionColorsPopover(store, bus, column, anchorEl))
        );
    }

    if (showSort) {
        appendSeparator();
        menu.appendChild(makeItem("Sort Ascending", () => sortRows(store, bus, column.fieldname, "asc")));
        menu.appendChild(makeItem("Sort Descending", () => sortRows(store, bus, column.fieldname, "desc")));
        menu.appendChild(makeItem("Reset sorting", () => resetSort(store, bus)));

        if (showFreeze || showRemove) appendSeparator();
    } else if (showFreeze || showRemove) {
        appendSeparator();
    }

    if (showFreeze) {
        const freezeLabel = column.freeze ? "Unfreeze column" : "Freeze column";
        menu.appendChild(makeItem(freezeLabel, () => toggleColumnFreeze(store, bus, index)));
    }

    if (!isSequenceCol) {
        menu.appendChild(
            makeItem("Hide column", () => {
                const visibleCount = store.columns.filter((c) => !isColumnHidden(c)).length;
                if (visibleCount <= 1) return;
                if (applyColumnHiddenStates(store, bus, new Map([[index, true]]))) {
                    bus.emit(EVENTS.CONFIG_SAVE);
                }
            })
        );
    }

    if ((showFreeze || !isSequenceCol) && showRemove) {
        appendSeparator();
    }

    if (showRemove) {
        menu.appendChild(makeItem("Remove column", () => removeColumn(store, bus, index)));
    }

    document.body.appendChild(menu);

    const rect = anchorEl.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let top = rect.bottom + 4;
    let left = rect.left;

    if (left + menuRect.width > vw - 8) {
        left = Math.max(8, vw - menuRect.width - 8);
    }
    if (top + menuRect.height > vh - 8) {
        top = Math.max(8, rect.top - menuRect.height - 4);
    }

    menu.style.top = `${top}px`;
    menu.style.left = `${left}px`;

    anchorEl.classList.add("my-child-table-th-menu-btn-active");
    store._headerMenu = menu;
    store._headerMenuAnchor = anchorEl;

    const outside = (ev: MouseEvent) => {
        if (!menu.contains(ev.target as Node) && ev.target !== anchorEl) {
            closeHeaderMenu(store);
        }
    };
    store._headerMenuOutsideHandler = outside;
    setTimeout(() => {
        if (store._headerMenuOutsideHandler === outside) {
            document.addEventListener("pointerdown", outside as any, true);
        }
    }, 0);

    const onScroll = () => closeHeaderMenu(store);
    const onResize = () => closeHeaderMenu(store);
    store._headerMenuScrollHandler = onScroll;
    store._headerMenuResizeHandler = onResize;
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize, true);
}

export function closeHeaderMenu(store: TableStore): void {
    if (store._headerMenu) {
        store._headerMenu.remove();
        store._headerMenu = null;
    }
    if (store._headerMenuAnchor) {
        store._headerMenuAnchor.classList.remove("my-child-table-th-menu-btn-active");
        store._headerMenuAnchor = null;
    }
    if (store._headerMenuOutsideHandler) {
        document.removeEventListener("pointerdown", store._headerMenuOutsideHandler as any, true);
        store._headerMenuOutsideHandler = null;
    }
    if (store._headerMenuScrollHandler) {
        window.removeEventListener("scroll", store._headerMenuScrollHandler, true);
        store._headerMenuScrollHandler = null;
    }
    if (store._headerMenuResizeHandler) {
        window.removeEventListener("resize", store._headerMenuResizeHandler, true);
        store._headerMenuResizeHandler = null;
    }
}

export function toggleColumnFreeze(store: TableStore, bus: EventBus, index: number): void {
    closeHeaderMenu(store);
    if (store.disableFreeze || !store.table) return;

    if (index < 0 || index >= store.columns.length) return;
    const targetCol = store.columns[index];
    if (!targetCol || targetCol.fieldname === "sequence_number" || targetCol.fieldname === "__row_select") return;

    const isUnfreezing = targetCol.freeze;
    const indicesToToggle = new Set<number>([index]);

    let changed = true;
    while (changed) {
        changed = false;
        for (const rowDef of store.additionalHeaderRows) {
            let colIndex = 0;
            for (const cellDef of rowDef.cells) {
                const span = cellDef.colspan || 1;
                const endIndex = colIndex + span - 1;
                const intersects = Array.from(indicesToToggle).some(
                    (columnIndex) => columnIndex >= colIndex && columnIndex <= endIndex
                );

                if (span > 1 && intersects) {
                    for (let i = colIndex; i <= endIndex; i++) {
                        if (!indicesToToggle.has(i)) {
                            indicesToToggle.add(i);
                            changed = true;
                        }
                    }
                }
                colIndex += span;
            }
        }
    }

    const groupEnd = Math.max(...indicesToToggle);
    if (isUnfreezing) {
        for (let i = groupEnd + 1; i < store.columns.length; i++) {
            if (store.columns[i].freeze) indicesToToggle.add(i);
        }
    } else {
        for (let i = 0; i <= groupEnd; i++) {
            if (
                store.columns[i]?.fieldname !== "sequence_number" &&
                store.columns[i]?.fieldname !== "__row_select"
            ) {
                indicesToToggle.add(i);
            }
        }
    }

    for (const idx of indicesToToggle) {
        const col = store.columns[idx];
        if (!col || col.fieldname === "sequence_number" || col.fieldname === "__row_select") continue;

        col.freeze = !isUnfreezing;

        const newState = !!col.freeze;
        const nth = idx + 1;
        const cells = store.table.querySelectorAll(
            `.my-child-table-row:not(.my-child-table-additional-header-row) > .my-child-table-cell:nth-child(${nth})`
        );

        for (const el of Array.from(cells)) {
            const cell = el as HTMLElement;
            if (newState) {
                cell.classList.add("my-child-table-frozen");
            } else {
                cell.classList.remove("my-child-table-frozen");
                cell.style.left = "";
            }
            cell.dataset.frozen = newState ? "1" : "0";
        }
    }

    updateAdditionalHeaderFrozenState(store);
    updateFrozenOffsets(store);
    bus.emit(EVENTS.COLUMN_FREEZE, { index, isUnfreezing });
    bus.emit(EVENTS.CONFIG_SAVE);
}

export function removeColumn(store: TableStore, bus: EventBus, index: number): void {
    closeHeaderMenu(store);
    if (store.disableRemove || !store.table) return;

    if (store.columns.length <= 1) return;
    if (index < 0 || index >= store.columns.length) return;

    const col = store.columns[index];
    if (col && (col.fieldname === "sequence_number" || col.fieldname === "__row_select")) return;

    const currentSortField = store.sortState?.fieldname || store.sortState?.column?.fieldname;
    if (store.sortState && col && currentSortField === col.fieldname) {
        store.sortState = null;
    }

    if (col) {
        delete store.filters[col.fieldname];
        delete store.filterMatchCase[col.fieldname];
    }

    store.columns.splice(index, 1);
    store.rebuildColumnMap();

    const nth = index + 1;
    const cellsToRemove = store.table.querySelectorAll(
        `.my-child-table-row:not(.my-child-table-additional-header-row) > .my-child-table-cell:nth-child(${nth})`
    );
    for (const cell of Array.from(cellsToRemove)) {
        cell.remove();
    }

    if (store._selection) {
        store._selection = null;
        store._selectionCells = [];
    }

    bus.emit(EVENTS.COLUMN_REMOVE, { index, column: col });
    reapplyAllWidths(store);
    updateSortIndicators(store);
    updateFrozenOffsets(store);
    bus.emit(EVENTS.VISIBILITY_UPDATE);
    reapplyIndentCells(store, bus);
    refreshAdditionalHeaderRows(store);
    bus.emit(EVENTS.CONFIG_SAVE);
}

export function createResizer(store: TableStore, bus: EventBus, column: any, index: number): HTMLElement {
    const resizer = document.createElement("div");
    resizer.className = "my-child-table-resizer";
    resizer.dataset.fieldname = column.fieldname || "";
    resizer.setAttribute("aria-label", `Resize ${column.label || column.fieldname || "column"}`);
    resizer.addEventListener("pointerdown", (e) => startResize(store, bus, e, index, resizer));
    return resizer;
}

export function startResize(
    store: TableStore,
    bus: EventBus,
    event: PointerEvent,
    _index: number,
    resizerEl: HTMLElement
): void {
    if (!store.table) return;
    event.preventDefault();
    event.stopPropagation();

    const th = resizerEl?.closest(".my-child-table-th") as HTMLElement | null;

    let liveIndex = -1;
    if (th && th.parentElement === store._headerRow) {
        liveIndex = indexOfHeaderCell(th);
    }
    if ((liveIndex < 0 || liveIndex >= store.columns.length) && resizerEl?.dataset.fieldname) {
        liveIndex = store.columns.findIndex((c) => c.fieldname === resizerEl.dataset.fieldname);
    }

    if (liveIndex < 0 || liveIndex >= store.columns.length) return;

    const headerCells = store.table.querySelectorAll(
        ".my-child-table-header-row:not(.my-child-table-additional-header-row) .my-child-table-th"
    );
    const startWidth =
        headerCells[liveIndex]?.getBoundingClientRect().width || store.columns[liveIndex]?.width || 150;

    store._resizeState = {
        index: liveIndex,
        startX: event.clientX,
        startWidth,
        resizerEl,
    };

    resizerEl?.classList.add("my-child-table-resizer-active");
    document.body.classList.add("my-child-table-resizing");

    const onMove = (e: PointerEvent) => onResizeMove(store, bus, e);
    const onUp = () => endResize(store, bus, onMove, onUp);

    store._resizeListeners = { onMove, onUp };
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp, { once: true });
    document.addEventListener("pointercancel", onUp, { once: true });
}

export function onResizeMove(store: TableStore, bus: EventBus, event: PointerEvent): void {
    if (!store._resizeState || store._resizeState.index == null) return;
    const { index, startX, startWidth } = store._resizeState;
    const delta = event.clientX - startX;
    const newWidth = Math.max(40, startWidth + delta);
    if (newWidth !== startWidth) store._resizeState.hasResized = true;
    applyColumnWidth(store, bus, index, newWidth);
    updateFrozenOffsets(store);
}

export function endResize(
    store: TableStore,
    bus: EventBus,
    onMove?: (e: PointerEvent) => void,
    onUp?: (e: PointerEvent) => void
): void {
    if (onMove) document.removeEventListener("pointermove", onMove);
    if (onUp) document.removeEventListener("pointercancel", onUp);
    document.body.classList.remove("my-child-table-resizing");

    const resized = store._resizeState?.hasResized === true;

    if (store._resizeState?.resizerEl) {
        store._resizeState.resizerEl.classList.remove("my-child-table-resizer-active");
    }

    store._resizeState = null;
    store._resizeListeners = null;
    if (resized) {
        bus.emit(EVENTS.COLUMN_RESIZE);
        bus.emit(EVENTS.CONFIG_SAVE);
    }
}

/**
 * Apply bulk hidden/visible updates to columns, refreshing table widths, frozen offsets, and selection.
 */
export function applyColumnHiddenStates(
    store: TableStore,
    bus: EventBus,
    hiddenUpdates: Map<number, boolean>
): boolean {
    if (!hiddenUpdates || !hiddenUpdates.size) return false;

    let changed = false;
    hiddenUpdates.forEach((nextHidden, index) => {
        const col = store.columns[index];
        if (!col || col.fieldname === "__row_select" || col.fieldname === "sequence_number") return;
        const normalized = Boolean(nextHidden);
        if (isColumnHidden(col) !== normalized) {
            col.hidden = normalized;
            changed = true;
        }
    });

    if (!changed) return false;

    if (store._activeEdit) {
        const editCol = store.columns[store._activeEdit.colIndex];
        if (isColumnHidden(editCol)) {
            store._activeEdit = null;
        }
    }

    if (store._selection) {
        const firstVisible = Math.max(0, getFirstVisibleColumnIndex(store.columns));
        const lastVisible = Math.max(0, getLastVisibleColumnIndex(store.columns));
        if (isColumnHidden(store.columns[store._selection.anchorCol])) {
            store._selection.anchorCol = firstVisible;
        }
        if (isColumnHidden(store.columns[store._selection.focusCol])) {
            store._selection.focusCol = lastVisible;
        }
    }

    if (store.table) {
        reapplyAllWidths(store);
        if (store.indent_report) {
            reapplyIndentCells(store, bus);
        }
        updateAdditionalHeaderFrozenState(store);
        updateFrozenOffsets(store);
        syncContentWidth(store);
        syncHorizontalScroll(store);
    }

    bus.emit(EVENTS.COLUMN_RESIZE);
    bus.emit(EVENTS.SELECTION_CHANGE);
    return true;
}

export function setColumnLabel(store: TableStore, index: number, label: string): boolean {
    const col = store.columns[index];
    if (!col) return false;

    const nextLabel = label != null ? String(label) : "";
    const displayLabel = nextLabel !== "" ? nextLabel : (col.fieldname || "");
    const th = (store._headerRow?.children?.[index] as HTMLElement | undefined) || null;
    if (col.label === nextLabel && th) {
        const existingEl = th.querySelector(".my-child-table-th-label");
        if (existingEl && existingEl.textContent === displayLabel) {
            return false;
        }
    }

    col.label = nextLabel;
    const reportCol = Array.isArray(store.report_columns)
        ? store.report_columns.find((c) => c && c.fieldname === col.fieldname)
        : null;
    if (reportCol) {
        reportCol.label = nextLabel;
    }

    if (th) {
        const labelEl = th.querySelector(".my-child-table-th-label");
        if (labelEl) {
            labelEl.textContent = displayLabel;
        }
        if (displayLabel) {
            th.setAttribute("title", displayLabel);
        } else {
            th.removeAttribute("title");
        }
        const menuBtn = th.querySelector(".my-child-table-th-menu-btn");
        if (menuBtn) {
            menuBtn.setAttribute("aria-label", `Column options for ${displayLabel}`);
        }
        if (typeof col.cell_decorator === "function") {
            applyCellDecorator(store, th, displayLabel, null, col, "header");
        }
        if (store.additionalHeaderRows?.length) {
            syncAdditionalHeaderRowspans(store);
        }
    }

    return true;
}

export function applyColumnWidth(store: TableStore, _bus: EventBus, index: number, width: number): void {
    if (!store.table) return;
    const col = store.columns[index];
    if (!col) return;

    col.width = width;

    const isLast = index === getLastVisibleColumnIndex(store.columns);
    const cells = store.table.querySelectorAll(
        `.my-child-table-row:not(.my-child-table-additional-header-row) > .my-child-table-cell:nth-child(${index + 1})`
    );

    cells.forEach((el) => {
        applyCellWidth(el as HTMLElement, col, index, isLast);
    });

    updateAdditionalHeaderCellWidths(store);
    updateLastColumnFill(store);
}

export function reapplyAllWidths(store: TableStore): void {
    if (!store.table) return;

    const lastVisibleIndex = getLastVisibleColumnIndex(store.columns);
    const rows = store.table.querySelectorAll(".my-child-table-row:not(.my-child-table-additional-header-row)");
    for (const row of Array.from(rows)) {
        for (let i = 0; i < store.columns.length; i++) {
            const cell = row.children[i] as HTMLElement | undefined;
            if (!cell) continue;
            applyCellWidth(cell, store.columns[i], i, i === lastVisibleIndex);
        }
    }

    updateAdditionalHeaderCellWidths(store);
    updateLastColumnFill(store);
}

export function updateFrozenOffsets(store: TableStore): void {
    if (!store.table) return;

    const headerCells = store.table.querySelectorAll(
        ".my-child-table-header-row:not(.my-child-table-additional-header-row) .my-child-table-th"
    );
    const colLefts: number[] = [];
    let left = 0;
    for (let i = 0; i < store.columns.length; i++) {
        colLefts[i] = left;
        if (!isColumnHidden(store.columns[i])) {
            left += headerCells[i]?.getBoundingClientRect().width || 0;
        }
    }

    store.columns.forEach((column, index) => {
        if (!column.freeze || !store.table) return;

        const cells = store.table.querySelectorAll(
            `.my-child-table-row:not(.my-child-table-additional-header-row) > .my-child-table-cell:nth-child(${index + 1})`
        );

        cells.forEach((el) => {
            (el as HTMLElement).style.left = `${colLefts[index]}px`;
        });
    });

    if (store._additionalHeaderRowEls && store._additionalHeaderRowEls.length) {
        for (const rowEl of store._additionalHeaderRowEls) {
            for (const child of Array.from(rowEl.children)) {
                const cell = child as HTMLElement;
                if (!cell.classList.contains("my-child-table-frozen")) continue;
                const startIdx = Number(cell.dataset.startIndex);
                if (Number.isFinite(startIdx) && colLefts[startIdx] != null) {
                    cell.style.left = `${colLefts[startIdx]}px`;
                }
            }
        }

        syncAdditionalHeaderRowspans(store);
    }
}

export function updateSortIndicators(store: TableStore): void {
    if (!store.table) return;

    const headerRow =
        store._headerRow ||
        (store.table.querySelector(".my-child-table-header-row:not(.my-child-table-additional-header-row)") as HTMLElement | null);
    if (!headerRow) return;

    const sortFieldname = store.sortState?.fieldname || store.sortState?.column?.fieldname;
    const ths = Array.from(headerRow.children) as HTMLElement[];
    for (let i = 0; i < ths.length; i++) {
        const th = ths[i];
        const el = th.querySelector(".my-child-table-th-label") as HTMLElement | null;
        const col = store.columns[i];
        const colFieldname = th?.dataset?.fieldname || col?.fieldname;
        const isMatch = Boolean(store.sortState && sortFieldname && colFieldname === sortFieldname);

        if (el) el.classList.remove("my-child-table-sort-asc", "my-child-table-sort-desc");
        th.classList.remove("my-child-table-sort-asc", "my-child-table-sort-desc");
        th.querySelectorAll(".my-child-table-sort-icon").forEach((icon) => icon.remove());

        if (!isMatch || !el) continue;

        const isDesc = store.sortState!.direction === "desc";
        el.classList.add(isDesc ? "my-child-table-sort-desc" : "my-child-table-sort-asc");
        th.classList.add(isDesc ? "my-child-table-sort-desc" : "my-child-table-sort-asc");

        const icon = document.createElement("i");
        icon.className = "fa " + (isDesc ? "fa-long-arrow-down" : "fa-long-arrow-up") + " my-child-table-sort-icon";
        icon.setAttribute("aria-hidden", "true");

        th.insertBefore(icon, el.nextSibling);
    }
}

export function updateLastColumnFill(store: TableStore): void {
    if (!store.table || !store.columns.length) return;

    const lastIndex = getLastVisibleColumnIndex(store.columns);
    const lastColumn = lastIndex >= 0 ? store.columns[lastIndex] : undefined;
    const headerCells = store._headerRow?.children;
    if (!lastColumn || isColumnHidden(lastColumn) || !headerCells || headerCells.length <= lastIndex) {
        return;
    }

    let precedingWidth = 0;
    for (let i = 0; i < lastIndex; i++) {
        if (isColumnHidden(store.columns[i])) continue;
        const cellWidth = headerCells[i]?.getBoundingClientRect().width;
        precedingWidth += cellWidth > 0 ? cellWidth : (Number(store.columns[i]?.width) || 150);
    }

    const availableWidth =
        store.tbody && store.tbody.clientWidth > 0
            ? store.tbody.clientWidth
            : store.table.clientWidth;

    const minWidth = Number(lastColumn.width) || 150;
    const fillWidth = Math.max(minWidth, availableWidth - precedingWidth);
    const minWidthValue = `${minWidth}px`;

    const headerRows = store.table.querySelectorAll(
        ".my-child-table-header-row:not(.my-child-table-additional-header-row), .my-child-table-filter-row"
    );
    headerRows.forEach((row) => {
        const cell = row.children[lastIndex] as HTMLElement | undefined;
        if (!cell) return;

        const flex = `1 0 ${fillWidth}px`;
        if (cell.style.flex !== flex) cell.style.flex = flex;
        if (cell.style.minWidth !== minWidthValue) {
            cell.style.minWidth = minWidthValue;
        }
    });

    const totalRowWidth = Math.max(availableWidth, precedingWidth + fillWidth);
    const rowWidth = `${totalRowWidth}px`;
    const bodyCellFlex = `0 0 ${fillWidth}px`;
    const bodyCellWidth = `${fillWidth}px`;

    if (store._headerRow && store._headerRow.style.width !== rowWidth) {
        store._headerRow.style.width = rowWidth;
    }

    const filterRow = store.table.querySelector(".my-child-table-filter-row") as HTMLElement | null;
    if (filterRow && filterRow.style.width !== rowWidth) {
        filterRow.style.width = rowWidth;
    }

    if (store._additionalHeaderRowEls && store._additionalHeaderRowEls.length) {
        store._additionalHeaderRowEls.forEach((rowEl) => {
            if (rowEl.style.width !== rowWidth) {
                rowEl.style.width = rowWidth;
            }

            const rowChildren = Array.from(rowEl.children) as HTMLElement[];
            let lastCell: HTMLElement | undefined;
            for (let cIdx = rowChildren.length - 1; cIdx >= 0; cIdx--) {
                if (!rowChildren[cIdx].classList.contains("my-child-table-cell-hidden")) {
                    lastCell = rowChildren[cIdx];
                    break;
                }
            }
            if (!lastCell) return;

            const startIndex = Number(lastCell.dataset.startIndex) || 0;
            const span = Number(lastCell.dataset.colspan) || 1;

            if (startIndex <= lastIndex && startIndex + span > lastIndex) {
                let lastGroupWidth = 0;
                for (let k = startIndex; k < lastIndex && k < store.columns.length; k++) {
                    if (isColumnHidden(store.columns[k])) continue;
                    lastGroupWidth +=
                        headerCells[k]?.getBoundingClientRect().width ||
                        store.columns[k].width ||
                        150;
                }
                lastGroupWidth += fillWidth;

                const groupFlex = `1 0 ${lastGroupWidth}px`;
                const groupWidthStr = `${lastGroupWidth}px`;

                if (lastCell.style.flex !== groupFlex) {
                    lastCell.style.flex = groupFlex;
                }
                if (lastCell.style.width !== groupWidthStr) {
                    lastCell.style.width = groupWidthStr;
                }
                if (lastCell.style.minWidth !== groupWidthStr) {
                    lastCell.style.minWidth = groupWidthStr;
                }
            }
        });

        syncAdditionalHeaderRowspans(store);
    }

    store.table
        .querySelectorAll(".my-child-table-body > .my-child-table-row, .my-child-table-total > .my-child-table-row")
        .forEach((el) => {
            const row = el as HTMLElement;
            if (row.style.width !== rowWidth) row.style.width = rowWidth;

            const cell = row.children[lastIndex] as HTMLElement | undefined;
            if (!cell) return;

            if (cell.style.flex !== bodyCellFlex) {
                cell.style.flex = bodyCellFlex;
            }
            if (cell.style.width !== bodyCellWidth) {
                cell.style.width = bodyCellWidth;
            }
            if (cell.style.minWidth !== minWidthValue) {
                cell.style.minWidth = minWidthValue;
            }
        });
}

export function syncContentWidth(store: TableStore): void {
    if (!store.table) return;

    const contentWidth = Math.max(store.table.clientWidth, store._headerRow?.scrollWidth || 0);
    store.table.style.setProperty("--my-child-table-content-width", `${contentWidth}px`);
}

export function syncHorizontalScroll(store: TableStore): void {
    if (!store.tbody || !store.table) return;

    const clientWidth = store.tbody.clientWidth;
    if (!clientWidth) return;

    const viewportWidth = `${clientWidth}px`;
    const scrollLeft = store.tbody.scrollLeft;
    const header = store.table.querySelector(".my-child-table-header") as HTMLElement | null;
    if (header) {
        if (header.style.width !== viewportWidth) {
            header.style.width = viewportWidth;
        }
        if (header.style.minWidth !== viewportWidth) {
            header.style.minWidth = viewportWidth;
        }
        if (header.scrollLeft !== scrollLeft) {
            header.scrollLeft = scrollLeft;
        }
    }
    if (store.totalRowContainer) {
        if (store.totalRowContainer.style.width !== viewportWidth) {
            store.totalRowContainer.style.width = viewportWidth;
        }
        if (store.totalRowContainer.style.minWidth !== viewportWidth) {
            store.totalRowContainer.style.minWidth = viewportWidth;
        }
        if (store.totalRowContainer.scrollLeft !== scrollLeft) {
            store.totalRowContainer.scrollLeft = scrollLeft;
        }
    }
}

function getFixedLeadingCount(store: TableStore): number {
    let count = 0;
    for (const col of store.columns) {
        if (col.fieldname === "__row_select" || col.fieldname === "sequence_number") {
            count++;
        } else {
            break;
        }
    }
    return count;
}

export function onHeaderDragStart(store: TableStore, event: DragEvent): void {
    if (store.disableColumnMove) {
        event.preventDefault();
        return;
    }

    const th = event.currentTarget as HTMLElement;
    const index = indexOfHeaderCell(th);
    if (index < 0) return;

    const col = store.columns[index];
    if (!col || col.fieldname === "sequence_number" || col.fieldname === "__row_select") {
        event.preventDefault();
        return;
    }

    store._dragSourceIndex = index;
    store._dragSourceEl = th;

    if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", col.fieldname || String(index));
    }

    setTimeout(() => {
        if (store._dragSourceEl === th) {
            th.classList.add("my-child-table-th-dragging");
        }
    }, 0);
}

export function onHeaderDragOver(store: TableStore, event: DragEvent): void {
    if (store.disableColumnMove) return;

    event.preventDefault();
    if (event.dataTransfer) {
        event.dataTransfer.dropEffect = "move";
    }

    if (store._dragSourceIndex == null) return;

    const th = event.currentTarget as HTMLElement;
    const index = indexOfHeaderCell(th);
    if (index < 0) return;
    if (index === store._dragSourceIndex) return;

    const rect = th.getBoundingClientRect();
    const isLeftHalf = event.clientX - rect.left < rect.width / 2;
    const minIndex = getFixedLeadingCount(store);

    if (index < minIndex || (index === minIndex && isLeftHalf && minIndex > 0 && store.columns[index].fieldname === "__row_select")) {
        clearDropIndicators(store);
        store._currentDropTarget = null;
        return;
    }

    if (store._currentDropTarget) {
        const sameTarget = (store._currentDropTarget as any).th === th;
        const sameSide = (store._currentDropTarget as any).isLeftHalf === isLeftHalf;
        if (sameTarget && sameSide) return;
    }

    clearDropIndicators(store);
    th.classList.add(isLeftHalf ? "my-child-table-th-drop-left" : "my-child-table-th-drop-right");
    store._currentDropTarget = { th, isLeftHalf, index } as any;
}

export function onHeaderDragLeave(store: TableStore, event: DragEvent): void {
    const th = event.currentTarget as HTMLElement;
    if (store._currentDropTarget && (store._currentDropTarget as any).th === th) {
        const related = event.relatedTarget as Node | null;
        if (related && th.contains(related)) return;
        clearDropIndicators(store);
        store._currentDropTarget = null;
    }
}

export function onHeaderDrop(store: TableStore, bus: EventBus, event: DragEvent): void {
    if (store.disableColumnMove) return;

    event.preventDefault();

    const target = event.currentTarget as HTMLElement;
    const targetIndex = indexOfHeaderCell(target);
    if (targetIndex < 0) return;

    const fromIndex = store._dragSourceIndex;
    clearDropIndicators(store);
    store._currentDropTarget = null;

    if (fromIndex == null) return;

    const rect = target.getBoundingClientRect();
    const isLeftHalf = event.clientX - rect.left < rect.width / 2;

    let toIndex = isLeftHalf ? targetIndex : targetIndex + 1;
    const minIndex = getFixedLeadingCount(store);

    if (toIndex < minIndex) toIndex = minIndex;
    if (fromIndex < toIndex) toIndex -= 1;
    if (fromIndex === toIndex) return;

    reorderColumn(store, bus, fromIndex, toIndex);
}

export function onHeaderDragEnd(store: TableStore, event: DragEvent): void {
    const th = (event.currentTarget as HTMLElement) || store._dragSourceEl;
    if (th) th.classList.remove("my-child-table-th-dragging");

    clearDropIndicators(store);
    store._currentDropTarget = null;
    store._dragSourceIndex = null;
    store._dragSourceEl = null;
}

export function clearDropIndicators(store: TableStore): void {
    if (!store.table) return;
    const els = store.table.querySelectorAll(".my-child-table-th-drop-left, .my-child-table-th-drop-right");
    for (const el of Array.from(els)) {
        el.classList.remove("my-child-table-th-drop-left", "my-child-table-th-drop-right");
    }
}

export function reorderColumn(store: TableStore, bus: EventBus, fromIndex: number, toIndex: number): void {
    if (store.disableColumnMove || !store.table) return;

    if (fromIndex === toIndex) return;
    if (fromIndex < 0 || fromIndex >= store.columns.length) return;
    if (toIndex < 0 || toIndex >= store.columns.length) return;

    const srcCol = store.columns[fromIndex];
    if (srcCol && (srcCol.fieldname === "sequence_number" || srcCol.fieldname === "__row_select")) return;
    const minIndex = getFixedLeadingCount(store);
    if (toIndex < minIndex) toIndex = minIndex;
    if (fromIndex === toIndex) return;

    const [moved] = store.columns.splice(fromIndex, 1);
    store.columns.splice(toIndex, 0, moved);
    store.rebuildColumnMap();

    let shouldFreeze = false;
    for (let i = store.columns.length - 1; i >= 0; i--) {
        if (store.columns[i].freeze) {
            shouldFreeze = true;
        } else if (shouldFreeze) {
            store.columns[i].freeze = true;
        }
    }

    moveColumnDom(store, fromIndex, toIndex);

    const rows = store.table.querySelectorAll(".my-child-table-row:not(.my-child-table-additional-header-row)");
    for (const row of Array.from(rows)) {
        for (let i = 0; i < store.columns.length; i++) {
            const cell = row.children[i] as HTMLElement | undefined;
            if (!cell) continue;
            if (store.columns[i].freeze) {
                cell.classList.add("my-child-table-frozen");
                cell.dataset.frozen = "1";
            } else {
                cell.classList.remove("my-child-table-frozen");
                cell.dataset.frozen = "0";
                cell.style.left = "";
            }
        }
    }

    updateAdditionalHeaderFrozenState(store);
    reapplyAllWidths(store);

    if (store._selection || store._selectionCells.length) {
        store._selection = null;
        store._selectionCells = [];
    }

    updateFrozenOffsets(store);
    updateSortIndicators(store);
    bus.emit(EVENTS.HIGHLIGHT_UPDATE);
    reapplyIndentCells(store, bus);
    refreshAdditionalHeaderRows(store);
    refreshCellDecorators(store);
    bus.emit(EVENTS.COLUMN_REORDER, { fromIndex, toIndex });
    bus.emit(EVENTS.CONFIG_SAVE);
}

export function moveColumnDom(store: TableStore, fromIndex: number, toIndex: number): void {
    if (!store.table) return;

    const rows = store.table.querySelectorAll(".my-child-table-row:not(.my-child-table-additional-header-row)");
    const refOffset = toIndex > fromIndex ? 1 : 0;

    for (const row of Array.from(rows)) {
        const cells = row.children;
        const sourceCell = cells[fromIndex];
        if (!sourceCell) continue;

        const refCell = cells[toIndex + refOffset] || null;
        if (refCell === sourceCell) continue;

        row.insertBefore(sourceCell, refCell);
    }
}
