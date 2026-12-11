import {
    containsTotal,
    isChecked,
    extractBarcodeText,
    isColumnHidden,
    getFirstVisibleColumnIndex,
    getLastVisibleColumnIndex,
} from "./format";
import { getSubtreeEndIndex } from "./hierarchy";
import { TableColumn } from "../types";

export interface CopyJsonOptions {
    onlyVisible?: boolean;
    onlySelected?: boolean;
    pretty?: boolean;
}

export async function writeTextToClipboard(
    text: string,
    successMessage: string | null = null,
    successArgs: any[] = [],
    showAlertFn: ((msg: string, ind: string, time: number, args?: any[]) => void) | null = null
): Promise<boolean> {
    let copied = false;

    if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
            await navigator.clipboard.writeText(text);
            copied = true;
        } catch {
            copied = legacyCopy(text);
        }
    } else {
        copied = legacyCopy(text);
    }

    if (successMessage && typeof showAlertFn === "function") {
        showAlertFn(
            copied ? successMessage : "Unable to copy to clipboard",
            copied ? "green" : "red",
            5,
            copied ? successArgs : []
        );
    }
    return copied;
}

export function readTextFromClipboard(
    showAlertFn: ((msg: string, ind: string, time: number, args?: any[]) => void) | null = null
): Promise<string | null> {
    if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.readText === "function") {
        return navigator.clipboard.readText().catch(() => {
            if (typeof showAlertFn === "function") {
                showAlertFn("Unable to read clipboard. Press Ctrl+V / Cmd+V directly on the table to paste.", "orange", 5);
            }
            return null;
        });
    }
    if (typeof showAlertFn === "function") {
        showAlertFn("Clipboard API unavailable. Press Ctrl+V / Cmd+V directly on the table to paste.", "orange", 5);
    }
    return Promise.resolve(null);
}

/**
 * Parses tab-separated clipboard text (Excel / Google Sheets / internal copy)
 * into a 2D matrix of strings, preserving quoted multiline cells.
 */
export function parseClipboardGrid(text: string): string[][] {
    if (!text) return [];

    let normalized = String(text).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    if (normalized.endsWith("\n")) {
        normalized = normalized.slice(0, -1);
    }
    if (normalized === "") return [];

    const rows: string[][] = [];
    let currentRow: string[] = [];
    let currentCell = "";
    let inQuotes = false;

    for (let i = 0; i < normalized.length; i++) {
        const ch = normalized[i];

        if (inQuotes) {
            if (ch === '"') {
                if (normalized[i + 1] === '"') {
                    currentCell += '"';
                    i++;
                } else {
                    inQuotes = false;
                }
            } else {
                currentCell += ch;
            }
            continue;
        }

        if (ch === '"' && currentCell === "") {
            inQuotes = true;
            continue;
        }

        if (ch === "\t") {
            currentRow.push(currentCell);
            currentCell = "";
            continue;
        }

        if (ch === "\n") {
            currentRow.push(currentCell);
            rows.push(currentRow);
            currentRow = [];
            currentCell = "";
            continue;
        }

        currentCell += ch;
    }

    currentRow.push(currentCell);
    rows.push(currentRow);
    return rows;
}

export function legacyCopy(text: string): boolean {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-1000px";
    ta.style.left = "-1000px";
    document.body.appendChild(ta);

    let copied = false;
    try {
        ta.select();
        copied = document.execCommand("copy");
    } catch {
        copied = false;
    } finally {
        ta.remove();
    }
    return copied;
}

export function cellTextForCopy(td: HTMLElement | null, col?: TableColumn): string {
    if (!col || !td) return "";
    if (col.fieldname === "__row_select") return "";

    if (col.fieldtype === "Check") {
        return isChecked(td.dataset.value) ? "TRUE" : "FALSE";
    }

    if (col.fieldtype === "Barcode") {
        return extractBarcodeText(td.dataset.value ?? "").replace(/[\t\r\n]+/g, " ").trim();
    }

    let value = td.dataset.value;
    if (value == null) value = td.textContent || "";

    return String(value).replace(/[\t\r\n]+/g, " ").trim();
}

