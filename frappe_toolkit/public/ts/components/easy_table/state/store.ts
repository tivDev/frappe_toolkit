import { DEFAULT_PAGE_SIZE } from "../constants";
import { computeHierarchy } from "../utils/hierarchy";
import {
    TableColumn,
    EasyTableOptions,
    CustomButtonOption,
    AdditionalHeaderRow,
    SortState,
    ResizeState,
} from "../types";

export interface SelectionRange {
    r1: number;
    r2: number;
    c1: number;
    c2: number;
}

export interface SelectionCoordState {
    anchorRow: number;
    anchorCol: number;
    focusRow: number;
    focusCol: number;
}

export class TableStore {
    tableInstance: any;

    report_name: string;
    doctype: string;
    container: HTMLElement | null;
    customButtons: CustomButtonOption[];

    originalData: Record<string, any>[];
    lastRow: Record<string, any> | undefined;
    indent_report: boolean;
    columns: TableColumn[];
    report_columns: TableColumn[];
    indent_field?: string;

    sequence_column: any;
    sequence_cell_decorator: any;

    disableColumnAction: boolean;
    disableColumnMove: boolean;
    disableSort: boolean;
    disableFreeze: boolean;
    disableRemove: boolean;

    toolbar_right: boolean;
    toolbarRight: boolean;
    remove_toolbar_right: boolean;
    hide_toolbar_right: boolean;

    filters: Record<string, string>;
    filterMatchCase: Record<string, boolean>;

    collapse_all: boolean;
    collapseAll: boolean;
    collapsed: WeakSet<Record<string, any>>;

    _columnByFieldname: Map<string, TableColumn>;
    sortState: SortState | null;
    _originalOrder: Record<string, any>[];
    _originalIndexMap: Map<Record<string, any>, number>;

    _additionalHeaderRowsInput: AdditionalHeaderRow[];
    _additionalHeaderStartIndex: number;
    additionalHeaderRows: any[];
    _additionalHeaderRowEls: HTMLElement[];
    _headerRowspanOverlays: HTMLElement[];
    _headerRowspanWarnings: Set<string>;

    paginationEnabled: boolean;
    pageSize: number;
    currentPage: number;
    totalEligibleRows: number;
    visibleRowCount: number;
    paginationJumpInProgress: boolean;

    _selection: SelectionCoordState | null;
    _selectionCells: HTMLElement[];
    _rowIndexMap: WeakMap<HTMLElement, number>;

    _resizeState: ResizeState | null;
    _resizeListeners: { onMove: (e: PointerEvent) => void; onUp: (e: PointerEvent) => void } | null;
    _dragSourceIndex: number | null;
    _dragSourceEl: HTMLElement | null;
    _currentDropTarget: HTMLElement | null;

    _headerMenu: HTMLElement | null;
    _headerMenuAnchor: HTMLElement | null;
    _headerMenuOutsideHandler: ((e: MouseEvent) => void) | null;
    _headerMenuScrollHandler: (() => void) | null;
    _headerMenuResizeHandler: (() => void) | null;

    _marchingAntsEl: HTMLElement | null;
    _marchingAntsTimer: any;

    _visibilityRaf: number | null;
    _scrollPaginationRaf: number | null;
    _scrollPaginationHandler: ((e: Event) => void) | null;
    _scrollPaginationHandlerEl: HTMLElement | null;
    _horizontalScrollHandler: ((e: Event) => void) | null;
    _horizontalScrollHandlerEl: HTMLElement | null;
    _docPointerDownHandler: ((e: PointerEvent) => void) | null;
    _dragMoveHandler: ((e: PointerEvent) => void) | null;
    _dragUpHandler: ((e: PointerEvent) => void) | null;
    resizeObserver: ResizeObserver | null;
    _collator: Intl.Collator | null | undefined;

    report_table_config: any;
    getCacheTable: boolean;
    cachedTableConfig: any;

    toolbar: HTMLElement | null;
    parent: HTMLElement | null;
    statsBar: HTMLElement | null;
    table: HTMLElement | null;
    tbody: HTMLElement | null;
    _headerRow: HTMLElement | null;
    totalRowContainer: HTMLElement | null;
    _emptyEl: HTMLElement | null;

    totalRowsEl: HTMLElement | null;
    visibleRowsEl: HTMLElement | null;
    selectedCountEl: HTMLElement | null;
    selectedSumEl: HTMLElement | null;
    selectedDiffEl: HTMLElement | null;
    selectedAvgEl: HTMLElement | null;
    selectedMinEl: HTMLElement | null;
    selectedMaxEl: HTMLElement | null;

    _pageInfoEl: HTMLElement | null;
    _pagePrevBtn: HTMLButtonElement | null;
    _pageNextBtn: HTMLButtonElement | null;
    _pageFirstBtn: HTMLButtonElement | null;
    _pageLastBtn: HTMLButtonElement | null;
    _pageSizeSelect: HTMLSelectElement | null;

