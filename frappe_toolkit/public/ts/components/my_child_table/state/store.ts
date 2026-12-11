import { DEFAULT_PAGE_SIZE, LAYOUT_FIELD_TYPES, NON_EDITABLE_FIELD_TYPES } from "../constants";
import { computeHierarchy } from "../utils/hierarchy";
import {
    applyDefaultsToRows,
    canColumnEditWithFormPermissions,
    hasDependsOnExpression,
    isChecked,
    isColumnReadOnlyByDependency,
    resolveFormTableEditState,
} from "../utils/format";
import {
    TableColumn,
    MyChildTableOptions,
    CustomButtonOption,
    AdditionalHeaderRow,
    SortState,
    ResizeState,
    RowResizeState,
    ActiveEditState,
    CellChangeContext,
    PasteContext,
    MyContextMenuItem,
    TableContextMenuContext,
    CellReadOnlyRule,
    TableMoreOption,
    OptionCondition,
    TableOptionContext,
} from "../types";
import { applyHiddenOptionsRule } from "../utils/toolbar-options";
import type { MyContextMenu } from "../../my_contextmenu/index";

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

function resolveContainer(parent: any): HTMLElement | null {
    if (!parent) return null;
    if (typeof parent === "string") {
        return typeof document !== "undefined" ? document.querySelector(parent) : null;
    }
    if (typeof parent.get === "function") {
        return parent.get(0) || null;
    }
    if (parent.jquery && parent[0]) {
        return parent[0];
    }
    return parent as HTMLElement;
}

function deriveColumnsFromFrm(frm: any, fieldname: string, explicitChildDoctype?: string): {
    columns: TableColumn[];
    childDoctype: string;
} {
    const field = frm?.fields_dict?.[fieldname] || frm?.get_field?.(fieldname);
    const df = field?.df;
    const grid = field?.grid;
    const childDoctype = explicitChildDoctype || df?.options || "";

    if (!childDoctype || typeof frappe === "undefined" || !frappe.meta?.get_docfields) {
        return { columns: [], childDoctype };
    }

    const gridDocfields = new Map<string, any>();
    if (Array.isArray(grid?.docfields)) {
        for (const gdf of grid.docfields) {
            if (gdf?.fieldname) {
                gridDocfields.set(gdf.fieldname, gdf);
            }
        }
    }

    const rawDocfields: any[] = frappe.meta.get_docfields(childDoctype) || [];
    const docfields = rawDocfields.map((f) => {
        if (!f || !f.fieldname) return f;
        const formDf =
            gridDocfields.get(f.fieldname) ||
            (frm?.docname && frappe.meta.get_docfield?.(childDoctype, f.fieldname, frm.docname)) ||
            null;
        return formDf ? { ...f, ...formDf } : f;
    });

    const dataFields = docfields.filter(
        (f) => f && f.fieldname && !LAYOUT_FIELD_TYPES.has(f.fieldtype) && !f.hidden
    );
    const listViewFields = dataFields.filter((f) => Boolean(f.in_list_view));
    const chosen = listViewFields.length > 0 ? listViewFields : dataFields;

    const columns: TableColumn[] = chosen.map((f) => ({
        fieldname: f.fieldname,
        label: f.label || f.fieldname,
        fieldtype: f.fieldtype || "Data",
        options: f.options,
        width: Number(f.columns) ? Math.max(80, Number(f.columns) * 35) : (f.reqd ? 180 : 150),
        read_only: Boolean(f.read_only),
        allow_on_submit: Boolean(f.allow_on_submit),
        permlevel: Number(f.permlevel) || 0,
        reqd: Boolean(f.reqd),
        mandatory_depends_on: f.mandatory_depends_on || undefined,
        read_only_depends_on: f.read_only_depends_on || undefined,
        ignore_link_validation: Boolean(f.ignore_link_validation) || undefined,
        in_list_view: Boolean(f.in_list_view),
        get_query: f.get_query || undefined,
        fetch_from: f.fetch_from || undefined,
        fetch_if_empty: Boolean(f.fetch_if_empty),
        default:
            f.default !== undefined && f.default !== null && f.default !== ""
                ? f.default
                : undefined,
        precision: f.precision ? Number(f.precision) : undefined,
        editable: (!f.read_only || Boolean(f.read_only_depends_on)) && !NON_EDITABLE_FIELD_TYPES.has(f.fieldtype),
    }));

    return { columns, childDoctype };
}

