import { TableHeaderTable } from "./TableHeaderTable";
import { CellReadOnlyRule, ColumnCellDecorator, TableColumn, TableQuerySpec } from "../types";
import {
    applyCellDecorator,
    addClasses,
    refreshHeaderDecorators,
    refreshCellDecorators,
    refreshCell as refreshCellRenderer,
    refreshRow as refreshRowRenderer,
    reorderBody,
    reapplyIndentCells,
    renderBody,
} from "../renderers/body";
import { updateTotalRow } from "../renderers/total-row";
import { applyCommittedCellValue, cancelCellEdit } from "../renderers/editor";
import {
    setFilter,
    setFilterMatchCase,
    clearFilters,
    goToPage,
    setPageSize,
    resetPagination,
    toggleRow,
    expandAll,
    collapseAll,
    sortRows,
    resetSort,
    addRow,
    deleteRows,
    deleteSelectedRows,
    deleteAllRows,
    selectAllRows,
    updateRowSelectionUI,
} from "../state/actions";
import {
    applyVisibility,
    scheduleVisibilityUpdate,
    rowMatchesFilters,
    applyHighlights,
    highlightTextNodes,
    showEmptyState,
    updateStats,
    updateToggleIcons,
} from "../subscribers/visibility.subscriber";
import {
    updatePaginationUI,
    setupScrollPagination,
    handleScrollPagination,
} from "../subscribers/pagination.subscriber";
import {
    saveColumnSettings,
    getCacheColumns,
    applyCachedTableConfig,
} from "../subscribers/persistence.subscriber";
import { computeHierarchy, buildForest, flattenForest, TreeNode } from "../utils/hierarchy";
import {
    formatCellValue,
    formatCurrency,
    compareValues,
    getCollator,
    containsTotal,
    hasDependsOnExpression,
    isColumnMandatoryForRow,
    resolveColumnGetQuery,
} from "../utils/format";

export class TableDataTable extends TableHeaderTable {

    renderBody(): void {
        renderBody(this.store, this.bus);
    }

    refreshCell(rowIndex: number, fieldnameOrIndex: string | number): void {
        const colIndex =
            typeof fieldnameOrIndex === "number"
                ? fieldnameOrIndex
                : this.store.columns.findIndex((c) => c.fieldname === fieldnameOrIndex);
        if (colIndex >= 0) {
            refreshCellRenderer(this.store, rowIndex, colIndex);
        }
    }

    /**
     * Programmatically sets a cell value, parses/formats it, refreshes UI/totals,
     * and optionally suppresses change events.
     */
    setCellValue(
        rowIndex: number,
        fieldnameOrIndex: string | number,
        value: any,
        options?: { silent?: boolean; skipSummaryRefresh?: boolean; silentValidation?: boolean }
    ): boolean {
        const colIndex =
            typeof fieldnameOrIndex === "number"
                ? fieldnameOrIndex
                : this.store.columns.findIndex((c) => c.fieldname === fieldnameOrIndex);
        if (colIndex < 0) return false;
        return applyCommittedCellValue(this.store, this.bus, rowIndex, colIndex, value, {
            skipSummaryRefresh: options?.skipSummaryRefresh,
            silentValidation: options?.silentValidation,
            silentChange: options?.silent,
        });
    }

    refreshRow(rowIndex: number): void {
        refreshRowRenderer(this.store, rowIndex);
    }

    addRow(initialValues: Record<string, any> = {}, atIndex?: number): Record<string, any> {
        return addRow(this.store, this.bus, initialValues, atIndex);
    }

    deleteRows(indices: number[]): Record<string, any>[] {
        return deleteRows(this.store, this.bus, indices);
    }

    deleteSelectedRows(): Record<string, any>[] {
        return deleteSelectedRows(this.store, this.bus);
    }

    deleteAllRows(): Record<string, any>[] {
        return deleteAllRows(this.store, this.bus);
    }

    selectRow(rowIndex: number, selected = true): void {
        const row = this.store.originalData[rowIndex];
        if (!row || (row === this.store.lastRow && containsTotal(row))) return;
        if (selected) this.store._selectedRows.add(row);
        else this.store._selectedRows.delete(row);
        updateRowSelectionUI(this.store, this.bus);
    }

    selectAllRows(selected = true): void {
        selectAllRows(this.store, this.bus, selected);
    }

