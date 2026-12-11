import { TableDataTable } from "./TableDataTable";
import { TableColumn } from "../types";
import {
    clearSelection,
    selectAllCells,
    handleCellPointerDown,
    handleTableKeyDown,
    scrollCellIntoView,
} from "../state/actions";
import { applySelection, updateSelectionStats } from "../subscribers/selection.subscriber";
import {
    writeTextToClipboard,
    legacyCopy,
    cellTextForCopy,
    buildSelectionText,
    buildRowsText,
    handleTableCopy,
    copyAllRows,
    copyVisibleRows,
    copyColumnValues,
    copySelection,
    showCopyMarchingAnts,
    collectGridCorners,
    collectColumnCorners,
    flashMarchingAnts,
    clearCopyMarchingAnts,
} from "../utils/clipboard";

export class TableInteractionTable extends TableDataTable {

    _getRange(): any {
        return this.store.getRange();
    }

    clearSelection(): void {
        clearSelection(this.store, this.bus);
    }

    selectAllCells(): void {
        selectAllCells(this.store, this.bus);
    }

    onCellPointerDown(event: MouseEvent): void {
        handleCellPointerDown(this.store, this.bus, event);
    }

    _applySelection(): void {
        applySelection(this.store);
    }

    updateSelectionStats(): void {
        updateSelectionStats(this.store);
    }

    buildSelectionText(): string {
        return buildSelectionText(this.store);
    }

    buildRowsText(onlyVisible = false): string {
        return buildRowsText(this.store, onlyVisible);
    }

    _cellTextForCopy(td: HTMLElement, col: TableColumn): string {
        return cellTextForCopy(td, col);
    }

    onTableCopy(event: ClipboardEvent): void {
        handleTableCopy(this.store, event);
    }

    copyAllRows(): void {
        copyAllRows(this.store);
    }

    copyVisibleRows(): void {
        copyVisibleRows(this.store);
    }

    copyColumnValues(index: number): void {
        copyColumnValues(this.store, index);
    }

    copySelection(): void {
        copySelection(this.store);
    }

    _writeTextToClipboard(
        text: string,
        successTemplate = "Copied: {0}",
        templateArgs: any[] = []
    ): Promise<boolean> {
        return writeTextToClipboard(
            text,
            successTemplate,
            templateArgs,
            this.showAlert.bind(this)
        );
    }

    _legacyCopy(text: string): boolean {
        return legacyCopy(text);
    }

    showCopyMarchingAnts(duration = 1000): void {
        showCopyMarchingAnts(this.store, duration);
    }

    _collectGridCorners(onlyVisible = false): any {
        return collectGridCorners(this.store, onlyVisible);
    }

    _collectColumnCorners(index: number): any {
        return collectColumnCorners(this.store, index);
    }

    _flashMarchingAnts(cells: any, duration = 1000): void {
        flashMarchingAnts(this.store, cells, duration);
    }

    clearCopyMarchingAnts(): void {
        clearCopyMarchingAnts(this.store);
    }

    onTableKeyDown(event: KeyboardEvent): void {
        handleTableKeyDown(this.store, this.bus, event);
    }

    _scrollCellIntoView(rowIndex: number, colIndex: number): void {
        scrollCellIntoView(this.store, rowIndex, colIndex);
    }
}