export function buildSelectionText(store: any): string {
    const range = store.getRange();
    if (!range) return "";

    const lines: string[] = [];

    for (let r = range.r1; r <= range.r2; r++) {
        const tr = store.rowElAt(r);
        if (!tr) continue;
        if (tr.style.display === "none") continue;

        const cells: string[] = [];
        for (let c = range.c1; c <= range.c2; c++) {
            const col = store.columns[c];
            if (col?.fieldname === "__row_select" || isColumnHidden(col)) continue;
            const td = tr.children[c] as HTMLElement;
            cells.push(td ? cellTextForCopy(td, col) : "");
        }
        lines.push(cells.join("\t"));
    }

    return lines.join("\n");
}

export function formatRowCellForCopy(
    row: Record<string, any>,
    col: TableColumn,
    rowIndex: number,
    td?: HTMLElement | null
): string {
    if (!col) return "";
    if (col.fieldname === "__row_select") return "";

    if (td) {
        return cellTextForCopy(td, col);
    }

    let value = row[col.fieldname];
    if (col.fieldname === "sequence_number" && value == null) {
        value = row.__sequence != null ? row.__sequence : rowIndex + 1;
    }

    if (col.fieldtype === "Check") {
        return isChecked(value) ? "TRUE" : "FALSE";
    }

    if (col.fieldtype === "Barcode") {
        return extractBarcodeText(String(value ?? "")).replace(/[\t\r\n]+/g, " ").trim();
    }

    if (value == null) return "";

    return String(value).replace(/[\t\r\n]+/g, " ").trim();
}

export function buildRowsText(store: any, onlyVisible: boolean = false): string {
    const rows = store.originalData;
    if (!rows.length || !store.columns.length) return "";

    const lines: string[] = [];

    for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        if (!row) continue;
        if (row === store.lastRow && containsTotal(row)) continue;

        const tr = row.__tr as HTMLElement | undefined;
        const isVisible = Boolean(tr && tr.style.display !== "none");
        if (onlyVisible && !isVisible) continue;

        const cells: string[] = [];
        for (let c = 0; c < store.columns.length; c++) {
            const col = store.columns[c];
            if (col?.fieldname === "__row_select" || isColumnHidden(col)) continue;
            const td = tr ? (tr.children[c] as HTMLElement | undefined) : null;
            cells.push(formatRowCellForCopy(row, col, i, td));
        }
        lines.push(cells.join("\t"));
    }

    return lines.join("\n");
}

export function handleTableCopy(store: any, event: ClipboardEvent): void {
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

    if (!store._selection) return;

    const text = buildSelectionText(store);
    if (!text) return;

    if (event.clipboardData) {
        event.preventDefault();
        event.clipboardData.setData("text/plain", text);
    }

    showCopyMarchingAnts(store);
}

export function copyAllRows(store: any): void {
    const text = buildRowsText(store, false);
    if (!text) return;

    const rowCount = text.split("\n").length;
    writeTextToClipboard(
        text,
        "Copied {0} rows to clipboard",
        [rowCount],
        (msg, ind, time, args) => store.tableInstance?.showAlert(msg, ind, time, args)
    );

    const corners = collectGridCorners(store, false);
    flashMarchingAnts(store, corners);
}

export function copyVisibleRows(store: any): void {
    const text = buildRowsText(store, true);
    if (!text) return;

    const rowCount = text.split("\n").length;
    writeTextToClipboard(
        text,
        "Copied {0} visible rows to clipboard",
        [rowCount],
        (msg, ind, time, args) => store.tableInstance?.showAlert(msg, ind, time, args)
    );

    const corners = collectGridCorners(store, true);
    flashMarchingAnts(store, corners);
}