export class TableStore {
    tableInstance: any;

    report_name: string;
    doctype: string;
    container: HTMLElement | null;
    customButtons: CustomButtonOption[];

    frm: any;
    fieldname: string;
    child_doctype: string;
    auto_sync_frm: boolean;

    editable: boolean;
    _hasExplicitEditable: boolean;
    edit_trigger: "dblclick" | "click";
    allow_add_row: boolean;
    allow_delete_row: boolean;
    allow_paste: boolean;
    paste_add_rows: boolean;
    show_context_menu: boolean;
    context_menu_title: string;
    context_menu_mode: "append" | "replace";
    context_menu_items?: MyContextMenuItem[] | ((ctx: TableContextMenuContext) => MyContextMenuItem[]);
    show_row_checkbox: boolean;
    show_toolbar: boolean;
    show_column_settings: boolean;
    show_jump_to_column: boolean;
    show_copy_json: boolean;
    show_stats_bar: boolean;
    show_filter_row: boolean;
    height: string;
    max_height: string;

    on_cell_change?: (context: CellChangeContext) => void;
    on_row_add?: (context: { row: Record<string, any>; rowIndex: number; table: any }) => void;
    on_row_delete?: (context: { rows: Record<string, any>[]; indices: number[]; table: any }) => void;
    on_row_select?: (context: { selectedRows: Record<string, any>[]; table: any }) => void;
    on_paste?: (context: PasteContext) => void;

    originalData: Record<string, any>[];
    lastRow: Record<string, any> | undefined;
    indent_report: boolean;
    _hasExplicitIndentReport: boolean;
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
    _additionalHeaderStartIndex: number | null;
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
    _selectedRows: Set<Record<string, any>>;
    _activeEdit: ActiveEditState | null;

    _resizeState: ResizeState | null;
    _resizeListeners: { onMove: (e: PointerEvent) => void; onUp: (e: PointerEvent) => void } | null;
    _rowResizeState: RowResizeState | null;
    _rowResizeListeners: { onMove: (e: PointerEvent) => void; onUp: (e: PointerEvent) => void } | null;
    _dragSourceIndex: number | null;
    _dragSourceEl: HTMLElement | null;
    _currentDropTarget: HTMLElement | null;

    _headerMenu: HTMLElement | null;
    _headerMenuAnchor: HTMLElement | null;
    _headerMenuOutsideHandler: ((e: MouseEvent) => void) | null;
    _headerMenuScrollHandler: (() => void) | null;
    _headerMenuResizeHandler: (() => void) | null;
    _selectColorPopoverCleanup: (() => void) | null;

    _columnSettingsMenu: HTMLElement | null;
    _columnSettingsBtn: HTMLButtonElement | null;
    _columnSettingsCleanup: (() => void) | null;

    _marchingAntsEl: HTMLElement | null;
    _marchingAntsTimer: any;
    _contextMenu: MyContextMenu | null;

    _visibilityRaf: number | null;
    _scrollPaginationRaf: number | null;
    _scrollPaginationHandler: ((e: Event) => void) | null;
    _scrollPaginationHandlerEl: HTMLElement | null;
    _horizontalScrollHandler: ((e: Event) => void) | null;
    _horizontalScrollHandlerEl: HTMLElement | null;
    cell_read_only: CellReadOnlyRule | null;
    more_options: TableMoreOption[];
    _hiddenOptionRules: Map<string, OptionCondition>;
    _hiddenOptionPredicates: Array<(id: string, ctx: TableOptionContext) => boolean>;
    _rowReadOnlyOverrides: WeakMap<Record<string, any>, { readOnly: boolean; except?: Set<string> }>;
    _cellReadOnlyOverrides: WeakMap<
        Record<string, any>,
        Map<string, { readOnly: boolean; force?: boolean }>
    >;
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
    _selectAllCheckbox: HTMLInputElement | null;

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

