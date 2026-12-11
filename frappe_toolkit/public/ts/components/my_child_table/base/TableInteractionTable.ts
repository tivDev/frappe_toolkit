import { TableDataTable } from "./TableDataTable";
import {
    HiddenOptionsRule,
    OptionCondition,
    TableColumn,
    TableMoreOption,
} from "../types";
import {
    addCustomOption,
    applyHiddenOptionsRule,
    isOptionVisible,
    refreshToolbarOptions,
    removeCustomOption,
    showHiddenOptions,
} from "../utils/toolbar-options";
import { jumpToColumn, openJumpToColumnDialog } from "../renderers/column-settings";
import {
    clearSelection,
    selectAllCells,
    handleCellPointerDown,
    handleCellDoubleClick,
    handleTableKeyDown,
    handleTablePaste,
    handleTableContextMenu,
    pasteFromText,
    pasteFromClipboard,
    addChildRow,
    addSiblingRow,
    deleteChildRows,
    duplicateRow,
    clearSelectedCells,
    clearColumnValues,
    scrollCellIntoView,
    startCellEdit,
    commitCellEdit,
    cancelCellEdit,
    openRowModal,
} from "../state/actions";
import { applySelection, updateSelectionStats } from "../subscribers/selection.subscriber";
import {
    writeTextToClipboard,
    legacyCopy,
    cellTextForCopy,
    buildSelectionText,
    buildRowsText,
    buildRowsJson,
    handleTableCopy,
    copyAllRows,
    copyVisibleRows,
    copyRowSubtree,
    copyRowsAsJson,
    copyColumnValues,
    copySelection,
    showCopyMarchingAnts,
    collectGridCorners,
    collectColumnCorners,
    flashMarchingAnts,
    clearCopyMarchingAnts,
    CopyJsonOptions,
} from "../utils/clipboard";

export class TableInteractionTable extends TableDataTable {

    startEdit(rowIndex: number, colIndexOrFieldname: number | string, initialKey?: string): void {
        const colIndex =
            typeof colIndexOrFieldname === "number"
                ? colIndexOrFieldname
                : this.store.columns.findIndex((c) => c.fieldname === colIndexOrFieldname);
        if (colIndex >= 0) {
            startCellEdit(this.store, this.bus, rowIndex, colIndex, initialKey);
        }
    }

    commitEdit(): boolean {
        return commitCellEdit(this.store, this.bus);
    }

    cancelEdit(): void {
        cancelCellEdit(this.store, this.bus);
    }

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

