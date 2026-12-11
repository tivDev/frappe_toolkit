import { EVENTS, CALCULATION_FIELD_TYPES } from "../constants";
import { formatCurrency, containsTotal } from "../utils/format";
import { TableStore } from "../state/store";
import { EventBus } from "../bus";
import { refreshToolbarOptions } from "../utils/toolbar-options";

export function getSelectedDeleteRowIndices(
    store: TableStore,
    fallbackRowIndex?: number
): number[] {
    const indices: number[] = [];
    if (store._selectedRows.size > 0) {
        store.originalData.forEach((row, idx) => {
            if (!row || (row === store.lastRow && containsTotal(row))) return;
            if (store._selectedRows.has(row)) indices.push(idx);
        });
        return indices;
    }

    const range = store.getRange();
    if (range) {
        for (let r = range.r1; r <= range.r2; r++) {
            const row = store.originalData[r];
            if (!row || (row === store.lastRow && containsTotal(row))) continue;
            const tr = row.__tr as HTMLElement | undefined;
            if (tr && tr.style.display === "none") continue;
            indices.push(r);
        }
        return indices;
    }

    if (fallbackRowIndex !== undefined && fallbackRowIndex >= 0) {
        const row = store.originalData[fallbackRowIndex];
        if (row && !(row === store.lastRow && containsTotal(row))) {
            indices.push(fallbackRowIndex);
        }
    }
    return indices;
}

export function applySelection(store: TableStore): void {
    for (const cell of store._selectionCells) {
        cell.classList.remove("my-child-table-selected");
    }
    store._selectionCells.length = 0;

    const range = store.getRange();
    if (!range) {
        updateSelectionStats(store);
        return;
    }

    for (let r = range.r1; r <= range.r2; r++) {
        const tr = store.rowElAt(r);
        if (!tr) continue;

        for (let c = range.c1; c <= range.c2; c++) {
            const td = tr.children[c] as HTMLElement | null;
            if (!td) continue;
            td.classList.add("my-child-table-selected");
            store._selectionCells.push(td);
        }
    }

    updateSelectionStats(store);
}

export function updateSelectionStats(store: TableStore): void {
    refreshToolbarOptions(store);
    if (!store.selectedCountEl || !store.selectedSumEl || !store.selectedDiffEl || !store.selectedAvgEl || !store.selectedMinEl || !store.selectedMaxEl) return;

    const setAll = (count: number, sum: number, diff: number, avg: number, min: number, max: number) => {
        store.selectedCountEl!.textContent = String(count);
        store.selectedSumEl!.textContent = formatCurrency(sum);
        store.selectedDiffEl!.textContent = formatCurrency(diff);
        store.selectedAvgEl!.textContent = formatCurrency(avg);
        store.selectedMinEl!.textContent = formatCurrency(min);
        store.selectedMaxEl!.textContent = formatCurrency(max);
    };

    const range = store.getRange();
    if (!range) {
        setAll(0, 0, 0, 0, 0, 0);
        return;
    }

    let count = 0;
    let numericCount = 0;
    let sum = 0;
    let min = Infinity;
    let max = -Infinity;

    for (let r = range.r1; r <= range.r2; r++) {
        const tr = store.rowElAt(r);
        if (!tr || tr.style.display === "none") continue;

        for (let c = range.c1; c <= range.c2; c++) {
            const col = store.columns[c];
            if (!col) continue;

            count++;

            if (!CALCULATION_FIELD_TYPES.has(col.fieldtype || "")) continue;

            const td = tr.children[c] as HTMLElement | null;
            if (!td) continue;

            const raw = td.dataset.value;
            if (raw == null || String(raw).trim() === "") continue;

            const n = parseFloat(raw);
            if (isNaN(n)) continue;

            numericCount++;
            sum += n;
            if (n < min) min = n;
            if (n > max) max = n;
        }
    }

    if (numericCount === 0) {
        setAll(count, 0, 0, 0, 0, 0);
        return;
    }

    setAll(count, sum, max - min, sum / numericCount, min, max);
}

export function initSelectionSubscriber(store: TableStore, bus: EventBus): void {
    bus.on(EVENTS.SELECTION_CHANGE, () => {
        applySelection(store);
    });

    bus.on(EVENTS.SELECTION_CLEAR, () => {
        applySelection(store);
    });

    bus.on(EVENTS.SELECTION_ALL, () => {
        applySelection(store);
    });

    bus.on(EVENTS.ROW_SELECT_CHANGE, () => {
        refreshToolbarOptions(store);
    });
}
