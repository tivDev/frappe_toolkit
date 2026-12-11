import {
    TableColumn,
    MyChildTableOptions,
    CustomButtonOption,
    AdditionalHeaderRow,
    SortState,
    ResizeState,
} from "../types";
import { EventBus } from "../bus";
import { TableStore } from "../state/store";
import { DEFAULT_PAGE_SIZES, EVENTS } from "../constants";

import { initRenderSubscriber, ensureResizeStyles } from "../subscribers/render.subscriber";
import { initVisibilitySubscriber } from "../subscribers/visibility.subscriber";
import { initPaginationSubscriber } from "../subscribers/pagination.subscriber";
import { initSelectionSubscriber } from "../subscribers/selection.subscriber";
import { initPersistenceSubscriber } from "../subscribers/persistence.subscriber";
import { closeColumnSettingsMenu, toggleColumnSettingsMenu } from "../renderers/column-settings";
import { refreshToolbarOptions, renderCustomToolbarButtons } from "../utils/toolbar-options";

export class BaseTable {
    bus: EventBus;
    store: TableStore;

    constructor(options: Partial<MyChildTableOptions> = {}) {
        this.bus = new EventBus();
        this.store = new TableStore(options, this);
    }

    initSubscribers(): void {
        initRenderSubscriber(this.store, this.bus);
        initVisibilitySubscriber(this.store, this.bus);
        initPaginationSubscriber(this.store, this.bus);
        initSelectionSubscriber(this.store, this.bus);
        initPersistenceSubscriber(this.store, this.bus);
    }

    get report_name(): string { return this.store.report_name; }
    set report_name(v: string) { this.store.report_name = v; }

    get doctype(): string { return this.store.doctype; }
    set doctype(v: string) { this.store.doctype = v; }

    get container(): HTMLElement | null { return this.store.container; }
    set container(v: HTMLElement | null) { this.store.container = v; }

    get toolbar(): HTMLElement | null { return this.store.toolbar; }
    set toolbar(v: HTMLElement | null) { this.store.toolbar = v; }

    get parent(): HTMLElement | null { return this.store.parent; }
    set parent(v: HTMLElement | null) { this.store.parent = v; }

    get statsBar(): HTMLElement | null { return this.store.statsBar; }
    set statsBar(v: HTMLElement | null) { this.store.statsBar = v; }

    get columns(): TableColumn[] { return this.store.columns; }
    set columns(v: TableColumn[]) { this.store.columns = v; }

    get customButtons(): CustomButtonOption[] { return this.store.customButtons; }
    set customButtons(v: CustomButtonOption[]) { this.store.customButtons = v; }

    get originalData(): Record<string, any>[] { return this.store.originalData; }
    set originalData(v: Record<string, any>[]) { this.store.originalData = v; }

    get lastRow(): Record<string, any> | undefined { return this.store.lastRow; }
    set lastRow(v: Record<string, any> | undefined) { this.store.lastRow = v; }

    get indent_report(): boolean { return this.store.indent_report; }
    set indent_report(v: boolean) { this.store.indent_report = v; }

    get indent_field(): string | undefined { return this.store.indent_field; }
    set indent_field(v: string | undefined) { this.store.indent_field = v; }

    get disableColumnAction(): boolean { return this.store.disableColumnAction; }
    set disableColumnAction(v: boolean) { this.store.disableColumnAction = v; }

    get disableColumnMove(): boolean { return this.store.disableColumnMove; }
    set disableColumnMove(v: boolean) { this.store.disableColumnMove = v; }

    get disableSort(): boolean { return this.store.disableSort; }
    set disableSort(v: boolean) { this.store.disableSort = v; }

    get disableFreeze(): boolean { return this.store.disableFreeze; }
    set disableFreeze(v: boolean) { this.store.disableFreeze = v; }

    get disableRemove(): boolean { return this.store.disableRemove; }
    set disableRemove(v: boolean) { this.store.disableRemove = v; }

    get filters(): Record<string, string> { return this.store.filters; }
    set filters(v: Record<string, string>) { this.store.filters = v; }

