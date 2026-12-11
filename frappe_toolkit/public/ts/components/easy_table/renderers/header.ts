import { EVENTS } from "../constants";
import { applyCellWidth, applyFieldAttributes, applyCellDecorator, applyStyles, reapplyIndentCells, refreshCellDecorators } from "./body";
import { sortRows, resetSort } from "../state/actions";
import { copyColumnValues } from "../utils/clipboard";
import { TableStore } from "../state/store";
import { EventBus } from "../bus";
import { TableColumn, AdditionalHeaderRow, AdditionalHeaderCell } from "../types";

export function validateAdditionalHeaderRows(storeOrColumns, rows) {
    if (!Array.isArray(rows) || !rows.length) return;

    let columns = [];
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

    const validFieldnames = new Set();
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

    const missingErrors = [];

    rows.forEach((raw) => {
        const def = Array.isArray(raw) ? { cells: raw } : (raw || {});
        const rawCells = Array.isArray(def.cells) ? def.cells : [];

        rawCells.forEach((rawCell) => {
            if (!rawCell || typeof rawCell !== "object") return;

            const labelDesc = rawCell.label ? ` (label: "${rawCell.label}")` : "";

            if (rawCell.fieldname != null && typeof rawCell.fieldname === "string") {
                const fname = rawCell.fieldname.trim();
                if (fname && !validFieldnames.has(fname) && !validFieldnames.has(rawCell.fieldname)) {
                    missingErrors.push(
                        typeof __ === "function"
                            ? __("Fieldname '{0}' in additional_header_rows{1} is not found in report columns.", [rawCell.fieldname, labelDesc])
                            : `Fieldname '${rawCell.fieldname}' in additional_header_rows${labelDesc} is not found in report columns.`
                    );
                }
            }

            if (rawCell.endFieldname != null && typeof rawCell.endFieldname === "string") {
                const endFname = rawCell.endFieldname.trim();
                if (endFname && !validFieldnames.has(endFname) && !validFieldnames.has(rawCell.endFieldname)) {
                    missingErrors.push(
                        typeof __ === "function"
                            ? __("endFieldname '{0}' in additional_header_rows{1} is not found in report columns.", [rawCell.endFieldname, labelDesc])
                            : `endFieldname '${rawCell.endFieldname}' in additional_header_rows${labelDesc} is not found in report columns.`
                    );
                }
            }
        });
    });

    if (missingErrors.length > 0) {
        const errorText = missingErrors.join("\n");
        const htmlMessage = missingErrors.join("<br>");
    }
}