    onCellDoubleClick(event: MouseEvent): void {
        handleCellDoubleClick(this.store, this.bus, event);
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

    onTablePaste(event: ClipboardEvent): void {
        handleTablePaste(this.store, this.bus, event);
    }

    pasteFromText(text: string): any {
        return pasteFromText(this.store, this.bus, text);
    }

    pasteFromClipboard(): Promise<any> {
        return pasteFromClipboard(this.store, this.bus);
    }

    duplicateRow(rowIndex: number): Record<string, any> | null {
        return duplicateRow(this.store, this.bus, rowIndex);
    }

    /**
     * Insert a child row at the end of `parentRowIndex`'s subtree with `indent + 1`.
     */
    addChildRow(
        parentRowIndex: number,
        initialValues: Record<string, any> = {},
        autoEdit = true
    ): Record<string, any> | null {
        return addChildRow(this.store, this.bus, parentRowIndex, initialValues, autoEdit);
    }

    /**
     * Insert a sibling row after `refRowIndex`'s subtree with the same `indent`.
     */
    addSiblingRow(
        refRowIndex: number,
        initialValues: Record<string, any> = {},
        autoEdit = true
    ): Record<string, any> | null {
        return addSiblingRow(this.store, this.bus, refRowIndex, initialValues, autoEdit);
    }

    /**
     * Delete all descendant rows under `parentRowIndex` while keeping the parent row.
     */
    deleteChildRows(parentRowIndex: number): Record<string, any>[] {
        return deleteChildRows(this.store, this.bus, parentRowIndex);
    }

    clearSelectedCells(): boolean {
        return clearSelectedCells(this.store, this.bus);
    }

    onTableContextMenu(event: MouseEvent): void {
        handleTableContextMenu(this.store, this.bus, event);
    }

    hideContextMenu(): void {
        this.store._contextMenu?.hide_menu();
    }

    copyAllRows(): void {
        copyAllRows(this.store);
    }

    copyVisibleRows(): void {
        copyVisibleRows(this.store);
    }

    copyRowSubtree(rowIndex: number, colIndex?: number): void {
        copyRowSubtree(this.store, rowIndex, colIndex);
    }

    /**
     * Copy clean table row data formatted as JSON to the clipboard.
     */
    copyAsJson(options: CopyJsonOptions = {}): Promise<boolean> {
        return copyRowsAsJson(this.store, options);
    }

    /**
     * Serialize clean table row data to a JSON string.
     */
    getDataAsJson(options: CopyJsonOptions = {}): string {
        return buildRowsJson(this.store, options);
    }

    /**
     * Add or update a custom option in the `...` More Options menu (or toolbar if `placement === "toolbar"`).
     */
    addOption(option: TableMoreOption, index?: number): this {
        addCustomOption(this.store, option, index);
        return this;
    }

    /**
     * Alias for `addOption` targeting the `...` More Options menu.
     */
    addMoreOption(option: TableMoreOption, index?: number): this {
        return this.addOption(option, index);
    }

    /**
     * Remove a custom option by ID.
     */
    removeOption(id: string): boolean {
        return removeCustomOption(this.store, id);
    }

    /**
     * Replace all custom `...` More Options entries.
     */
    setMoreOptions(options: TableMoreOption[]): this {
        this.store.more_options = Array.isArray(options) ? [...options] : [];
        refreshToolbarOptions(this.store);
        return this;
    }

    /**
     * Remove all custom `...` More Options entries.
     */
    clearCustomOptions(): this {
        this.store.more_options = [];
        refreshToolbarOptions(this.store);
        return this;
    }

    /**
     * Hide one or more built-in/custom options with an optional boolean, expression, or callback condition.
     */
    hideOption(target: HiddenOptionsRule, condition?: OptionCondition): this {
        applyHiddenOptionsRule(this.store, target, condition, false);
        refreshToolbarOptions(this.store);
        return this;
    }

    /**
     * Remove hide rules for one or more option IDs (and re-enable built-in More Options flags if targeted).
     */
    showOption(target: string | string[]): this {
        showHiddenOptions(this.store, target);
        refreshToolbarOptions(this.store);
        return this;
    }

    /**
     * Replace all option-hiding rules with `rule` (or clear all when `null`).
     */
    setHiddenOptions(rule: HiddenOptionsRule | null): this {
        applyHiddenOptionsRule(this.store, rule, undefined, true);
        refreshToolbarOptions(this.store);
        return this;
    }

    /**
     * Clear all option-hiding rules and predicates.
     */
    clearHiddenOptions(): this {
        return this.setHiddenOptions(null);
    }

    /**
     * Check whether an option ID is currently visible under all rules and conditions.
     */
    isOptionVisible(id: string): boolean {
        return isOptionVisible(this.store, id);
    }

    /**
     * Re-evaluate visibility and disabled states across all toolbar options.
     */
    refreshToolbarOptions(): void {
        refreshToolbarOptions(this.store);
    }

    copyColumnValues(index: number): void {
        copyColumnValues(this.store, index);
    }

    clearColumnValues(index: number): boolean {
        return clearColumnValues(this.store, this.bus, index);
    }

    openRowModal(rowIndex: number): void {
        openRowModal(this.store, this.bus, rowIndex);
    }

    /**
     * Scroll horizontally to a visible column by fieldname, label, or column index and select a cell in it.
     */
    jumpToColumn(colIndexOrFieldname: number | string, rowIndex?: number): boolean {
        return jumpToColumn(this.store, this.bus, colIndexOrFieldname, rowIndex);
    }

    /**
     * Open the "Jump to Column" search dialog.
     */
    openJumpToColumnDialog(): void {
        openJumpToColumnDialog(this.store, this.bus);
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