    get filterMatchCase(): Record<string, boolean> { return this.store.filterMatchCase; }
    set filterMatchCase(v: Record<string, boolean>) { this.store.filterMatchCase = v; }

    get collapsed(): WeakSet<Record<string, any>> { return this.store.collapsed; }
    set collapsed(v: WeakSet<Record<string, any>>) { this.store.collapsed = v; }

    get sortState(): SortState | null { return this.store.sortState; }
    set sortState(v: SortState | null) { this.store.sortState = v; }

    get paginationEnabled(): boolean { return this.store.paginationEnabled; }
    set paginationEnabled(v: boolean) { this.store.paginationEnabled = v; }

    get pageSize(): number { return this.store.pageSize; }
    set pageSize(v: number) { this.store.pageSize = v; }

    get currentPage(): number { return this.store.currentPage; }
    set currentPage(v: number) { this.store.currentPage = v; }

    get totalEligibleRows(): number { return this.store.totalEligibleRows; }
    set totalEligibleRows(v: number) { this.store.totalEligibleRows = v; }

    get visibleRowCount(): number { return this.store.visibleRowCount; }
    set visibleRowCount(v: number) { this.store.visibleRowCount = v; }

    get toolbar_right(): boolean { return this.store.toolbar_right; }
    set toolbar_right(v: boolean) { this.store.toolbar_right = v; }

    get toolbarRight(): boolean { return this.store.toolbarRight; }
    set toolbarRight(v: boolean) { this.store.toolbarRight = v; }

    get remove_toolbar_right(): boolean { return this.store.remove_toolbar_right; }
    set remove_toolbar_right(v: boolean) { this.store.remove_toolbar_right = v; }

    get hide_toolbar_right(): boolean { return this.store.hide_toolbar_right; }
    set hide_toolbar_right(v: boolean) { this.store.hide_toolbar_right = v; }

    get sequence_column(): any { return this.store.sequence_column; }
    set sequence_column(v: any) { this.store.sequence_column = v; }

    get sequence_cell_decorator(): any { return this.store.sequence_cell_decorator; }
    set sequence_cell_decorator(v: any) { this.store.sequence_cell_decorator = v; }

    get table(): HTMLElement | null { return this.store.table; }
    set table(v: HTMLElement | null) { this.store.table = v; }

    get tbody(): HTMLElement | null { return this.store.tbody; }
    set tbody(v: HTMLElement | null) { this.store.tbody = v; }

    get headerRow(): HTMLElement | null { return this.store._headerRow; }
    set headerRow(v: HTMLElement | null) { this.store._headerRow = v; }

    get totalRowContainer(): HTMLElement | null { return this.store.totalRowContainer; }
    set totalRowContainer(v: HTMLElement | null) { this.store.totalRowContainer = v; }

    get resizeObserver(): ResizeObserver | null { return this.store.resizeObserver; }
    set resizeObserver(v: ResizeObserver | null) { this.store.resizeObserver = v; }

    get resizing(): boolean { return Boolean(this.store._resizeState); }

    get rowResizing(): boolean { return Boolean(this.store._rowResizeState); }

    get activeHeaderMenu(): HTMLElement | null { return (this.store as any)._headerMenu || null; }
    set activeHeaderMenu(v: HTMLElement | null) { (this.store as any)._headerMenu = v; }

    get activeMenuBtn(): HTMLElement | null { return (this.store as any)._headerMenuAnchor || null; }
    set activeMenuBtn(v: HTMLElement | null) { (this.store as any)._headerMenuAnchor = v; }

    get activeMenuCol(): TableColumn | null { return (this.store as any)._headerMenuCol || null; }
    set activeMenuCol(v: TableColumn | null) { (this.store as any)._headerMenuCol = v; }

    get activeMenuTh(): HTMLElement | null { return (this.store as any)._headerMenuTh || null; }
    set activeMenuTh(v: HTMLElement | null) { (this.store as any)._headerMenuTh = v; }

    get report_columns(): TableColumn[] { return this.store.report_columns; }
    set report_columns(v: TableColumn[]) { this.store.report_columns = v; }

    get table_config(): any { return this.store.cachedTableConfig; }
    set table_config(v: any) { this.store.cachedTableConfig = v; }