export function copyRowSubtree(store: any, rowIndex: number, colIndex?: number): void {
    const rows = store.originalData;
    if (!rows.length || rowIndex < 0 || rowIndex >= rows.length) return;

    const parentRow = rows[rowIndex];
    if (!parentRow) return;

    const subtreeEnd = getSubtreeEndIndex(rows, rowIndex, store.lastRow);
    const targetRows = rows.slice(rowIndex, subtreeEnd);
    if (!targetRows.length) return;

    // Determine the column range to copy:
    // If user has a selected cell or cell range, restrict to those columns
    const range = store.getRange ? store.getRange() : store._selection;
    let startCol = 0;
    let endCol = store.columns.length - 1;

    if (range && typeof range.c1 === "number" && typeof range.c2 === "number") {
        startCol = Math.max(0, Math.min(range.c1, range.c2));
        endCol = Math.min(store.columns.length - 1, Math.max(range.c1, range.c2));
    } else if (typeof colIndex === "number" && colIndex >= 0) {
        startCol = colIndex;
        endCol = colIndex;
    }

    const lines: string[] = [];
    for (let i = 0; i < targetRows.length; i++) {
        const row = targetRows[i];
        if (!row || (row === store.lastRow && containsTotal(row))) continue;
        const actualRowIndex = rowIndex + i;
        const tr = row.__tr as HTMLElement | undefined;

        const cells: string[] = [];
        for (let c = startCol; c <= endCol; c++) {
            const col = store.columns[c];
            if (col?.fieldname === "__row_select" || isColumnHidden(col)) continue;
            const td = tr ? (tr.children[c] as HTMLElement | undefined) : null;
            cells.push(formatRowCellForCopy(row, col, actualRowIndex, td));
        }
        lines.push(cells.join("\t"));
    }

    const text = lines.join("\n");
    if (!text) return;

    const rowCount = lines.length;
    const colCount = endCol - startCol + 1;
    const msg =
        colCount === 1
            ? "Copied {0} cells from subtree to clipboard"
            : "Copied {0} rows ({1} columns) to clipboard";

    writeTextToClipboard(
        text,
        msg,
        colCount === 1 ? [rowCount] : [rowCount, colCount],
        (msg, ind, time, args) => store.tableInstance?.showAlert(msg, ind, time, args)
    );

    const cellsToFlash: HTMLElement[] = [];
    for (let i = 0; i < targetRows.length; i++) {
        const tr = targetRows[i].__tr as HTMLElement | undefined;
        if (tr && tr.style.display !== "none") {
            for (let c = startCol; c <= endCol; c++) {
                const col = store.columns[c];
                if (col?.fieldname === "__row_select" || isColumnHidden(col)) continue;
                const td = tr.children[c] as HTMLElement | undefined;
                if (td) cellsToFlash.push(td);
            }
        }
    }
    if (cellsToFlash.length > 0) {
        flashMarchingAnts(store, cellsToFlash);
    }
}

/**
 * Collects clean row objects (excluding internal `__` keys and synthetic Total row) for JSON export.
 */
export function buildRowsJsonData(
    store: any,
    options: CopyJsonOptions = {}
): Record<string, any>[] {
    const rows = Array.isArray(store?.originalData) ? store.originalData : [];
    const result: Record<string, any>[] = [];

    for (const row of rows) {
        if (!row) continue;
        if (row === store.lastRow && containsTotal(row)) continue;
        if (options.onlySelected && !store._selectedRows?.has(row)) continue;
        if (options.onlyVisible && (!row.__tr || row.__tr.style.display === "none")) continue;

        const clean: Record<string, any> = {};
        for (const key of Object.keys(row)) {
            if (!key.startsWith("__")) {
                clean[key] = row[key];
            }
        }
        result.push(clean);
    }

    return result;
}

/**
 * Serializes table rows to a JSON string.
 */
export function buildRowsJson(store: any, options: CopyJsonOptions = {}): string {
    const data = buildRowsJsonData(store, options);
    return JSON.stringify(data, null, options.pretty === false ? 0 : 2);
}

/**
 * Copies table data as JSON to the clipboard and shows user feedback.
 */
export async function copyRowsAsJson(
    store: any,
    options: CopyJsonOptions = {}
): Promise<boolean> {
    const data = buildRowsJsonData(store, options);
    if (data.length === 0) {
        store.tableInstance?.showAlert("No data to copy", "orange", 3);
        return false;
    }

    const json = JSON.stringify(data, null, options.pretty === false ? 0 : 2);
    const copied = await writeTextToClipboard(
        json,
        "Copied {0} rows as JSON to clipboard",
        [data.length],
        (msg, ind, time, args) => store.tableInstance?.showAlert(msg, ind, time, args)
    );

    if (copied) {
        const corners = collectGridCorners(store, Boolean(options.onlyVisible));
        flashMarchingAnts(store, corners);
    }

    return copied;
}

export function copyColumnValues(store: any, index: number): void {
    const column = store.columns[index];
    if (!column) return;

    const values: string[] = [];
    const rows = store.originalData;
    for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        if (!row || (row === store.lastRow && containsTotal(row))) continue;
        const cell = row.__tr?.children[index] as HTMLElement | undefined;
        values.push(formatRowCellForCopy(row, column, i, cell));
    }
    if (values.length === 0) return;

    writeTextToClipboard(
        values.join("\n"),
        "Copied {0} values from column to clipboard",
        [values.length],
        (msg, ind, time, args) => store.tableInstance?.showAlert(msg, ind, time, args)
    );

    const corners = collectColumnCorners(store, index);
    flashMarchingAnts(store, corners);
}

