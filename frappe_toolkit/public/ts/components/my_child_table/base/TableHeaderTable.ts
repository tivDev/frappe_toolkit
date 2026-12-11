import { BaseTable } from "./BaseTable";
import { TableColumn, AdditionalHeaderRow, MergeHeaderCellsOptions } from "../types";
import {
    validateAdditionalHeaderRows,
    normalizeAdditionalHeaderRows,
    normalizeFrozenColumns,
    createAdditionalHeaderRow,
    syncAdditionalHeaderRowspans,
    refreshAdditionalHeaderRows,
    setAdditionalHeaderRowsConfig,
    addAdditionalHeaderRowConfig,
    removeAdditionalHeaderRowConfig,
    mergeAdditionalHeaderCells,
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
    setColumnLabel as setColumnLabelRenderer,
    applyColumnHiddenStates as applyColumnHiddenStatesRenderer,
} from "../renderers/header";
import { applyCellWidth, applyFieldAttributes } from "../renderers/body";
import {
    freezeAllColumns as freezeAllColumnsRenderer,
    openColumnSettingsDialog as openColumnSettingsDialogRenderer,
    setAllColumnsWidth as setAllColumnsWidthRenderer,
    setColumnsWidthRange as setColumnsWidthRangeRenderer,
    setColumnWidth as setColumnWidthRenderer,
    unfreezeAllColumns as unfreezeAllColumnsRenderer,
} from "../renderers/column-settings";
import { applyCellTooltip, applyCellTooltipText } from "../utils/format";

export class TableHeaderTable extends BaseTable {
    ensureRowSelectColumn(): void {
        const index = this.store.columns.findIndex((c) => c.fieldname === "__row_select");
        if (!this.store.show_row_checkbox) {
            if (index !== -1) {
                this.store.columns.splice(index, 1);
                this.rebuildColumnMap();
            }
            return;
        }

        let colConfig: TableColumn;
        if (index !== -1) {
            colConfig = this.store.columns.splice(index, 1)[0];
        } else {
            colConfig = {
                fieldname: "__row_select",
                label: "",
                width: 38,
                align: "center",
                sortable: false,
                no_filter: true,
                no_resize: true,
                no_menu: true,
                freeze: true,
                editable: false,
            };
        }

        this.store.columns.unshift(colConfig);
        this.rebuildColumnMap();
    }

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
                editable: false,
                cell_decorator: extraDecorator,
                ...extraConfig,
            };
        }

        const selectIdx = this.store.columns.findIndex((c) => c.fieldname === "__row_select");
        if (selectIdx !== -1) {
            this.store.columns.splice(selectIdx + 1, 0, colConfig);
        } else {
            this.store.columns.unshift(colConfig);
        }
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

    /**
     * Replace additional header rows from the table instance and update header rendering.
     */
    setAdditionalHeaderRows(
        rows: AdditionalHeaderRow[],
        startIndex?: number | null
    ): this {
        setAdditionalHeaderRowsConfig(this.store, rows, startIndex);
        return this;
    }

    /**
     * Append or insert an additional header row from the table instance.
     */
    addAdditionalHeaderRow(row: AdditionalHeaderRow, index?: number): this {
        addAdditionalHeaderRowConfig(this.store, row, index);
        return this;
    }

    /**
     * Remove an additional header row by 0-based index from the table instance.
     */
    removeAdditionalHeaderRow(index: number): boolean {
        return removeAdditionalHeaderRowConfig(this.store, index);
    }

    /**
     * Clear all additional header rows and restore primary header cell visibility.
     */
    clearAdditionalHeaderRows(): this {
        setAdditionalHeaderRowsConfig(this.store, []);
        return this;
    }

    /**
     * Return current additional header rows (`raw = true` returns input definitions).
     */
    getAdditionalHeaderRows(raw = false): AdditionalHeaderRow[] {
        return raw ? [...this.store._additionalHeaderRowsInput] : [...this.store.additionalHeaderRows];
    }

    /**
     * Set or reset (`null`) the starting column index for additional header rows.
     */
    setAdditionalHeaderStartIndex(startIndex: number | null): this {
        setAdditionalHeaderRowsConfig(this.store, this.store._additionalHeaderRowsInput, startIndex);
        return this;
    }

    /**
     * Merge header cells horizontally (`fieldname`..`endFieldname` / `colspan`) and/or vertically (`rowspan`)
     * within an additional header row from the table instance.
     */
    mergeHeaderCells(options: MergeHeaderCellsOptions): this {
        mergeAdditionalHeaderCells(this.store, options);
        return this;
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

    freezeAllColumns(): void {
        freezeAllColumnsRenderer(this.store, this.bus);
    }

    unfreezeAllColumns(): void {
        unfreezeAllColumnsRenderer(this.store, this.bus);
    }

    openColumnSettingsDialog(): void {
        openColumnSettingsDialogRenderer(this.store, this.bus);
    }

    setAllColumnsWidth(width: number): void {
        setAllColumnsWidthRenderer(this.store, this.bus, width);
    }

    setColumnsWidthRange(fromNo: number, toNo: number, width: number): void {
        setColumnsWidthRangeRenderer(this.store, this.bus, fromNo, toNo, width);
    }

    setColumnWidth(fieldnameOrIndex: string | number, width: number): void {
        const index =
            typeof fieldnameOrIndex === "number"
                ? fieldnameOrIndex
                : this.store.columns.findIndex((c) => c.fieldname === fieldnameOrIndex);
        if (index >= 0) {
            setColumnWidthRenderer(this.store, this.bus, index, width);
        }
    }

    setColumnLabel(fieldnameOrIndex: string | number, label: string): void {
        const index =
            typeof fieldnameOrIndex === "number"
                ? fieldnameOrIndex
                : this.store.columns.findIndex((c) => c.fieldname === fieldnameOrIndex);
        if (index >= 0) {
            setColumnLabelRenderer(this.store, index, label);
        }
    }

    setColumnLabels(labels: Record<string, string>): void {
        if (!labels || typeof labels !== "object") return;
        for (const [fieldname, label] of Object.entries(labels)) {
            if (typeof label === "string") {
                this.setColumnLabel(fieldname, label);
            }
        }
    }

    setColumnHidden(fieldnameOrIndex: string | number, hidden: boolean): void {
        const index =
            typeof fieldnameOrIndex === "number"
                ? fieldnameOrIndex
                : this.store.columns.findIndex((c) => c.fieldname === fieldnameOrIndex);
        if (index >= 0) {
            applyColumnHiddenStatesRenderer(this.store, this.bus, new Map([[index, Boolean(hidden)]]));
        }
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