    get cachedTableConfig(): any { return this.store.cachedTableConfig; }
    set cachedTableConfig(v: any) { this.store.cachedTableConfig = v; }

    get getCacheTable(): boolean { return this.store.getCacheTable; }
    set getCacheTable(v: boolean) { this.store.getCacheTable = v; }

    get additionalHeaderRows(): AdditionalHeaderRow[] { return this.store.additionalHeaderRows; }
    set additionalHeaderRows(v: AdditionalHeaderRow[]) { this.store.additionalHeaderRows = v; }

    get _additionalHeaderRowsInput(): AdditionalHeaderRow[] { return this.store._additionalHeaderRowsInput; }
    set _additionalHeaderRowsInput(v: AdditionalHeaderRow[]) { this.store._additionalHeaderRowsInput = v; }

    get _additionalHeaderStartIndex(): number { return this.store._additionalHeaderStartIndex; }
    set _additionalHeaderStartIndex(v: number) { this.store._additionalHeaderStartIndex = v; }

    get _headerRow(): HTMLElement | null { return this.store._headerRow; }
    set _headerRow(v: HTMLElement | null) { this.store._headerRow = v; }

    get _additionalHeaderRowEls(): HTMLElement[] { return this.store._additionalHeaderRowEls; }
    set _additionalHeaderRowEls(v: HTMLElement[]) { this.store._additionalHeaderRowEls = v; }

    get _headerRowspanOverlays(): HTMLElement[] { return this.store._headerRowspanOverlays; }
    set _headerRowspanOverlays(v: HTMLElement[]) { this.store._headerRowspanOverlays = v; }

    get _headerRowspanWarnings(): Set<string> { return this.store._headerRowspanWarnings; }
    set _headerRowspanWarnings(v: Set<string>) { this.store._headerRowspanWarnings = v; }

    get _columnByFieldname(): Map<string, TableColumn> { return this.store._columnByFieldname; }
    set _columnByFieldname(v: Map<string, TableColumn>) { this.store._columnByFieldname = v; }

    get _originalOrder(): Record<string, any>[] { return this.store._originalOrder; }
    set _originalOrder(v: Record<string, any>[]) { this.store._originalOrder = v; }

    get _originalIndexMap(): Map<Record<string, any>, number> { return this.store._originalIndexMap; }
    set _originalIndexMap(v: Map<Record<string, any>, number>) { this.store._originalIndexMap = v; }

    get _selection(): any { return this.store._selection; }
    set _selection(v: any) { this.store._selection = v; }

    get _selectionCells(): HTMLElement[] { return this.store._selectionCells; }
    set _selectionCells(v: HTMLElement[]) { this.store._selectionCells = v; }

    get _rowIndexMap(): WeakMap<HTMLElement, number> { return this.store._rowIndexMap; }
    set _rowIndexMap(v: WeakMap<HTMLElement, number>) { this.store._rowIndexMap = v; }

    get _docPointerDownHandler(): ((e: PointerEvent) => void) | null { return this.store._docPointerDownHandler; }
    set _docPointerDownHandler(v: ((e: PointerEvent) => void) | null) { this.store._docPointerDownHandler = v; }

    get _emptyEl(): HTMLElement | null { return this.store._emptyEl; }
    set _emptyEl(v: HTMLElement | null) { this.store._emptyEl = v; }

    get _visibilityRaf(): number | null { return this.store._visibilityRaf; }
    set _visibilityRaf(v: number | null) { this.store._visibilityRaf = v; }

    get _resizeState(): ResizeState | null { return this.store._resizeState; }
    set _resizeState(v: ResizeState | null) { this.store._resizeState = v; }

    get _dragSourceEl(): HTMLElement | null { return this.store._dragSourceEl; }
    set _dragSourceEl(v: HTMLElement | null) { this.store._dragSourceEl = v; }

    get _currentDropTarget(): HTMLElement | null { return this.store._currentDropTarget; }
    set _currentDropTarget(v: HTMLElement | null) { this.store._currentDropTarget = v; }

    get _marchingAntsEl(): HTMLElement | null { return this.store._marchingAntsEl; }
    set _marchingAntsEl(v: HTMLElement | null) { this.store._marchingAntsEl = v; }