    constructor(options: Partial<EasyTableOptions> = {}, tableInstance: any = null) {
        this.tableInstance = tableInstance;

        this.report_name = options.report_name || "";
        this.doctype = options.doctype || "";
        this.container = (options.parent as HTMLElement) || null;
        this.customButtons = Array.isArray(options.custom_button) ? options.custom_button : [];

        this.originalData = options.data || [];
        this.lastRow = this.originalData[this.originalData.length - 1];

        this.indent_report = this.originalData.some(
            (row) =>
                row &&
                Object.prototype.hasOwnProperty.call(row, "indent") &&
                row.indent !== null &&
                row.indent !== undefined &&
                row.indent !== ""
        );

        this.columns = [...(options.columns || [])];
        this.report_columns = (options.report_columns || options.columns || []).map((col) => ({ ...col }));
        this.indent_field = this.columns[0]?.fieldname;

        this.sequence_column = (options as any).sequence_column || null;
        this.sequence_cell_decorator = (options as any).sequence_cell_decorator || null;

        this.disableColumnAction = options.disableColumnAction !== false;
        this.disableColumnMove = options.disableColumnMove === true;
        this.disableSort = options.disableSort === true;
        this.disableFreeze = options.disableFreeze === true;
        this.disableRemove = options.disableRemove === true;

        const pagOpts = options.pagination || {};
        let removeToolbarRight = true;
        if (options.toolbar_right !== undefined) {
            removeToolbarRight = Boolean(options.toolbar_right);
        } else if ((options as any).toolbarRight !== undefined) {
            removeToolbarRight = Boolean((options as any).toolbarRight);
        } else if ((options as any).remove_toolbar_right !== undefined) {
            removeToolbarRight = Boolean((options as any).remove_toolbar_right);
        } else if ((options as any).removeToolbarRight !== undefined) {
            removeToolbarRight = Boolean((options as any).removeToolbarRight);
        } else if ((options as any).hide_toolbar_right !== undefined) {
            removeToolbarRight = Boolean((options as any).hide_toolbar_right);
        } else if ((options as any).hideToolbarRight !== undefined) {
            removeToolbarRight = Boolean((options as any).hideToolbarRight);
        } else if ((options as any).show_toolbar_right !== undefined) {
            removeToolbarRight = !(options as any).show_toolbar_right;
        } else if ((options as any).showToolbarRight !== undefined) {
            removeToolbarRight = !(options as any).showToolbarRight;
        } else if ((pagOpts as any).toolbar_right !== undefined) {
            removeToolbarRight = Boolean((pagOpts as any).toolbar_right);
        } else if ((pagOpts as any).toolbarRight !== undefined) {
            removeToolbarRight = Boolean((pagOpts as any).toolbarRight);
        } else if ((pagOpts as any).remove_toolbar_right !== undefined) {
            removeToolbarRight = Boolean((pagOpts as any).remove_toolbar_right);
        } else if ((pagOpts as any).hide_toolbar_right !== undefined) {
            removeToolbarRight = Boolean((pagOpts as any).hide_toolbar_right);
        } else if ((pagOpts as any).show_toolbar_right !== undefined) {
            removeToolbarRight = !(pagOpts as any).show_toolbar_right;
        }

        this.toolbar_right = removeToolbarRight;
        this.toolbarRight = removeToolbarRight;
        this.remove_toolbar_right = removeToolbarRight;
        this.hide_toolbar_right = removeToolbarRight;

        this.filters = {};
        this.filterMatchCase = {};

        const collapseAllSetting =
            (options as any).collapse_all !== undefined
                ? (options as any).collapse_all
                : (options as any).collapseAll !== undefined
                ? (options as any).collapseAll
                : (options as any).additional_settings?.collapse_all !== undefined
                ? (options as any).additional_settings.collapse_all
                : options.table_config?.additional_settings?.collapse_all !== undefined
                ? options.table_config.additional_settings.collapse_all
                : false;

        this.collapse_all = Boolean(collapseAllSetting);
        this.collapseAll = this.collapse_all;

        this.collapsed = new WeakSet();

        if (this.indent_report) {
            computeHierarchy(this.originalData);
            if (this.collapse_all) {
                for (const row of this.originalData) {
                    if (row && row.__hasChildren) {
                        this.collapsed.add(row);
                    }
                }
            }
        }

        this._columnByFieldname = new Map();
        this.rebuildColumnMap();

        this.sortState = null;
        this._originalOrder = this.originalData.slice();
        this._originalIndexMap = new Map();
        this._originalOrder.forEach((row, i) => this._originalIndexMap.set(row, i));

        this._additionalHeaderRowsInput = options.additional_header_rows || [];
        this._additionalHeaderStartIndex = Math.max(
            0,
            Number.isFinite(Number(options.additional_header_start_index))
                ? Math.floor(Number(options.additional_header_start_index))
                : 1
        );
        this.additionalHeaderRows = [];
        this._additionalHeaderRowEls = [];
        this._headerRowspanOverlays = [];
        this._headerRowspanWarnings = new Set();

        this.paginationEnabled = pagOpts.enabled !== false;
        this.pageSize = Math.max(1, Number(pagOpts.pageSize) || DEFAULT_PAGE_SIZE);
        this.currentPage = 1;
        this.totalEligibleRows = 0;
        this.visibleRowCount = 0;
        this.paginationJumpInProgress = false;

        this._selection = null;
        this._selectionCells = [];
        this._rowIndexMap = new WeakMap();

        this._resizeState = null;
        this._resizeListeners = null;
        this._dragSourceIndex = null;
        this._dragSourceEl = null;
        this._currentDropTarget = null;

        this._headerMenu = null;
        this._headerMenuAnchor = null;
        this._headerMenuOutsideHandler = null;
        this._headerMenuScrollHandler = null;
        this._headerMenuResizeHandler = null;

        this._marchingAntsEl = null;
        this._marchingAntsTimer = null;

        this._visibilityRaf = null;
        this._scrollPaginationRaf = null;
        this._scrollPaginationHandler = null;
        this._scrollPaginationHandlerEl = null;
        this._horizontalScrollHandler = null;
        this._horizontalScrollHandlerEl = null;
        this._docPointerDownHandler = null;
        this._dragMoveHandler = null;
        this._dragUpHandler = null;
        this.resizeObserver = null;
        this._collator = undefined;

        this.report_table_config = {
            columns: (this.columns || []).map((col) => {
                const clean = { ...col };
                delete clean.cell_decorator;
                delete clean.formatter;
                return clean;
            }),
            additional_settings: {
                collapse_all: this.collapse_all,
            },
        };
        this.getCacheTable =
            options.get_cache_table !== undefined
                ? Boolean(options.get_cache_table)
                : Boolean(this.report_name || this.doctype);
        this.cachedTableConfig = options.table_config;

        this.toolbar = null;
        this.parent = null;
        this.statsBar = null;
        this.table = null;
        this.tbody = null;
        this._headerRow = null;
        this.totalRowContainer = null;
        this._emptyEl = null;

        this.totalRowsEl = null;
        this.visibleRowsEl = null;
        this.selectedCountEl = null;
        this.selectedSumEl = null;
        this.selectedDiffEl = null;
        this.selectedAvgEl = null;
        this.selectedMinEl = null;
        this.selectedMaxEl = null;

        this._pageInfoEl = null;
        this._pagePrevBtn = null;
        this._pageNextBtn = null;
        this._pageFirstBtn = null;
        this._pageLastBtn = null;
        this._pageSizeSelect = null;
    }

