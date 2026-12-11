import { BaseTable } from "./BaseTable";
import { TableColumn, AdditionalHeaderRow } from "../types";
import {
    validateAdditionalHeaderRows,
    normalizeAdditionalHeaderRows,
    normalizeFrozenColumns,
    createAdditionalHeaderRow,
    syncAdditionalHeaderRowspans,
    refreshAdditionalHeaderRows,
    updateAdditionalHeaderCellWidths,
    updateAdditionalHeaderFrozenState,
    indexOfHeaderCell,
    showHeaderMenu,
    closeHeaderMenu,
    toggleColumnFreeze,
    removeColumn,
    createResizer,
    startResize,
    onResizeMove,
    endResize,
    applyColumnWidth,
    reapplyAllWidths,
    updateFrozenOffsets,
    updateSortIndicators,
    updateLastColumnFill,
    syncContentWidth,
    syncHorizontalScroll,
    onHeaderDragStart,
    onHeaderDragOver,
    onHeaderDragLeave,
    onHeaderDrop,
    onHeaderDragEnd,
    clearDropIndicators,
    reorderColumn,
    moveColumnDom,
} from "../renderers/header";
import { applyCellWidth, applyFieldAttributes } from "../renderers/body";
import { applyCellTooltip, applyCellTooltipText } from "../utils/format";

export class TableHeaderTable extends BaseTable {

    ensureSequenceColumn(): void {
        const index = this.store.columns.findIndex((c) => c.fieldname === "sequence_number");
        const extraConfig = this.store.sequence_column || {};
        const extraDecorator = this.store.sequence_cell_decorator;

        let colConfig: TableColumn;
        if (index !== -1) {
            colConfig = this.store.columns.splice(index, 1)[0];
            Object.assign(colConfig, extraConfig);
            if (extraDecorator && !colConfig.cell_decorator) {
                colConfig.cell_decorator = extraDecorator;
            }
        } else {
            colConfig = {
                fieldname: "sequence_number",
                label: "No",
                width: 50,
                align: "center",
                sortable: false,
                no_resize: true,
                no_menu: true,
                freeze: true,
                cell_decorator: extraDecorator,
                ...extraConfig,
            };
        }

        this.store.columns.unshift(colConfig);
        this.rebuildColumnMap();
    }

    _rebuildColumnMap(): void {
        this.store.rebuildColumnMap();
    }

    rebuildColumnMap(): void {
        this.store.rebuildColumnMap();
    }

    validateAdditionalHeaderRows(rows?: AdditionalHeaderRow[]): void {
        validateAdditionalHeaderRows(this.store, rows || this.store.additionalHeaderRows);
    }

    _normalizeAdditionalHeaderRows(rows?: any): any[] {
        return normalizeAdditionalHeaderRows(this.store, rows || this.store._additionalHeaderRowsInput);
    }

    _normalizeFrozenColumns(): void {
        normalizeFrozenColumns(this.store);
    }

    _createAdditionalHeaderRow(rowDef: any): HTMLElement {
        return createAdditionalHeaderRow(this.store, rowDef);
    }

    _syncAdditionalHeaderRowspans(): void {
        syncAdditionalHeaderRowspans(this.store);
    }

    _refreshAdditionalHeaderRows(): void {
        refreshAdditionalHeaderRows(this.store);
    }

    _updateAdditionalHeaderCellWidths(): void {
        updateAdditionalHeaderCellWidths(this.store);
    }

    _updateAdditionalHeaderFrozenState(): void {
        updateAdditionalHeaderFrozenState(this.store);
    }

    _indexOfHeaderCell(th: HTMLElement): number {
        return indexOfHeaderCell(th);
    }

    showHeaderMenu(event: MouseEvent, column: TableColumn, index: number, anchorEl: HTMLElement): void {
        showHeaderMenu(this.store, this.bus, event, column, index, anchorEl);
    }

    closeHeaderMenu(): void {
        closeHeaderMenu(this.store);
    }

    toggleColumnFreeze(index: number): void {
        toggleColumnFreeze(this.store, this.bus, index);
    }

    updateFrozenOffsets(): void {
        updateFrozenOffsets(this.store);
    }

    updateSortIndicators(): void {
        updateSortIndicators(this.store);
    }

    _updateLastColumnFill(): void {
        updateLastColumnFill(this.store);
    }

    _syncContentWidth(): void {
        syncContentWidth(this.store);
    }

    _syncHorizontalScroll(): void {
        syncHorizontalScroll(this.store);
    }

    removeColumn(index: number): void {
        removeColumn(this.store, this.bus, index);
    }

    createResizer(column: TableColumn, index: number): HTMLElement {
        return createResizer(this.store, this.bus, column, index);
    }

    startResize(event: PointerEvent, index: number, resizerEl: HTMLElement): void {
        startResize(this.store, this.bus, event, index, resizerEl);
    }

    onResizeMove(event: PointerEvent): void {
        onResizeMove(this.store, this.bus, event);
    }

    endResize(onMove?: (e: PointerEvent) => void, onUp?: (e: PointerEvent) => void): void {
        endResize(this.store, this.bus, onMove, onUp);
    }

    applyColumnWidth(index: number, width: number): void {
        applyColumnWidth(this.store, this.bus, index, width);
    }

    applyCellWidth(cell: HTMLElement, column: TableColumn, index: number): void {
        applyCellWidth(cell, column, index, index === this.store.columns.length - 1);
    }

    applyFieldAttributes(cell: HTMLElement, column: TableColumn): void {
        applyFieldAttributes(cell, column);
    }

    applyCellTooltip(cell: HTMLElement, value: any, column: TableColumn): void {
        applyCellTooltip(cell, value, column);
    }

    applyCellTooltipText(value: any, column: TableColumn): string {
        return applyCellTooltipText(value, column);
    }

    onHeaderDragStart(event: DragEvent): void {
        onHeaderDragStart(this.store, event);
    }

    onHeaderDragOver(event: DragEvent): void {
        onHeaderDragOver(this.store, event);
    }

    onHeaderDragLeave(event: DragEvent): void {
        onHeaderDragLeave(this.store, event);
    }

    onHeaderDrop(event: DragEvent): void {
        onHeaderDrop(this.store, this.bus, event);
    }

    onHeaderDragEnd(event: DragEvent): void {
        onHeaderDragEnd(this.store, event);
    }

    _clearDropIndicators(): void {
        clearDropIndicators(this.store);
    }

    _reorderColumn(fromIndex: number, toIndex: number): void {
        reorderColumn(this.store, this.bus, fromIndex, toIndex);
    }

    _moveColumnDom(fromIndex: number, toIndex: number): void {
        moveColumnDom(this.store, fromIndex, toIndex);
    }

    _reapplyAllWidths(): void {
        reapplyAllWidths(this.store);
    }
}