    get _marchingAntsTimer(): any { return this.store._marchingAntsTimer; }
    set _marchingAntsTimer(v: any) { this.store._marchingAntsTimer = v; }

    get _horizontalScrollHandler(): ((e: Event) => void) | null { return this.store._horizontalScrollHandler; }
    set _horizontalScrollHandler(v: ((e: Event) => void) | null) { this.store._horizontalScrollHandler = v; }

    get _horizontalScrollHandlerEl(): HTMLElement | null { return this.store._horizontalScrollHandlerEl; }
    set _horizontalScrollHandlerEl(v: HTMLElement | null) { this.store._horizontalScrollHandlerEl = v; }

    get report_table_config(): any { return this.store.report_table_config; }
    set report_table_config(v: any) { this.store.report_table_config = v; }

    get collapse_all(): boolean { return this.store.collapse_all; }
    set collapse_all(v: boolean) { this.store.collapse_all = v; }

    get _pageSizeSelect(): HTMLSelectElement | null { return this.store._pageSizeSelect; }
    set _pageSizeSelect(v: HTMLSelectElement | null) { this.store._pageSizeSelect = v; }

    get _pageInfoEl(): HTMLElement | null { return this.store._pageInfoEl; }
    set _pageInfoEl(v: HTMLElement | null) { this.store._pageInfoEl = v; }

    get _pagePrevBtn(): HTMLButtonElement | null { return this.store._pagePrevBtn; }
    set _pagePrevBtn(v: HTMLButtonElement | null) { this.store._pagePrevBtn = v; }

    get _pageNextBtn(): HTMLButtonElement | null { return this.store._pageNextBtn; }
    set _pageNextBtn(v: HTMLButtonElement | null) { this.store._pageNextBtn = v; }

    get _pageFirstBtn(): HTMLButtonElement | null { return this.store._pageFirstBtn; }
    set _pageFirstBtn(v: HTMLButtonElement | null) { this.store._pageFirstBtn = v; }

    get _pageLastBtn(): HTMLButtonElement | null { return this.store._pageLastBtn; }
    set _pageLastBtn(v: HTMLButtonElement | null) { this.store._pageLastBtn = v; }

    get totalRowsEl(): HTMLElement | null { return this.store.totalRowsEl; }
    set totalRowsEl(v: HTMLElement | null) { this.store.totalRowsEl = v; }

    get visibleRowsEl(): HTMLElement | null { return this.store.visibleRowsEl; }
    set visibleRowsEl(v: HTMLElement | null) { this.store.visibleRowsEl = v; }

    get selectedCountEl(): HTMLElement | null { return this.store.selectedCountEl; }
    set selectedCountEl(v: HTMLElement | null) { this.store.selectedCountEl = v; }

    get selectedSumEl(): HTMLElement | null { return this.store.selectedSumEl; }
    set selectedSumEl(v: HTMLElement | null) { this.store.selectedSumEl = v; }

    get selectedDiffEl(): HTMLElement | null { return this.store.selectedDiffEl; }
    set selectedDiffEl(v: HTMLElement | null) { this.store.selectedDiffEl = v; }

    get selectedAvgEl(): HTMLElement | null { return this.store.selectedAvgEl; }
    set selectedAvgEl(v: HTMLElement | null) { this.store.selectedAvgEl = v; }

    get selectedMinEl(): HTMLElement | null { return this.store.selectedMinEl; }
    set selectedMinEl(v: HTMLElement | null) { this.store.selectedMinEl = v; }

    get selectedMaxEl(): HTMLElement | null { return this.store.selectedMaxEl; }
    set selectedMaxEl(v: HTMLElement | null) { this.store.selectedMaxEl = v; }

    mount(): void {
        this.ensureResizeStyles();
        if (this.store.container) {
            this.store.container.classList.add("my-child-table-container");
            this.store.container.replaceChildren();

            this.parent = this.createTableWrapper();

            if (this.store.show_toolbar) {
                this.toolbar = this.createToolbar();
                this.store.container.appendChild(this.toolbar);
            }

            this.store.container.appendChild(this.parent);

            if (this.store.show_stats_bar) {
                this.statsBar = this.createStatsBar();
                this.store.container.appendChild(this.statsBar);
            }
        }

        this.init();
    }