export function normalizeAdditionalHeaderRows(store, rows) {
    if (!Array.isArray(rows) || !rows.length) return [];

    validateAdditionalHeaderRows(store, rows);

    const total = store.columns.length;
    const startIndex = Math.min(
        Math.max(0, Number(store._additionalHeaderStartIndex) || 0),
        total
    );

    const fieldIndex = new Map();
    store.columns.forEach((c, i) => {
        if (c.fieldname) fieldIndex.set(c.fieldname, i);
    });

    return rows
        .map((raw) => {
            const def = Array.isArray(raw) ? { cells: raw } : (raw || {});
            const rawCells = Array.isArray(def.cells) ? def.cells : [];
            const cells = [];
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

            rawCells.forEach((rawCell) => {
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
                        const start = fieldIndex.get(cell.fieldname);
                        const end =
                            endFieldname && fieldIndex.has(endFieldname)
                                ? fieldIndex.get(endFieldname)
                                : start;
                        span = Math.max(1, end - start + 1);
                    } else {
                        span = 1;
                    }
                }

                if (span > total - used) span = total - used;
                if (span < 1) return;

                const rowspan = Math.floor(Number(cell.rowspan));
                const normalizedCell = {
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

export function normalizeFrozenColumns(store) {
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

export function createAdditionalHeaderRow(store, rowDef) {
    const row = document.createElement("div");
    row.className = "easy-table-row easy-table-header-row easy-table-additional-header-row";

    if (rowDef.classname) {
        rowDef.classname
            .split(/\s+/)
            .filter(Boolean)
            .forEach((c) => row.classList.add(c));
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
    const lastCellIdx = cells.length - 1;
    let colIndex = 0;

    cells.forEach((cellDef, i) => {
        const span = cellDef.colspan || 1;
        const startIndex = colIndex;

        const th = document.createElement("div");
        th.className = "easy-table-cell easy-table-th easy-table-th-group";
        th.dataset.colspan = String(span);
        th.dataset.startIndex = String(startIndex);

        if (cellDef._autoLeading) {
            th.classList.add("easy-table-th-group-leading");
        }

        let width = 0;
        for (let k = startIndex; k < startIndex + span && k < store.columns.length; k++) {
            width += store.columns[k].width || 150;
        }

        const isLast = i === lastCellIdx;
        if (isLast) {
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

        if (cellDef.classname) {
            cellDef.classname
                .split(/\s+/)
                .filter(Boolean)
                .forEach((c) => th.classList.add(c));
        }
        if (cellDef.styles && typeof cellDef.styles === "object") {
            applyStyles(th, cellDef.styles);
        }
        if (cellDef.attributes && typeof cellDef.attributes === "object") {
            for (const key in cellDef.attributes) {
                const v = cellDef.attributes[key];
                if (v == null || v === false) continue;
                th.setAttribute(key, v === true ? "" : String(v));
            }
        }

        if (store.isSpanFullyFrozen(startIndex, span)) {
            th.classList.add("easy-table-frozen");
            th.dataset.frozen = "1";
        } else {
            th.dataset.frozen = "0";
        }

        th.textContent = cellDef.label == null ? "" : String(cellDef.label);

        row.appendChild(th);
        colIndex += span;
    });

    return row;
}

export function syncAdditionalHeaderRowspans(store) {
    if (!store._headerRow || !store.table) return;

    for (const overlay of store._headerRowspanOverlays) {
        overlay.remove();
    }
    store._headerRowspanOverlays = [];

    const rows = [...store._additionalHeaderRowEls, store._headerRow];
    for (const row of rows) {
        for (const cell of row.children) {
            if (cell.dataset.rowspanSource === "1" || cell.dataset.rowspanCovered === "1") {
                cell.style.visibility = "";
                delete cell.dataset.rowspanSource;
                delete cell.dataset.rowspanCovered;
            }
            cell.classList.remove("easy-table-rowspan-source");
        }
    }

    const header = store.table.querySelector(".easy-table-header");
    if (!header || !store.additionalHeaderRows.length || rows.length < 2) {
        return;
    }

    const occupied = new Set();

    for (let rowIndex = 0; rowIndex < store.additionalHeaderRows.length; rowIndex++) {
        const rowDef = store.additionalHeaderRows[rowIndex];
        let columnIndex = 0;

        for (const cellDef of rowDef.cells) {
            const colspan = Number(cellDef.colspan) || 1;
            const rowspan = Number(cellDef.rowspan) || 1;
            const startColumn = columnIndex;
            columnIndex += colspan;

            if (rowspan <= 1) continue;

            const sourceRowLabel = `Header row ${rowIndex + 1}`;
            const sourceColumn = store.columns[startColumn];
            const sourceColumnLabel = sourceColumn?.label || sourceColumn?.fieldname || "unknown";
            const sourceCellLabel = String(cellDef.label || "Unnamed cell");

            const getRowLabel = (index) => {
                if (index < store.additionalHeaderRows.length) {
                    return `Additional header row ${index + 1}`;
                }
                if (index === store.additionalHeaderRows.length) {
                    return "Primary column header row";
                }
                return `Header row ${index + 1} (not available)`;
            };
            const getColumnLabel = (index) => {
                const column = store.columns[index];
                return column?.label || column?.fieldname || "unknown";
            };

            const warnMergeFailure = (reason, blockingRowIndex = rowIndex, blockingColumnIndex = startColumn) => {
                const warningKey = `${rowIndex}:${startColumn}:${rowspan}`;
                if (store._headerRowspanWarnings.has(warningKey)) return;
                store._headerRowspanWarnings.add(warningKey);
                const requestedEndRow = rowIndex + rowspan - 1;
                const attemptedRows = `${sourceRowLabel} through ${getRowLabel(requestedEndRow)}`;
                // if (typeof frappe !== "undefined" && frappe.msgprint) {
                //     frappe.msgprint({
                //         title: typeof __ === "function" ? __("Header Merge Not Supported") : "Header Merge Not Supported",
                //         indicator: "red",
                //         message: typeof __ === "function"
                //             ? __(
                //                   'Cannot merge "{0}" starting at {1}, column {2} ({3}), across {4}. {5}',
                //                   [
                //                       sourceCellLabel,
                //                       sourceRowLabel,
                //                       startColumn + 1,
                //                       sourceColumnLabel,
                //                       attemptedRows,
                //                       reason(
                //                           getRowLabel(blockingRowIndex),
                //                           blockingColumnIndex + 1,
                //                           getColumnLabel(blockingColumnIndex)
                //                       ),
                //                   ]
                //               )
                //             : `Cannot merge "${sourceCellLabel}" starting at ${sourceRowLabel}, column ${startColumn + 1} (${sourceColumnLabel}), across ${attemptedRows}.`,
                //     });
                // }
            };

            const endRowIndex = rowIndex + rowspan;
            if (endRowIndex > rows.length || endRowIndex <= rowIndex + 1) {
                warnMergeFailure(() => "The requested span extends beyond the available header rows.");
                continue;
            }

            const additionalRowsOnly = endRowIndex <= store.additionalHeaderRows.length;
            if (!additionalRowsOnly && colspan !== 1) {
                warnMergeFailure(
                    () =>
                        `The source cell spans ${colspan} columns; merges that include the primary column header must use a single column.`
                );
                continue;
            }

            const coveredCells = [];
            let canMerge = true;
            let failureRowIndex = rowIndex;
            let failureReason = null;

            for (let coveredRowIndex = rowIndex; coveredRowIndex < endRowIndex; coveredRowIndex++) {
                const row = rows[coveredRowIndex];
                let rowCells = [];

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
                            failureRowIndex = coveredRowIndex;
                            failureReason = (blockingRow, blockingColumn) =>
                                `The cells at ${blockingRow}, columns ${blockingColumn}-${blockingColumn + colspan - 1} do not align with the source cell.`;
                            break;
                        }
                        rowCells = overlappingCells;
                    } else {
                        const cell = (Array.from(row.children) as HTMLElement[]).find(
                            (candidate) => Number(candidate.dataset.startIndex) === startColumn
                        );
                        if (!cell || Number(cell.dataset.colspan) !== 1) {
                            canMerge = false;
                            failureRowIndex = coveredRowIndex;
                            failureReason = cell
                                ? (blockingRow, blockingColumn, columnLabel) =>
                                      `The cell at ${blockingRow}, column ${blockingColumn} (${columnLabel}) spans multiple columns.`
                                : (blockingRow, blockingColumn, columnLabel) =>
                                      `There is no single-column cell at ${blockingRow}, column ${blockingColumn} (${columnLabel}).`;
                            break;
                        }
                        rowCells = [cell];
                    }
                } else {
                    const cell = row.children[startColumn] || null;
                    if (!cell) {
                        canMerge = false;
                        failureRowIndex = coveredRowIndex;
                        failureReason = (blockingRow, blockingColumn, columnLabel) =>
                            `There is no header cell at ${blockingRow}, column ${blockingColumn} (${columnLabel}).`;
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
                        failureRowIndex = coveredRowIndex;
                        failureReason = (blockingRow, blockingColumn, columnLabel) =>
                            `The cell at ${blockingRow}, column ${conflictingColumn + 1} (${columnLabel}) is already part of another merge.`;
                        break;
                    }
                }
                if (!canMerge) break;

                coveredCells.push(...rowCells);
            }

            if (!canMerge || coveredCells.length < 2) {
                warnMergeFailure(failureReason || (() => "The requested cells cannot be merged."), failureRowIndex);
                continue;
            }

            const source = coveredCells[0];
            source.classList.add("easy-table-rowspan-source");
            const overlay = source.cloneNode(true);
            overlay.classList.remove("easy-table-rowspan-source");
            overlay.classList.add("easy-table-rowspan-overlay");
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
                    occupied.add(`${rows.indexOf(cell.parentElement)}:${column}`);
                }
            }

            source.appendChild(overlay);
            store._headerRowspanOverlays.push(overlay);
        }
    }
}

export function refreshAdditionalHeaderRows(store) {
    if (!store.table) return;
    if (!store._additionalHeaderRowsInput || !store._additionalHeaderRowsInput.length) {
        store._additionalHeaderRowEls = [];
        return;
    }
    if (!store._headerRow) return;

    for (const el of store._additionalHeaderRowEls) el.remove();
    store._additionalHeaderRowEls = [];

    store.additionalHeaderRows = normalizeAdditionalHeaderRows(store, store._additionalHeaderRowsInput);

    const parent = store._headerRow.parentNode;
    for (const rowDef of store.additionalHeaderRows) {
        const rowEl = createAdditionalHeaderRow(store, rowDef);
        parent.insertBefore(rowEl, store._headerRow);
        store._additionalHeaderRowEls.push(rowEl);
    }

    syncAdditionalHeaderRowspans(store);
    updateFrozenOffsets(store);
}

export function updateAdditionalHeaderCellWidths(store) {
    if (!store._additionalHeaderRowEls || !store._additionalHeaderRowEls.length) return;

    for (const rowEl of store._additionalHeaderRowEls) {
        const children = Array.from(rowEl.children) as HTMLElement[];
        const lastIdx = children.length - 1;
        let colIndex = 0;

        for (let i = 0; i < children.length; i++) {
            const cell = children[i];
            const span = Number(cell.dataset.colspan) || 1;

            let width = 0;
            for (let k = colIndex; k < colIndex + span && k < store.columns.length; k++) {
                width += store.columns[k].width || 150;
            }

            if (i === lastIdx) {
                cell.style.flex = `1 0 ${width}px`;
                cell.style.minWidth = `${width}px`;
            } else {
                cell.style.flex = `0 0 ${width}px`;
                cell.style.minWidth = "";
            }
            colIndex += span;
        }
    }

    syncAdditionalHeaderRowspans(store);
}

export function updateAdditionalHeaderFrozenState(store) {
    if (!store._additionalHeaderRowEls || !store._additionalHeaderRowEls.length) return;

    for (const rowEl of store._additionalHeaderRowEls) {
        let colIndex = 0;
        for (const cell of rowEl.children) {
            const span = Number(cell.dataset.colspan) || 1;

            if (store.isSpanFullyFrozen(colIndex, span)) {
                cell.classList.add("easy-table-frozen");
                cell.dataset.frozen = "1";
            } else {
                cell.classList.remove("easy-table-frozen");
                cell.dataset.frozen = "0";
                cell.style.left = "";
            }

            colIndex += span;
        }
    }
}

export function createHeader(store, bus) {
    const thead = document.createElement("div");
    thead.className = "easy-table-header";

    store._additionalHeaderRowEls = [];
    for (const rowDef of store.additionalHeaderRows) {
        const rowEl = createAdditionalHeaderRow(store, rowDef);
        thead.appendChild(rowEl);
        store._additionalHeaderRowEls.push(rowEl);
    }

    const headerRow = document.createElement("div");
    headerRow.className = "easy-table-row easy-table-header-row";
    store._headerRow = headerRow;

    store.columns.forEach((col, index) => {
        const th = document.createElement("div");
        th.className = "easy-table-cell easy-table-th";

        const label = document.createElement("span");
        label.className = "easy-table-th-label";
        const headerLabel = col.label != null && col.label !== "" ? String(col.label) : (col.fieldname || "");
        label.textContent = headerLabel;
        th.appendChild(label);

        if (headerLabel) {
            th.setAttribute("title", headerLabel);
        } else {
            th.removeAttribute("title");
        }

        const isSequenceCol = col.fieldname === "sequence_number";

        const hasColumnMenuActions =
            !store.disableSort || (!isSequenceCol && !store.disableFreeze) || !store.disableRemove;

        if (store.disableColumnAction && col.no_menu !== true && !isSequenceCol && hasColumnMenuActions) {
            const menuBtn = document.createElement("button");
            menuBtn.type = "button";
            menuBtn.className = "easy-table-th-menu-btn";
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

        applyCellWidth(th, col, index, index === store.columns.length - 1);
        applyFieldAttributes(th, col);
        applyCellDecorator(store, th, col.label || col.fieldname || "", null, col, "header");

        if (col.freeze) th.classList.add("easy-table-frozen");
        th.dataset.frozen = col.freeze ? "1" : "0";

        if (col.custom_class) {
            col.custom_class.split(" ").forEach((cls) => {
                if (cls) th.classList.add(cls);
            });
        }

        if (!isSequenceCol && !store.disableColumnMove) {
            th.setAttribute("draggable", "true");
            th.addEventListener("dragstart", (e) => onHeaderDragStart(store, e));
            th.addEventListener("dragover", (e) => onHeaderDragOver(store, e));
            th.addEventListener("dragleave", (e) => onHeaderDragLeave(store, e));
            th.addEventListener("drop", (e) => onHeaderDrop(store, bus, e));
            th.addEventListener("dragend", (e) => onHeaderDragEnd(store, e));
        }

        if (col.no_resize !== true) {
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

export function indexOfHeaderCell(th) {
    const row = th.parentElement;
    if (!row) return -1;
    return Array.prototype.indexOf.call(row.children, th);
}

export function showHeaderMenu(store, bus, event, column, index, anchorEl) {
    closeHeaderMenu(store);
    if (!store.disableColumnAction) return;

    const isSequenceCol = column.fieldname === "sequence_number";
    const showSort = !store.disableSort;
    const showFreeze = !isSequenceCol && !store.disableFreeze;
    const showRemove = !store.disableRemove;

    const menu = document.createElement("div");
    menu.className = "easy-table-header-menu";

    const makeItem = (label, onClick) => {
        const el = document.createElement("div");
        el.className = "easy-table-header-menu-item";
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
        separator.className = "easy-table-header-menu-sep";
        menu.appendChild(separator);
    };

    menu.appendChild(makeItem("Copy column values", () => copyColumnValues(store, index)));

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

        if (showRemove) appendSeparator();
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

    anchorEl.classList.add("easy-table-th-menu-btn-active");
    store._headerMenu = menu;
    store._headerMenuAnchor = anchorEl;

    const outside = (ev) => {
        if (!menu.contains(ev.target) && ev.target !== anchorEl) {
            closeHeaderMenu(store);
        }
    };
    store._headerMenuOutsideHandler = outside;
    setTimeout(() => {
        if (store._headerMenuOutsideHandler === outside) {
            document.addEventListener("pointerdown", outside, true);
        }
    }, 0);

    const onScroll = () => closeHeaderMenu(store);
    const onResize = () => closeHeaderMenu(store);
    store._headerMenuScrollHandler = onScroll;
    store._headerMenuResizeHandler = onResize;
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize, true);
}

export function closeHeaderMenu(store) {
    if (store._headerMenu) {
        store._headerMenu.remove();
        store._headerMenu = null;
    }
    if (store._headerMenuAnchor) {
        store._headerMenuAnchor.classList.remove("easy-table-th-menu-btn-active");
        store._headerMenuAnchor = null;
    }
    if (store._headerMenuOutsideHandler) {
        document.removeEventListener("pointerdown", store._headerMenuOutsideHandler, true);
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

export function toggleColumnFreeze(store, bus, index) {
    closeHeaderMenu(store);
    if (store.disableFreeze) return;

    if (index < 0 || index >= store.columns.length) return;
    const targetCol = store.columns[index];
    if (!targetCol || targetCol.fieldname === "sequence_number") return;

    const isUnfreezing = targetCol.freeze;
    const indicesToToggle = new Set([index]);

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
            if (store.columns[i]?.fieldname !== "sequence_number") {
                indicesToToggle.add(i);
            }
        }
    }

    for (const idx of indicesToToggle) {
        const col = store.columns[idx];
        if (!col || col.fieldname === "sequence_number") continue;

        col.freeze = !isUnfreezing;

        const newState = !!col.freeze;
        const nth = idx + 1;
        const cells = store.table.querySelectorAll(
            `.easy-table-row:not(.easy-table-additional-header-row) > .easy-table-cell:nth-child(${nth})`
        );

        for (const cell of cells) {
            if (newState) {
                cell.classList.add("easy-table-frozen");
            } else {
                cell.classList.remove("easy-table-frozen");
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

export function removeColumn(store, bus, index) {
    closeHeaderMenu(store);
    if (store.disableRemove) return;

    if (store.columns.length <= 1) return;
    if (index < 0 || index >= store.columns.length) return;

    const col = store.columns[index];
    if (col && col.fieldname === "sequence_number") return;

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
        `.easy-table-row:not(.easy-table-additional-header-row) > .easy-table-cell:nth-child(${nth})`
    );
    for (const cell of cellsToRemove) {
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

export function createResizer(store, bus, column, index) {
    const resizer = document.createElement("div");
    resizer.className = "easy-table-resizer";
    resizer.dataset.fieldname = column.fieldname || "";
    resizer.setAttribute("aria-label", `Resize ${column.label || column.fieldname || "column"}`);
    resizer.addEventListener("pointerdown", (e) => startResize(store, bus, e, index, resizer));
    return resizer;
}

export function startResize(store, bus, event, index, resizerEl) {
    event.preventDefault();
    event.stopPropagation();

    const th = resizerEl?.closest(".easy-table-th");

    let liveIndex = -1;
    if (th && th.parentElement === store._headerRow) {
        liveIndex = indexOfHeaderCell(th);
    }
    if ((liveIndex < 0 || liveIndex >= store.columns.length) && resizerEl?.dataset.fieldname) {
        liveIndex = store.columns.findIndex((c) => c.fieldname === resizerEl.dataset.fieldname);
    }

    if (liveIndex < 0 || liveIndex >= store.columns.length) return;

    const headerCells = store.table.querySelectorAll(
        ".easy-table-header-row:not(.easy-table-additional-header-row) .easy-table-th"
    );
    const startWidth =
        headerCells[liveIndex]?.getBoundingClientRect().width || store.columns[liveIndex]?.width || 150;

    store._resizeState = {
        index: liveIndex,
        startX: event.clientX,
        startWidth,
        resizerEl,
    };

    resizerEl?.classList.add("easy-table-resizer-active");
    document.body.classList.add("easy-table-resizing");

    const onMove = (e) => onResizeMove(store, bus, e);
    const onUp = () => endResize(store, bus, onMove, onUp);

    store._resizeListeners = { onMove, onUp };
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp, { once: true });
    document.addEventListener("pointercancel", onUp, { once: true });
}

export function onResizeMove(store, bus, event) {
    if (!store._resizeState) return;
    const { index, startX, startWidth } = store._resizeState;
    const delta = event.clientX - startX;
    const newWidth = Math.max(40, startWidth + delta);
    if (newWidth !== startWidth) store._resizeState.hasResized = true;
    applyColumnWidth(store, bus, index, newWidth);
    updateFrozenOffsets(store);
}

export function endResize(store, bus, onMove, onUp) {
    document.removeEventListener("pointermove", onMove);
    document.removeEventListener("pointercancel", onUp);
    document.body.classList.remove("easy-table-resizing");

    const resized = store._resizeState?.hasResized === true;

    if (store._resizeState?.resizerEl) {
        store._resizeState.resizerEl.classList.remove("easy-table-resizer-active");
    }

    store._resizeState = null;
    store._resizeListeners = null;
    if (resized) {
        bus.emit(EVENTS.COLUMN_RESIZE);
        bus.emit(EVENTS.CONFIG_SAVE);
    }
}

export function applyColumnWidth(store, bus, index, width) {
    const col = store.columns[index];
    if (!col) return;

    col.width = width;

    const isLast = index === store.columns.length - 1;
    const cells = store.table.querySelectorAll(
        `.easy-table-row:not(.easy-table-additional-header-row) > .easy-table-cell:nth-child(${index + 1})`
    );

    cells.forEach((cell) => {
        if (isLast) {
            cell.style.flex = `1 0 ${width}px`;
            cell.style.minWidth = `${width}px`;
        } else {
            cell.style.flex = `0 0 ${width}px`;
            cell.style.minWidth = "";
        }
    });

    updateAdditionalHeaderCellWidths(store);
    updateLastColumnFill(store);
}

export function reapplyAllWidths(store) {
    if (!store.table) return;

    const rows = store.table.querySelectorAll(".easy-table-row:not(.easy-table-additional-header-row)");
    for (const row of rows) {
        for (let i = 0; i < store.columns.length; i++) {
            const cell = row.children[i];
            if (!cell) continue;
            applyCellWidth(cell, store.columns[i], i, i === store.columns.length - 1);
        }
    }

    updateAdditionalHeaderCellWidths(store);
    updateLastColumnFill(store);
}

export function updateFrozenOffsets(store) {
    if (!store.table) return;

    const headerCells = store.table.querySelectorAll(
        ".easy-table-header-row:not(.easy-table-additional-header-row) .easy-table-th"
    );
    const colLefts = [];
    let left = 0;
    for (let i = 0; i < store.columns.length; i++) {
        colLefts[i] = left;
        left += headerCells[i]?.getBoundingClientRect().width || 0;
    }

    store.columns.forEach((column, index) => {
        if (!column.freeze) return;

        const cells = store.table.querySelectorAll(
            `.easy-table-row:not(.easy-table-additional-header-row) > .easy-table-cell:nth-child(${index + 1})`
        );

        cells.forEach((cell) => {
            cell.style.left = `${colLefts[index]}px`;
        });
    });

    if (store._additionalHeaderRowEls && store._additionalHeaderRowEls.length) {
        for (const rowEl of store._additionalHeaderRowEls) {
            for (const cell of rowEl.children) {
                if (!cell.classList.contains("easy-table-frozen")) continue;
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
        (store.table.querySelector(".easy-table-header-row:not(.easy-table-additional-header-row)") as HTMLElement | null);
    if (!headerRow) return;

    const sortFieldname = store.sortState?.fieldname || store.sortState?.column?.fieldname;
    const labels = headerRow.querySelectorAll(".easy-table-th-label");
    for (let i = 0; i < labels.length; i++) {
        const el = labels[i] as HTMLElement;
        const th = el.parentElement as HTMLElement | null;
        const col = store.columns[i];
        const colFieldname = th?.dataset?.fieldname || col?.fieldname;
        const isMatch = Boolean(store.sortState && sortFieldname && colFieldname === sortFieldname);

        el.classList.remove("easy-table-sort-asc", "easy-table-sort-desc");
        if (th) {
            th.classList.remove("easy-table-sort-asc", "easy-table-sort-desc");
            const existing = th.querySelectorAll(".easy-table-sort-icon");
            existing.forEach((icon) => icon.remove());
        }

        if (!isMatch) continue;

        const isDesc = store.sortState!.direction === "desc";
        el.classList.add(isDesc ? "easy-table-sort-desc" : "easy-table-sort-asc");
        if (th) th.classList.add(isDesc ? "easy-table-sort-desc" : "easy-table-sort-asc");

        const icon = document.createElement("i");
        icon.className = "fa " + (isDesc ? "fa-long-arrow-down" : "fa-long-arrow-up") + " easy-table-sort-icon";
        icon.setAttribute("aria-hidden", "true");

        if (th) th.insertBefore(icon, el.nextSibling);
    }
}

export function updateLastColumnFill(store) {
    if (!store.table || !store.columns.length) return;

    const lastIndex = store.columns.length - 1;
    const lastColumn = store.columns[lastIndex];
    const headerCells = store._headerRow?.children;
    if (!lastColumn || !headerCells || headerCells.length <= lastIndex) {
        return;
    }

    let precedingWidth = 0;
    for (let i = 0; i < lastIndex; i++) {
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
        ".easy-table-header-row:not(.easy-table-additional-header-row), .easy-table-filter-row"
    );
    headerRows.forEach((row) => {
        const cell = row.children[lastIndex];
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

    const filterRow = store.table.querySelector(".easy-table-filter-row");
    if (filterRow && filterRow.style.width !== rowWidth) {
        filterRow.style.width = rowWidth;
    }

    if (store._additionalHeaderRowEls && store._additionalHeaderRowEls.length) {
        store._additionalHeaderRowEls.forEach((rowEl) => {
            if (rowEl.style.width !== rowWidth) {
                rowEl.style.width = rowWidth;
            }

            const lastCell = rowEl.children[rowEl.children.length - 1];
            if (!lastCell) return;

            const startIndex = Number(lastCell.dataset.startIndex) || 0;
            const span = Number(lastCell.dataset.colspan) || 1;

            if (startIndex + span >= store.columns.length) {
                let lastGroupWidth = 0;
                for (let k = startIndex; k < lastIndex && k < store.columns.length; k++) {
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
        .querySelectorAll(".easy-table-body > .easy-table-row, .easy-table-total > .easy-table-row")
        .forEach((row) => {
            if (row.style.width !== rowWidth) row.style.width = rowWidth;

            const cell = row.children[lastIndex];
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

export function syncContentWidth(store) {
    if (!store.table) return;

    const contentWidth = Math.max(store.table.clientWidth, store._headerRow?.scrollWidth || 0);
    store.table.style.setProperty("--easy-table-content-width", `${contentWidth}px`);
}

export function syncHorizontalScroll(store) {
    if (!store.tbody || !store.table) return;

    const clientWidth = store.tbody.clientWidth;
    if (!clientWidth) return;

    const viewportWidth = `${clientWidth}px`;
    const scrollLeft = store.tbody.scrollLeft;
    const header = store.table.querySelector(".easy-table-header");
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

export function onHeaderDragStart(store, event) {
    if (store.disableColumnMove) {
        event.preventDefault();
        return;
    }

    const th = event.currentTarget;
    const index = indexOfHeaderCell(th);
    if (index < 0) return;

    const col = store.columns[index];
    if (!col || col.fieldname === "sequence_number") {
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
            th.classList.add("easy-table-th-dragging");
        }
    }, 0);
}

export function onHeaderDragOver(store, event) {
    if (store.disableColumnMove) return;

    event.preventDefault();
    if (event.dataTransfer) {
        event.dataTransfer.dropEffect = "move";
    }

    if (store._dragSourceIndex == null) return;

    const th = event.currentTarget;
    const index = indexOfHeaderCell(th);
    if (index < 0) return;
    if (index === store._dragSourceIndex) return;

    const rect = th.getBoundingClientRect();
    const isLeftHalf = event.clientX - rect.left < rect.width / 2;

    if (index === 0 && isLeftHalf) {
        clearDropIndicators(store);
        store._currentDropTarget = null;
        return;
    }

    if (store._currentDropTarget) {
        const sameTarget = store._currentDropTarget.th === th;
        const sameSide = store._currentDropTarget.isLeftHalf === isLeftHalf;
        if (sameTarget && sameSide) return;
    }

    clearDropIndicators(store);
    th.classList.add(isLeftHalf ? "easy-table-th-drop-left" : "easy-table-th-drop-right");
    store._currentDropTarget = { th, isLeftHalf, index };
}

export function onHeaderDragLeave(store, event) {
    const th = event.currentTarget;
    if (store._currentDropTarget && store._currentDropTarget.th === th) {
        const related = event.relatedTarget;
        if (related && th.contains(related)) return;
        clearDropIndicators(store);
        store._currentDropTarget = null;
    }
}

export function onHeaderDrop(store, bus, event) {
    if (store.disableColumnMove) return;

    event.preventDefault();

    const target = event.currentTarget;
    const targetIndex = indexOfHeaderCell(target);
    if (targetIndex < 0) return;

    const fromIndex = store._dragSourceIndex;
    clearDropIndicators(store);
    store._currentDropTarget = null;

    if (fromIndex == null) return;

    const rect = target.getBoundingClientRect();
    const isLeftHalf = event.clientX - rect.left < rect.width / 2;

    let toIndex = isLeftHalf ? targetIndex : targetIndex + 1;

    if (toIndex <= 0) toIndex = 1;
    if (fromIndex < toIndex) toIndex -= 1;
    if (fromIndex === toIndex) return;

    reorderColumn(store, bus, fromIndex, toIndex);
}

export function onHeaderDragEnd(store, event) {
    const th = event.currentTarget || store._dragSourceEl;
    if (th) th.classList.remove("easy-table-th-dragging");

    clearDropIndicators(store);
    store._currentDropTarget = null;
    store._dragSourceIndex = null;
    store._dragSourceEl = null;
}

export function clearDropIndicators(store) {
    if (!store.table) return;
    const els = store.table.querySelectorAll(".easy-table-th-drop-left, .easy-table-th-drop-right");
    for (const el of els) {
        el.classList.remove("easy-table-th-drop-left", "easy-table-th-drop-right");
    }
}

export function reorderColumn(store, bus, fromIndex, toIndex) {
    if (store.disableColumnMove) return;

    if (fromIndex === toIndex) return;
    if (fromIndex < 0 || fromIndex >= store.columns.length) return;
    if (toIndex < 0 || toIndex >= store.columns.length) return;

    const srcCol = store.columns[fromIndex];
    if (srcCol && srcCol.fieldname === "sequence_number") return;
    if (toIndex <= 0) toIndex = 1;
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

    const rows = store.table.querySelectorAll(".easy-table-row:not(.easy-table-additional-header-row)");
    for (const row of rows) {
        for (let i = 0; i < store.columns.length; i++) {
            const cell = row.children[i];
            if (!cell) continue;
            if (store.columns[i].freeze) {
                cell.classList.add("easy-table-frozen");
                cell.dataset.frozen = "1";
            } else {
                cell.classList.remove("easy-table-frozen");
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

export function moveColumnDom(store, fromIndex, toIndex) {
    if (!store.table) return;

    const rows = store.table.querySelectorAll(".easy-table-row:not(.easy-table-additional-header-row)");
    const refOffset = toIndex > fromIndex ? 1 : 0;

    for (const row of rows) {
        const cells = row.children;
        const sourceCell = cells[fromIndex];
        if (!sourceCell) continue;

        const refCell = cells[toIndex + refOffset] || null;
        if (refCell === sourceCell) continue;

        row.insertBefore(sourceCell, refCell);
    }
}

