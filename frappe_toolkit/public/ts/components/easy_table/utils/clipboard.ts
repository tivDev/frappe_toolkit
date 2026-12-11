import { isChecked } from "./format";
import { TableColumn } from "../types";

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

    if (col.fieldtype === "Check") {
        return isChecked(td.dataset.value) ? "TRUE" : "FALSE";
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
            const td = tr.children[c] as HTMLElement;
            cells.push(td ? cellTextForCopy(td, store.columns[c]) : "");
        }
        lines.push(cells.join("\t"));
    }

    return lines.join("\n");
}

export function buildRowsText(store: any, onlyVisible: boolean = false): string {
    const rows = store.originalData;
    if (!rows.length || !store.columns.length) return "";

    const lines: string[] = [];

    for (const row of rows) {
        const tr = row.__tr;
        if (!tr) continue;
        if (onlyVisible && tr.style.display === "none") continue;

        const cells: string[] = [];
        for (let c = 0; c < store.columns.length; c++) {
            const td = tr.children[c] as HTMLElement;
            cells.push(td ? cellTextForCopy(td, store.columns[c]) : "");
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

export function copyColumnValues(store: any, index: number): void {
    const column = store.columns[index];
    if (!column) return;

    const values: string[] = [];
    for (const row of store.originalData) {
        const cell = row.__tr?.children[index] as HTMLElement;
        if (!cell) continue;
        values.push(cellTextForCopy(cell, column));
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

    const firstCell = firstRowEl.children[0] as HTMLElement;
    const lastCell = lastRowEl.children[store.columns.length - 1] as HTMLElement;
    return [firstCell, lastCell].filter(Boolean);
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
        const totalCell = store.totalRowContainer.querySelector(".easy-table-row")?.children[index] as HTMLElement;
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
    ants.className = "easy-table-marching-ants";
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