    constructor(options: Partial<MyChildTableOptions> = {}, tableInstance: any = null) {
        this.tableInstance = tableInstance;

        this.frm = options.frm || null;
        this.fieldname = options.fieldname || "";
        this.auto_sync_frm = options.auto_sync_frm !== false;

        let derivedColumns: TableColumn[] = [];
        let derivedChildDoctype = options.child_doctype || "";
        if (this.frm && this.fieldname) {
            const derived = deriveColumnsFromFrm(this.frm, this.fieldname, derivedChildDoctype);
            derivedColumns = derived.columns;
            derivedChildDoctype = derived.childDoctype;
        }
        this.child_doctype = derivedChildDoctype;

        this.report_name = options.report_name || "";
        this.doctype = options.doctype || this.child_doctype || "";
        this.container = resolveContainer(options.parent);
        this.customButtons = Array.isArray(options.custom_button) ? [...options.custom_button] : [];
        this.more_options = Array.isArray(options.more_options) ? [...options.more_options] : [];
        this._hiddenOptionRules = new Map();
        this._hiddenOptionPredicates = [];
        applyHiddenOptionsRule(this, options.hidden_options ?? options.hide_options);

        this.cell_read_only = typeof options.cell_read_only === "function" ? options.cell_read_only : null;
        this._hasExplicitEditable = options.editable !== undefined;
        this.edit_trigger = options.edit_trigger === "click" ? "click" : "dblclick";
        this.show_context_menu =
            options.show_context_menu !== undefined ? Boolean(options.show_context_menu) : true;
        this.context_menu_title = options.context_menu_title || "";
        this.context_menu_mode = options.context_menu_mode === "replace" ? "replace" : "append";
        this.context_menu_items = options.context_menu_items || options.contextMenuItems;
        this.show_row_checkbox = Boolean(options.show_row_checkbox);
        this.show_toolbar = options.show_toolbar !== undefined ? Boolean(options.show_toolbar) : true;
        this.show_column_settings =
            options.show_column_settings !== undefined ? Boolean(options.show_column_settings) : true;
        this.show_jump_to_column =
            options.show_jump_to_column !== undefined ? Boolean(options.show_jump_to_column) : true;
        this.show_copy_json =
            options.show_copy_json !== undefined ? Boolean(options.show_copy_json) : true;
        this.show_stats_bar = options.show_stats_bar !== undefined ? Boolean(options.show_stats_bar) : true;
        this.show_filter_row = options.show_filter_row !== undefined ? Boolean(options.show_filter_row) : true;
        this.height = options.height || "";
        this.max_height = options.max_height || "";

        this.on_cell_change = options.on_cell_change;
        this.on_row_add = options.on_row_add;
        this.on_row_delete = options.on_row_delete;
        this.on_row_select = options.on_row_select;
        this.on_paste = options.on_paste;

        const initialData =
            options.data !== undefined
                ? options.data
                : (this.frm && this.fieldname && Array.isArray(this.frm.doc?.[this.fieldname])
                      ? [...this.frm.doc[this.fieldname]]
                      : []);

        this.originalData = Array.isArray(initialData) ? initialData : [];
        this.lastRow = this.originalData[this.originalData.length - 1];

        const rawColumns =
            Array.isArray(options.columns) && options.columns.length > 0
                ? options.columns
                : derivedColumns;

        this.columns = rawColumns.map((col) => ({ ...col }));
        this.report_columns = (options.report_columns || rawColumns).map((col) => ({ ...col }));
        this.indent_field = options.indent_field || this.columns[0]?.fieldname;

        const hasIndentData = this.originalData.some(
            (row) =>
                row &&
                Object.prototype.hasOwnProperty.call(row, "indent") &&
                row.indent !== null &&
                row.indent !== undefined &&
                row.indent !== ""
        );
        const hasIndentColumn = this.columns.some((col) => col?.fieldname === "indent");
        this._hasExplicitIndentReport = options.indent_report !== undefined;
        this.indent_report = this._hasExplicitIndentReport
            ? Boolean(options.indent_report)
            : Boolean(hasIndentData || hasIndentColumn || options.indent_field);

        const frmEditState = resolveFormTableEditState(this.frm, this.fieldname, this.columns);
        this.editable =
            options.editable !== undefined ? Boolean(options.editable) : frmEditState.canEditCells;
        this.allow_add_row =
            options.allow_add_row !== undefined
                ? Boolean(options.allow_add_row)
                : frmEditState.canManageRows && this.editable;
        this.allow_delete_row =
            options.allow_delete_row !== undefined
                ? Boolean(options.allow_delete_row)
                : frmEditState.canManageRows && this.editable;
        this.allow_paste = options.allow_paste !== undefined ? Boolean(options.allow_paste) : this.editable;
        this.paste_add_rows =
            options.paste_add_rows !== undefined
                ? Boolean(options.paste_add_rows)
                : frmEditState.canManageRows && this.allow_add_row;

        applyDefaultsToRows(this.originalData, this.columns, this, this.lastRow);

        this.sequence_column = (options as any).sequence_column || null;
        this.sequence_cell_decorator = (options as any).sequence_cell_decorator || null;

        this.disableColumnAction = options.disableColumnAction !== false;
        this.disableColumnMove = options.disableColumnMove === true;
        this.disableSort = options.disableSort === true;
        this.disableFreeze = options.disableFreeze === true;
        this.disableRemove = options.disableRemove === true;

        const pagOpts: any =
            typeof options.pagination === "object" && options.pagination !== null
                ? options.pagination
                : options.pagination === true
                ? { enabled: true }
                : options.pagination === false
                ? { enabled: false }
                : {};
        const hasPaginationConfig = options.pagination !== undefined;

        let removeToolbarRight = true;
        if (options.toolbar_right !== undefined) {
            removeToolbarRight = !Boolean(options.toolbar_right);
        } else if ((options as any).toolbarRight !== undefined) {
            removeToolbarRight = !Boolean((options as any).toolbarRight);
        } else if ((options as any).show_toolbar_right !== undefined) {
            removeToolbarRight = !Boolean((options as any).show_toolbar_right);
        } else if ((options as any).showToolbarRight !== undefined) {
            removeToolbarRight = !Boolean((options as any).showToolbarRight);
        } else if ((options as any).remove_toolbar_right !== undefined) {
            removeToolbarRight = Boolean((options as any).remove_toolbar_right);
        } else if ((options as any).removeToolbarRight !== undefined) {
            removeToolbarRight = Boolean((options as any).removeToolbarRight);
        } else if ((options as any).hide_toolbar_right !== undefined) {
            removeToolbarRight = Boolean((options as any).hide_toolbar_right);
        } else if ((options as any).hideToolbarRight !== undefined) {
            removeToolbarRight = Boolean((options as any).hideToolbarRight);
        } else if ((pagOpts as any).toolbar_right !== undefined) {
            removeToolbarRight = !Boolean((pagOpts as any).toolbar_right);
        } else if ((pagOpts as any).toolbarRight !== undefined) {
            removeToolbarRight = !Boolean((pagOpts as any).toolbarRight);
        } else if ((pagOpts as any).show_toolbar_right !== undefined) {
            removeToolbarRight = !Boolean((pagOpts as any).show_toolbar_right);
        } else if ((pagOpts as any).remove_toolbar_right !== undefined) {
            removeToolbarRight = Boolean((pagOpts as any).remove_toolbar_right);
        } else if ((pagOpts as any).hide_toolbar_right !== undefined) {
            removeToolbarRight = Boolean((pagOpts as any).hide_toolbar_right);
        } else if (hasPaginationConfig && pagOpts.enabled !== false) {
            removeToolbarRight = false;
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

        this._additionalHeaderRowsInput = Array.isArray(options.additional_header_rows)
            ? [...options.additional_header_rows]
            : [];
        this._additionalHeaderStartIndex =
            options.additional_header_start_index !== undefined &&
            options.additional_header_start_index !== null &&
            Number.isFinite(Number(options.additional_header_start_index))
                ? Math.max(0, Math.floor(Number(options.additional_header_start_index)))
                : null;
        this.additionalHeaderRows = [];
        this._additionalHeaderRowEls = [];
        this._headerRowspanOverlays = [];
        this._headerRowspanWarnings = new Set();

        this.paginationEnabled = hasPaginationConfig
            ? pagOpts.enabled !== false
            : !removeToolbarRight;
        this.pageSize = Math.max(1, Number(pagOpts.pageSize) || DEFAULT_PAGE_SIZE);
        if (Array.isArray(pagOpts.pageSizes)) {
            (this as any).pageSizes = pagOpts.pageSizes;
        }
        this.currentPage = 1;
        this.totalEligibleRows = 0;
        this.visibleRowCount = 0;
        this.paginationJumpInProgress = false;

        this._selection = null;
        this._selectionCells = [];
        this._rowIndexMap = new WeakMap();
        this._selectedRows = new Set();
        this._activeEdit = null;

        this._resizeState = null;
        this._resizeListeners = null;
        this._rowResizeState = null;
        this._rowResizeListeners = null;
        this._dragSourceIndex = null;
        this._dragSourceEl = null;
        this._currentDropTarget = null;

        this._headerMenu = null;
        this._headerMenuAnchor = null;
        this._headerMenuOutsideHandler = null;
        this._headerMenuScrollHandler = null;
        this._headerMenuResizeHandler = null;
        this._selectColorPopoverCleanup = null;

        this._marchingAntsEl = null;
        this._marchingAntsTimer = null;

        this._visibilityRaf = null;
        this._scrollPaginationRaf = null;
        this._scrollPaginationHandler = null;
        this._scrollPaginationHandlerEl = null;
        this._horizontalScrollHandler = null;
        this._horizontalScrollHandlerEl = null;
        this._rowReadOnlyOverrides = new WeakMap();
        this._cellReadOnlyOverrides = new WeakMap();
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
                delete clean.on_change;
                delete clean.validate;
                delete clean.get_query;
                if (typeof clean.mandatory_depends_on === "function") delete clean.mandatory_depends_on;
                if (typeof clean.read_only_depends_on === "function") delete clean.read_only_depends_on;
                return clean;
            }),
            additional_settings: {
                collapse_all: this.collapse_all,
            },
        };
        this.getCacheTable =
            options.get_cache_table !== undefined
                ? Boolean(options.get_cache_table)
                : Boolean(this.report_name);
        this.cachedTableConfig = options.table_config;

        this.toolbar = null;
        this.parent = null;
        this._contextMenu = null;
        this._columnSettingsMenu = null;
        this._columnSettingsBtn = null;
        this._columnSettingsCleanup = null;
        this.statsBar = null;
        this.table = null;
        this.tbody = null;
        this._headerRow = null;
        this.totalRowContainer = null;
        this._emptyEl = null;
        this._selectAllCheckbox = null;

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

    hasDynamicReadOnlyForRow(row?: Record<string, any> | null): boolean {
        if (typeof this.cell_read_only === "function") return true;
        if (!row) return false;
        if (this._rowReadOnlyOverrides.has(row)) return true;
        const cellMap = this._cellReadOnlyOverrides.get(row);
        return Boolean(cellMap && cellMap.size > 0);
    }

    isCellEditable(row: Record<string, any> | null, column: TableColumn | undefined, rowIndex: number = 0): boolean {
        if (!this.editable || !column || !row) return false;
        if (column.fieldname === "sequence_number" || column.fieldname === "__row_select") return false;
        if (NON_EDITABLE_FIELD_TYPES.has(column.fieldtype || "")) return false;
        if (row === this.lastRow && Object.values(row).includes("Total")) return false;

        let baseEditable = true;
        if (typeof column.editable === "function") {
            try {
                baseEditable = Boolean(column.editable(row, column, rowIndex)) &&
                    !isColumnReadOnlyByDependency(column, row, this.frm);
            } catch {
                baseEditable = false;
            }
        } else if (hasDependsOnExpression(column.read_only_depends_on)) {
            if (isColumnReadOnlyByDependency(column, row, this.frm)) {
                baseEditable = false;
            } else if (column.editable !== undefined) {
                baseEditable = Boolean(column.editable);
            }
        } else if (column.editable !== undefined) {
            baseEditable = Boolean(column.editable);
        } else if (column.read_only || column.readOnly) {
            baseEditable = false;
        }

        if (baseEditable && this.frm && !canColumnEditWithFormPermissions(this.frm, this.fieldname, column, row)) {
            baseEditable = false;
        }

        const cellOverride = column.fieldname
            ? this._cellReadOnlyOverrides.get(row)?.get(column.fieldname)
            : undefined;
        if (cellOverride) {
            if (cellOverride.readOnly) return false;
            return cellOverride.force ? true : baseEditable;
        }

        const rowOverride = this._rowReadOnlyOverrides.get(row);
        if (rowOverride?.readOnly && (!column.fieldname || !rowOverride.except?.has(column.fieldname))) {
            return false;
        }

        if (typeof this.cell_read_only === "function") {
            try {
                if (
                    this.cell_read_only({
                        row,
                        column,
                        fieldname: column.fieldname,
                        rowIndex,
                        table: this.tableInstance,
                    })
                ) {
                    return false;
                }
            } catch (err) {
                console.warn("[MyChildTable] cell_read_only rule error:", err);
            }
        }

        return baseEditable;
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