    getSelectedRows(): Record<string, any>[] {
        return this.store.originalData.filter((row) => this.store._selectedRows.has(row));
    }

    getData(clean = true): Record<string, any>[] {
        if (!clean) return this.store.originalData;
        return this.store.originalData.map((row) => {
            const copy: Record<string, any> = {};
            for (const key of Object.keys(row)) {
                if (!key.startsWith("__")) {
                    copy[key] = row[key];
                }
            }
            return copy;
        });
    }

    _applyCellDecorator(
        cell: HTMLElement,
        value: any,
        row: Record<string, any> | null,
        column: TableColumn,
        mode: "header" | "body"
    ): void {
        applyCellDecorator(this.store, cell, value, row, column, mode);
    }

    _addClasses(cell: HTMLElement, classStr: string): void {
        addClasses(cell, classStr);
    }

    refreshHeaderDecorators(): void {
        refreshHeaderDecorators(this.store);
    }

    refreshCellDecorators(): void {
        refreshCellDecorators(this.store);
    }

    private _resolveRowTarget(
        rowIndexOrRow: number | Record<string, any>
    ): { row: Record<string, any>; rowIndex: number } | null {
        if (typeof rowIndexOrRow === "number") {
            const row = this.store.originalData[rowIndexOrRow];
            return row ? { row, rowIndex: rowIndexOrRow } : null;
        }
        if (rowIndexOrRow && typeof rowIndexOrRow === "object") {
            const rowIndex = this.store.originalData.indexOf(rowIndexOrRow);
            return rowIndex >= 0 ? { row: rowIndexOrRow, rowIndex } : null;
        }
        return null;
    }

    private _resolveColumnTarget(
        fieldnameOrIndex: string | number
    ): { col: TableColumn; colIndex: number } | null {
        const colIndex =
            typeof fieldnameOrIndex === "number"
                ? fieldnameOrIndex
                : this.store.columns.findIndex((c) => c.fieldname === fieldnameOrIndex);
        if (colIndex < 0 || colIndex >= this.store.columns.length) return null;
        const col = this.store.columns[colIndex];
        return col ? { col, colIndex } : null;
    }

    private _cancelActiveEditIfReadOnly(row?: Record<string, any>): void {
        const active = this.store._activeEdit;
        if (!active) return;
        if (row && active.row !== row) return;
        if (!this.store.isCellEditable(active.row, active.column, active.rowIndex)) {
            cancelCellEdit(this.store, this.bus);
        }
    }

    private _refreshRenderedRows(): void {
        for (let i = 0; i < this.store.originalData.length; i++) {
            if (this.store.originalData[i]?.__tr) {
                refreshRowRenderer(this.store, i);
            }
        }
    }

    /**
     * Set or clear read-only override for one or more cells on a specific row.
     * Pass `readOnly = null` to remove the cell-level override.
     */
    setCellReadOnly(
        rowIndexOrRow: number | Record<string, any>,
        fieldnameOrFields: string | number | Array<string | number>,
        readOnly: boolean | null = true,
        options?: { force?: boolean }
    ): boolean {
        const target = this._resolveRowTarget(rowIndexOrRow);
        if (!target) return false;

        const fields = Array.isArray(fieldnameOrFields)
            ? fieldnameOrFields
            : [fieldnameOrFields];
        let map = this.store._cellReadOnlyOverrides.get(target.row);
        const colIndicesToRefresh: number[] = [];

        for (const item of fields) {
            const resolvedCol = this._resolveColumnTarget(item);
            if (!resolvedCol || !resolvedCol.col.fieldname) continue;

            if (readOnly === null) {
                if (map?.delete(resolvedCol.col.fieldname) && map.size === 0) {
                    this.store._cellReadOnlyOverrides.delete(target.row);
                    map = undefined;
                }
            } else {
                if (!map) {
                    map = new Map();
                    this.store._cellReadOnlyOverrides.set(target.row, map);
                }
                map.set(resolvedCol.col.fieldname, {
                    readOnly: Boolean(readOnly),
                    force: options?.force,
                });
            }
            colIndicesToRefresh.push(resolvedCol.colIndex);
        }

        if (colIndicesToRefresh.length === 0) return false;
        this._cancelActiveEditIfReadOnly(target.row);
        if (target.row.__tr) {
            for (const colIndex of colIndicesToRefresh) {
                refreshCellRenderer(this.store, target.rowIndex, colIndex);
            }
        }
        return true;
    }