    beforeInitialRender(): void {}

    init(): void {
        Promise.resolve()
            .then(() => {
                if (this.cachedTableConfig) {
                    return (this as any).applyCachedTableConfig(this.cachedTableConfig);
                }
                if (this.getCacheTable) {
                    return (this as any).getCacheColumns();
                }
            })
            .then(
                () => {
                    this.beforeInitialRender();
                    this.render();
                },
                (error) => {
                    console.error("Unable to load saved table settings:", error);
                    this.beforeInitialRender();
                    this.render();
                }
            );
    }

    render(): void {
        this.bus.emit(EVENTS.RENDER);
    }

    ensureResizeStyles(): void {
        ensureResizeStyles();
    }

    createToolbar(): HTMLElement {
        const toolbar = document.createElement("div");
        toolbar.className = "toolbar my-child-table-toolbar";

        const availableSizes = Array.isArray((this.store as any).pageSizes)
            ? (this.store as any).pageSizes
            : DEFAULT_PAGE_SIZES;
        const sizes = [...availableSizes];
        if (!sizes.includes(this.store.pageSize)) sizes.push(this.store.pageSize);
        sizes.sort((a, b) => a - b);

        const pageSizeOptions = sizes
            .map((n) => `<option value="${n}"${n === this.store.pageSize ? " selected" : ""}>${n}</option>`)
            .join("");

        const paginationMarkup = (this.store.paginationEnabled && !this.store.toolbar_right)
            ? `
            <div class="toolbar-right">
                <div class="my-child-table-pagination-controls">
                    <button type="button" class="btn btn-xs btn-default" data-page-action="first" title="First Page">
                        <i class="fa fa-angle-double-left" aria-hidden="true"></i>
                    </button>
                    <button type="button" class="btn btn-xs btn-default" data-page-action="prev" title="Previous Page">
                        <i class="fa fa-angle-left" aria-hidden="true"></i>
                    </button>
                    <span class="my-child-table-page-info">Page 1 / 1</span>
                    <button type="button" class="btn btn-xs btn-default" data-page-action="next" title="Next Page">
                        <i class="fa fa-angle-right" aria-hidden="true"></i>
                    </button>
                    <button type="button" class="btn btn-xs btn-default" data-page-action="last" title="Last Page">
                        <i class="fa fa-angle-double-right" aria-hidden="true"></i>
                    </button>
                </div>
                <div class="my-child-table-page-size-wrapper">
                    <label class="my-child-table-pagination-label">Page Size:
                        <select class="my-child-table-page-size">${pageSizeOptions}</select>
                    </label>
                </div>
            </div>`
            : "";

        const rowActionButtons = `
            ${this.store.allow_add_row ? `
            <button type="button" class="btn btn-sm btn-primary mr-1" data-my-child-table-action="add-row">
                <i class="fa fa-plus" aria-hidden="true"></i> Add Row
            </button>` : ""}
        `;

        const indentButtons = `
            <button type="button" class="btn btn-sm btn-default mr-1" data-my-child-table-action="expand-all">
                <i class="fa fa-expand" aria-hidden="true"></i> Expand All
            </button>
            <button type="button" class="btn btn-sm btn-default mr-1" data-my-child-table-action="collapse-all">
                <i class="fa fa-compress" aria-hidden="true"></i> Collapse All
            </button>`;

        const copyButtons = `
            <button type="button" class="btn btn-sm btn-default mr-1" data-my-child-table-action="copy-all">
                <i class="fa fa-clone" aria-hidden="true"></i> Copy All
            </button>
            <button type="button" class="btn btn-sm btn-default mr-1" data-my-child-table-action="copy-visible">
                <i class="fa fa-clone" aria-hidden="true"></i> Copy Visible
            </button>
            ${this.store.allow_paste ? `
            <button type="button" class="btn btn-sm btn-default mr-1" data-my-child-table-action="paste" title="Paste from Clipboard (Ctrl+V)">
                <i class="fa fa-clipboard" aria-hidden="true"></i> Paste
            </button>` : ""}`;

        const columnSettingsButton = `
            <button type="button" class="btn btn-sm btn-default my-child-table-col-settings-btn" data-my-child-table-action="column-settings" title="More Options" aria-label="More Options">
                <i class="fa fa-ellipsis-h" aria-hidden="true"></i>
            </button>`;

        toolbar.innerHTML = `
            <div class="toolbar-left">
                ${rowActionButtons}
                ${indentButtons}
                ${copyButtons}
                <button type="button" class="btn btn-sm btn-default mr-1" data-my-child-table-action="clear-filters">
                    <i class="fa fa-filter" aria-hidden="true"></i> Clear Filters
                </button>
                <div class="custom-buttons"></div>
            </div>
            <div class="toolbar-end">
                ${paginationMarkup}
                ${columnSettingsButton}
            </div>
        `;

        this.store._columnSettingsBtn = toolbar.querySelector(
            '[data-my-child-table-action="column-settings"]'
        ) as HTMLButtonElement | null;
        this.store._columnSettingsBtn?.addEventListener("click", (e) => {
            e.stopPropagation();
            if (this.store._columnSettingsBtn) {
                toggleColumnSettingsMenu(this.store, this.bus, this.store._columnSettingsBtn);
            }
        });

        toolbar
            .querySelector('[data-my-child-table-action="add-row"]')
            ?.addEventListener("click", (e) => {
                e.stopPropagation();
                (this as any).addRow();
            });

        this.store.toolbar = toolbar;
        renderCustomToolbarButtons(this.store);
        refreshToolbarOptions(this.store);

        toolbar
            .querySelector('[data-my-child-table-action="expand-all"]')
            ?.addEventListener("click", (e) => {
                e.stopPropagation();
                (this as any).expandAll();
            });

        toolbar
            .querySelector('[data-my-child-table-action="collapse-all"]')
            ?.addEventListener("click", (e) => {
                e.stopPropagation();
                (this as any).collapseAll();
            });

        toolbar
            .querySelector('[data-my-child-table-action="clear-filters"]')
            ?.addEventListener("click", (e) => {
                e.stopPropagation();
                (this as any).clearFilters();
            });

        toolbar
            .querySelector('[data-my-child-table-action="copy-all"]')
            ?.addEventListener("click", (e) => {
                e.stopPropagation();
                (this as any).copyAllRows();
            });

        toolbar
            .querySelector('[data-my-child-table-action="copy-visible"]')
            ?.addEventListener("click", (e) => {
                e.stopPropagation();
                (this as any).copyVisibleRows();
            });

        toolbar
            .querySelector('[data-my-child-table-action="paste"]')
            ?.addEventListener("click", (e) => {
                e.stopPropagation();
                (this as any).pasteFromClipboard();
            });

        if (this.store.paginationEnabled && !this.store.toolbar_right) {
            const pag = toolbar.querySelector(".toolbar-right") as HTMLElement | null;
            if (pag) {
                this._pageSizeSelect = pag.querySelector(".my-child-table-page-size") as HTMLSelectElement | null;
                if (this._pageSizeSelect) {
                    this._pageSizeSelect.addEventListener("change", (e) =>
                        (this as any).setPageSize(Number((e.target as HTMLSelectElement).value))
                    );
                }

                pag.querySelectorAll("[data-page-action]").forEach((btn) => {
                    btn.addEventListener("click", () => {
                        const action = (btn as HTMLElement).dataset.pageAction;
                        if (action === "first") (this as any).goToPage(1);
                        else if (action === "prev") (this as any).goToPage(this.store.currentPage - 1);
                        else if (action === "next") (this as any).goToPage(this.store.currentPage + 1);
                        else if (action === "last") (this as any).goToPage((this as any).getTotalPages());
                    });
                });

                this._pageInfoEl = pag.querySelector(".my-child-table-page-info") as HTMLElement | null;
                this._pagePrevBtn = pag.querySelector('[data-page-action="prev"]') as HTMLButtonElement | null;
                this._pageNextBtn = pag.querySelector('[data-page-action="next"]') as HTMLButtonElement | null;
                this._pageFirstBtn = pag.querySelector('[data-page-action="first"]') as HTMLButtonElement | null;
                this._pageLastBtn = pag.querySelector('[data-page-action="last"]') as HTMLButtonElement | null;
            }
        }

        return toolbar;
    }