    rebuildColumnMap(): void {
        this._columnByFieldname.clear();
        for (const col of this.columns) {
            if (col && col.fieldname) {
                this._columnByFieldname.set(col.fieldname, col);
            }
        }
    }

    buildRowIndexMap(): void {
        const map = new WeakMap<HTMLElement, number>();
        const rows = this.originalData;
        for (let i = 0; i < rows.length; i++) {
            const tr = rows[i]?.__tr;
            if (tr) map.set(tr, i);
        }
        this._rowIndexMap = map;
    }

    rowElAt(index: number): HTMLElement | null {
        const row = this.originalData[index];
        return row ? row.__tr : null;
    }

    getRange(): SelectionRange | null {
        const sel = this._selection;
        if (!sel) return null;
        return {
            r1: Math.min(sel.anchorRow, sel.focusRow),
            r2: Math.max(sel.anchorRow, sel.focusRow),
            c1: Math.min(sel.anchorCol, sel.focusCol),
            c2: Math.max(sel.anchorCol, sel.focusCol),
        };
    }

    getTotalPages(): number {
        if (!this.paginationEnabled) return 1;
        return Math.max(1, Math.ceil(this.totalEligibleRows / this.pageSize));
    }

    hasActiveFilters(): boolean {
        for (const k in this.filters) {
            const v = this.filters[k];
            if (v != null && String(v).trim() !== "") return true;
        }
        return false;
    }

    hasAnyCaseToggle(): boolean {
        for (const k in this.filterMatchCase) {
            if (this.filterMatchCase[k]) return true;
        }
        return false;
    }

    isSpanFullyFrozen(startIndex: number, span: number): boolean {
        if (span <= 0) return false;
        for (let i = startIndex; i < startIndex + span; i++) {
            const col = this.columns[i];
            if (!col || !col.freeze) return false;
        }
        return true;
    }
}

export default TableStore;