    /**
     * Lock or unlock an entire row, optionally keeping `except` fieldnames editable.
     */
    setRowReadOnly(
        rowIndexOrRow: number | Record<string, any>,
        readOnly: boolean = true,
        options?: { except?: string[] }
    ): boolean {
        const target = this._resolveRowTarget(rowIndexOrRow);
        if (!target) return false;

        if (!readOnly) {
            this.store._rowReadOnlyOverrides.delete(target.row);
        } else {
            const exceptSet =
                Array.isArray(options?.except) && options.except.length > 0
                    ? new Set(options.except.filter(Boolean))
                    : undefined;
            this.store._rowReadOnlyOverrides.set(target.row, {
                readOnly: true,
                except: exceptSet,
            });
        }

        this._cancelActiveEditIfReadOnly(target.row);
        if (target.row.__tr) {
            refreshRowRenderer(this.store, target.rowIndex);
        }
        return true;
    }

    /**
     * Set or clear the dynamic per-cell read-only rule callback for all rows.
     */
    setCellReadOnlyRule(rule: CellReadOnlyRule | null): void {
        this.store.cell_read_only = typeof rule === "function" ? rule : null;
        this._cancelActiveEditIfReadOnly();
        this._refreshRenderedRows();
    }

    /**
     * Clear imperative row/cell read-only overrides for one row or all rows.
     */
    clearReadOnlyOverrides(rowIndexOrRow?: number | Record<string, any>): void {
        if (rowIndexOrRow !== undefined) {
            const target = this._resolveRowTarget(rowIndexOrRow);
            if (!target) return;
            this.store._rowReadOnlyOverrides.delete(target.row);
            this.store._cellReadOnlyOverrides.delete(target.row);
            this._cancelActiveEditIfReadOnly(target.row);
            if (target.row.__tr) {
                refreshRowRenderer(this.store, target.rowIndex);
            }
            return;
        }

        this.store._rowReadOnlyOverrides = new WeakMap();
        this.store._cellReadOnlyOverrides = new WeakMap();
        this._cancelActiveEditIfReadOnly();
        this._refreshRenderedRows();
    }

    /**
     * Check whether a specific cell is currently editable under all rules and overrides.
     */
    isCellEditable(
        rowIndexOrRow: number | Record<string, any>,
        fieldnameOrIndex: string | number
    ): boolean {
        const target = this._resolveRowTarget(rowIndexOrRow);
        const resolvedCol = this._resolveColumnTarget(fieldnameOrIndex);
        if (!target || !resolvedCol) return false;
        return this.store.isCellEditable(target.row, resolvedCol.col, target.rowIndex);
    }

    /**
     * Validates `reqd` and `mandatory_depends_on` across all data rows.
     */
    validateMandatory(options?: {
        showAlert?: boolean;
        conditionalOnly?: boolean;
    }): { valid: boolean; errors: Array<{ rowIndex: number; fieldname: string; label: string }> } {
        const errors: Array<{ rowIndex: number; fieldname: string; label: string }> = [];
        const rows = this.store.originalData || [];
        const frm = this.store.frm;
        const childDoctype = this.store.child_doctype;
        const frappeObj = typeof window !== "undefined" ? (window as any).frappe : undefined;

        for (let r = 0; r < rows.length; r++) {
            const row = rows[r];
            if (!row || (row === this.store.lastRow && containsTotal(row))) continue;

            for (const col of this.store.columns) {
                if (!col || !col.fieldname || col.hidden) continue;
                if (col.fieldname === "__row_select" || col.fieldname === "sequence_number") continue;

                const hasConditional = hasDependsOnExpression(col.mandatory_depends_on);
                if (options?.conditionalOnly && !hasConditional) {
                    const metaDf =
                        childDoctype && frappeObj?.meta?.get_docfield
                            ? frappeObj.meta.get_docfield(childDoctype, col.fieldname, frm?.docname)
                            : null;
                    if (!col.reqd || metaDf?.reqd) continue;
                }

                if (!isColumnMandatoryForRow(col, row, frm)) continue;

                const val = row[col.fieldname];
                const isMissing =
                    val === null ||
                    val === undefined ||
                    val === "" ||
                    (Array.isArray(val) && val.length === 0) ||
                    (col.fieldtype === "Check" && (val === 0 || val === "0"));

                if (isMissing) {
                    errors.push({
                        rowIndex: r,
                        fieldname: col.fieldname,
                        label: col.label || col.fieldname,
                    });
                }
            }
        }

        if (errors.length > 0 && options?.showAlert !== false) {
            const preview = errors
                .slice(0, 5)
                .map((e) => `Row #${e.rowIndex + 1}: ${e.label}`)
                .join("<br>");
            const msg = `Missing mandatory field(s):<br>${preview}${
                errors.length > 5 ? `<br>...and ${errors.length - 5} more` : ""
            }`;
            if (typeof frappeObj?.msgprint === "function") {
                frappeObj.msgprint({
                    title: frappeObj.__ ? frappeObj.__("Missing Fields") : "Missing Fields",
                    message: msg,
                    indicator: "red",
                });
            } else {
                (this as any).showAlert?.(
                    `Missing mandatory field(s): Row #${errors[0].rowIndex + 1} (${errors[0].label})`,
                    "red",
                    4
                );
            }
        }

        return { valid: errors.length === 0, errors };
    }

