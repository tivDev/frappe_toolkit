import { TableHeaderTable } from "./TableHeaderTable";
import { TableColumn } from "../types";
import {
    applyCellDecorator,
    addClasses,
    refreshCellDecorators,
    reorderBody,
    reapplyIndentCells,
    renderBody,
} from "../renderers/body";
import { updateTotalRow } from "../renderers/total-row";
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
import { formatCellValue, formatCurrency, compareValues, getCollator } from "../utils/format";

export class TableDataTable extends TableHeaderTable {

    renderBody(): void {
        renderBody(this.store, this.bus);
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

    refreshCellDecorators(): void {
        refreshCellDecorators(this.store);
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

    formatCellValue(value: any, column: TableColumn, row: Record<string, any>): string {
        return formatCellValue(value, column, row);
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
        updateStats(this.store, visibleCount);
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
