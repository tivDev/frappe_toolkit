import { TOTAL_FIELD_TYPES } from "../constants";
import { containsTotal, formatCellValue, applyCellTooltip } from "../utils/format";
import { applyCellDecorator } from "./body";
import { TableStore } from "../state/store";

export function updateTotalRow(store: TableStore): void {
    const totalRow = store.lastRow;
    if (
        !totalRow ||
        !containsTotal(totalRow) ||
        !store.originalData.includes(totalRow) ||
        !totalRow.__tr
    ) {
        return;
    }

    const hasFilters = store.hasActiveFilters();
    const rows = store.originalData;

    for (let columnIndex = 0; columnIndex < store.columns.length; columnIndex++) {
        const column = store.columns[columnIndex];
        if (!TOTAL_FIELD_TYPES.has(column.fieldtype || "")) continue;

        let total = 0;
        for (const row of rows) {
            if (row === totalRow || (hasFilters && !row.__matches)) continue;

            const value = row[column.fieldname];
            if (value == null || value === "") continue;

            const numericValue = typeof value === "number" ? value : Number(value);
            if (Number.isFinite(numericValue)) {
                total += numericValue;
            }
        }

        totalRow[column.fieldname] = total;
        const cell = totalRow.__tr.children[columnIndex] as HTMLElement | null;
        if (!cell) continue;

        const valueSpan = cell.querySelector(".my-child-table-cell-value");
        if (!valueSpan) continue;

        const formattedValue = formatCellValue(total, column, totalRow, false);
        if (!formattedValue.includes("<") && !formattedValue.includes("&")) {
            valueSpan.textContent = formattedValue;
        } else {
            valueSpan.innerHTML = formattedValue;
        }

        cell.dataset.value = String(total);
        applyCellTooltip(cell, total, column);
        applyCellDecorator(store, cell, total, totalRow, column, "body");
    }
}