    /**
     * Sets or clears `cell_decorator` (`header` / `body`) on one, several, or all columns
     * from a table instance and immediately refreshes header and body decorators.
     */
    setColumnDecorator(
        target: string | string[] | null | undefined,
        decorator: ColumnCellDecorator | null,
        options?: { includeSelect?: boolean; includeSequence?: boolean; merge?: boolean }
    ): void {
        const isAll = target == null || target === "*";
        const targetSet =
            typeof target === "string"
                ? new Set([target])
                : Array.isArray(target)
                ? new Set(target)
                : null;
        const merge = options?.merge !== false;

        for (const col of this.store.columns) {
            if (!col) continue;
            if (isAll) {
                if (col.fieldname === "__row_select" && !options?.includeSelect) continue;
                if (col.fieldname === "sequence_number" && !options?.includeSequence) continue;
            } else if (!col.fieldname || !targetSet?.has(col.fieldname)) {
                continue;
            }

            if (decorator === null) {
                delete col.cell_decorator;
            } else if (merge && col.cell_decorator && typeof col.cell_decorator === "object") {
                col.cell_decorator = {
                    ...(col.cell_decorator as ColumnCellDecorator),
                    ...decorator,
                };
            } else {
                col.cell_decorator = { ...decorator };
            }
        }

        refreshHeaderDecorators(this.store);
        refreshCellDecorators(this.store);
    }

    /**
     * Sets or clears `get_query` on one or more columns from the table instance.
     */
    setQuery(
        fieldnameOrMap: string | Record<string, TableQuerySpec | null | undefined>,
        query?: TableQuerySpec | null
    ): this {
        const updates: Array<[string, TableQuerySpec | null | undefined]> =
            typeof fieldnameOrMap === "string"
                ? [[fieldnameOrMap, query]]
                : fieldnameOrMap && typeof fieldnameOrMap === "object"
                ? Object.entries(fieldnameOrMap)
                : [];

        for (const [fieldname, nextQuery] of updates) {
            if (!fieldname) continue;
            for (const list of [this.store.columns, this.store.report_columns]) {
                if (!Array.isArray(list)) continue;
                const col = list.find((c) => c && c.fieldname === fieldname);
                if (!col) continue;
                if (nextQuery === null || nextQuery === undefined) {
                    delete col.get_query;
                } else {
                    col.get_query = nextQuery;
                }
            }

            const activeEdit = this.store._activeEdit;
            if (activeEdit?.column?.fieldname === fieldname && activeEdit.control) {
                const resolved = resolveColumnGetQuery(this.store, activeEdit.column);
                activeEdit.control.get_query = resolved;
                if (activeEdit.control.df) {
                    activeEdit.control.df.get_query = resolved;
                }
            }
        }

        return this;
    }

    setColumnQuery(fieldname: string, query: TableQuerySpec | null | undefined): this {
        return this.setQuery(fieldname, query);
    }

    getQuery(fieldname: string): TableQuerySpec | undefined {
        const col = this.store.columns.find((c) => c && c.fieldname === fieldname);
        return resolveColumnGetQuery(this.store, col);
    }

    reorderBody(): void {
        reorderBody(this.store, this.bus);
    }

    _reapplyIndentCells(): void {
        reapplyIndentCells(this.store, this.bus);
    }