    toggleToolbarRight(remove = true): void {
        if (!this.toolbar) return;
        const pag = this.toolbar.querySelector(".toolbar-right") as HTMLElement | null;
        if (pag) {
            pag.style.display = remove ? "none" : "";
        }
    }

    createTableWrapper(): HTMLElement {
        const tableWrapper = document.createElement("div");
        tableWrapper.className = "table-wrapper";
        tableWrapper.style.overflowX = "auto";
        return tableWrapper;
    }

    createStatsBar(): HTMLElement {
        const statsBar = document.createElement("div");
        statsBar.className = "stats-bar my-child-table-stats-bar";
        statsBar.innerHTML = `
            <div class="stats-bar-stats">
                <div class="stat-item" title="Click to copy"><span>Total Rows:</span> <span class="stat-total-rows">0</span></div>
                <div class="stat-item" title="Click to copy"><span>Visible Rows:</span> <span class="stat-visible-rows">0</span></div>
                <div class="stat-item" title="Click to copy"><span>Selected Cells:</span> <span class="stat-selected-count">0</span></div>
                <div class="stat-item" title="Click to copy"><span>Sum:</span> <span class="stat-selected-sum">0.00</span></div>
                <div class="stat-item" title="Click to copy"><span>Diff:</span> <span class="stat-selected-diff">0.00</span></div>
                <div class="stat-item" title="Click to copy"><span>Avg:</span> <span class="stat-selected-avg">0.00</span></div>
                <div class="stat-item" title="Click to copy"><span>Min:</span> <span class="stat-selected-min">0.00</span></div>
                <div class="stat-item" title="Click to copy"><span>Max:</span> <span class="stat-selected-max">0.00</span></div>
            </div>
        `;

        statsBar.addEventListener("click", (e) => {
            const item = (e.target as HTMLElement | null)?.closest(".stat-item") as HTMLElement | null;
            if (!item) return;
            const values = item.querySelectorAll("span");
            const textToCopy = values.length > 1 ? values[values.length - 1].textContent || "" : item.textContent?.trim() || "";
            if (typeof (this as any)._writeTextToClipboard === "function") {
                (this as any)._writeTextToClipboard(textToCopy, "Copied: {0}", [textToCopy]).then((copied: boolean) => {
                    if (!copied) return;
                    const originalTitle = item.getAttribute("title");
                    item.setAttribute("title", typeof __ === "function" ? __("Copied!") : "Copied!");
                    setTimeout(() => {
                        if (originalTitle) item.setAttribute("title", originalTitle);
                        else item.removeAttribute("title");
                    }, 1200);
                });
            }
        });

        this.store.totalRowsEl = statsBar.querySelector(".stat-total-rows");
        this.store.visibleRowsEl = statsBar.querySelector(".stat-visible-rows");

        this.store.selectedCountEl = statsBar.querySelector(".stat-selected-count");
        this.store.selectedSumEl = statsBar.querySelector(".stat-selected-sum");
        this.store.selectedDiffEl = statsBar.querySelector(".stat-selected-diff");
        this.store.selectedAvgEl = statsBar.querySelector(".stat-selected-avg");
        this.store.selectedMinEl = statsBar.querySelector(".stat-selected-min");
        this.store.selectedMaxEl = statsBar.querySelector(".stat-selected-max");

        return statsBar;
    }

    destroy(): void {
        closeColumnSettingsMenu(this.store);
        this.bus.emit(EVENTS.DESTROY);
        if (this.store.container) {
            this.store.container.replaceChildren();
        }
    }

    showAlert(message: string, indicator: "green" | "red" | "orange" | "blue" = "green", time = 5, args: any[] = []): void {
        if (typeof frappe !== "undefined" && frappe.show_alert) {
            const translated = typeof __ === "function" ? __(message, args) : message;
            frappe.show_alert({ message: translated, indicator }, time);
        }
    }
}