export function copySelection(store: any): void {
    const text = buildSelectionText(store);
    if (!text) return;

    showCopyMarchingAnts(store);
    writeTextToClipboard(text);
}

export function showCopyMarchingAnts(store: any, duration: number = 1000): void {
    if (!store.table || !store._selectionCells.length) return;
    flashMarchingAnts(store, store._selectionCells, duration);
}

export function collectGridCorners(store: any, onlyVisible: boolean = false): HTMLElement[] {
    const rows = store.originalData;
    if (!rows.length || !store.columns.length) return [];

    let firstRowEl: HTMLElement | null = null;
    let lastRowEl: HTMLElement | null = null;

    for (const row of rows) {
        const tr = row.__tr;
        if (!tr) continue;
        if (onlyVisible && tr.style.display === "none") continue;
        if (!firstRowEl) firstRowEl = tr;
        lastRowEl = tr;
    }

    if (!firstRowEl || !lastRowEl) return [];

    const firstColIdx = getFirstVisibleColumnIndex(store.columns);
    const lastColIdx = getLastVisibleColumnIndex(store.columns);
    const firstCell = firstColIdx >= 0 ? (firstRowEl.children[firstColIdx] as HTMLElement) : null;
    const lastCell = lastColIdx >= 0 ? (lastRowEl.children[lastColIdx] as HTMLElement) : null;
    return [firstCell, lastCell].filter(Boolean) as HTMLElement[];
}

export function collectColumnCorners(store: any, index: number): HTMLElement[] {
    const headerCell = store._headerRow?.children[index] as HTMLElement;
    const rows = store.originalData;
    if (!rows.length) {
        return headerCell ? [headerCell] : [];
    }

    let firstVisibleCell: HTMLElement | null = null;
    let lastVisibleCell: HTMLElement | null = null;

    for (const row of rows) {
        const tr = row.__tr;
        if (!tr || tr.style.display === "none") continue;
        const cell = tr.children[index] as HTMLElement;
        if (!cell) continue;
        if (!firstVisibleCell) firstVisibleCell = cell;
        lastVisibleCell = cell;
    }

    const corners: HTMLElement[] = [];
    if (headerCell) corners.push(headerCell);
    if (firstVisibleCell) corners.push(firstVisibleCell);
    if (lastVisibleCell && lastVisibleCell !== firstVisibleCell) corners.push(lastVisibleCell);

    if (store.totalRowContainer) {
        const totalCell = store.totalRowContainer.querySelector(".my-child-table-row")?.children[index] as HTMLElement;
        if (totalCell && totalCell.offsetParent !== null) {
            corners.push(totalCell);
        }
    }

    return corners.length ? corners : (headerCell ? [headerCell] : []);
}

export function flashMarchingAnts(store: any, cells: HTMLElement[], duration: number = 1000): void {
    if (!store.table || !cells || !cells.length) return;

    let top = Infinity;
    let left = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;

    for (const cell of cells) {
        const r = cell.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        if (r.top < top) top = r.top;
        if (r.left < left) left = r.left;
        if (r.right > right) right = r.right;
        if (r.bottom > bottom) bottom = r.bottom;
    }

    if (!isFinite(top)) return;

    const tableRect = store.table.getBoundingClientRect();
    const visTop = Math.max(top, tableRect.top);
    const visLeft = Math.max(left, tableRect.left);
    const visRight = Math.min(right, tableRect.right);
    const visBottom = Math.min(bottom, tableRect.bottom);

    if (visRight <= visLeft || visBottom <= visTop) return;

    clearCopyMarchingAnts(store);

    const ants = document.createElement("div");
    ants.className = "my-child-table-marching-ants";
    ants.style.top = `${visTop}px`;
    ants.style.left = `${visLeft}px`;
    ants.style.width = `${visRight - visLeft}px`;
    ants.style.height = `${visBottom - visTop}px`;

    document.body.appendChild(ants);
    store._marchingAntsEl = ants;

    store._marchingAntsTimer = setTimeout(() => {
        clearCopyMarchingAnts(store);
    }, duration);
}

export function clearCopyMarchingAnts(store: any): void {
    if (store._marchingAntsTimer) {
        clearTimeout(store._marchingAntsTimer);
        store._marchingAntsTimer = null;
    }
    if (store._marchingAntsEl) {
        store._marchingAntsEl.remove();
        store._marchingAntsEl = null;
    }
}