    updateTotalRow(): void {
        updateTotalRow(this.store);
    }

    formatCellValue(value: any, column: TableColumn, row: Record<string, any>, isEditable = false): string {
        return formatCellValue(value, column, row, isEditable);
    }

    formatCurrency(value: any): string {
        return formatCurrency(value);
    }

    _buildRowIndexMap(): void {
        this.store.buildRowIndexMap();
    }

    _rowElAt(index: number): HTMLElement | null {
        const row = this.store.originalData[index];
        return row ? (row as any).__tr || null : null;
    }

    computeHierarchy(): void {
        computeHierarchy(this.store.originalData);
    }

    buildForest(extractKey: ((row: Record<string, any>) => any) | null = null): TreeNode[] {
        return buildForest(this.store.originalData, this.store._originalIndexMap, extractKey);
    }

    flattenForest(forest: TreeNode[]): Record<string, any>[] {
        return flattenForest(forest);
    }

    toggleRow(row: Record<string, any>): void {
        toggleRow(this.store, this.bus, row);
    }

    expandAll(): void {
        expandAll(this.store, this.bus);
    }

    collapseAll(): void {
        collapseAll(this.store, this.bus);
    }

    hasActiveFilters(): boolean {
        return Object.values(this.store.filters).some(Boolean);
    }

    rowMatchesFilters(row: Record<string, any>): boolean {
        return rowMatchesFilters(this.store, row);
    }

    applyHighlights(): void {
        applyHighlights(this.store);
    }

    highlightTextNodes(element: HTMLElement, filterValue: string, matchCase = false): void {
        highlightTextNodes(element, filterValue, matchCase);
    }

    applyVisibility(): void {
        applyVisibility(this.store, this.bus);
    }

    showEmptyState(show: boolean): void {
        showEmptyState(this.store, show);
    }

    scheduleVisibilityUpdate(): void {
        scheduleVisibilityUpdate(this.store, this.bus);
    }

    hasAnyCaseToggle(): boolean {
        return Object.values(this.store.filterMatchCase).some(Boolean);
    }

    updateToggleIcons(): void {
        updateToggleIcons(this.store);
    }

    updateStats(visibleCount?: number): void {
        updateStats(this.store, visibleCount || 0);
    }

    setFilter(fieldname: string, value: string): void {
        setFilter(this.store, this.bus, fieldname, value);
    }

    setFilterMatchCase(fieldname: string, matchCase: boolean): void {
        setFilterMatchCase(this.store, this.bus, fieldname, matchCase);
    }

    clearFilters(): void {
        clearFilters(this.store, this.bus);
    }

    _getCollator(): Intl.Collator | null {
        return getCollator();
    }

    compareValues(a: any, b: any): number {
        return compareValues(a, b, this._getCollator());
    }

    _restoreScrollPosition(scrollTop?: number): void {
        if (scrollTop == null || !this.store.tbody) return;
        const prev = this.store.tbody.style.scrollBehavior;
        this.store.tbody.style.scrollBehavior = "auto";
        this.store.tbody.scrollTop = scrollTop;
        this.store.tbody.style.scrollBehavior = prev;
    }

    sortRows(fieldname: string, direction: "asc" | "desc"): void {
        this.closeHeaderMenu();
        sortRows(this.store, this.bus, fieldname, direction);
    }

    resetSort(): void {
        this.closeHeaderMenu();
        resetSort(this.store, this.bus);
    }

    getTotalPages(): number {
        return Math.ceil(this.store.totalEligibleRows / this.store.pageSize) || 1;
    }

    setPageSize(size: number): void {
        setPageSize(this.store, this.bus, size);
    }

    goToPage(page: number): void {
        goToPage(this.store, this.bus, page);
    }

    updatePaginationUI(): void {
        updatePaginationUI(this.store);
    }

    _setupScrollPagination(): void {
        setupScrollPagination(this.store, this.bus);
    }

    _handleScrollPagination(): void {
        handleScrollPagination(this.store, this.bus);
    }

    _resetPagination(scrollToTop = true): void {
        resetPagination(this.store, this.bus, scrollToTop);
    }

    saveColumnSettings(): void {
        saveColumnSettings(this.store);
    }

    getCacheColumns(): Promise<void> {
        return getCacheColumns(this.store);
    }

    applyCachedTableConfig(response: any): void {
        applyCachedTableConfig(this.store, response, this.bus);
    }
}
