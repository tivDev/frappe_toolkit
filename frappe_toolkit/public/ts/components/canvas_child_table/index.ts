/**
 * CanvasChildTable
 * High-Performance HTML5 Canvas-based Child Table Component
 * Built for Frappe / ERPNext and standalone web apps.
 */

import {
    getSelectPillColors,
    parseSelectOptions,
    applyDefaultsToRows,
    applyRowDefaults,
    SelectOptionItem,
    SelectPillColors,
    getOnlyText,
    resolveFieldCurrency,
    isChecked,
    parsePhoneDisplay,
} from "../my_child_table/utils/format";
import { MyContextMenu, MyContextMenuItem } from "../my_contextmenu/index";
import {
    writeTextToClipboard,
    readTextFromClipboard,
    parseClipboardGrid,
} from "../my_child_table/utils/clipboard";
import { openRowEditModal } from "./row_modal";

// Frappe Core Rating Star Path2D definitions (viewBox 0 0 24 24)
const FRAPPE_STAR_RIGHT_PATH = typeof Path2D !== "undefined"
    ? new Path2D("M11.9987 3.00011C12.177 3.00011 12.3554 3.09303 12.4471 3.27888L14.8213 8.09112C14.8941 8.23872 15.0349 8.34102 15.1978 8.3647L20.5069 9.13641C20.917 9.19602 21.0807 9.69992 20.7841 9.9892L16.9421 13.7354C16.8243 13.8503 16.7706 14.0157 16.7984 14.1779L17.7053 19.4674C17.7753 19.8759 17.3466 20.1874 16.9798 19.9945L12.2314 17.4973C12.1586 17.459 12.0786 17.4398 11.9987 17.4398V3.00011Z")
    : (null as any);

const FRAPPE_STAR_LEFT_PATH = typeof Path2D !== "undefined"
    ? new Path2D("M11.9987 3.00011C11.8207 3.00011 11.6428 3.09261 11.5509 3.27762L9.15562 8.09836C9.08253 8.24546 8.94185 8.34728 8.77927 8.37075L3.42887 9.14298C3.01771 9.20233 2.85405 9.70811 3.1525 9.99707L7.01978 13.7414C7.13858 13.8564 7.19283 14.0228 7.16469 14.1857L6.25116 19.4762C6.18071 19.8842 6.6083 20.1961 6.97531 20.0045L11.7672 17.5022C11.8397 17.4643 11.9192 17.4454 11.9987 17.4454V3.00011Z")
    : (null as any);

export interface CanvasCellDecoratorResult {
    backgroundColor?: string | null;
    background?: string | null;
    bg?: string | null;
    color?: string | null;
    textColor?: string | null;
    fg?: string | null;
    fontWeight?: string | number | null;
    fontStyle?: string | null;
    fontSize?: string | number | null;
    borderColor?: string | null;
    border_color?: string | null;
    borderWidth?: string | number | null;
    border_width?: string | number | null;
    border?: string | null;
    style?: Record<string, any>;
    styles?: Record<string, any>;
    [key: string]: any;
}

export type CanvasCellDecoratorFn = (
    ctxOrValue: any,
    row?: any,
    column?: CanvasChildTableColumn,
    table?: any,
    rowIndex?: number,
    colIndex?: number
) => CanvasCellDecoratorResult | string | void;

export interface CanvasColumnCellDecorator {
    header?: CanvasCellDecoratorFn;
    body?: CanvasCellDecoratorFn;
}

export interface CanvasChildTableColumn {
    fieldname: string;
    label: string;
    fieldtype?: string;
    width?: number;
    align?: "left" | "center" | "right";
    read_only?: boolean;
    reqd?: boolean | number;
    options?: any;
    default?: any;
    default_value?: any;
    placeholder?: string;
    precision?: number;
    format?: (value: any, row: any, col: CanvasChildTableColumn) => string;
    formatter?: (value: any, row: any, col: CanvasChildTableColumn) => string;
    option_colors?: Record<string, { bg: string; color: string } | string>;
    select_colors?: Record<string, { bg: string; color: string } | string>;
    pill_colors?: boolean;
    cell_decorator?: CanvasColumnCellDecorator;
    get_query?: any;
    fetch_from?: string;
    fetch_if_empty?: boolean;
    hidden?: boolean;
    freeze?: boolean;
    in_list_view?: boolean | number;
    columns?: number;
    allow_on_submit?: boolean | number;
    permlevel?: number;
}

export function evaluateCanvasDecorator(
    fn: any,
    mode: "header" | "body",
    ctx: {
        table: CanvasChildTable;
        row: any;
        col: CanvasChildTableColumn;
        value: any;
        rowIndex: number;
        colIndex: number;
    }
): {
    bg?: string | null;
    color?: string | null;
    fontWeight?: string | number | null;
    fontStyle?: string | null;
    fontSize?: string | number | null;
    borderColor?: string | null;
    borderWidth?: number | null;
} | null {
    if (typeof fn !== "function") return null;

    const cellMock = {
        style: {} as Record<string, any>,
        classList: {
            add: () => { },
            remove: () => { },
            contains: () => false,
            toggle: () => { },
        },
        setAttribute: () => { },
        removeAttribute: () => { },
    };

    const isDark = ctx.table ? ctx.table.isDarkMode() : false;
    const callCtx = {
        cell: cellMock,
        row: ctx.row,
        col: ctx.col,
        column: ctx.col,
        value: ctx.value,
        rowIndex: ctx.rowIndex,
        colIndex: ctx.colIndex,
        mode,
        table: ctx.table,
        isDark,
    };

    let res: any;
    try {
        const fnStr = fn.toString();
        const match = fnStr.match(/^[^(]*\(([^)]*)\)/);
        const params = match ? match[1].trim() : "";
        const isDestructured = params.startsWith("{");
        const isNamedCtx = /^(params|ctx|context|cellContext|event|e)\b/.test(params);

        if (isDestructured || isNamedCtx) {
            res = fn.call(ctx.table, callCtx, ctx.row, ctx.col, ctx.table, cellMock);
        } else if (/^cell\b/.test(params)) {
            res = fn.call(ctx.table, cellMock, ctx.row, ctx.col, ctx.table, ctx.value);
        } else {
            try {
                if (mode === "header") {
                    res = fn.call(ctx.table, ctx.value, ctx.col, ctx.table, ctx.colIndex);
                } else {
                    res = fn.call(ctx.table, ctx.value, ctx.row, ctx.col, ctx.table, ctx.rowIndex, ctx.colIndex);
                }
            } catch (posErr) {
                res = fn.call(ctx.table, callCtx, ctx.row, ctx.col, ctx.table, cellMock);
            }
        }
    } catch (err) {
        console.warn("[CanvasChildTable] cell_decorator error:", err);
        return null;
    }

    let styleObj: Record<string, any> = {};
    if (typeof res === "string") {
        if (/^(#|rgb|hsl|[a-z]+$)/i.test(res.trim())) {
            styleObj = { backgroundColor: res.trim() };
        }
    } else if (res && typeof res === "object") {
        styleObj = res.styles || res.style || res;
    }

    const bg =
        styleObj.backgroundColor ||
        styleObj.background ||
        styleObj.bg ||
        cellMock.style.backgroundColor ||
        cellMock.style.background ||
        null;

    const color =
        styleObj.color ||
        styleObj.textColor ||
        styleObj.fg ||
        cellMock.style.color ||
        null;

    const fontWeight =
        styleObj.fontWeight ||
        styleObj.weight ||
        cellMock.style.fontWeight ||
        null;

    const fontStyle =
        styleObj.fontStyle ||
        cellMock.style.fontStyle ||
        null;

    const fontSize =
        styleObj.fontSize ||
        cellMock.style.fontSize ||
        null;

    const borderColorRaw =
        styleObj.borderColor ||
        styleObj.border_color ||
        cellMock.style.borderColor ||
        null;
    const borderWidthRaw =
        styleObj.borderWidth ??
        styleObj.border_width ??
        cellMock.style.borderWidth ??
        null;
    let borderColor = borderColorRaw != null && String(borderColorRaw).trim() !== "" ? String(borderColorRaw).trim() : null;
    let borderWidth: number | null = null;
    if (borderWidthRaw != null && String(borderWidthRaw).trim() !== "") {
        const bw = Number(borderWidthRaw);
        if (Number.isFinite(bw) && bw >= 0) borderWidth = bw;
    }
    // Support shorthand border: "2px solid #ef4444" or "#ef4444"
    if (!borderColor && typeof styleObj.border === "string" && styleObj.border.trim()) {
        const b = styleObj.border.trim();
        const colorMatch = b.match(/(#(?:[0-9a-f]{3,8})\b|rgba?\([^)]+\)|hsla?\([^)]+\)|[a-z]+)$/i);
        if (colorMatch) borderColor = colorMatch[1];
        const widthMatch = b.match(/(\d+(?:\.\d+)?)px/i);
        if (borderWidth == null && widthMatch) borderWidth = Number(widthMatch[1]);
        if (borderColor && borderWidth == null) borderWidth = 1;
    }

    let finalBg = bg;
    let finalColor = color;

    if (isDark) {
        if (finalBg) {
            const rawBg = String(finalBg).trim().toLowerCase();
            if (rawBg === "#f8fafc" || rawBg === "#f1f5f9" || rawBg === "#f9fafb" || rawBg === "rgb(248, 250, 252)" || rawBg === "rgb(241, 245, 249)" || rawBg === "rgb(249, 250, 251)") {
                finalBg = "#243044";
            } else if (rawBg === "#ffffff" || rawBg === "#fafafa" || rawBg === "rgb(255, 255, 255)" || rawBg === "rgb(250, 250, 250)") {
                finalBg = "#1e293b";
            } else if (rawBg === "rgb(206, 234, 214)" || rawBg === "#ceead6") {
                finalBg = "rgba(34, 197, 94, 0.22)";
                if (!finalColor || finalColor === "rgb(13, 101, 45)" || finalColor === "#0d652d") {
                    finalColor = "#86efac";
                }
            }
        }
        if (finalColor) {
            const rawCol = String(finalColor).trim().toLowerCase();
            if (
                rawCol === "#000000" ||
                rawCol === "#0f172a" ||
                rawCol === "#111827" ||
                rawCol === "#1e293b" ||
                rawCol === "#1f2937" ||
                rawCol === "#334155" ||
                rawCol === "rgb(0, 0, 0)" ||
                rawCol === "rgb(15, 23, 42)" ||
                rawCol === "rgb(17, 24, 39)" ||
                rawCol === "rgb(30, 41, 59)" ||
                rawCol === "rgb(31, 41, 55)" ||
                rawCol === "rgb(51, 65, 85)"
            ) {
                finalColor = "#f1f5f9";
            }
        }
    }

    if (!finalBg && !finalColor && !fontWeight && !fontStyle && !fontSize && !borderColor && borderWidth == null) {
        return null;
    }

    return { bg: finalBg, color: finalColor, fontWeight, fontStyle, fontSize, borderColor, borderWidth };
}

/**
 * Truncates text with an ellipsis (...) if it exceeds maxWidth in the current canvas font.
 */
export function getEllipsisText(
    ctx: CanvasRenderingContext2D,
    text: string,
    maxWidth: number
): string {
    if (!text || maxWidth <= 0) return "";
    const totalWidth = ctx.measureText(text).width;
    if (totalWidth <= maxWidth) return text;

    const ellipsis = "...";
    const ellipsisWidth = ctx.measureText(ellipsis).width;
    if (ellipsisWidth >= maxWidth) {
        return maxWidth >= ctx.measureText(".").width ? "." : "";
    }

    const availableWidth = maxWidth - ellipsisWidth;
    let low = 0;
    let high = text.length;
    let best = 0;

    while (low <= high) {
        const mid = (low + high) >> 1;
        const sub = text.slice(0, mid);
        const w = ctx.measureText(sub).width;
        if (w <= availableWidth) {
            best = mid;
            low = mid + 1;
        } else {
            high = mid - 1;
        }
    }

    return text.slice(0, best) + ellipsis;
}

export type CanvasCellReadOnlyRule = (ctx: {
    row: any;
    column: CanvasChildTableColumn;
    col: CanvasChildTableColumn;
    fieldname: string;
    rowIndex: number;
    table: CanvasChildTable;
}) => boolean;

export interface CanvasColumnFilterState {
    query: string;
    hideUnmatchedRows: boolean;
    matchCase: boolean;
    matchWholeWord: boolean;
    matchEntireCell: boolean;
}

export interface CanvasAdditionalHeaderCell {
    label?: string;
    title?: string;
    fieldname?: string;
    endFieldname?: string;
    colspan?: number;
    rowspan?: number;
    align?: "left" | "center" | "right" | string;
    classname?: string;
    styles?: Record<string, string | number>;
    [key: string]: any;
}

export interface CanvasAdditionalHeaderRowDefinition {
    cells: CanvasAdditionalHeaderCell[];
    classname?: string;
    styles?: Record<string, string | number>;
    [key: string]: any;
}

export type CanvasAdditionalHeaderRow = CanvasAdditionalHeaderCell[] | CanvasAdditionalHeaderRowDefinition;

export interface CanvasNormalizedAdditionalHeaderCell {
    row: number;
    startCol: number;
    colspan: number;
    rowspan: number;
    label: string;
    align: "left" | "center" | "right";
    styles?: Record<string, string | number>;
    classname?: string;
    isFiller?: boolean;
}

export interface CanvasChildTableOptions {
    parent?: HTMLElement | string | any;
    frm?: any;
    fieldname?: string;
    doctype?: string;
    child_doctype?: string;
    columns?: CanvasChildTableColumn[];
    data?: any[];
    editable?: boolean;
    enable_marching_ants?: boolean;
    row_height?: number;
    header_height?: number;
    additional_header_rows?: CanvasAdditionalHeaderRow[];
    additional_header_start_index?: number;
    additional_header_row_height?: number;
    show_toolbar?: boolean;
    show_search_box?: boolean;
    hide_search_box_global?: boolean;
    hide_search_box_globle?: boolean;
    show_add_button?: boolean;
    show_column_filters?: boolean;
    show_status_bar?: boolean;
    show_row_numbers?: boolean;
    show_checkbox?: boolean;
    show_context_menu?: boolean;
    show_copy_buttons?: boolean;
    freeze_columns?: number;
    toolbar_dropdown_items?: CanvasToolbarDropdownItem[];
    context_menu_items?: MyContextMenuItem[] | ((ctx: any) => MyContextMenuItem[]);
    cell_read_only?: CanvasCellReadOnlyRule;
    enable_hierarchy?: boolean;
    empty_state_image?: string;
    empty_state_text?: string;
    hierarchy_field?: string;
    row_key_field?: string;
    indent_field?: string;
    is_group_field?: string;
    hide_unmatched_rows?: boolean;
    match_entire_cell?: boolean;
    only_in_list_view?: boolean;
    theme?: "frappe" | "excel" | "dark" | "light";
    dark_mode?: boolean;
}

export interface CanvasThemeColors {
    canvasBg: string;
    rowEvenBg: string;
    rowOddBg: string;
    groupRowBg: string;
    gridBorder: string;
    textColor: string;
    textGroupColor: string;
    textMuted: string;
    placeholderColor: string;
    headerBg: string;
    headerBorder: string;
    headerText: string;
    headerSelectedBg: string;
    headerSelectedText: string;
    headerFrozenDivider: string;
    rowNumBg: string;
    rowNumBorder: string;
    rowNumText: string;
    rowNumSelectedBg: string;
    rowNumSelectedText: string;
    cornerBoxBg: string;
    cornerBoxBorder: string;
    frozenDivider: string;
    selectionBg: string;
    selectionBorder: string;
    checkboxBorder: string;
    checkboxBg: string;
    checkboxCheckedBg: string;
    checkboxCheckmark: string;
    chevronColor: string;
    chevronHoverColor: string;
    chevronHoverBg: string;
    highlightActiveBg: string;
    highlightActiveBorder: string;
    highlightMatchBg: string;
    highlightMatchBorder: string;
    buttonBg: string;
    buttonHoverBg: string;
    buttonActiveBg: string;
    buttonBorder: string;
    buttonText: string;
}

export interface CanvasToolbarDropdownItem {
    id?: string;
    label?: string;
    icon?: string;
    shortcut?: string;
    divider?: boolean;
    disabled?: boolean;
    on_click?: (table: CanvasChildTable, item: CanvasToolbarDropdownItem, event: MouseEvent) => void;
}

interface CellRange {
    r1: number;
    c1: number;
    r2: number;
    c2: number;
}

function parseFetchFrom(spec: any): { sourceField: string; remoteField: string } | null {
    if (!spec || typeof spec !== "string") return null;
    const trimmed = spec.trim();
    const dotIdx = trimmed.indexOf(".");
    if (dotIdx <= 0 || dotIdx >= trimmed.length - 1) return null;
    const sourceField = trimmed.slice(0, dotIdx).trim();
    const remoteField = trimmed.slice(dotIdx + 1).trim();
    if (!sourceField || !remoteField) return null;
    return { sourceField, remoteField };
}

export class CanvasChildTable {
    public options: CanvasChildTableOptions;
    public container: HTMLElement;
    public frm: any;
    public fieldname: string;
    public child_doctype: string;
    public cellReadOnlyRule: CanvasCellReadOnlyRule | null = null;

    // Data & Schema
    public columns: CanvasChildTableColumn[] = [];
    public data: any[] = [];
    public filteredData: any[] = [];
    public rowMeta: Map<number, { collapsed?: boolean; hidden?: boolean; indent?: number; isGroup?: boolean }> = new Map();

    // Sizing
    public rowHeight: number;
    public headerHeight: number;
    public primaryHeaderHeight: number;
    public additionalHeaderHeight = 0;
    public additionalHeaderRowHeight: number;
    public additionalHeaderRows: CanvasNormalizedAdditionalHeaderCell[][] = [];
    public additionalHeaderCoverage: boolean[][] = [];
    private warnedAdditionalHeaderFields: Set<string> = new Set();
    public filterRowHeight = 30;
    public rowNumWidth = 46;
    public colWidths: Map<number, number> = new Map();

    // DOM Elements
    public wrapperEl!: HTMLElement;
    public toolbarEl?: HTMLElement;
    public viewportEl!: HTMLElement;
    public canvas!: HTMLCanvasElement;
    public ctx!: CanvasRenderingContext2D;
    public scrollOverlay!: HTMLElement;
    public scrollSpacer!: HTMLElement;
    public cellEditor!: HTMLInputElement;
    public controlContainer!: HTMLElement;
    public emptyStateEl!: HTMLElement;
    public activeControl: any = null;
    public activeSelectMenu: HTMLElement | null = null;
    private selectMenuCleanup: (() => void) | null = null;
    private lastSelectMenuClosedTime: number = 0;
    private imageCache: Map<string, HTMLImageElement> = new Map();
    private hoverRatingCell: { row: number; col: number; stars: number } | null = null;
    private activePhoneObserver: MutationObserver | null = null;
    public contextMenu: MyContextMenu | null = null;
    public statusBarEl?: HTMLElement;
    public filterRowEl?: HTMLElement;
    public filterInputs: Map<number, HTMLInputElement> = new Map();
    public filterFields: Map<number, HTMLElement> = new Map();
    public filterOptionBtns: Map<number, HTMLButtonElement> = new Map();
    public filterCounts: Map<number, HTMLElement> = new Map();
    public filterPrevBtns: Map<number, HTMLButtonElement> = new Map();
    public filterNextBtns: Map<number, HTMLButtonElement> = new Map();
    public columnFilterMatches: Map<number, { row: number; col: number }[]> = new Map();
    public columnFilterActiveIndex: Map<number, number> = new Map();
    public columnFilters: Map<number, CanvasColumnFilterState> = new Map();
    private columnFilterTimers: Map<number, any> = new Map();
    private preColumnFilterData: any[] | null = null;
    private activeColumnFilterDropdown: HTMLElement | null = null;
    private columnFilterDropdownCleanup: (() => void) | null = null;
    public searchBoxEl?: HTMLElement;
    public searchInput?: HTMLInputElement;
    public searchCaseBtn?: HTMLButtonElement;
    public searchWordBtn?: HTMLButtonElement;
    public searchCountEl?: HTMLElement;
    public searchPrevBtn?: HTMLButtonElement;
    public searchNextBtn?: HTMLButtonElement;
    public searchClearBtn?: HTMLButtonElement;
    public searchQuery: string = "";
    public matchCase: boolean = false;
    public matchWholeWord: boolean = false;
    public matchEntireCell: boolean = false;
    public searchMatches: { row: number; col: number }[] = [];
    public activeMatchIndex: number = -1;
    private searchDebounceTimer: any = null;
    private rowSearchCache: string[] | null = null;
    public hideUnmatchedRows: boolean = true;
    public searchOptionsBtn?: HTMLButtonElement;
    public activeSearchDropdown: HTMLElement | null = null;
    private searchDropdownCleanup: (() => void) | null = null;
    public activeToolbarDropdown: HTMLElement | null = null;
    private toolbarDropdownCleanup: (() => void) | null = null;
    public toolbarDropdownItems: CanvasToolbarDropdownItem[] = [];
    public activeHeaderDropdown: HTMLElement | null = null;
    private headerDropdownCleanup: (() => void) | null = null;
    public activeHeaderMenuCol: number = -1;
    public hoverHeaderMenuCol: number = -1;

    // Selection & Edit State
    public activeRow = -1;
    public activeCol = -1;
    public selection: CellRange = { r1: -1, c1: -1, r2: -1, c2: -1 };
    public isSelecting = false;
    public selectMode: "cell" | "row" | "col" = "cell";
    public isEditing = false;
    public sortCol: number | null = null;
    public sortAsc = true;
    public collapsedRowKeys = new Set<string>();
    private hoverToggleRow: number = -1;
    public hoverButtonCell: { row: number; col: number } | null = null;
    public activeButtonCell: { row: number; col: number } | null = null;
    public hoverLinkCell: { row: number; col: number } | null = null;

    // Resizing Columns
    public isResizingCol = false;
    public resizeColIndex = -1;
    public resizeStartX = 0;
    public resizeStartWidth = 0;
    public resizeStartBaseWidth = 0;
    public resizeMultiColWidths: Map<number, number> | null = null;

    // Render loop & FPS
    private renderScheduled = false;
    private dpr = 1;
    private viewWidth = 0;
    private viewHeight = 0;
    private lastFpsTime = performance.now();
    private frameCount = 0;
    private currentFps = 60;
    private resizeObserver: ResizeObserver | null = null;
    private sidebarToggleHandler: (() => void) | null = null;
    private windowResizeHandler: (() => void) | null = null;
    private resizeRafId: number | null = null;
    private layoutFilterRafId: number | null = null;
    private lastResizeWidth = 0;
    private lastResizeHeight = 0;
    private lastResizeDpr = 0;

    // Event handlers map
    private eventHandlers: Map<string, Array<(...args: any[]) => void>> = new Map();

    // Marching Ants Border State
    private copyRange: CellRange | null = null;
    private marchingAntsOffset = 0;
    private marchingAntsAnimFrame: number | null = null;
    private marchingAntsTimer: any = null;

    // Jump to Column Highlight Timer
    private jumpHighlightTimer: any = null;

    // Document click listener to clear selection when clicking outside
    private onDocumentMouseDownHandler = (e: MouseEvent) => this.onDocumentMouseDown(e);

    // Theme & Dark Mode State
    private themeObserver: MutationObserver | null = null;
    private mediaQueryList: MediaQueryList | null = null;
    private mediaQueryHandler: ((e: MediaQueryListEvent) => void) | null = null;

    // Static helper
    public static fromFormField(
        frm: any,
        fieldname: string,
        parent: HTMLElement | string | any,
        options: Partial<CanvasChildTableOptions> = {}
    ): CanvasChildTable {
        return new CanvasChildTable({
            frm,
            fieldname,
            parent,
            ...options,
        });
    }

    constructor(options: CanvasChildTableOptions = {}) {
        this.options = {
            editable: true,
            enable_marching_ants: true,
            row_height: 28,
            header_height: 32,
            show_toolbar: true,
            show_add_button: true,
            show_column_filters: false,
            show_status_bar: true,
            show_row_numbers: true,
            show_checkbox: false,
            show_context_menu: true,
            show_copy_buttons: true,
            enable_hierarchy: false,
            empty_state_image: "/assets/frappe/images/ui-states/list-empty-state.svg",
            empty_state_text: "Nothing to show",
            hierarchy_field: "parent_row_name",
            indent_field: "indent",
            is_group_field: "is_group",
            theme: "frappe",
            ...options,
        };

        this.frm = this.options.frm;
        this.fieldname = this.options.fieldname || "";
        this.child_doctype = this.options.child_doctype || "";
        this.rowHeight = this.options.row_height || 28;
        this.primaryHeaderHeight = this.options.header_height || 32;
        this.additionalHeaderRowHeight = Math.max(16, Number(this.options.additional_header_row_height) || 26);
        this.headerHeight = this.primaryHeaderHeight;
        this.hideUnmatchedRows = this.options.hide_unmatched_rows !== undefined
            ? Boolean(this.options.hide_unmatched_rows)
            : true;
        this.matchEntireCell = Boolean(this.options.match_entire_cell);
        if (typeof this.options.cell_read_only === "function") {
            this.cellReadOnlyRule = this.options.cell_read_only;
        }

        // Resolve container
        let p = this.options.parent;
        if (typeof p === "string") {
            this.container = document.querySelector(p) as HTMLElement;
        } else if (p && p.jquery) {
            this.container = p[0];
        } else if (p instanceof HTMLElement) {
            this.container = p;
        } else {
            this.container = document.createElement("div");
        }

        this.injectStyles();
        this.initColumns();
        this.rebuildAdditionalHeaderRows();
        this.initData();
        this.initToolbarDropdownItems();
        this.buildDOM();
        this.bindEvents();
        this.setupThemeListener();
        if (typeof document !== "undefined" && (document as any).fonts && (document as any).fonts.load) {
            (document as any).fonts.load("11px FontAwesome").then(() => {
                if (this.sortCol !== null) this.requestRender();
            }).catch(() => {});
        }
        this.recomputeHierarchy();
        this.syncSpacer();
        this.resize();
        if (this.viewWidth > 0 && this.viewHeight > 0) {
            this.render(performance.now());
        }
    }

    // --------------------------------------------------------------------------
    // Initializers
    // --------------------------------------------------------------------------

    private injectStyles(): void {
        const id = "canvas-child-table-styles";
        if (document.getElementById(id)) return;

        const style = document.createElement("style");
        style.id = id;
        style.textContent = `
            .canvas-child-table-wrapper {
                display: flex;
                flex-direction: column;
                width: 100%;
                height: 100%;
                min-height: 280px;
                background: #ffffff;
                border: 1px solid var(--border-color, #e2e8f0);
                border-radius: 8px;
                overflow: hidden;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                font-size: 13px;
                position: relative;
                outline: none;
                user-select: none;
                -webkit-user-select: none;
            }
            .canvas-child-table-wrapper:focus,
            .canvas-child-table-wrapper:focus-within {
                outline: none;
            }
            .cct-toolbar {
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 6px 12px;
                background: var(--bg-light-gray, #f8f9fa);
                border-bottom: 1px solid var(--border-color, #e2e8f0);
                gap: 8px;
                flex-wrap: wrap;
            }
            .cct-toolbar-group {
                display: flex;
                align-items: center;
                gap: 6px;
            }
            .cct-btn {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                padding: 4px 10px;
                font-size: 12px;
                font-weight: 500;
                color: #334155;
                background: #ffffff;
                border: 1px solid #cbd5e1;
                border-radius: 4px;
                cursor: pointer;
                outline: none;
                transition: all 0.15s;
                height: 28px;
            }
            .cct-btn:focus,
            .cct-btn:focus-visible {
                outline: none;
            }
            .cct-btn:hover {
                background: #f1f5f9;
                border-color: #94a3b8;
            }
            .cct-btn-primary {
                background: var(--primary-color, #2490ef);
                color: #ffffff;
                border-color: var(--primary-color, #2490ef);
            }
            .cct-btn-primary:hover {
                background: #1b7cd4;
                border-color: #1b7cd4;
            }
            .cct-search {
                padding: 4px 8px;
                font-size: 12px;
                border: 1px solid #cbd5e1;
                border-radius: 4px;
                height: 28px;
                outline: none;
                width: 160px;
            }
            .cct-search:focus {
                border-color: var(--primary-color, #2490ef);
            }
            .cct-filter-row {
                position: absolute;
                left: 0;
                right: 0;
                height: 30px;
                overflow: hidden;
                background: var(--bg-light-gray, #f8f9fa);
                border-bottom: 1px solid var(--border-color, #e2e8f0);
                box-sizing: border-box;
                z-index: 4;
                pointer-events: auto;
            }
            .cct-filter-row-spacer {
                position: absolute;
                left: 0;
                top: 0;
                height: 30px;
                background: var(--bg-light-gray, #f8f9fa);
                border-right: 1px solid var(--border-color, #e2e8f0);
                box-sizing: border-box;
                z-index: 3;
            }
            .cct-filter-field {
                position: absolute;
                top: 3px;
                height: 23px;
                box-sizing: border-box;
                z-index: 1;
            }
            .cct-filter-field:focus-within {
                z-index: 5 !important;
            }
            .cct-filter-input {
                width: 100%;
                height: 100%;
                padding: 2px 84px 2px 6px;
                font-size: 12px;
                font-family: inherit;
                color: #334155;
                background: #ffffff;
                border: 1px solid #cbd5e1;
                border-radius: 4px;
                outline: none;
                box-sizing: border-box;
            }
            .cct-filter-input:focus {
                border-color: var(--primary-color, #2490ef);
            }
            .cct-filter-input.is-active {
                background: rgba(36, 144, 239, 0.08);
                border-color: var(--primary-color, #2490ef);
            }
            .cct-filter-count {
                position: absolute;
                right: 22px;
                top: 3px;
                height: 17px;
                min-width: 22px;
                display: none;
                align-items: center;
                justify-content: center;
                padding: 0 3px;
                font-size: 10px;
                font-weight: 600;
                line-height: 1;
                color: var(--primary-color, #2490ef);
                background: rgba(36, 144, 239, 0.12);
                border-radius: 3px;
                cursor: pointer;
                user-select: none;
            }
            .cct-filter-nav-btn {
                position: absolute;
                top: 3px;
                width: 16px;
                height: 17px;
                display: none;
                align-items: center;
                justify-content: center;
                padding: 0;
                font-size: 14px;
                line-height: 1;
                color: var(--primary-color, #2490ef);
                background: transparent;
                border: 0;
                border-radius: 3px;
                outline: none;
                cursor: pointer;
            }
            .cct-filter-nav-btn:hover:not(:disabled) {
                background: rgba(36, 144, 239, 0.14);
            }
            .cct-filter-nav-btn:disabled {
                opacity: 0.35;
                cursor: default;
            }
            .cct-filter-prev-btn {
                right: 64px;
            }
            .cct-filter-next-btn {
                right: 46px;
            }
            .cct-filter-options-btn {
                position: absolute;
                right: 2px;
                top: 2px;
                width: 18px;
                height: 18px;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                padding: 0;
                font-size: 14px;
                line-height: 1;
                color: #64748b;
                background: transparent;
                border: 1px solid transparent;
                border-radius: 3px;
                outline: none;
                cursor: pointer;
            }
            .cct-filter-options-btn:hover {
                color: #0f172a;
                background: #e2e8f0;
            }
            .cct-filter-options-btn.is-active {
                color: var(--primary-color, #2490ef);
                background: rgba(36, 144, 239, 0.14);
                border-color: rgba(36, 144, 239, 0.35);
            }
            .cct-viewport {
                flex: 1 1 auto;
                position: relative;
                overflow: hidden;
                width: 100%;
                height: 100%;
                min-height: 200px;
                background: #ffffff;
            }
            .cct-canvas {
                position: absolute;
                inset: 0;
                display: block;
                z-index: 1;
                background: #ffffff;
            }
            .cct-scroll-overlay {
                position: absolute;
                inset: 0;
                overflow: scroll;
                z-index: 2;
                pointer-events: auto;
            }
            .cct-scroll-spacer {
                pointer-events: none;
            }
            .cct-cell-editor {
                position: absolute;
                display: none;
                z-index: 10;
                font-family: inherit;
                font-size: 13px;
                border: 2px solid var(--primary-color, #2490ef);
                background: #ffffff;
                outline: none;
                padding: 2px 6px;
                box-shadow: 0 4px 14px rgba(0,0,0,0.15);
                box-sizing: border-box;
            }
            .cct-status-bar {
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 4px 12px;
                height: 28px;
                background: #f8f9fa;
                border-top: 1px solid var(--border-color, #e2e8f0);
                font-size: 12px;
                color: #64748b;
                z-index: 5;
            }
            .cct-status-stats {
                display: flex;
                align-items: center;
                gap: 12px;
            }
            .cct-stat-item strong {
                color: #1e293b;
            }
            .cct-empty-state {
                position: absolute;
                left: 0;
                right: 0;
                bottom: 0;
                display: flex;
                align-items: center;
                justify-content: center;
                flex-direction: column;
                box-sizing: border-box;
                padding: 28px 20px;
                font-size: 13px;
                color: #64748b;
                user-select: none;
                -webkit-user-select: none;
                pointer-events: none;
                z-index: 3;
            }
            .cct-empty-state img, .cct-empty-state img.null-state {
                width: 40px;
                height: auto;
                margin-bottom: 6px;
                opacity: 0.85;
            }
            .cct-empty-state span {
                font-size: 13px;
                color: #64748b;
            }
            .cct-btn-more {
                font-weight: 700;
                letter-spacing: 1px;
                padding: 4px 9px;
                line-height: 1;
            }
            .cct-toolbar-dropdown {
                position: fixed;
                min-width: 175px;
                background: #ffffff;
                border: 1px solid #e2e8f0;
                border-radius: 6px;
                box-shadow: 0 10px 25px rgba(0, 0, 0, 0.12), 0 2px 6px rgba(0, 0, 0, 0.04);
                padding: 4px;
                z-index: 10050;
                user-select: none;
                -webkit-user-select: none;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif;
            }
            .cct-toolbar-dropdown-item {
                display: flex;
                align-items: center;
                gap: 8px;
                padding: 6px 12px;
                font-size: 13px;
                color: #1e293b;
                border-radius: 4px;
                cursor: pointer;
                transition: background-color 0.1s ease, color 0.1s ease;
            }
            .cct-toolbar-dropdown-item:hover {
                background: #f1f5f9;
                color: #2563eb;
            }
            .cct-toolbar-dropdown-item i {
                width: 14px;
                text-align: center;
                font-size: 12px;
                color: #64748b;
            }
            .cct-toolbar-dropdown-item:hover i {
                color: #2563eb;
            }
            .cct-toolbar-dropdown-item .cct-dropdown-label {
                flex: 1 1 auto;
                white-space: nowrap;
            }
            .cct-toolbar-dropdown-item .cct-dropdown-shortcut {
                font-size: 11px;
                color: #94a3b8;
                margin-left: 8px;
            }
            .cct-toolbar-dropdown-sep {
                height: 1px;
                margin: 4px 0;
                background: #e2e8f0;
            }
            .cct-header-menu {
                position: fixed;
                min-width: 175px;
                background: #ffffff;
                border: 1px solid #e2e8f0;
                border-radius: 6px;
                box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.12), 0 8px 10px -6px rgba(0, 0, 0, 0.05);
                padding: 4px 0;
                z-index: 10050;
                font-size: 13px;
                font-family: inherit;
                color: #1e293b;
                user-select: none;
                -webkit-user-select: none;
            }
            .cct-header-menu-item {
                display: flex;
                align-items: center;
                padding: 6px 14px;
                cursor: pointer;
                white-space: nowrap;
                transition: background-color 0.1s ease;
                color: inherit;
            }
            .cct-header-menu-item:hover {
                background: #f1f5f9;
            }
            .cct-header-menu-item.is-disabled,
            .cct-header-menu-item[aria-disabled="true"] {
                opacity: 0.45;
                cursor: not-allowed;
                pointer-events: none;
            }
            .cct-header-menu-sep {
                height: 1px;
                background: #e2e8f0;
                margin: 4px 0;
            }
            .cct-header-menu[data-theme="dark"],
            [data-theme="dark"] .cct-header-menu {
                background: #1e293b;
                border-color: #334155;
                color: #f1f5f9;
                box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.5);
            }
            .cct-header-menu[data-theme="dark"] .cct-header-menu-item:hover,
            [data-theme="dark"] .cct-header-menu-item:hover {
                background: #334155;
            }
            .cct-header-menu[data-theme="dark"] .cct-header-menu-sep,
            [data-theme="dark"] .cct-header-menu-sep {
                background: #334155;
            }
            .canvas-child-table a, .cct-cell a {
                color: inherit !important;
                text-decoration: none !important;
            }
            [data-theme="dark"] .canvas-child-table-wrapper,
            .canvas-child-table-wrapper.cct-dark {
                background: var(--card-bg, #1e293b);
                color: var(--text-color, #f1f5f9);
                border-color: rgba(51, 65, 85, 0.7);
            }
            [data-theme="dark"] .cct-toolbar,
            .canvas-child-table-wrapper.cct-dark .cct-toolbar {
                background: var(--card-bg, #1e293b);
                border-color: #334155;
            }
            [data-theme="dark"] .cct-btn,
            .canvas-child-table-wrapper.cct-dark .cct-btn {
                background: #1e293b;
                color: #f1f5f9;
                border-color: #334155;
            }
            [data-theme="dark"] .cct-btn:hover,
            .canvas-child-table-wrapper.cct-dark .cct-btn:hover {
                background: #334155;
                border-color: #475569;
            }
            [data-theme="dark"] .cct-viewport,
            .canvas-child-table-wrapper.cct-dark .cct-viewport,
            [data-theme="dark"] .cct-canvas,
            .canvas-child-table-wrapper.cct-dark .cct-canvas {
                background: #1e293b;
            }
            [data-theme="dark"] .cct-status-bar,
            .canvas-child-table-wrapper.cct-dark .cct-status-bar {
                background: #0f172a;
                border-color: #334155;
                color: #94a3b8;
            }
            [data-theme="dark"] .cct-status-bar .cct-stat-item strong,
            .canvas-child-table-wrapper.cct-dark .cct-status-bar .cct-stat-item strong {
                color: #f1f5f9;
            }
            [data-theme="dark"] .cct-filter-row,
            .canvas-child-table-wrapper.cct-dark .cct-filter-row,
            [data-theme="dark"] .cct-filter-row-spacer,
            .canvas-child-table-wrapper.cct-dark .cct-filter-row-spacer {
                background: #182234;
                border-color: #334155;
            }
            [data-theme="dark"] .cct-filter-input,
            .canvas-child-table-wrapper.cct-dark .cct-filter-input {
                background: #1e293b;
                color: #f1f5f9;
                border-color: #475569;
            }
            [data-theme="dark"] .cct-filter-options-btn,
            .canvas-child-table-wrapper.cct-dark .cct-filter-options-btn {
                color: #94a3b8;
            }
            [data-theme="dark"] .cct-filter-options-btn:hover,
            .canvas-child-table-wrapper.cct-dark .cct-filter-options-btn:hover {
                color: #f1f5f9;
                background: #334155;
            }
            [data-theme="dark"] .cct-filter-nav-btn,
            .canvas-child-table-wrapper.cct-dark .cct-filter-nav-btn {
                color: #7dd3fc;
            }
            [data-theme="dark"] .cct-filter-nav-btn:hover:not(:disabled),
            .canvas-child-table-wrapper.cct-dark .cct-filter-nav-btn:hover:not(:disabled) {
                background: #334155;
            }
        `;
        document.head.appendChild(style);
    }

    public isDarkMode(): boolean {
        if (this.options.dark_mode !== undefined) {
            return Boolean(this.options.dark_mode);
        }
        if (this.options.theme === "dark") return true;
        if (this.options.theme === "light") return false;
        if (typeof document === "undefined") return false;

        const html = document.documentElement;
        const body = document.body;
        const themeAttr = html?.getAttribute("data-theme") || body?.getAttribute("data-theme") || html?.getAttribute("data-theme-mode");
        if (themeAttr === "dark") return true;
        if (themeAttr === "light") return false;

        const frappeObj = (window as any).frappe;
        if (frappeObj?.ui?.color_mode === "dark") return true;
        if (frappeObj?.boot?.user?.theme === "Dark") return true;

        if (this.wrapperEl && this.wrapperEl.closest('[data-theme="dark"]')) {
            return true;
        }

        if (typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
            return true;
        }

        return false;
    }

    public getThemeColors(isDark: boolean = this.isDarkMode()): CanvasThemeColors {
        if (isDark) {
            return {
                canvasBg: "#1e293b",
                rowEvenBg: "#000000",
                rowOddBg: "#000000",
                groupRowBg: "#243044",
                gridBorder: "#334155",
                textColor: "#f1f5f9",
                textGroupColor: "#ffffff",
                textMuted: "#94a3b8",
                placeholderColor: "#64748b",
                headerBg: "#182234",
                headerBorder: "#334155",
                headerText: "#cbd5e1",
                headerSelectedBg: "#1e3a8a",
                headerSelectedText: "#93c5fd",
                headerFrozenDivider: "#3b82f6",
                rowNumBg: "#182234",
                rowNumBorder: "#334155",
                rowNumText: "#94a3b8",
                rowNumSelectedBg: "#1e3a8a",
                rowNumSelectedText: "#93c5fd",
                cornerBoxBg: "#141c2b",
                cornerBoxBorder: "#334155",
                frozenDivider: "#3b82f6",
                selectionBg: "rgba(59, 130, 246, 0.25)",
                selectionBorder: "#3b82f6",
                checkboxBorder: "#475569",
                checkboxBg: "#1e293b",
                checkboxCheckedBg: "#3b82f6",
                checkboxCheckmark: "#ffffff",
                chevronColor: "#94a3b8",
                chevronHoverColor: "#f1f5f9",
                chevronHoverBg: "rgba(255, 255, 255, 0.12)",
                highlightActiveBg: "rgba(34, 197, 94, 0.45)",
                highlightActiveBorder: "#22c55e",
                highlightMatchBg: "rgba(234, 179, 8, 0.4)",
                highlightMatchBorder: "#eab308",
                buttonBg: "#243044",
                buttonHoverBg: "#334155",
                buttonActiveBg: "#475569",
                buttonBorder: "#475569",
                buttonText: "#f1f5f9",
            };
        }

        return {
            canvasBg: "#ffffff",
            rowEvenBg: "#f9fafb",
            rowOddBg: "#f9fafb",
            groupRowBg: "#f1f5f9",
            gridBorder: "#e2e8f0",
            textColor: "#334155",
            textGroupColor: "#0f172a",
            textMuted: "#64748b",
            placeholderColor: "#9aa0a6",
            headerBg: "#f8f9fa",
            headerBorder: "#cbd5e1",
            headerText: "#475569",
            headerSelectedBg: "#e0e7ff",
            headerSelectedText: "#1e40af",
            headerFrozenDivider: "#94a3b8",
            rowNumBg: "#f8f9fa",
            rowNumBorder: "#cbd5e1",
            rowNumText: "#64748b",
            rowNumSelectedBg: "#e0e7ff",
            rowNumSelectedText: "#1e40af",
            cornerBoxBg: "#e2e8f0",
            cornerBoxBorder: "#cbd5e1",
            frozenDivider: "#cbd5e1",
            selectionBg: "rgba(36, 144, 239, 0.12)",
            selectionBorder: "#2490ef",
            checkboxBorder: "#cbd5e1",
            checkboxBg: "#ffffff",
            checkboxCheckedBg: "#2490ef",
            checkboxCheckmark: "#ffffff",
            chevronColor: "#64748b",
            chevronHoverColor: "#0f172a",
            chevronHoverBg: "rgba(100, 116, 139, 0.15)",
            highlightActiveBg: "#86efac",
            highlightActiveBorder: "#16a34a",
            highlightMatchBg: "#fef08a",
            highlightMatchBorder: "#facc15",
            buttonBg: "#ffffff",
            buttonHoverBg: "#f1f5f9",
            buttonActiveBg: "#e2e8f0",
            buttonBorder: "#cbd5e1",
            buttonText: "#334155",
        };
    }

    private setupThemeListener(): void {
        if (typeof document === "undefined") return;

        if (typeof MutationObserver !== "undefined") {
            this.themeObserver = new MutationObserver(() => {
                this.syncThemeClass();
                this.requestRender();
            });
            this.themeObserver.observe(document.documentElement, {
                attributes: true,
                attributeFilter: ["data-theme", "data-theme-mode", "class"],
            });
            if (document.body) {
                this.themeObserver.observe(document.body, {
                    attributes: true,
                    attributeFilter: ["data-theme", "data-theme-mode", "class"],
                });
            }
        }

        if (typeof window !== "undefined" && window.matchMedia) {
            this.mediaQueryList = window.matchMedia("(prefers-color-scheme: dark)");
            this.mediaQueryHandler = () => {
                this.syncThemeClass();
                this.requestRender();
            };
            if (this.mediaQueryList.addEventListener) {
                this.mediaQueryList.addEventListener("change", this.mediaQueryHandler);
            } else if ((this.mediaQueryList as any).addListener) {
                (this.mediaQueryList as any).addListener(this.mediaQueryHandler);
            }
        }

        this.syncThemeClass();
    }

    private syncThemeClass(): void {
        if (!this.wrapperEl) return;
        const dark = this.isDarkMode();
        this.wrapperEl.classList.toggle("cct-dark", dark);
        if (dark) {
            this.wrapperEl.setAttribute("data-theme", "dark");
        } else {
            this.wrapperEl.removeAttribute("data-theme");
        }
    }

    public getColAlign(col: CanvasChildTableColumn): "left" | "center" | "right" {
        if (col.align) return col.align;
        if (col.fieldtype === "Currency" || col.fieldtype === "Percent") {
            return "right";
        }
        if (col.fieldtype === "Check" || col.fieldtype === "Button" || col.fieldtype === "Signature" || col.fieldtype === "Rating") {
            return "center";
        }
        return "left";
    }

    public isColReqd(col: CanvasChildTableColumn): boolean {
        if (!col) return false;
        if (col.reqd !== undefined) return Boolean(col.reqd);
        const childDoctype = this.child_doctype || (this.frm && this.fieldname && this.frm.get_docfield?.(this.fieldname)?.options);
        if (typeof (window as any).frappe !== "undefined" && childDoctype && (window as any).frappe.meta?.get_docfield) {
            return Boolean((window as any).frappe.meta.get_docfield(childDoctype, col.fieldname)?.reqd);
        }
        return false;
    }

    private initColumns(): void {
        const childDoctype = this.child_doctype || (this.frm && this.fieldname && this.frm.get_docfield?.(this.fieldname)?.options);

        if (this.options.columns && this.options.columns.length > 0) {
            this.columns = this.options.columns.map((c) => {
                const metaDf = (typeof (window as any).frappe !== "undefined" && childDoctype && (window as any).frappe.meta?.get_docfield)
                    ? (window as any).frappe.meta.get_docfield(childDoctype, c.fieldname)
                    : undefined;
                let inListView: boolean | number = 1;
                if (c.in_list_view !== undefined) {
                    inListView = c.in_list_view;
                } else if (metaDf && metaDf.in_list_view !== undefined) {
                    inListView = metaDf.in_list_view;
                }
                return {
                    ...c,
                    in_list_view: inListView,
                    align: this.getColAlign(c),
                    reqd: c.reqd !== undefined ? Boolean(c.reqd) : Boolean(metaDf?.reqd),
                    fetch_from: c.fetch_from || metaDf?.fetch_from,
                    fetch_if_empty: c.fetch_if_empty !== undefined ? Boolean(c.fetch_if_empty) : Boolean(metaDf?.fetch_if_empty),
                    allow_on_submit: c.allow_on_submit !== undefined ? Boolean(c.allow_on_submit) : Boolean(metaDf?.allow_on_submit),
                    permlevel: c.permlevel !== undefined ? Number(c.permlevel) : Number(metaDf?.permlevel || 0),
                };
            });
        } else {
            const grid = this.frm?.fields_dict?.[this.fieldname]?.grid;
            const rawFields: any[] = (grid && Array.isArray(grid.docfields) && grid.docfields.length > 0)
                ? grid.docfields
                : (typeof (window as any).frappe !== "undefined" && childDoctype && (window as any).frappe.meta?.get_docfields
                    ? (window as any).frappe.meta.get_docfields(childDoctype)
                    : []);

            const layoutTypes = new Set(["Section Break", "Column Break", "Tab Break", "HTML", "Fold"]);
            if (rawFields && rawFields.length > 0) {
                this.columns = rawFields
                    .filter((df: any) => df && df.fieldname && !layoutTypes.has(df.fieldtype) && !df.hidden)
                    .map((df: any) => ({
                        fieldname: df.fieldname,
                        label: (typeof (window as any).__ === "function" ? (window as any).__(df.label || df.fieldname) : df.label) || df.fieldname,
                        fieldtype: df.fieldtype || "Data",
                        in_list_view: df.in_list_view !== undefined ? df.in_list_view : 1,
                        options: df.options,
                        default: df.default,
                        placeholder: df.placeholder,
                        width: Number(df.columns) ? Math.max(80, Number(df.columns) * 60) : (df.width || 120),
                        align: ["Currency", "Percent"].includes(df.fieldtype) ? "right" : (df.fieldtype === "Check" ? "center" : "left"),
                        read_only: Boolean(df.read_only),
                        reqd: Boolean(df.reqd),
                        fetch_from: df.fetch_from,
                        fetch_if_empty: Boolean(df.fetch_if_empty),
                        allow_on_submit: Boolean(df.allow_on_submit),
                        permlevel: Number(df.permlevel || 0),
                    }));
            }
        }

        // Register fetch_from mappings with parent Frappe form if available
        if (this.frm && typeof this.frm.add_fetch === "function") {
            const childDoctype = this.child_doctype || (this.fieldname && this.frm.get_docfield?.(this.fieldname)?.options) || "*";
            for (const col of this.columns) {
                if (col.fetch_from && typeof col.fetch_from === "string" && col.fetch_from.includes(".")) {
                    const parts = col.fetch_from.split(".");
                    if (parts.length === 2 && parts[0] && parts[1]) {
                        this.frm.add_fetch(parts[0].trim(), parts[1].trim(), col.fieldname, childDoctype);
                    }
                }
            }
        }

        if (this.columns.length === 0) {
            this.columns = [
                { fieldname: "row_code", label: "Row Code", width: 120 },
                { fieldname: "title", label: "Title", width: 220 },
                { fieldname: "qty", label: "Qty", width: 90, align: "right" },
                { fieldname: "rate", label: "Rate", width: 110, align: "right" },
                { fieldname: "amount", label: "Amount", width: 120, align: "right" },
            ];
        }

        // Initialize column widths
        this.columns.forEach((col, idx) => {
            const w = col.width || 120;
            this.colWidths.set(idx, w);
        });

        if (typeof this.options.freeze_columns === "number" && this.options.freeze_columns > 0) {
            for (let i = 0; i < Math.min(this.options.freeze_columns, this.columns.length); i++) {
                this.columns[i].freeze = true;
            }
        }

        if (this.data && this.data.length > 0) {
            applyDefaultsToRows(this.data, this.columns as any, { frm: this.frm, fieldname: this.fieldname });
        }
    }

    private initData(): void {
        if (this.options.data && Array.isArray(this.options.data)) {
            this.data = [...this.options.data];
        } else if (this.frm && this.fieldname && Array.isArray(this.frm.doc[this.fieldname])) {
            this.data = this.frm.doc[this.fieldname];
        } else {
            this.data = [];
        }
        this.syncDataToFrappeModel();
        applyDefaultsToRows(this.data, this.columns as any, { frm: this.frm, fieldname: this.fieldname });
        this.applyFetchFromForRows(this.data);
        this.filteredData = [...this.data];
    }

    public syncDataToFrappeModel(): void {
        if (!this.frm || !this.fieldname) return;
        const parentName = this.frm.doc?.name || "";
        const parentType = this.frm.doc?.doctype || "";
        const childDocType = this.child_doctype || (this.frm.get_docfield?.(this.fieldname)?.options) || "";
        const locals = (typeof (window as any).frappe !== "undefined" && (window as any).locals)
            ? (window as any).locals
            : null;

        if (locals && childDocType && !locals[childDocType]) {
            locals[childDocType] = {};
        }

        for (let i = 0; i < this.data.length; i++) {
            const row = this.data[i];
            if (!row) continue;
            if (childDocType && !row.doctype) row.doctype = childDocType;
            if (!row.name) {
                row.name = (window as any).frappe?.model?.get_new_name?.(row.doctype || childDocType) ||
                    `row_${String(i + 1).padStart(5, "0")}`;
            }
            if (parentName) row.parent = parentName;
            if (parentType) row.parenttype = parentType;
            row.parentfield = this.fieldname;
            row.idx = i + 1;
            if (row.docstatus === undefined) row.docstatus = this.frm.doc?.docstatus || 0;
            if (row.__islocal === undefined && !row.creation) row.__islocal = 1;

            if (locals && row.doctype && row.name) {
                locals[row.doctype][row.name] = row;
            }
        }
        this.frm.doc[this.fieldname] = this.data;
        this.applyFetchFromForRows(this.data);
    }

    public isSearchBoxVisible(): boolean {
        const hidden = Boolean(this.options.hide_search_box_global || this.options.hide_search_box_globle);
        if (this.options.show_search_box !== undefined) {
            return Boolean(this.options.show_search_box) && !hidden;
        }
        return !hidden;
    }

    public setSearchBoxVisible(visible: boolean): this {
        const show = Boolean(visible);
        const hidden = !show;
        this.options.show_search_box = show;
        this.options.hide_search_box_global = hidden;
        this.options.hide_search_box_globle = hidden;
        if (this.searchBoxEl) this.searchBoxEl.style.display = show ? "" : "none";
        if (!show && this.searchInput && this.searchInput.value) {
            this.searchInput.value = "";
            this.applySearch("");
        }
        return this;
    }

    private buildDOM(): void {
        this.container.innerHTML = "";
        this.wrapperEl = document.createElement("div");
        this.wrapperEl.className = "canvas-child-table-wrapper";
        this.syncThemeClass();

        // 1. Toolbar
        if (this.options.show_toolbar) {
            this.toolbarEl = document.createElement("div");
            this.toolbarEl.className = "cct-toolbar";
            this.toolbarEl.innerHTML = `
                <div class="cct-toolbar-group">
                    ${this.options.editable !== false && this.options.show_add_button !== false ? `
                        <button type="button" class="cct-btn cct-btn-primary" data-action="add-row">
                            <span>+ Add Row</span>
                        </button>
                    ` : ""}
                    ${this.options.enable_hierarchy ? `
                        <button type="button" class="cct-btn" data-action="expand-all">Expand All</button>
                        <button type="button" class="cct-btn" data-action="collapse-all">Collapse All</button>
                    ` : ""}
                    ${this.options.show_copy_buttons !== false ? `
                        <button type="button" class="cct-btn" data-action="copy-all">
                            <span>Copy All</span>
                        </button>
                        <button type="button" class="cct-btn" data-action="copy-visible">
                            <span>Copy Visible</span>
                        </button>
                    ` : ""}
                </div>
                <div class="cct-toolbar-group">
                    <div class="cct-search-box">
                        <input type="text" class="cct-search" placeholder="Search rows..." />
                        <button type="button" class="cct-search-toggle cct-search-toggle-case" title="Match Case" aria-label="Match Case" aria-pressed="false">Aa</button>
                        <button type="button" class="cct-search-toggle cct-search-toggle-word" title="Match Whole Word" aria-label="Match Whole Word" aria-pressed="false"><span class="cct-toggle-ab">ab</span></button>
                        <span class="cct-search-count"></span>
                        <button type="button" class="cct-search-nav-btn cct-search-prev" title="Previous match (Shift+Enter)" disabled>
                            <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor">
                                <path d="M7.646 4.646a.5.5 0 0 1 .708 0l6 6a.5.5 0 0 1-.708.708L8 5.707l-5.646 5.647a.5.5 0 0 1-.708-.708l6-6z"/>
                            </svg>
                        </button>
                        <button type="button" class="cct-search-nav-btn cct-search-next" title="Next match (Enter)" disabled>
                            <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor">
                                <path d="M1.646 4.646a.5.5 0 0 1 .708 0L8 10.293l5.646-5.647a.5.5 0 0 1 .708.708l-6 6a.5.5 0 0 1-.708 0l-6-6a.5.5 0 0 1 0-.708z"/>
                            </svg>
                        </button>
                        <button type="button" class="cct-search-nav-btn cct-search-clear" title="Clear search (Esc)" style="display: none;">
                            <svg viewBox="0 0 16 16" width="10" height="10" fill="currentColor">
                                <path d="M2.146 2.854a.5.5 0 1 1 .708-.708L8 7.293l5.146-5.147a.5.5 0 0 1 .708.708L8.707 8l5.147 5.146a.5.5 0 0 1-.708.708L8 8.707l-5.146 5.147a.5.5 0 0 1-.708-.708L7.293 8 2.146 2.854z"/>
                            </svg>
                        </button>
                        <button type="button" class="cct-search-nav-btn cct-search-options-btn" title="Search options" aria-label="Search options">
                            <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor">
                                <circle cx="8" cy="3" r="1.5"/>
                                <circle cx="8" cy="8" r="1.5"/>
                                <circle cx="8" cy="13" r="1.5"/>
                            </svg>
                        </button>
                    </div>
                    <button type="button" class="cct-btn cct-btn-more" data-action="more-options" title="More options">
                        <span>...</span>
                    </button>
                </div>
            `;
            this.wrapperEl.appendChild(this.toolbarEl);
            this.searchBoxEl = this.toolbarEl.querySelector(".cct-search-box") as HTMLElement | null || undefined;
            if (this.searchBoxEl) this.searchBoxEl.style.display = this.isSearchBoxVisible() ? "" : "none";
            this.searchInput = this.toolbarEl.querySelector(".cct-search") as HTMLInputElement;
            this.searchCaseBtn = this.toolbarEl.querySelector(".cct-search-toggle-case") as HTMLButtonElement;
            this.searchWordBtn = this.toolbarEl.querySelector(".cct-search-toggle-word") as HTMLButtonElement;
            this.searchCountEl = this.toolbarEl.querySelector(".cct-search-count") as HTMLElement;
            this.searchPrevBtn = this.toolbarEl.querySelector(".cct-search-prev") as HTMLButtonElement;
            this.searchNextBtn = this.toolbarEl.querySelector(".cct-search-next") as HTMLButtonElement;
            this.searchClearBtn = this.toolbarEl.querySelector(".cct-search-clear") as HTMLButtonElement;
            this.searchOptionsBtn = this.toolbarEl.querySelector(".cct-search-options-btn") as HTMLButtonElement;
        }

        // 2. Viewport & Canvas
        this.viewportEl = document.createElement("div");
        this.viewportEl.className = "cct-viewport";

        this.canvas = document.createElement("canvas");
        this.canvas.className = "cct-canvas";
        this.ctx = this.canvas.getContext("2d") as CanvasRenderingContext2D;

        this.scrollOverlay = document.createElement("div");
        this.scrollOverlay.className = "cct-scroll-overlay";

        this.scrollSpacer = document.createElement("div");
        this.scrollSpacer.className = "cct-scroll-spacer";
        this.scrollOverlay.appendChild(this.scrollSpacer);

        this.cellEditor = document.createElement("input");
        this.cellEditor.className = "cct-cell-editor";

        this.controlContainer = document.createElement("div");
        this.controlContainer.className = "cct-control-container";

        this.emptyStateEl = document.createElement("div");
        this.emptyStateEl.className = "cct-empty-state";
        const emptyImg = this.options.empty_state_image || "/assets/frappe/images/ui-states/list-empty-state.svg";
        const emptyText = this.options.empty_state_text || (typeof (window as any).__ === "function" ? (window as any).__("Nothing to show") : "Nothing to show");
        this.emptyStateEl.innerHTML = `
            <img src="${emptyImg}" alt="Generic Empty State" class="null-state">
            <span>${emptyText}</span>
        `;
        this.emptyStateEl.style.display = "none";

        this.viewportEl.appendChild(this.canvas);
        this.viewportEl.appendChild(this.scrollOverlay);
        this.viewportEl.appendChild(this.cellEditor);
        this.viewportEl.appendChild(this.controlContainer);
        this.viewportEl.appendChild(this.emptyStateEl);
        this.buildFilterRow();
        this.wrapperEl.appendChild(this.viewportEl);

        // 3. Status Bar
        if (this.options.show_status_bar) {
            this.statusBarEl = document.createElement("div");
            this.statusBarEl.className = "cct-status-bar";
            this.statusBarEl.innerHTML = `
                <div class="cct-status-stats">
                    <span class="cct-stat-item">Rows: <strong class="cct-row-count">0</strong></span>
                    <span class="cct-stat-item">FPS: <strong class="cct-fps">60</strong></span>
                </div>
                <div class="cct-status-stats">
                    <span class="cct-stat-item">Count: <strong class="cct-count">0</strong></span>
                    <span class="cct-stat-item">Sum: <strong class="cct-sum">0</strong></span>
                    <span class="cct-stat-item">Avg: <strong class="cct-avg">0</strong></span>
                    <span class="cct-stat-item">Min: <strong class="cct-min">0</strong></span>
                    <span class="cct-stat-item">Max: <strong class="cct-max">0</strong></span>
                </div>
            `;
            this.wrapperEl.appendChild(this.statusBarEl);
        }

        this.container.appendChild(this.wrapperEl);
    }

    // --------------------------------------------------------------------------
    // Per-Column Filter Inputs
    // --------------------------------------------------------------------------

    private buildFilterRow(): void {
        if (!this.options.show_column_filters) return;

        this.filterRowEl = document.createElement("div");
        this.filterRowEl.className = "cct-filter-row";
        this.filterRowEl.addEventListener("wheel", (e) => {
            this.scrollOverlay.scrollLeft += e.deltaX;
            this.scrollOverlay.scrollTop += e.deltaY;
            e.preventDefault();
        }, { passive: false });

        const spacer = document.createElement("div");
        spacer.className = "cct-filter-row-spacer";
        this.filterRowEl.appendChild(spacer);

        this.rebuildFilterInputs();
        this.viewportEl.appendChild(this.filterRowEl);
    }

    private rebuildFilterInputs(): void {
        this.filterInputs.clear();
        this.filterFields.clear();
        this.filterOptionBtns.clear();
        this.filterCounts.clear();
        this.filterPrevBtns.clear();
        this.filterNextBtns.clear();
        if (!this.filterRowEl) return;

        for (const el of Array.from(this.filterRowEl.querySelectorAll(".cct-filter-field"))) {
            el.remove();
        }

        const __ = (text: string) => (typeof (window as any).__ === "function" ? (window as any).__(text) : text);

        this.columns.forEach((col, c) => {
            if (this.isColHidden(c)) return;
            const label = col.label || col.fieldname;
            const state = this.columnFilters.get(c);

            const field = document.createElement("div");
            field.className = "cct-filter-field";

            const input = document.createElement("input");
            input.type = "text";
            input.className = "cct-filter-input";
            input.title = label;
            input.setAttribute("aria-label", `${__("Search")} ${label}`);
            if (state) {
                input.value = state.query;
                input.classList.toggle("is-active", Boolean(state.query.trim()));
            }
            input.addEventListener("input", () => this.onColumnFilterInput(c, input.value));
            input.addEventListener("keydown", (e) => {
                if (e.key === "Escape") {
                    input.value = "";
                    this.onColumnFilterInput(c, "");
                } else if (e.key === "Enter") {
                    e.preventDefault();
                    this.navigateColumnFilterMatch(c, e.shiftKey ? -1 : 1);
                }
            });

            const count = document.createElement("span");
            count.className = "cct-filter-count";
            count.title = `${__("Click for next match, Shift+click for previous")}`;
            count.addEventListener("mousedown", (e) => e.preventDefault());
            count.addEventListener("click", (e) => {
                e.preventDefault();
                e.stopPropagation();
                this.navigateColumnFilterMatch(c, e.shiftKey ? -1 : 1);
            });

            const prev = document.createElement("button");
            prev.type = "button";
            prev.className = "cct-filter-nav-btn cct-filter-prev-btn";
            prev.innerHTML = "&#8249;";
            prev.title = __("Previous match (Shift+Enter)");
            prev.setAttribute("aria-label", `${__("Previous match")}: ${label}`);
            prev.addEventListener("mousedown", (e) => e.preventDefault());
            prev.addEventListener("click", (e) => {
                e.preventDefault();
                e.stopPropagation();
                this.navigateColumnFilterMatch(c, -1);
            });

            const next = document.createElement("button");
            next.type = "button";
            next.className = "cct-filter-nav-btn cct-filter-next-btn";
            next.innerHTML = "&#8250;";
            next.title = __("Next match (Enter)");
            next.setAttribute("aria-label", `${__("Next match")}: ${label}`);
            next.addEventListener("mousedown", (e) => e.preventDefault());
            next.addEventListener("click", (e) => {
                e.preventDefault();
                e.stopPropagation();
                this.navigateColumnFilterMatch(c, 1);
            });

            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "cct-filter-options-btn";
            btn.innerHTML = "&#8943;";
            btn.title = __("Search options");
            btn.setAttribute("aria-label", `${__("Search options")}: ${label}`);
            btn.classList.toggle("is-active", Boolean(state && this.hasActiveColumnFilterOptions(state)));
            btn.addEventListener("mousedown", (e) => e.preventDefault());
            btn.addEventListener("click", (e) => {
                e.preventDefault();
                e.stopPropagation();
                this.openColumnFilterOptionsMenu(c, btn);
            });

            field.appendChild(input);
            field.appendChild(prev);
            field.appendChild(next);
            field.appendChild(count);
            field.appendChild(btn);
            this.filterInputs.set(c, input);
            this.filterFields.set(c, field);
            this.filterOptionBtns.set(c, btn);
            this.filterCounts.set(c, count);
            this.filterPrevBtns.set(c, prev);
            this.filterNextBtns.set(c, next);
            this.filterRowEl!.appendChild(field);
        });
        this.layoutFilterInputs();
        this.updateColumnFilterCounters();
    }

    private getColumnFilterState(colIndex: number): CanvasColumnFilterState {
        let state = this.columnFilters.get(colIndex);
        if (!state) {
            state = {
                query: "",
                hideUnmatchedRows: true,
                matchCase: false,
                matchWholeWord: false,
                matchEntireCell: false,
            };
            this.columnFilters.set(colIndex, state);
        }
        return state;
    }

    private hasActiveColumnFilterOptions(state: CanvasColumnFilterState): boolean {
        return state.hideUnmatchedRows === false || state.matchCase || state.matchWholeWord || state.matchEntireCell;
    }

    public updateColumnFilterCounters(): void {
        this.filterCounts.forEach((el, c) => {
            const matches = this.columnFilterMatches.get(c) || [];
            const index = this.columnFilterActiveIndex.get(c) ?? -1;
            const field = this.filterFields.get(c);
            const width = field ? parseFloat(field.style.width) || 0 : 0;
            const input = this.filterInputs.get(c);
            const btn = this.filterOptionBtns.get(c);
            const prev = this.filterPrevBtns.get(c);
            const next = this.filterNextBtns.get(c);
            const hasResults = matches.length > 0 && index >= 0;
            const showNav = width >= 120 && hasResults;
            const showCount = width >= 80 && hasResults;
            const showOptions = width >= 38;

            if (input) {
                input.style.paddingRight = showNav ? "84px" : showCount ? "44px" : showOptions ? "24px" : "6px";
            }
            if (btn) btn.style.display = showOptions ? "inline-flex" : "none";

            if (!hasResults) {
                el.textContent = "";
                el.style.display = "none";
                if (prev) prev.style.display = "none";
                if (next) next.style.display = "none";
                return;
            }

            el.textContent = `${index + 1}/${matches.length}`;
            el.style.display = showCount ? "inline-flex" : "none";
            if (prev) {
                prev.style.display = showNav ? "inline-flex" : "none";
                prev.disabled = matches.length < 2;
            }
            if (next) {
                next.style.display = showNav ? "inline-flex" : "none";
                next.disabled = matches.length < 2;
            }
        });
    }

    public navigateColumnFilterMatch(colIndex: number, delta: number): void {
        const matches = this.columnFilterMatches.get(colIndex) || [];
        if (matches.length === 0) return;
        let index = this.columnFilterActiveIndex.get(colIndex) ?? 0;
        index = (index + delta + matches.length) % matches.length;
        this.columnFilterActiveIndex.set(colIndex, index);
        const match = matches[index];
        this.activeRow = match.row;
        this.activeCol = match.col;
        this.selection = { r1: match.row, c1: match.col, r2: match.row, c2: match.col };
        this.ensureVisible(match.row, match.col);
        this.updateColumnFilterCounters();
        this.requestRender();
    }

    private getCellMatchers(colIndex: number): RegExp[] {
        const matchers: RegExp[] = [];
        const globalMatcher = this.getSearchRegex();
        if (globalMatcher) matchers.push(globalMatcher);
        const state = this.columnFilters.get(colIndex);
        if (state) {
            const matcher = this.getColumnFilterRegex(state);
            if (matcher) matchers.push(matcher);
        }
        return matchers;
    }

    private isActiveCellMatch(row: number, col: number): boolean {
        if (
            this.activeMatchIndex >= 0 &&
            this.searchMatches.length > 0 &&
            this.searchMatches[this.activeMatchIndex]?.row === row &&
            this.searchMatches[this.activeMatchIndex]?.col === col
        ) {
            return true;
        }
        const index = this.columnFilterActiveIndex.get(col) ?? -1;
        const matches = this.columnFilterMatches.get(col);
        return index >= 0 && Boolean(matches) && matches![index]?.row === row && matches![index]?.col === col;
    }

    public getColumnFilterRegex(state: CanvasColumnFilterState): RegExp | null {
        const q = (state.query || "").trim();
        if (!q) return null;

        let pattern = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        if (state.matchEntireCell) {
            pattern = `^${pattern}$`;
        } else if (state.matchWholeWord) {
            const startsWithWord = /^[\p{L}\p{N}]/u.test(q);
            const endsWithWord = /[\p{L}\p{N}]$/u.test(q);
            const prefix = startsWithWord ? "(?<![\\p{L}\\p{N}])" : "";
            const suffix = endsWithWord ? "(?![\\p{L}\\p{N}])" : "";
            pattern = `${prefix}${pattern}${suffix}`;
        }
        const flags = (state.matchCase ? "g" : "gi") + "u";
        try {
            return new RegExp(pattern, flags);
        } catch {
            const flagsFallback = state.matchCase ? "g" : "gi";
            let patFallback = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            if (state.matchEntireCell) {
                patFallback = `^${patFallback}$`;
            } else if (state.matchWholeWord) {
                const prefix = /^[a-zA-Z0-9]/.test(q) ? "(?<![a-zA-Z0-9])" : "";
                const suffix = /[a-zA-Z0-9]$/.test(q) ? "(?![a-zA-Z0-9])" : "";
                patFallback = `${prefix}${patFallback}${suffix}`;
            }
            try {
                return new RegExp(patFallback, flagsFallback);
            } catch {
                return null;
            }
        }
    }

    private columnValueMatches(row: any, col: CanvasChildTableColumn, matcher: RegExp): boolean {
        const raw = row ? row[col.fieldname] : undefined;
        if (raw === null || raw === undefined || raw === "") return false;
        matcher.lastIndex = 0;
        if (matcher.test(String(raw))) return true;
        if (typeof raw === "number" || col.fieldtype === "Currency" || col.format || col.formatter) {
            try {
                matcher.lastIndex = 0;
                return matcher.test(this.formatValue(raw, col, row));
            } catch { }
        }
        return false;
    }

    private onColumnFilterInput(colIndex: number, value: string): void {
        const timer = this.columnFilterTimers.get(colIndex);
        if (timer) clearTimeout(timer);
        this.columnFilterTimers.set(colIndex, setTimeout(() => {
            const v = value || "";
            const state = this.getColumnFilterState(colIndex);
            state.query = v;
            const input = this.filterInputs.get(colIndex);
            if (input) input.classList.toggle("is-active", Boolean(v.trim()));
            this.applySearch(this.searchInput ? this.searchInput.value : "");
        }, 120));
    }

    private scheduleLayoutFilterInputs(): void {
        if (this.layoutFilterRafId !== null) return;
        this.layoutFilterRafId = requestAnimationFrame(() => {
            this.layoutFilterRafId = null;
            this.layoutFilterInputs();
        });
    }

    public layoutFilterInputs(): void {
        if (!this.filterRowEl) return;
        this.filterRowEl.style.top = this.headerHeight + "px";
        this.filterRowEl.style.height = this.filterRowHeight + "px";
        const spacer = this.filterRowEl.querySelector(".cct-filter-row-spacer") as HTMLElement | null;
        if (spacer) {
            spacer.style.width = this.rowNumWidth + "px";
            spacer.style.height = this.filterRowHeight + "px";
        }
        const scrollLeft = this.scrollOverlay ? this.scrollOverlay.scrollLeft : 0;
        const k = this.getFrozenColCount();
        const frozenWidth = this.getFrozenWidth();
        this.filterFields.forEach((field, c) => {
            const padX = 4;
            const colWidth = this.getColWidth(c);
            const width = Math.max(0, colWidth - padX * 2);
            const rawX = (c < k
                ? this.rowNumWidth + this.getColX(c)
                : this.rowNumWidth + this.getColX(c) - scrollLeft) + padX;
            field.style.width = width + "px";
            field.style.left = rawX + "px";
            field.style.zIndex = c < k ? "2" : "1";
            field.style.visibility = c >= k && rawX + width <= this.rowNumWidth + frozenWidth ? "hidden" : "visible";
        });
        this.updateColumnFilterCounters();
    }

    public applyColumnFilters(): void {
        if (this.columnFilters.size === 0) {
            this.preColumnFilterData = null;
            return;
        }
        if (!this.preColumnFilterData) {
            this.preColumnFilterData = this.filteredData.slice();
        }

        const active = Array.from(this.columnFilters.entries())
            .map(([c, state]) => ({
                c,
                state,
                col: this.columns[c],
                matcher: this.getColumnFilterRegex(state),
            }))
            .filter((item) => Boolean(item.matcher) && Boolean(item.col) && !this.isColHidden(item.c) && item.state.hideUnmatchedRows !== false);

        if (active.length === 0) {
            this.filteredData = this.preColumnFilterData.slice();
            this.preColumnFilterData = null;
            this.rebuildRowMetaForFiltered();
            this.syncSpacer();
            return;
        }

        const matchesAll = (row: any): boolean => active.every(({ col, matcher }) =>
            this.columnValueMatches(row, col!, matcher!)
        );

        let rows = this.preColumnFilterData.filter(matchesAll);

        if (this.options.enable_hierarchy) {
            const hierarchyField = this.options.hierarchy_field || "parent_row_name";
            const rowKeyField = this.options.row_key_field || "name";
            const byKey = new Map<string, any>();
            for (const row of this.preColumnFilterData) {
                const key = String(row[rowKeyField] || row.row_name || row.name || "");
                if (key) byKey.set(key, row);
            }
            const ancestors = new Set<any>();
            for (const row of rows) {
                let parentKey = row[hierarchyField];
                while (parentKey) {
                    const parent = byKey.get(String(parentKey));
                    if (!parent) break;
                    ancestors.add(parent);
                    parentKey = parent[hierarchyField];
                }
            }
            const include = new Set<any>([...rows, ...ancestors]);
            rows = this.preColumnFilterData.filter((row) => include.has(row));
        }

        this.filteredData = rows;
        this.rebuildRowMetaForFiltered();
        if (this.scrollOverlay) this.scrollOverlay.scrollTop = 0;
        this.syncSpacer();
    }

    private appendColumnFilterMatches(cellMatches: { row: number; col: number }[]): void {
        this.columnFilterMatches.clear();
        this.columnFilterActiveIndex.clear();

        const active = Array.from(this.columnFilters.entries())
            .map(([c, state]) => ({
                c,
                col: this.columns[c],
                matcher: this.getColumnFilterRegex(state),
                hideRows: state.hideUnmatchedRows !== false,
            }))
            .filter((item) => Boolean(item.matcher) && Boolean(item.col) && !this.isColHidden(item.c));

        const seen = new Set<string>();
        for (const match of cellMatches) seen.add(`${match.row}:${match.col}`);

        for (const item of active) {
            const matches: { row: number; col: number }[] = [];
            for (let r = 0; r < this.filteredData.length; r++) {
                if (!this.columnValueMatches(this.filteredData[r], item.col!, item.matcher!)) continue;
                matches.push({ row: r, col: item.c });
                if (!item.hideRows) {
                    const key = `${r}:${item.c}`;
                    if (!seen.has(key)) {
                        seen.add(key);
                        cellMatches.push({ row: r, col: item.c });
                    }
                }
            }
            this.columnFilterMatches.set(item.c, matches);
            this.columnFilterActiveIndex.set(item.c, matches.length > 0 ? 0 : -1);
        }

        this.updateColumnFilterCounters();
    }

    private rebuildRowMetaForFiltered(): void {
        this.rowMeta.clear();
        const indentField = this.options.indent_field || "indent";
        const isGroupField = this.options.is_group_field || "is_group";
        for (let i = 0; i < this.filteredData.length; i++) {
            const row = this.filteredData[i];
            this.rowMeta.set(i, {
                collapsed: this.collapsedRowKeys.has(String(row[this.options.row_key_field || "name"] || row.name || row.row_name || i)),
                indent: Number(row[indentField]) || 0,
                isGroup: Boolean(row[isGroupField] || row.__is_group),
            });
        }
    }

    public setColumnFilter(fieldname: string, value: string): this {
        const c = this.columns.findIndex((col) => col && col.fieldname === fieldname);
        if (c >= 0) {
            const v = value || "";
            const state = this.getColumnFilterState(c);
            state.query = v;
            const input = this.filterInputs.get(c);
            if (input) {
                input.value = v;
                input.classList.toggle("is-active", Boolean(v.trim()));
            }
            this.applySearch(this.searchInput ? this.searchInput.value : "");
        }
        return this;
    }

    public clearColumnFilters(): this {
        this.columnFilters.clear();
        this.filterInputs.forEach((input) => {
            input.value = "";
            input.classList.remove("is-active");
        });
        this.filterOptionBtns.forEach((btn) => btn.classList.remove("is-active"));
        this.preColumnFilterData = null;
        this.applySearch(this.searchInput ? this.searchInput.value : "");
        return this;
    }

    // --------------------------------------------------------------------------
    // Sizing & Coordinate Math
    // --------------------------------------------------------------------------

    public isColHidden(c: number): boolean {
        const col = this.columns[c];
        if (!col) return true;
        if (col.hidden) return true;
        if (col.in_list_view !== undefined && !col.in_list_view) return true;
        return false;
    }

    public getNominalColWidth(c: number): number {
        return this.colWidths.get(c) || this.columns[c]?.width || 120;
    }

    public getFirstVisibleColIndex(): number {
        for (let i = 0; i < this.columns.length; i++) {
            if (!this.isColHidden(i)) return i;
        }
        return -1;
    }

    public getLastVisibleColIndex(): number {
        for (let i = this.columns.length - 1; i >= 0; i--) {
            if (!this.isColHidden(i)) return i;
        }
        return -1;
    }

    public getViewportClientWidth(): number {
        if (this.scrollOverlay && this.scrollOverlay.clientWidth > 0) {
            return this.scrollOverlay.clientWidth;
        }
        if (this.viewportEl && this.viewportEl.clientWidth > 0) {
            return this.viewportEl.clientWidth;
        }
        if (this.wrapperEl && this.wrapperEl.clientWidth > 0) {
            return this.wrapperEl.clientWidth;
        }
        return this.viewWidth || 0;
    }

    public getColWidth(c: number): number {
        if (this.isColHidden(c)) return 0;
        const baseW = this.getNominalColWidth(c);
        const lastColIdx = this.getLastVisibleColIndex();
        if (c === lastColIdx) {
            const containerWidth = this.getViewportClientWidth();
            if (containerWidth > 0) {
                let precedingWidth = this.rowNumWidth;
                for (let i = 0; i < this.columns.length; i++) {
                    if (i !== c && !this.isColHidden(i)) {
                        precedingWidth += this.getNominalColWidth(i);
                    }
                }
                if (precedingWidth + baseW < containerWidth) {
                    return containerWidth - precedingWidth;
                }
            }
        }
        return baseW;
    }

    public getFrozenColCount(): number {
        let count = 0;
        for (let i = 0; i < this.columns.length; i++) {
            if (this.columns[i].freeze) {
                count = i + 1;
            }
        }
        return count;
    }

    public getFrozenWidth(): number {
        let w = 0;
        const k = this.getFrozenColCount();
        for (let c = 0; c < k; c++) {
            if (!this.isColHidden(c)) {
                w += this.getColWidth(c);
            }
        }
        return w;
    }

    public getTotalWidth(): number {
        let w = this.rowNumWidth;
        for (let c = 0; c < this.columns.length; c++) {
            w += this.getColWidth(c);
        }
        return w;
    }

    public getGridBodyTop(): number {
        return this.headerHeight + (this.options.show_column_filters ? this.filterRowHeight : 0);
    }

    public getTotalHeight(): number {
        return this.getGridBodyTop() + this.filteredData.length * this.rowHeight;
    }

    public getColX(targetCol: number): number {
        let x = 0;
        for (let c = 0; c < targetCol; c++) {
            x += this.getColWidth(c);
        }
        return x;
    }

    public syncSpacer(): void {
        this.scrollSpacer.style.width = this.getTotalWidth() + "px";
        this.scrollSpacer.style.height = this.getTotalHeight() + "px";
        this.updateEmptyState();
    }

    public updateEmptyState(): void {
        if (!this.emptyStateEl) return;
        const isEmpty = this.filteredData.length === 0;
        this.emptyStateEl.style.display = isEmpty ? "flex" : "none";
        this.emptyStateEl.style.top = this.getGridBodyTop() + "px";
    }

    private scheduleResize(): void {
        if (this.resizeRafId !== null) return;
        this.resizeRafId = requestAnimationFrame(() => {
            this.resizeRafId = null;
            this.resize();
        });
    }

    public resize(): void {
        const dpr = window.devicePixelRatio || 1;
        const viewWidth = this.viewportEl ? this.viewportEl.clientWidth : 0;
        const viewHeight = this.viewportEl ? this.viewportEl.clientHeight : 0;
        const dprChanged = dpr !== this.lastResizeDpr;

        if (
            viewWidth === this.lastResizeWidth &&
            viewHeight === this.lastResizeHeight &&
            !dprChanged
        ) {
            return;
        }

        this.dpr = dpr;
        this.viewWidth = viewWidth;
        this.viewHeight = viewHeight;
        this.lastResizeDpr = dpr;
        this.lastResizeWidth = viewWidth;
        this.lastResizeHeight = viewHeight;

        if (this.viewWidth > 0 && this.viewHeight > 0) {
            const backingWidth = Math.floor(this.viewWidth * this.dpr);
            const backingHeight = Math.floor(this.viewHeight * this.dpr);
            const backingChanged =
                this.canvas.width !== backingWidth || this.canvas.height !== backingHeight;

            if (backingChanged) {
                this.canvas.width = backingWidth;
                this.canvas.height = backingHeight;
                this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

                // Pre-fill canvas with theme background immediately to prevent any empty/black frame
                const isDark = this.isDarkMode();
                const theme = this.getThemeColors(isDark);
                this.ctx.fillStyle = theme.canvasBg;
                this.ctx.fillRect(0, 0, this.viewWidth, this.viewHeight);
            } else if (dprChanged) {
                this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
            }

            const cssWidth = this.viewWidth + "px";
            const cssHeight = this.viewHeight + "px";
            if (this.canvas.style.width !== cssWidth) this.canvas.style.width = cssWidth;
            if (this.canvas.style.height !== cssHeight) this.canvas.style.height = cssHeight;
        }

        this.syncSpacer();
        this.layoutFilterInputs();

        if (this.isEditing && this.activeRow >= 0 && this.activeCol >= 0) {
            const rect = this.getCellRect(this.activeRow, this.activeCol);
            const col = this.columns[this.activeCol];
            if (this.controlContainer && this.controlContainer.style.display !== "none" && col) {
                this.positionControlContainer(rect, col);
            }
            if (this.cellEditor && this.cellEditor.style.display !== "none") {
                this.cellEditor.style.left = rect.x + "px";
                this.cellEditor.style.top = rect.y + "px";
            }
        }

        this.requestRender();
    }

    // --------------------------------------------------------------------------
    // Hierarchy Management
    // --------------------------------------------------------------------------

    public recomputeHierarchy(): void {
        if (!this.options.enable_hierarchy) {
            this.filteredData = [...this.data];
            this.syncSpacer();
            return;
        }

        const indentField = this.options.indent_field || "indent";
        const isGroupField = this.options.is_group_field || "is_group";
        const hierarchyField = this.options.hierarchy_field || "parent_row_name";

        // Map hierarchy
        this.rowMeta.clear();
        const visibleRows: any[] = [];
        let skippingUntilIndent = -1;

        for (let i = 0; i < this.data.length; i++) {
            const row = this.data[i];
            const indent = Number(row[indentField]) || 0;
            const isGroup = Boolean(row[isGroupField] || row.__is_group);
            const rowKey = String(row[this.options.row_key_field || "name"] || row.name || row.row_name || i);

            if (skippingUntilIndent !== -1) {
                if (indent > skippingUntilIndent) {
                    continue; // Descendant of collapsed row
                } else {
                    skippingUntilIndent = -1;
                }
            }

            const isCollapsed = this.collapsedRowKeys.has(rowKey);
            this.rowMeta.set(visibleRows.length, {
                collapsed: isCollapsed,
                indent,
                isGroup,
            });

            visibleRows.push(row);

            if (isGroup && isCollapsed) {
                skippingUntilIndent = indent;
            }
        }

        this.filteredData = visibleRows;
        this.syncSpacer();
    }

    public toggleGroupRow(rowIndex: number): void {
        const row = this.filteredData[rowIndex];
        if (!row) return;
        const rowKey = String(row[this.options.row_key_field || "name"] || row.name || row.row_name || rowIndex);

        if (this.collapsedRowKeys.has(rowKey)) {
            this.collapsedRowKeys.delete(rowKey);
        } else {
            this.collapsedRowKeys.add(rowKey);
        }

        this.recomputeHierarchy();
        this.preColumnFilterData = null;
        this.applyColumnFilters();
        this.requestRender();
        this.emit("toggle-group", { row, rowIndex, collapsed: this.collapsedRowKeys.has(rowKey) });
    }

    public expandAll(): void {
        this.collapsedRowKeys.clear();
        this.recomputeHierarchy();
        this.preColumnFilterData = null;
        this.applyColumnFilters();
        this.requestRender();
    }

    public collapseAll(): void {
        const isGroupField = this.options.is_group_field || "is_group";
        this.data.forEach((row, i) => {
            if (row[isGroupField] || row.__is_group) {
                this.collapsedRowKeys.add(String(row[this.options.row_key_field || "name"] || row.name || row.row_name || i));
            }
        });
        this.recomputeHierarchy();
        this.preColumnFilterData = null;
        this.applyColumnFilters();
        this.requestRender();
    }

    // --------------------------------------------------------------------------
    // Event Binding
    // --------------------------------------------------------------------------

    private bindEvents(): void {
        this.windowResizeHandler = () => this.scheduleResize();
        window.addEventListener("resize", this.windowResizeHandler);

        if (typeof ResizeObserver !== "undefined") {
            this.resizeObserver = new ResizeObserver(() => {
                this.scheduleResize();
            });
            if (this.wrapperEl) {
                this.resizeObserver.observe(this.wrapperEl);
            }
            if (this.scrollOverlay) {
                this.resizeObserver.observe(this.scrollOverlay);
            }
        }

        // Frappe Desk Sidebar Toggle
        this.sidebarToggleHandler = () => {
            setTimeout(() => this.scheduleResize(), 100);
            setTimeout(() => this.scheduleResize(), 300);
        };
        if (typeof (window as any).$ !== "undefined") {
            (window as any).$(document.body).on("toggleSidebar", this.sidebarToggleHandler);
        }

        // Virtual scroll listener
        this.scrollOverlay.addEventListener("scroll", () => {
            if (this.isEditing) {
                const rect = this.getCellRect(this.activeRow, this.activeCol);
                const col = this.columns[this.activeCol];
                if (this.controlContainer && this.controlContainer.style.display !== "none" && col) {
                    this.positionControlContainer(rect, col);
                }
                if (this.cellEditor) {
                    this.cellEditor.style.left = rect.x + "px";
                    this.cellEditor.style.top = rect.y + "px";
                }
            }
            this.scheduleLayoutFilterInputs();
            this.requestRender();
        }, { passive: true });

        // Mouse Events on Viewport
        this.scrollOverlay.addEventListener("mousedown", (e) => this.onMouseDown(e));
        window.addEventListener("mousemove", (e) => this.onMouseMove(e));
        window.addEventListener("mouseup", () => this.onMouseUp());
        this.scrollOverlay.addEventListener("mouseleave", () => {
            let changed = false;
            if (this.hoverButtonCell) {
                this.hoverButtonCell = null;
                changed = true;
            }
            if (this.activeButtonCell) {
                this.activeButtonCell = null;
                changed = true;
            }
            if (this.hoverRatingCell) {
                this.hoverRatingCell = null;
                changed = true;
            }
            if (this.hoverLinkCell) {
                this.hoverLinkCell = null;
                changed = true;
            }
            if (changed) {
                this.requestRender();
            }
        });
        this.scrollOverlay.addEventListener("dblclick", (e) => this.onDblClick(e));
        this.scrollOverlay.addEventListener("contextmenu", (e) => this.handleContextMenu(e));

        // Global Paste Event
        window.addEventListener("paste", (e) => {
            if (this.isEditing) return;
            const target = (e.target || document.activeElement) as HTMLElement | null;
            if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable || target.closest(".cct-search-box") || target.closest("input"))) {
                return;
            }
            const text = (e as ClipboardEvent).clipboardData?.getData("text");
            if (text) {
                e.preventDefault();
                this.pasteText(text);
            }
        });

        // Keyboard navigation
        window.addEventListener("keydown", (e) => this.onKeyDown(e));

        // Outside click listener to clear cell selection
        document.addEventListener("mousedown", this.onDocumentMouseDownHandler);

        // Toolbar Buttons
        if (this.toolbarEl) {
            this.toolbarEl.addEventListener("click", (e) => {
                const target = (e.target as HTMLElement).closest("[data-action]") as HTMLElement | null;
                if (!target) return;
                const action = target.getAttribute("data-action");

                if (action === "add-row") {
                    this.addRow();
                } else if (action === "delete-row") {
                    this.deleteActiveRow();
                } else if (action === "expand-all") {
                    this.clearSelection();
                    this.expandAll();
                } else if (action === "collapse-all") {
                    this.clearSelection();
                    this.collapseAll();
                } else if (action === "copy-all") {
                    this.clearSelection();
                    this.copyAllRows();
                } else if (action === "copy-visible") {
                    this.clearSelection();
                    this.copyVisibleRows();
                } else if (action === "export-csv") {
                    this.clearSelection();
                    this.exportCSV();
                } else if (action === "more-options") {
                    this.clearSelection();
                    this.toggleToolbarDropdown(target);
                }
            });

            if (this.searchCaseBtn) {
                this.searchCaseBtn.addEventListener("mousedown", (e) => e.preventDefault());
                this.searchCaseBtn.addEventListener("click", () => {
                    this.matchCase = !this.matchCase;
                    this.searchCaseBtn!.classList.toggle("is-active", this.matchCase);
                    this.searchCaseBtn!.setAttribute("aria-pressed", String(this.matchCase));
                    this.applySearch(this.searchInput ? this.searchInput.value : "");
                });
            }

            if (this.searchWordBtn) {
                this.searchWordBtn.addEventListener("mousedown", (e) => e.preventDefault());
                this.searchWordBtn.addEventListener("click", () => {
                    this.matchWholeWord = !this.matchWholeWord;
                    this.searchWordBtn!.classList.toggle("is-active", this.matchWholeWord);
                    this.searchWordBtn!.setAttribute("aria-pressed", String(this.matchWholeWord));
                    this.applySearch(this.searchInput ? this.searchInput.value : "");
                });
            }

            if (this.searchPrevBtn) {
                this.searchPrevBtn.addEventListener("mousedown", (e) => e.preventDefault());
                this.searchPrevBtn.addEventListener("click", () => this.prevSearchMatch());
            }

            if (this.searchNextBtn) {
                this.searchNextBtn.addEventListener("mousedown", (e) => e.preventDefault());
                this.searchNextBtn.addEventListener("click", () => this.nextSearchMatch());
            }

            if (this.searchClearBtn) {
                this.searchClearBtn.addEventListener("mousedown", (e) => e.preventDefault());
                this.searchClearBtn.addEventListener("click", () => {
                    if (this.searchDebounceTimer) {
                        clearTimeout(this.searchDebounceTimer);
                        this.searchDebounceTimer = null;
                    }
                    if (this.searchInput) {
                        this.searchInput.value = "";
                        this.searchInput.focus();
                    }
                    this.applySearch("");
                });
            }

            if (this.searchOptionsBtn) {
                this.searchOptionsBtn.addEventListener("mousedown", (e) => e.preventDefault());
                this.searchOptionsBtn.addEventListener("click", (e) => {
                    e.stopPropagation();
                    this.toggleSearchDropdown();
                });
            }

            if (this.searchInput) {
                this.searchInput.addEventListener("focus", () => {
                    if (!this.searchQuery && this.searchMatches.length === 0) {
                        this.clearSelection();
                    }
                });
                this.searchInput.addEventListener("keydown", (e) => {
                    if (e.key === "Escape") {
                        this.searchInput!.value = "";
                        if (this.searchDebounceTimer) {
                            clearTimeout(this.searchDebounceTimer);
                            this.searchDebounceTimer = null;
                        }
                        this.applySearch("");
                        this.searchInput!.blur();
                        e.stopPropagation();
                    } else if (e.key === "Enter") {
                        if (this.searchDebounceTimer) {
                            clearTimeout(this.searchDebounceTimer);
                            this.searchDebounceTimer = null;
                        }
                        if (e.shiftKey) {
                            this.prevSearchMatch();
                        } else {
                            if (this.searchMatches.length > 0) {
                                this.nextSearchMatch();
                            } else {
                                this.applySearch(this.searchInput!.value);
                            }
                        }
                        e.preventDefault();
                    }
                });
                this.searchInput.addEventListener("input", (e) => {
                    this.updateClearButton();
                    const val = (e.target as HTMLInputElement).value;
                    const q = val.trim();
                    if (!q) {
                        if (this.searchDebounceTimer) {
                            clearTimeout(this.searchDebounceTimer);
                            this.searchDebounceTimer = null;
                        }
                        this.applySearch("");
                        return;
                    }
                    if (this.searchDebounceTimer) {
                        clearTimeout(this.searchDebounceTimer);
                    }
                    this.searchDebounceTimer = setTimeout(() => {
                        this.searchDebounceTimer = null;
                        this.applySearch(val);
                    }, 150);
                });
            }
        }
    }

    public invalidateSearchCache(): void {
        this.rowSearchCache = null;
    }

    public getSearchRegex(forRowCache: boolean = false): RegExp | null {
        const q = (this.searchQuery || "").trim();
        if (!q) return null;

        let pattern = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        if (this.matchEntireCell) {
            pattern = forRowCache ? `\u0000${pattern}\u0000` : `^${pattern}$`;
        } else if (this.matchWholeWord) {
            const startsWithWord = /^[\p{L}\p{N}]/u.test(q);
            const endsWithWord = /[\p{L}\p{N}]$/u.test(q);
            // Treat letters and numbers as word characters.
            // Separators like underscores (_), hyphens (-), dots (.), slashes, and spaces act as word boundaries.
            const prefix = startsWithWord ? "(?<![\\p{L}\\p{N}])" : "";
            const suffix = endsWithWord ? "(?![\\p{L}\\p{N}])" : "";
            pattern = `${prefix}${pattern}${suffix}`;
        }
        const flags = (this.matchCase ? "g" : "gi") + "u";
        try {
            return new RegExp(pattern, flags);
        } catch {
            const flagsFallback = this.matchCase ? "g" : "gi";
            let patFallback = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            if (this.matchEntireCell) {
                patFallback = forRowCache ? `\u0000${patFallback}\u0000` : `^${patFallback}$`;
            } else if (this.matchWholeWord) {
                const prefix = /^[a-zA-Z0-9]/.test(q) ? "(?<![a-zA-Z0-9])" : "";
                const suffix = /[a-zA-Z0-9]$/.test(q) ? "(?![a-zA-Z0-9])" : "";
                patFallback = `${prefix}${patFallback}${suffix}`;
            }
            try {
                return new RegExp(patFallback, flagsFallback);
            } catch {
                return null;
            }
        }
    }

    private buildRowSearchCache(): string[] {
        const data = this.data;
        const len = data.length;
        const cols = this.columns;
        const numCols = cols.length;
        const cache = new Array<string>(len);

        for (let i = 0; i < len; i++) {
            const row = data[i];
            let s = "\u0000";
            for (let c = 0; c < numCols; c++) {
                if (this.isColHidden(c)) continue;
                const col = cols[c];
                const val = row[col.fieldname];
                if (val == null || val === "") continue;
                const strVal = String(val);
                s += strVal + "\u0000";

                if (typeof val === "number" || col.fieldtype === "Currency" || col.fieldtype === "Float" || col.fieldtype === "Int") {
                    const num = Number(val);
                    if (!isNaN(num)) {
                        const loc = num.toLocaleString();
                        if (loc !== strVal) s += loc + "\u0000";
                        if (col.fieldtype === "Currency") {
                            s += "$" + loc + "\u0000";
                            s += "$ " + loc + "\u0000";
                            s += "$" + strVal + "\u0000";
                            s += "$ " + strVal + "\u0000";
                        }
                    }
                } else if (col.format || col.formatter || col.fieldtype === "Date" || col.fieldtype === "Datetime") {
                    try {
                        const formatted = this.formatValue(val, col, row);
                        if (formatted && formatted !== strVal) {
                            s += formatted + "\u0000";
                        }
                    } catch { }
                }
            }
            cache[i] = s;
        }

        this.rowSearchCache = cache;
        return cache;
    }

    public applySearch(query: string): void {
        const q = (query || "").trim();
        this.searchQuery = q;
        this.preColumnFilterData = null;
        this.updateClearButton();

        const matcher = this.getSearchRegex(false);
        const rowMatcher = this.getSearchRegex(true);

        if (!q || !matcher || !rowMatcher) {
            this.searchMatches = [];
            this.activeMatchIndex = -1;
            if (this.searchCountEl) {
                this.searchCountEl.textContent = "";
                this.searchCountEl.classList.remove("is-visible", "has-no-results");
            }
            if (this.searchPrevBtn) this.searchPrevBtn.disabled = true;
            if (this.searchNextBtn) this.searchNextBtn.disabled = true;

            this.recomputeHierarchy();
            this.applyColumnFilters();
            this.appendColumnFilterMatches(this.searchMatches);
            if (this.searchMatches.length > 0) {
                this.activeMatchIndex = 0;
                if (this.searchCountEl) {
                    this.searchCountEl.textContent = `1 of ${this.searchMatches.length}`;
                    this.searchCountEl.classList.add("is-visible");
                    this.searchCountEl.classList.remove("has-no-results");
                }
                if (this.searchPrevBtn) this.searchPrevBtn.disabled = false;
                if (this.searchNextBtn) this.searchNextBtn.disabled = false;
            }
            this.syncSpacer();
            this.updateStats();
            this.requestRender();
            return;
        }

        if (this.hideUnmatchedRows) {
            const cache = this.rowSearchCache || this.buildRowSearchCache();
            const matchedRowsSet = new Set<any>();

            for (let i = 0; i < this.data.length; i++) {
                const s = cache[i];
                if (s) {
                    rowMatcher.lastIndex = 0;
                    if (rowMatcher.test(s)) {
                        matchedRowsSet.add(this.data[i]);
                    }
                }
            }

            // In hierarchy mode, keep ancestor path of matched rows so tree structure isn't broken
            if (this.options.enable_hierarchy) {
                const hierarchyField = this.options.hierarchy_field || "parent_row_name";
                const rowKeyField = this.options.row_key_field || "name";
                const rowByKey = new Map<string, any>();
                for (const row of this.data) {
                    const key = String(row[rowKeyField] || row.row_name || row.name || "");
                    if (key) rowByKey.set(key, row);
                }

                const ancestorsToAdd = new Set<any>();
                for (const row of matchedRowsSet) {
                    let parentKey = row[hierarchyField];
                    while (parentKey) {
                        const parentRow = rowByKey.get(String(parentKey));
                        if (parentRow) {
                            ancestorsToAdd.add(parentRow);
                            parentKey = parentRow[hierarchyField];
                        } else {
                            break;
                        }
                    }
                }
                for (const anc of ancestorsToAdd) {
                    matchedRowsSet.add(anc);
                }
            }

            const matches: any[] = [];
            for (let i = 0; i < this.data.length; i++) {
                if (matchedRowsSet.has(this.data[i])) {
                    matches.push(this.data[i]);
                }
            }

            this.filteredData = matches;
            this.scrollOverlay.scrollTop = 0;

            this.rowMeta.clear();
            if (this.options.enable_hierarchy) {
                const indentField = this.options.indent_field || "indent";
                const isGroupField = this.options.is_group_field || "is_group";
                for (let i = 0; i < matches.length; i++) {
                    const row = matches[i];
                    this.rowMeta.set(i, {
                        collapsed: false,
                        indent: Number(row[indentField]) || 0,
                        isGroup: Boolean(row[isGroupField] || row.__is_group),
                    });
                }
            }
        } else {
            // Keep all rows visible according to current hierarchy / collapse state
            this.recomputeHierarchy();
        }

        this.applyColumnFilters();

        // Collect matching cells for Google Sheets-style navigation (exact contiguous substring match)
        const cellMatches: { row: number; col: number }[] = [];
        for (let r = 0; r < this.filteredData.length; r++) {
            const row = this.filteredData[r];
            for (let c = 0; c < this.columns.length; c++) {
                if (this.isColHidden(c)) continue;
                const col = this.columns[c];
                const val = row[col.fieldname];
                if (val == null || val === "") continue;
                const str = String(val);
                matcher.lastIndex = 0;
                let matchesCell = matcher.test(str);
                if (!matchesCell && (typeof val === "number" || col.fieldtype === "Currency" || col.format || col.formatter)) {
                    try {
                        const formatted = this.formatValue(val, col, row);
                        matcher.lastIndex = 0;
                        if (matcher.test(formatted)) {
                            matchesCell = true;
                        }
                    } catch { }
                }
                if (matchesCell) {
                    cellMatches.push({ row: r, col: c });
                }
            }
        }

        this.appendColumnFilterMatches(cellMatches);
        this.searchMatches = cellMatches;

        if (cellMatches.length === 0) {
            this.activeMatchIndex = -1;
            if (this.searchCountEl) {
                this.searchCountEl.textContent = "0 of 0";
                this.searchCountEl.classList.add("is-visible", "has-no-results");
            }
            if (this.searchPrevBtn) this.searchPrevBtn.disabled = true;
            if (this.searchNextBtn) this.searchNextBtn.disabled = true;
        } else {
            this.activeMatchIndex = 0;
            if (this.searchCountEl) {
                this.searchCountEl.textContent = `1 of ${cellMatches.length}`;
                this.searchCountEl.classList.add("is-visible");
                this.searchCountEl.classList.remove("has-no-results");
            }
            if (this.searchPrevBtn) this.searchPrevBtn.disabled = false;
            if (this.searchNextBtn) this.searchNextBtn.disabled = false;

            const firstMatch = cellMatches[0];
            this.activeRow = firstMatch.row;
            this.activeCol = firstMatch.col;
            this.selection = { r1: firstMatch.row, c1: firstMatch.col, r2: firstMatch.row, c2: firstMatch.col };
            this.ensureVisible(firstMatch.row, firstMatch.col);
        }

        this.syncSpacer();
        this.updateStats();
        this.requestRender();
    }

    public updateClearButton(): void {
        if (this.searchClearBtn) {
            const hasText = Boolean(this.searchInput && this.searchInput.value.length > 0);
            this.searchClearBtn.style.display = hasText ? "inline-flex" : "none";
        }
    }

    public nextSearchMatch(): void {
        if (!this.searchMatches || this.searchMatches.length === 0) return;
        this.activeMatchIndex = (this.activeMatchIndex + 1) % this.searchMatches.length;
        this.goToCurrentMatch();
    }

    public prevSearchMatch(): void {
        if (!this.searchMatches || this.searchMatches.length === 0) return;
        this.activeMatchIndex = (this.activeMatchIndex - 1 + this.searchMatches.length) % this.searchMatches.length;
        this.goToCurrentMatch();
    }

    private goToCurrentMatch(): void {
        if (this.activeMatchIndex < 0 || this.activeMatchIndex >= this.searchMatches.length) return;
        const m = this.searchMatches[this.activeMatchIndex];
        this.activeRow = m.row;
        this.activeCol = m.col;
        this.selection = { r1: m.row, c1: m.col, r2: m.row, c2: m.col };
        this.ensureVisible(m.row, m.col);
        if (this.searchCountEl) {
            this.searchCountEl.textContent = `${this.activeMatchIndex + 1} of ${this.searchMatches.length}`;
            this.searchCountEl.classList.add("is-visible");
            this.searchCountEl.classList.remove("has-no-results");
        }
        this.updateStats();
        this.requestRender();
    }

    // --------------------------------------------------------------------------
    // Hit-testing & Geometry
    // --------------------------------------------------------------------------

    private getHeaderColumnAtX(screenX: number, scrollLeft: number, k: number, frozenWidth: number): number {
        if (k > 0 && screenX < this.rowNumWidth + frozenWidth) {
            let x = this.rowNumWidth;
            for (let c = 0; c < k; c++) {
                if (this.isColHidden(c)) continue;
                const cw = this.getColWidth(c);
                if (screenX >= x && screenX < x + cw) return c;
                x += cw;
            }
            return Math.max(0, k - 1);
        }

        let x = this.rowNumWidth - scrollLeft;
        for (let c = 0; c < this.columns.length; c++) {
            if (this.isColHidden(c)) continue;
            const cw = this.getColWidth(c);
            if (c >= k && screenX >= x && screenX < x + cw && screenX >= this.rowNumWidth + frozenWidth) {
                return c;
            }
            x += cw;
        }
        return Math.max(0, this.columns.length - 1);
    }

    public hitTest(screenX: number, screenY: number): {
        type: "corner" | "col-header" | "col-menu-btn" | "row-header" | "cell" | "toggle" | "filter-row";
        row: number;
        col: number;
        isColResize?: boolean;
        resizeCol?: number;
        isAdditionalHeader?: boolean;
    } {
        const scrollLeft = this.scrollOverlay.scrollLeft;
        const scrollTop = this.scrollOverlay.scrollTop;
        const k = this.getFrozenColCount();
        const frozenWidth = this.getFrozenWidth();

        const bodyTop = this.getGridBodyTop();

        // Top-Left Corner (header + optional filter row row-number gutter)
        if (screenX < this.rowNumWidth && screenY < bodyTop) {
            return { type: "corner", row: -1, col: -1 };
        }

        if (this.additionalHeaderHeight > 0 && screenY < this.additionalHeaderHeight) {
            return {
                type: "col-header",
                row: -1,
                col: this.getHeaderColumnAtX(screenX, scrollLeft, k, frozenWidth),
                isAdditionalHeader: true,
            };
        }

        // Column Header Click / Resize
        if (screenY < this.headerHeight) {
            // 1. Frozen headers first
            if (k > 0 && screenX < this.rowNumWidth + frozenWidth) {
                let x = this.rowNumWidth;
                for (let c = 0; c < k; c++) {
                    if (this.isColHidden(c)) continue;
                    const cw = this.getColWidth(c);
                    if (Math.abs(screenX - (x + cw)) <= 5) {
                        return { type: "col-header", row: -1, col: c, isColResize: true, resizeCol: c };
                    }
                    if (cw >= 45 && screenX >= (x + cw - 25) && screenX <= (x + cw - 5)) {
                        return { type: "col-menu-btn", row: -1, col: c };
                    }
                    if (screenX >= x && screenX < x + cw) {
                        return { type: "col-header", row: -1, col: c };
                    }
                    x += cw;
                }
                return { type: "col-header", row: -1, col: Math.max(0, k - 1) };
            }

            // 2. Scrollable headers
            let x = this.rowNumWidth - scrollLeft;
            for (let c = 0; c < this.columns.length; c++) {
                if (this.isColHidden(c)) continue;
                const cw = this.getColWidth(c);
                if (c >= k) {
                    if (Math.abs(screenX - (x + cw)) <= 5 && screenX >= this.rowNumWidth + frozenWidth - 5) {
                        return { type: "col-header", row: -1, col: c, isColResize: true, resizeCol: c };
                    }
                    if (cw >= 45 && screenX >= (x + cw - 25) && screenX <= (x + cw - 5) && screenX >= this.rowNumWidth + frozenWidth) {
                        return { type: "col-menu-btn", row: -1, col: c };
                    }
                    if (screenX >= x && screenX < x + cw && screenX >= this.rowNumWidth + frozenWidth) {
                        return { type: "col-header", row: -1, col: c };
                    }
                }
                x += cw;
            }
            return { type: "col-header", row: -1, col: this.columns.length - 1 };
        }

        if (screenY < bodyTop) {
            return { type: "filter-row", row: -1, col: -1 };
        }

        // Row Header Click
        const targetY = screenY - bodyTop + scrollTop;
        const row = Math.max(0, Math.min(this.filteredData.length - 1, Math.floor(targetY / this.rowHeight)));

        if (screenX < this.rowNumWidth) {
            return { type: "row-header", row, col: -1 };
        }

        // Cell Click
        let col = 0;
        let colLeftX = 0;
        if (k > 0 && screenX < this.rowNumWidth + frozenWidth) {
            let x = this.rowNumWidth;
            for (let c = 0; c < k; c++) {
                if (this.isColHidden(c)) continue;
                const cw = this.getColWidth(c);
                if (screenX >= x && screenX < x + cw) {
                    col = c;
                    colLeftX = x;
                    break;
                }
                x += cw;
            }
        } else {
            let x = this.rowNumWidth - scrollLeft;
            for (let c = 0; c < this.columns.length; c++) {
                if (this.isColHidden(c)) continue;
                const cw = this.getColWidth(c);
                if (c >= k) {
                    if (screenX >= x && screenX < x + cw && screenX >= this.rowNumWidth + frozenWidth) {
                        col = c;
                        colLeftX = x;
                        break;
                    }
                }
                x += cw;
            }
        }

        // Hierarchy toggle check
        if (this.options.enable_hierarchy && col === 0) {
            const meta = this.rowMeta.get(row);
            if (meta?.isGroup) {
                const indentOffset = (meta.indent || 0) * 16 + 6;
                const toggleX = colLeftX + indentOffset;
                if (screenX >= toggleX && screenX <= toggleX + 16) {
                    return { type: "toggle", row, col };
                }
            }
        }

        return { type: "cell", row, col };
    }

    public getCellRect(r: number, c: number): { x: number; y: number; w: number; h: number } {
        const scrollLeft = this.scrollOverlay.scrollLeft;
        const scrollTop = this.scrollOverlay.scrollTop;
        const k = this.getFrozenColCount();

        const isFrozen = c < k;
        const colX = this.getColX(c);
        const x = isFrozen
            ? this.rowNumWidth + colX
            : this.rowNumWidth - scrollLeft + colX;
        const y = this.getGridBodyTop() - scrollTop + r * this.rowHeight;

        return {
            x,
            y,
            w: this.getColWidth(c),
            h: this.rowHeight,
        };
    }

    // --------------------------------------------------------------------------
    // Mouse Interaction
    // --------------------------------------------------------------------------

    private onMouseDown(e: MouseEvent): void {
        if (e.button !== 0) return;
        const rect = this.viewportEl.getBoundingClientRect();
        const screenX = e.clientX - rect.left;
        const screenY = e.clientY - rect.top;

        if (this.activeSelectMenu) {
            this.closeSelectMenu();
        }

        if (this.isEditing) {
            const target = e.target as HTMLElement | null;
            if (
                e.target === this.cellEditor ||
                (this.controlContainer && this.controlContainer.contains(target as Node)) ||
                target?.closest?.(".awesomplete") ||
                target?.closest?.(".datepicker") ||
                target?.closest?.(".modal")
            ) {
                return;
            }
            this.commitEdit();
        }

        const hit = this.hitTest(screenX, screenY);
        if (hit.type === "filter-row") return;

        // Column Resize Start
        if (hit.isColResize && hit.resizeCol !== undefined) {
            this.isResizingCol = true;
            this.resizeColIndex = hit.resizeCol;
            this.resizeStartX = e.clientX;
            this.resizeStartWidth = this.getColWidth(hit.resizeCol);
            this.resizeStartBaseWidth = this.getNominalColWidth(hit.resizeCol);
            this.resizeMultiColWidths = null;
            const cMin = Math.min(this.selection.c1, this.selection.c2);
            const cMax = Math.max(this.selection.c1, this.selection.c2);
            const isMultiColSelect =
                (this.selectMode === "col" || (this.selection.r1 === 0 && this.selection.r2 === Math.max(0, this.filteredData.length - 1))) &&
                cMin !== cMax &&
                hit.resizeCol >= cMin &&
                hit.resizeCol <= cMax;
            if (isMultiColSelect) {
                const widths = new Map<number, number>();
                for (let c = cMin; c <= cMax; c++) {
                    if (this.isColHidden(c)) continue;
                    widths.set(c, this.getColWidth(c));
                }
                if (widths.size > 1) {
                    this.resizeMultiColWidths = widths;
                }
            }
            document.body.style.cursor = "col-resize";
            return;
        }

        // Hierarchy Toggle
        if (hit.type === "toggle") {
            this.toggleGroupRow(hit.row);
            return;
        }

        // Checkbox Click, Select Pill Click, or Link Document Click
        if (hit.type === "cell") {
            const col = this.columns[hit.col];
            if (col?.fieldtype === "Check") {
                const isOverCheckbox = this.isPointOverCheckbox(screenX, screenY, hit.row, hit.col);
                if (isOverCheckbox) {
                    const row = this.filteredData[hit.row];
                    if (row && this.isCellEditable(hit.row, hit.col)) {
                        row[col.fieldname] = row[col.fieldname] ? 0 : 1;
                        this.activeRow = hit.row;
                        this.activeCol = hit.col;
                        this.selection = { r1: hit.row, c1: hit.col, r2: hit.row, c2: hit.col };
                        this.ensureVisible(hit.row, hit.col);
                        this.updateStats();
                        this.onRowChange(row, hit.row);
                        this.requestRender();
                        return;
                    }
                }
            } else if (col?.fieldtype === "Button") {
                const isOverButton = this.isPointOverButton(screenX, screenY, hit.row, hit.col);
                if (isOverButton) {
                    this.activeButtonCell = { row: hit.row, col: hit.col };
                    this.activeRow = hit.row;
                    this.activeCol = hit.col;
                    this.selection = { r1: hit.row, c1: hit.col, r2: hit.row, c2: hit.col };
                    this.ensureVisible(hit.row, hit.col);
                    this.updateStats();
                    this.requestRender();

                    const row = this.filteredData[hit.row];
                    if (row && this.isCellEditable(hit.row, hit.col)) {
                        this.triggerButtonClick(row, col);
                    }
                    return;
                }
            } else if (col?.fieldtype === "Select") {
                const isAlreadyActive =
                    this.hasSelection() &&
                    this.activeRow === hit.row &&
                    this.activeCol === hit.col &&
                    this.selection.r1 === hit.row &&
                    this.selection.r2 === hit.row &&
                    this.selection.c1 === hit.col &&
                    this.selection.c2 === hit.col;

                if (isAlreadyActive && this.isCellEditable(hit.row, hit.col)) {
                    if (Date.now() - this.lastSelectMenuClosedTime > 200) {
                        this.openSelectMenu(hit.row, hit.col);
                        return;
                    }
                }

                // Single click: only select and focus cell, keep dropdown closed
                this.selectMode = "cell";
                if (e.shiftKey) {
                    this.selection.r2 = hit.row;
                    this.selection.c2 = hit.col;
                } else {
                    this.activeRow = hit.row;
                    this.activeCol = hit.col;
                    this.selection = { r1: hit.row, c1: hit.col, r2: hit.row, c2: hit.col };
                }
                this.isSelecting = true;
                this.ensureVisible(hit.row, hit.col);
                this.updateStats();
                this.requestRender();
                this.emit("cell-select", { row: hit.row, col: hit.col, rowData: this.filteredData[hit.row] });
                return;
            } else if (col?.fieldtype === "Signature") {
                const isAlreadyActive =
                    this.hasSelection() &&
                    this.activeRow === hit.row &&
                    this.activeCol === hit.col &&
                    this.selection.r1 === hit.row &&
                    this.selection.r2 === hit.row &&
                    this.selection.c1 === hit.col &&
                    this.selection.c2 === hit.col;

                if (isAlreadyActive && this.isCellEditable(hit.row, hit.col)) {
                    this.startEdit();
                    return;
                }
            } else if (col?.fieldtype === "Rating") {
                const starHit = this.getRatingHit(screenX, screenY, hit.row, hit.col);
                if (starHit !== null && this.isCellEditable(hit.row, hit.col)) {
                    const row = this.filteredData[hit.row];
                    if (row) {
                        const maxStars = parseInt(col.options as any) || 5;
                        const currentStars = this.getRatingStars(row[col.fieldname], maxStars);
                        let newStars = starHit;
                        if (newStars === currentStars) {
                            newStars = 0;
                        }
                        const modelVal = maxStars > 0 ? (newStars / maxStars) : newStars;
                        row[col.fieldname] = modelVal;
                        this.activeRow = hit.row;
                        this.activeCol = hit.col;
                        this.selection = { r1: hit.row, c1: hit.col, r2: hit.row, c2: hit.col };
                        this.ensureVisible(hit.row, hit.col);
                        this.updateStats();
                        this.onRowChange(row, hit.row, col.fieldname);
                        this.requestRender();
                        return;
                    }
                }
                const isAlreadyActive =
                    this.hasSelection() &&
                    this.activeRow === hit.row &&
                    this.activeCol === hit.col &&
                    this.selection.r1 === hit.row &&
                    this.selection.r2 === hit.row &&
                    this.selection.c1 === hit.col &&
                    this.selection.c2 === hit.col;

                if (isAlreadyActive && this.isCellEditable(hit.row, hit.col)) {
                    this.startEdit();
                    return;
                }
            } else if ((col?.fieldtype === "Link" || col?.fieldtype === "Dynamic Link") && !e.shiftKey) {
                const isOverText = this.isPointOverCellText(screenX, screenY, hit.row, hit.col);
                if (isOverText) {
                    const row = this.filteredData[hit.row];
                    const rawVal = row ? row[col.fieldname] : null;
                    const val = rawVal != null && rawVal !== "" ? String(rawVal) : "";
                    if (val) {
                        let doctype = col.fieldtype === "Dynamic Link"
                            ? (col.options && row ? String(row[col.options] || "") : "")
                            : (col.options ? String(col.options) : "");
                        if (!doctype) {
                            const frappe = (window as any).frappe;
                            const childDoctype = this.child_doctype || (this.frm && this.fieldname && this.frm.get_docfield?.(this.fieldname)?.options);
                            if (frappe?.meta?.get_docfield && childDoctype) {
                                const df = frappe.meta.get_docfield(childDoctype, col.fieldname);
                                if (df && df.options) doctype = String(df.options);
                            }
                        }
                        if (doctype) {
                            this.activeRow = hit.row;
                            this.activeCol = hit.col;
                            this.selection = { r1: hit.row, c1: hit.col, r2: hit.row, c2: hit.col };
                            this.ensureVisible(hit.row, hit.col);
                            this.updateStats();
                            this.requestRender();
                            this.openLink(doctype, val, e);
                            return;
                        }
                    }
                }
            }
        }

        if (hit.type === "corner") {
            this.activeRow = 0;
            this.activeCol = 0;
            this.selectMode = "cell";
            this.selection = { r1: 0, c1: 0, r2: Math.max(0, this.filteredData.length - 1), c2: Math.max(0, this.columns.length - 1) };
            this.updateStats();
            this.requestRender();
        } else if (hit.type === "cell") {
            this.selectMode = "cell";
            if (e.shiftKey) {
                this.selection.r2 = hit.row;
                this.selection.c2 = hit.col;
            } else {
                this.activeRow = hit.row;
                this.activeCol = hit.col;
                this.selection = { r1: hit.row, c1: hit.col, r2: hit.row, c2: hit.col };
            }
            this.isSelecting = true;
            this.updateStats();
            this.requestRender();
            this.emit("cell-select", { row: hit.row, col: hit.col, rowData: this.filteredData[hit.row] });
        } else if (hit.type === "col-menu-btn") {
            const vpRect = this.viewportEl.getBoundingClientRect();
            const k = this.getFrozenColCount();
            const scrollLeft = this.scrollOverlay.scrollLeft;
            const colX = hit.col < k ? (this.rowNumWidth + this.getColX(hit.col)) : (this.rowNumWidth - scrollLeft + this.getColX(hit.col));
            const cw = this.getColWidth(hit.col);
            const btnX = colX + cw - 23;
            const btnScreenLeft = vpRect.left + btnX;
            const btnScreenRight = btnScreenLeft + 18;
            const btnScreenBottom = vpRect.top + this.headerHeight;

            if (this.activeHeaderMenuCol === hit.col) {
                this.closeHeaderDropdown();
            } else {
                this.openHeaderDropdown(hit.col, btnScreenLeft, btnScreenBottom, btnScreenRight);
            }
            return;
        } else if (hit.type === "col-header") {
            this.selectMode = "col";
            if (e.shiftKey) {
                this.selection.c2 = hit.col;
                this.selection.r1 = 0;
                this.selection.r2 = Math.max(0, this.filteredData.length - 1);
            } else {
                this.activeRow = 0;
                this.activeCol = hit.col;
                this.selection = { r1: 0, c1: hit.col, r2: Math.max(0, this.filteredData.length - 1), c2: hit.col };
            }
            this.isSelecting = true;
            this.updateStats();
            this.requestRender();
        } else if (hit.type === "row-header") {
            this.selectMode = "row";
            if (e.shiftKey) {
                this.selection.r2 = hit.row;
                this.selection.c1 = 0;
                this.selection.c2 = Math.max(0, this.columns.length - 1);
            } else {
                this.activeRow = hit.row;
                this.activeCol = 0;
                this.selection = { r1: hit.row, c1: 0, r2: hit.row, c2: Math.max(0, this.columns.length - 1) };
            }
            this.isSelecting = true;
            this.updateStats();
            this.requestRender();
        }
    }

    private onMouseMove(e: MouseEvent): void {
        const rect = this.viewportEl.getBoundingClientRect();
        const screenX = e.clientX - rect.left;
        const screenY = e.clientY - rect.top;

        if (this.isResizingCol) {
            const diff = e.clientX - this.resizeStartX;
            if (this.resizeMultiColWidths && this.resizeMultiColWidths.size > 1) {
                for (const [colIdx, startWidth] of this.resizeMultiColWidths.entries()) {
                    this.colWidths.set(colIdx, Math.round(Math.max(40, startWidth + diff)));
                }
            } else {
                const lastColIdx = this.getLastVisibleColIndex();
                if (this.resizeColIndex === lastColIdx && this.resizeStartWidth > this.resizeStartBaseWidth) {
                    const newEffectiveWidth = this.resizeStartWidth + diff;
                    const containerWidth = this.getViewportClientWidth();
                    let precedingWidth = this.rowNumWidth;
                    for (let i = 0; i < this.columns.length; i++) {
                        if (i !== lastColIdx && !this.isColHidden(i)) {
                            precedingWidth += this.getNominalColWidth(i);
                        }
                    }
                    const minFillWidth = containerWidth > precedingWidth ? containerWidth - precedingWidth : this.resizeStartBaseWidth;
                    if (newEffectiveWidth > minFillWidth) {
                        this.colWidths.set(this.resizeColIndex, Math.round(newEffectiveWidth));
                    } else {
                        this.colWidths.set(this.resizeColIndex, this.resizeStartBaseWidth);
                    }
                } else {
                    const newWidth = Math.max(40, this.resizeStartWidth + diff);
                    this.colWidths.set(this.resizeColIndex, Math.round(newWidth));
                }
            }
            this.syncSpacer();
            this.layoutFilterInputs();
            this.requestRender();
            return;
        }

        // Hover cursor for column resize or clickable cells (Link, Check, Select, Header Menu)
        if (screenY < this.getGridBodyTop() && !this.isSelecting) {
            const hit = this.hitTest(screenX, screenY);
            const prevHoverMenu = this.hoverHeaderMenuCol;
            if (hit.isColResize) {
                this.viewportEl.style.cursor = "col-resize";
                this.hoverHeaderMenuCol = -1;
            } else if (hit.type === "col-menu-btn") {
                this.viewportEl.style.cursor = "pointer";
                this.viewportEl.title = "Column options";
                this.hoverHeaderMenuCol = hit.col;
            } else {
                this.viewportEl.style.cursor = "default";
                this.hoverHeaderMenuCol = -1;
            }
            if (prevHoverMenu !== this.hoverHeaderMenuCol) {
                this.requestRender();
            }
            if (hit.type === "col-header" && hit.col >= 0 && hit.col < this.columns.length) {
                const col = this.columns[hit.col];
                this.viewportEl.title = col ? (col.label || col.fieldname) : "";
            } else if (hit.type !== "col-menu-btn") {
                this.viewportEl.title = "";
            }
        } else if (!this.isSelecting) {
            if (this.hoverHeaderMenuCol !== -1) {
                this.hoverHeaderMenuCol = -1;
                this.requestRender();
            }
            const hit = this.hitTest(screenX, screenY);
            const prevHoverToggle = this.hoverToggleRow;

            if (hit.type === "toggle") {
                this.hoverToggleRow = hit.row;
                this.viewportEl.style.cursor = "pointer";
                this.viewportEl.title = "Toggle row";
            } else {
                this.hoverToggleRow = -1;
            }

            if (prevHoverToggle !== this.hoverToggleRow) {
                this.requestRender();
            }

            if (hit.type === "cell" && hit.row >= 0 && hit.row < this.filteredData.length && hit.col >= 0 && hit.col < this.columns.length) {
                const col = this.columns[hit.col];
                const isLink = (col?.fieldtype === "Link" || col?.fieldtype === "Dynamic Link");
                const isEditable = this.isCellEditable(hit.row, hit.col);

                let isOverButton = false;
                if (col?.fieldtype === "Button") {
                    isOverButton = this.isPointOverButton(screenX, screenY, hit.row, hit.col);
                    const prevHover = this.hoverButtonCell;
                    if (isOverButton) {
                        this.hoverButtonCell = { row: hit.row, col: hit.col };
                    } else {
                        this.hoverButtonCell = null;
                    }
                    if (prevHover?.row !== this.hoverButtonCell?.row || prevHover?.col !== this.hoverButtonCell?.col) {
                        this.requestRender();
                    }
                } else if (this.hoverButtonCell) {
                    this.hoverButtonCell = null;
                    this.requestRender();
                }

                let isOverRating = false;
                if (col?.fieldtype === "Rating") {
                    const starHit = this.getRatingHit(screenX, screenY, hit.row, hit.col);
                    isOverRating = starHit !== null;
                    const prevHover = this.hoverRatingCell;
                    if (isOverRating && isEditable) {
                        this.hoverRatingCell = { row: hit.row, col: hit.col, stars: starHit! };
                    } else {
                        this.hoverRatingCell = null;
                    }
                    if (prevHover?.row !== this.hoverRatingCell?.row || prevHover?.col !== this.hoverRatingCell?.col || prevHover?.stars !== this.hoverRatingCell?.stars) {
                        this.requestRender();
                    }
                } else if (this.hoverRatingCell) {
                    this.hoverRatingCell = null;
                    this.requestRender();
                }

                const isOverLink = isLink && this.isPointOverCellText(screenX, screenY, hit.row, hit.col);
                const prevHoverLink = this.hoverLinkCell;
                if (isOverLink) {
                    this.hoverLinkCell = { row: hit.row, col: hit.col };
                } else if (this.hoverLinkCell) {
                    this.hoverLinkCell = null;
                }
                if (prevHoverLink?.row !== this.hoverLinkCell?.row || prevHoverLink?.col !== this.hoverLinkCell?.col) {
                    this.requestRender();
                }

                if (col?.fieldtype === "Button" && isOverButton) {
                    this.viewportEl.style.cursor = isEditable ? "pointer" : "not-allowed";
                } else if (col?.fieldtype === "Rating" && isOverRating) {
                    this.viewportEl.style.cursor = isEditable ? "pointer" : "not-allowed";
                } else if (isOverLink) {
                    this.viewportEl.style.cursor = "pointer";
                } else if (!isEditable) {
                    this.viewportEl.style.cursor = "not-allowed";
                } else if (col?.fieldtype === "Check" && this.isPointOverCheckbox(screenX, screenY, hit.row, hit.col)) {
                    this.viewportEl.style.cursor = "pointer";
                } else if (col?.fieldtype === "Select") {
                    const isCellActive = this.hasSelection() && this.activeRow === hit.row && this.activeCol === hit.col;
                    this.viewportEl.style.cursor = isCellActive ? "pointer" : "default";
                } else {
                    this.viewportEl.style.cursor = "default";
                }

                const row = this.filteredData[hit.row];
                const val = row ? row[col.fieldname] : "";
                const formatted = val !== null && val !== undefined && val !== "" ? this.formatValue(val, col, row) : "";
                this.viewportEl.title = formatted ? String(formatted) : "";
            } else if (hit.type !== "toggle") {
                this.viewportEl.style.cursor = "default";
                this.viewportEl.title = "";
                let changed = false;
                if (this.hoverButtonCell) {
                    this.hoverButtonCell = null;
                    changed = true;
                }
                if (this.hoverRatingCell) {
                    this.hoverRatingCell = null;
                    changed = true;
                }
                if (this.hoverLinkCell) {
                    this.hoverLinkCell = null;
                    changed = true;
                }
                if (changed) {
                    this.requestRender();
                }
            }
        } else {
            this.hoverToggleRow = -1;
            this.viewportEl.style.cursor = "default";
            this.viewportEl.title = "";
            let changed = false;
            if (this.hoverButtonCell) {
                this.hoverButtonCell = null;
                changed = true;
            }
            if (this.hoverRatingCell) {
                this.hoverRatingCell = null;
                changed = true;
            }
            if (this.hoverLinkCell) {
                this.hoverLinkCell = null;
                changed = true;
            }
            if (changed) {
                this.requestRender();
            }
        }

        if (this.isSelecting) {
            const hit = this.hitTest(screenX, screenY);
            if (this.selectMode === "row") {
                const r = Math.max(0, Math.min(this.filteredData.length - 1, hit.row >= 0 ? hit.row : 0));
                this.selection.r2 = r;
                this.selection.c1 = 0;
                this.selection.c2 = Math.max(0, this.columns.length - 1);
                this.updateStats();
                this.requestRender();
            } else if (this.selectMode === "col") {
                const c = Math.max(0, Math.min(this.columns.length - 1, hit.col >= 0 ? hit.col : 0));
                this.selection.c2 = c;
                this.selection.r1 = 0;
                this.selection.r2 = Math.max(0, this.filteredData.length - 1);
                this.updateStats();
                this.requestRender();
            } else {
                const r = Math.max(0, Math.min(this.filteredData.length - 1, hit.row >= 0 ? hit.row : 0));
                const c = Math.max(0, Math.min(this.columns.length - 1, hit.col >= 0 ? hit.col : 0));
                this.selection.r2 = r;
                this.selection.c2 = c;
                this.updateStats();
                this.requestRender();
            }
        }
    }

    private onMouseUp(): void {
        this.isSelecting = false;
        if (this.activeButtonCell) {
            this.activeButtonCell = null;
            this.requestRender();
        }
        if (this.isResizingCol) {
            this.isResizingCol = false;
            document.body.style.cursor = "default";
            if (this.resizeMultiColWidths && this.resizeMultiColWidths.size > 1) {
                for (const colIdx of this.resizeMultiColWidths.keys()) {
                    if (colIdx >= 0 && colIdx < this.columns.length) {
                        this.columns[colIdx].width = this.getNominalColWidth(colIdx);
                    }
                }
            } else if (this.resizeColIndex >= 0 && this.resizeColIndex < this.columns.length) {
                this.columns[this.resizeColIndex].width = this.getNominalColWidth(this.resizeColIndex);
            }
            this.resizeMultiColWidths = null;
            this.layoutFilterInputs();
        }
    }

    private onDblClick(e: MouseEvent): void {
        const rect = this.viewportEl.getBoundingClientRect();
        const screenX = e.clientX - rect.left;
        const screenY = e.clientY - rect.top;
        const hit = this.hitTest(screenX, screenY);
        if (hit.type === "cell") {
            const col = this.columns[hit.col];
            if (col?.fieldtype === "Button") {
                const isOverButton = this.isPointOverButton(screenX, screenY, hit.row, hit.col);
                if (isOverButton) {
                    const row = this.filteredData[hit.row];
                    if (row && this.isCellEditable(hit.row, hit.col)) {
                        this.triggerButtonClick(row, col);
                    }
                }
                return;
            }
            if (this.isEditing) {
                this.commitEdit();
            }
            this.activeRow = hit.row;
            this.activeCol = hit.col;
            this.selection = { r1: hit.row, c1: hit.col, r2: hit.row, c2: hit.col };
            this.startEdit();
        }
    }

    private onDocumentMouseDown(e: MouseEvent): void {
        const target = e.target as HTMLElement | null;
        if (!target) return;

        // If clicked inside the viewport (the actual table grid/cells), onMouseDown handles cell selection
        if (this.viewportEl && this.viewportEl.contains(target)) {
            return;
        }

        // If clicked inside search box, context menu, toolbar dropdown, header menu, select pill popover, or picker
        if (
            target.closest(".cct-search-box") ||
            target.closest(".my-context-menu") ||
            target.closest(".cct-toolbar-dropdown") ||
            target.closest(".cct-header-menu") ||
            (this.activeSelectMenu && this.activeSelectMenu.contains(target)) ||
            target.closest(".cct-select-menu") ||
            target.closest(".datepicker") ||
            target.closest(".awesomplete") ||
            target.closest(".popover") ||
            target.closest(".phone-picker-popover") ||
            target.closest(".icon-picker-popover")
        ) {
            return;
        }

        // If clicked on "delete-row" or "add-row" button in toolbar, don't clear selection beforehand
        if (target.closest('[data-action="delete-row"]') || target.closest('[data-action="add-row"]')) {
            return;
        }

        // If actively editing, commit edit first
        if (this.isEditing) {
            this.commitEdit();
        }

        // User clicked outside the viewport grid (e.g. on toolbar buttons, search input, more options dropdown,
        // status bar, or outside the table entirely): CLEAR ALL SELECTED CELLS!
        if (this.hasSelection()) {
            this.clearSelection();
        }
    }

    public hasSelection(): boolean {
        return Boolean(
            this.selection &&
            this.selection.r1 >= 0 &&
            this.selection.c1 >= 0 &&
            this.selection.r2 >= 0 &&
            this.selection.c2 >= 0
        );
    }

    public clearSelection(): void {
        if (this.jumpHighlightTimer) {
            clearTimeout(this.jumpHighlightTimer);
            this.jumpHighlightTimer = null;
        }
        this.activeRow = -1;
        this.activeCol = -1;
        this.selection = { r1: -1, c1: -1, r2: -1, c2: -1 };
        this.selectMode = "cell";
        this.clearCopyMarchingAnts();
        this.updateStats();
        this.requestRender();
    }

    // --------------------------------------------------------------------------
    // In-Cell Editing
    // --------------------------------------------------------------------------

    public isMultilineColumn(col?: CanvasChildTableColumn | null): boolean {
        if (!col) return false;
        const ft = col.fieldtype || "Data";
        return (
            ft === "Text" ||
            ft === "Small Text" ||
            ft === "Long Text" ||
            ft === "Code" ||
            ft === "JSON" ||
            ft === "Text Editor" ||
            ft === "HTML Editor" ||
            ft === "Markdown Editor"
        );
    }

    public positionControlContainer(rect: { x: number; y: number; w: number; h: number }, col: CanvasChildTableColumn): void {
        const ft = col.fieldtype || "Data";
        const isMultiline = this.isMultilineColumn(col);
        const isRichText = ft === "Text Editor" || ft === "HTML Editor" || ft === "Markdown Editor";
        const isSignature = ft === "Signature";
        const isRating = ft === "Rating";

        if (isSignature) {
            this.controlContainer.classList.remove("cct-control-multiline");
            this.controlContainer.classList.remove("cct-control-rating");
            this.controlContainer.classList.add("cct-control-signature");
            this.controlContainer.dataset.fieldtype = ft;

            const desiredW = 440;
            const w = Math.min(desiredW, Math.max(300, this.viewWidth - 24));
            const h = 230;

            let left = rect.x;
            if (left + w > this.viewWidth - 12) {
                left = Math.max(12, this.viewWidth - w - 12);
            }
            if (left < 12) left = 12;

            let top = rect.y - 1;
            if (top + h > this.viewHeight - 12) {
                const flippedTop = rect.y + rect.h - h;
                if (flippedTop >= this.headerHeight + 2) {
                    top = flippedTop;
                } else {
                    top = Math.max(this.headerHeight + 2, this.viewHeight - h - 12);
                }
            }

            this.controlContainer.style.left = Math.round(left) + "px";
            this.controlContainer.style.top = Math.round(top) + "px";
            this.controlContainer.style.width = Math.round(w) + "px";
            this.controlContainer.style.height = Math.round(h) + "px";
            this.controlContainer.style.minHeight = Math.round(h) + "px";
        } else if (isRating) {
            this.controlContainer.classList.remove("cct-control-multiline");
            this.controlContainer.classList.remove("cct-control-signature");
            this.controlContainer.classList.add("cct-control-rating");
            this.controlContainer.dataset.fieldtype = ft;

            const maxStars = parseInt(col.options as any) || 5;
            const w = Math.max(rect.w, maxStars * 28 + 24);
            const h = Math.max(rect.h + 6, 36);

            let left = rect.x;
            if (left + w > this.viewWidth - 12) {
                left = Math.max(12, this.viewWidth - w - 12);
            }
            if (left < 12) left = 12;

            this.controlContainer.style.left = Math.round(left) + "px";
            this.controlContainer.style.top = Math.round(rect.y - 1) + "px";
            this.controlContainer.style.width = Math.round(w) + "px";
            this.controlContainer.style.height = Math.round(h) + "px";
            this.controlContainer.style.minHeight = "";
        } else if (isMultiline) {
            this.controlContainer.classList.remove("cct-control-signature");
            this.controlContainer.classList.remove("cct-control-rating");
            this.controlContainer.classList.add("cct-control-multiline");
            this.controlContainer.dataset.fieldtype = ft;

            const isCodeOrMarkdown = ft === "Code" || ft === "JSON" || ft === "Markdown Editor" || ft === "HTML Editor";
            const desiredW = Math.max(rect.w, isCodeOrMarkdown ? 540 : (isRichText ? 480 : 360));
            const w = Math.min(desiredW, Math.max(260, this.viewWidth - 24));
            const h = isCodeOrMarkdown ? 280 : (isRichText ? 240 : (ft === "Long Text" ? 140 : 100));

            let left = rect.x;
            if (left + w > this.viewWidth - 12) {
                left = Math.max(12, this.viewWidth - w - 12);
            }
            if (left < 12) left = 12;

            let top = rect.y - 1;
            if (top + h > this.viewHeight - 12) {
                const flippedTop = rect.y + rect.h - h;
                if (flippedTop >= this.headerHeight + 2) {
                    top = flippedTop;
                } else {
                    top = Math.max(this.headerHeight + 2, this.viewHeight - h - 12);
                }
            }

            this.controlContainer.style.left = Math.round(left) + "px";
            this.controlContainer.style.top = Math.round(top) + "px";
            this.controlContainer.style.width = Math.round(w) + "px";
            this.controlContainer.style.height = "auto";
            this.controlContainer.style.minHeight = Math.round(h) + "px";
        } else if (ft === "Phone") {
            this.controlContainer.classList.remove("cct-control-multiline");
            this.controlContainer.classList.remove("cct-control-signature");
            this.controlContainer.classList.remove("cct-control-rating");
            this.controlContainer.classList.remove("cct-control-password");
            this.controlContainer.classList.add("cct-control-phone");
            this.controlContainer.dataset.fieldtype = "Phone";

            this.controlContainer.style.left = rect.x + "px";
            this.controlContainer.style.top = (rect.y - 1) + "px";
            this.controlContainer.style.width = Math.max(rect.w, 140) + "px";
            this.controlContainer.style.height = (rect.h + 2) + "px";
            this.controlContainer.style.minHeight = "";
        } else if (ft === "Password") {
            this.controlContainer.classList.remove("cct-control-multiline");
            this.controlContainer.classList.remove("cct-control-signature");
            this.controlContainer.classList.remove("cct-control-rating");
            this.controlContainer.classList.remove("cct-control-phone");
            this.controlContainer.classList.remove("cct-control-icon");
            this.controlContainer.classList.add("cct-control-password");
            this.controlContainer.dataset.fieldtype = "Password";

            this.controlContainer.style.left = rect.x + "px";
            this.controlContainer.style.top = (rect.y - 1) + "px";
            this.controlContainer.style.width = Math.max(rect.w, 130) + "px";
            this.controlContainer.style.height = (rect.h + 2) + "px";
            this.controlContainer.style.minHeight = "";
        } else if (ft === "Icon") {
            this.controlContainer.classList.remove("cct-control-multiline");
            this.controlContainer.classList.remove("cct-control-signature");
            this.controlContainer.classList.remove("cct-control-rating");
            this.controlContainer.classList.remove("cct-control-phone");
            this.controlContainer.classList.remove("cct-control-password");
            this.controlContainer.classList.add("cct-control-icon");
            this.controlContainer.dataset.fieldtype = "Icon";

            this.controlContainer.style.left = rect.x + "px";
            this.controlContainer.style.top = (rect.y - 1) + "px";
            this.controlContainer.style.width = Math.max(rect.w, 140) + "px";
            this.controlContainer.style.height = (rect.h + 2) + "px";
            this.controlContainer.style.minHeight = "";
        } else {
            this.controlContainer.classList.remove("cct-control-multiline");
            this.controlContainer.classList.remove("cct-control-signature");
            this.controlContainer.classList.remove("cct-control-rating");
            this.controlContainer.classList.remove("cct-control-phone");
            this.controlContainer.classList.remove("cct-control-password");
            this.controlContainer.classList.remove("cct-control-icon");
            this.controlContainer.removeAttribute("data-fieldtype");

            this.controlContainer.style.left = rect.x + "px";
            this.controlContainer.style.top = (rect.y - 1) + "px";
            this.controlContainer.style.width = Math.max(rect.w, 180) + "px";
            this.controlContainer.style.height = (rect.h + 2) + "px";
            this.controlContainer.style.minHeight = "";
        }
    }

    public startEdit(initialChar?: string): void {
        if (!this.options.editable || this.activeRow < 0 || this.activeCol < 0) return;
        this.clearCopyMarchingAnts();
        const col = this.columns[this.activeCol];
        if (!col || !this.isCellEditable(this.activeRow, this.activeCol) || col.fieldtype === "Check" || col.fieldtype === "Button") return;

        if (col.fieldtype === "Select") {
            this.openSelectMenu(this.activeRow, this.activeCol);
            return;
        }

        this.isEditing = true;
        const rect = this.getCellRect(this.activeRow, this.activeCol);
        const row = this.filteredData[this.activeRow] || {};
        const rawVal = row ? row[col.fieldname] : undefined;
        const initialVal = initialChar !== undefined ? initialChar : (rawVal != null ? rawVal : "");

        const ft = col.fieldtype || "Data";
        const isMultiline = this.isMultilineColumn(col);
        const isRichText = ft === "Text Editor" || ft === "HTML Editor" || ft === "Markdown Editor";
        const isSignature = ft === "Signature";
        const isRating = ft === "Rating";
        const isPhone = ft === "Phone";
        const isPassword = ft === "Password";
        const isIcon = ft === "Icon";
        const isCodeOrMarkdown = ft === "Code" || ft === "JSON" || ft === "Markdown Editor" || ft === "HTML Editor";

        const hasFrappeControl = typeof (window as any).frappe?.ui?.form?.make_control === "function";

        if (hasFrappeControl) {
            this.cellEditor.style.display = "none";
            this.controlContainer.innerHTML = "";
            this.controlContainer.style.display = "block";
            this.positionControlContainer(rect, col);

            const df: any = {
                fieldname: col.fieldname,
                fieldtype: ft,
                options: col.options,
                label: "",
                placeholder: col.placeholder || col.label,
                read_only: 0,
                reqd: col.reqd ? 1 : 0,
                hidden: 0,
                max_height: isMultiline ? "280px" : undefined,
            };

            try {
                this.activeControl = (window as any).frappe.ui.form.make_control({
                    df,
                    parent: this.controlContainer,
                    render_input: true,
                    only_input: !isSignature && !isRating && !isPhone && !isPassword && !isIcon && !isRichText && !isCodeOrMarkdown,
                    doc: row,
                    doctype: row?.doctype || this.child_doctype,
                    docname: row?.name,
                    frm: this.frm || undefined,
                });

                if (this.activeControl) {
                    if (!this.activeControl.doctype && (row?.doctype || this.child_doctype)) {
                        this.activeControl.doctype = row?.doctype || this.child_doctype;
                    }
                    if (!this.activeControl.docname && row?.name) {
                        this.activeControl.docname = row.name;
                    }
                    if (col.get_query) {
                        this.activeControl.get_query = col.get_query;
                    }

                    // Prevent Frappe control from setting model before commitEdit
                    const ctrl = this.activeControl;
                    ctrl.validate_and_set_in_model = function (this: any, val: any) {
                        const target = this || ctrl;
                        if (target) target.value = val;
                        return Promise.resolve(val);
                    };
                    ctrl.parse_validate_and_set_in_model = function (this: any, val: any) {
                        const target = this || ctrl;
                        if (target) target.value = val;
                        return Promise.resolve(val);
                    };

                    if (isRating) {
                        ctrl.value = initialVal != null && initialVal !== "" ? Number(initialVal) : 0;
                        if (typeof ctrl.set_formatted_input === "function") {
                            ctrl.set_formatted_input(ctrl.value);
                        }
                        ctrl.validate_and_set_in_model = (val: any) => {
                            if (ctrl) ctrl.value = val;
                            setTimeout(() => {
                                if (this.isEditing) {
                                    this.commitEdit();
                                    this.requestRender();
                                }
                            }, 50);
                            return Promise.resolve(val);
                        };
                        return;
                    }

                    if (isSignature) {
                        this.activeControl.value = initialVal || "";
                        setTimeout(() => {
                            if (this.activeControl && this.isEditing) {
                                if (typeof this.activeControl.make_pad === "function" && !this.activeControl.$pad) {
                                    this.activeControl.make_pad();
                                }
                                if (typeof this.activeControl.load_pad === "function") {
                                    this.activeControl.load_pad();
                                }
                                if (typeof this.activeControl.set_editable === "function") {
                                    this.activeControl.set_editable(true);
                                }
                            }
                        }, 50);
                        return;
                    }

                    if (isPhone) {
                        const raw = initialVal != null ? String(initialVal).trim() : "";
                        const parsedInit = parsePhoneDisplay(raw);
                        let phoneVal = "";
                        if (initialChar !== undefined) {
                            phoneVal = initialChar;
                        } else if (!raw) {
                            phoneVal = "+855 ";
                        } else if (parsedInit.isd && parsedInit.number) {
                            phoneVal = `${parsedInit.isd} ${parsedInit.number}`;
                        } else {
                            phoneVal = raw;
                        }

                        // Prevent Frappe ControlPhone from resetting or altering the input
                        this.activeControl.value = phoneVal;
                        this.activeControl.set_formatted_input = () => Promise.resolve();
                        this.activeControl.reset_input = () => {};
                        this.activeControl.set_default_country = () => {};

                        const updatePhoneFlag = (text: string) => {
                            if (!this.activeControl || !this.isEditing) return;
                            const parsed = parsePhoneDisplay(text);
                            const countryCode = parsed.countryCode ? parsed.countryCode.toLowerCase() : "kh";
                            const selectedPhone = this.controlContainer.querySelector(".selected-phone");
                            if (selectedPhone) {
                                let flagImg = selectedPhone.querySelector("img") as HTMLImageElement | null;
                                if (!flagImg) {
                                    flagImg = document.createElement("img");
                                    selectedPhone.prepend(flagImg);
                                }
                                flagImg.src = `https://flagcdn.com/w40/${countryCode}.png`;
                                flagImg.classList.remove("hide");
                                flagImg.style.display = "block";
                                const svg = selectedPhone.querySelector("svg");
                                if (svg) svg.classList.add("hide");
                                const countrySpan = selectedPhone.querySelector(".country") as HTMLElement | null;
                                if (countrySpan) countrySpan.style.display = "none";
                            }
                        };

                        const hookPicker = () => {
                            if (this.activeControl?.country_code_picker && !this.activeControl._cct_hooked) {
                                this.activeControl._cct_hooked = true;
                                const picker = this.activeControl.country_code_picker;
                                const origOnChange = picker.on_change?.bind(picker);
                                picker.on_change = (country: string, focus = true) => {
                                    origOnChange?.(country, focus);
                                    if (country && this.activeControl?.country_codes?.[country]) {
                                        const newIsd = this.activeControl.country_codes[country].isd;
                                        const inp = this.controlContainer.querySelector("input") as HTMLInputElement | null;
                                        const cur = inp ? inp.value.trim() : "";
                                        const parsed = parsePhoneDisplay(cur);
                                        const num = parsed.number || "";
                                        const newVal = num ? `${newIsd} ${num}` : `${newIsd} `;
                                        if (inp) {
                                            inp.value = newVal;
                                            const len = newVal.length;
                                            inp.setSelectionRange?.(len, len);
                                            if (focus) inp.focus();
                                        }
                                        if (this.activeControl) this.activeControl.value = newVal;
                                        updatePhoneFlag(newVal);
                                    }
                                };
                            }
                        };

                        let phoneBound = false;
                        const setupPhoneInput = (inp: HTMLInputElement) => {
                            if (!this.isEditing || !this.activeControl) return;
                            inp.value = phoneVal;
                            this.activeControl.value = phoneVal;
                            updatePhoneFlag(phoneVal);

                            const len = phoneVal.length;
                            try {
                                inp.focus();
                                inp.setSelectionRange?.(len, len);
                            } catch (e) {}

                            if (phoneBound) return;
                            phoneBound = true;

                            inp.addEventListener("input", () => {
                                const cur = inp.value;
                                updatePhoneFlag(cur);
                                if (this.activeControl) this.activeControl.value = cur;
                            });

                            inp.addEventListener("keydown", (e: KeyboardEvent) => {
                                if (e.key === "Enter") {
                                    e.preventDefault();
                                    this.commitEdit();
                                    if (this.activeRow < this.filteredData.length - 1) {
                                        this.activeRow++;
                                        this.selection = { r1: this.activeRow, c1: this.activeCol, r2: this.activeRow, c2: this.activeCol };
                                        this.ensureVisible(this.activeRow, this.activeCol);
                                        this.requestRender();
                                    }
                                } else if (e.key === "Escape") {
                                    e.preventDefault();
                                    this.cancelEdit();
                                    this.requestRender();
                                } else if (e.key === "Tab") {
                                    e.preventDefault();
                                    this.commitEdit();
                                    if (this.activeCol < this.columns.length - 1) {
                                        this.activeCol++;
                                        this.selection = { r1: this.activeRow, c1: this.activeCol, r2: this.activeRow, c2: this.activeCol };
                                        this.ensureVisible(this.activeRow, this.activeCol);
                                        this.requestRender();
                                    }
                                }
                            });

                            inp.addEventListener("blur", () => {
                                setTimeout(() => {
                                    const activeEl = document.activeElement;
                                    const stillInControl = activeEl && (
                                        this.controlContainer.contains(activeEl) ||
                                        Boolean(activeEl.closest?.(".popover.phone-picker-popover"))
                                    );
                                    if (!stillInControl && this.isEditing) {
                                        this.commitEdit();
                                        this.requestRender();
                                    }
                                }, 150);
                            });
                        };

                        const checkInput = () => {
                            if (!this.isEditing || !this.activeControl) return false;
                            const inp = this.controlContainer.querySelector("input") as HTMLInputElement | null;
                            if (inp) {
                                setupPhoneInput(inp);
                                hookPicker();
                                return true;
                            }
                            return false;
                        };

                        if (!checkInput()) {
                            if (this.activePhoneObserver) {
                                this.activePhoneObserver.disconnect();
                                this.activePhoneObserver = null;
                            }
                            this.activePhoneObserver = new MutationObserver(() => {
                                if (!this.isEditing || !this.activeControl) {
                                    this.activePhoneObserver?.disconnect();
                                    this.activePhoneObserver = null;
                                    return;
                                }
                                if (checkInput()) {
                                    this.activePhoneObserver?.disconnect();
                                    this.activePhoneObserver = null;
                                }
                            });
                            this.activePhoneObserver.observe(this.controlContainer, { childList: true, subtree: true });
                        }

                        // Safeguard intervals to ensure population if make_input resolves asynchronously
                        setTimeout(() => {
                            checkInput();
                            if (this.isEditing && this.activeControl) {
                                const inp = this.controlContainer.querySelector("input") as HTMLInputElement | null;
                                if (inp && (!inp.value || inp.value !== phoneVal) && phoneVal) {
                                    inp.value = phoneVal;
                                    updatePhoneFlag(phoneVal);
                                    const len = phoneVal.length;
                                    inp.setSelectionRange?.(len, len);
                                }
                            }
                        }, 50);

                        setTimeout(() => {
                            checkInput();
                            if (this.isEditing && this.activeControl) {
                                const inp = this.controlContainer.querySelector("input") as HTMLInputElement | null;
                                if (inp && (!inp.value || inp.value !== phoneVal) && phoneVal) {
                                    inp.value = phoneVal;
                                    updatePhoneFlag(phoneVal);
                                    const len = phoneVal.length;
                                    inp.setSelectionRange?.(len, len);
                                }
                            }
                        }, 150);

                        return;
                    } else {
                        // Explicitly populate input with existing cell value
                        if (typeof this.activeControl.set_input === "function") {
                            this.activeControl.set_input(initialVal);
                        } else if (this.activeControl.$input) {
                            this.activeControl.$input.val(initialVal);
                        }
                        this.activeControl.value = initialVal;

                        if (isPassword) {
                            this.activeControl.disable_password_checks?.();
                            const toggleBtn = this.controlContainer.querySelector(".toggle-password") as HTMLElement | null;
                            if (toggleBtn) {
                                toggleBtn.classList.remove("hidden");
                                toggleBtn.addEventListener("mousedown", (e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                });
                            }
                        }

                        if (isIcon) {
                            const iconVal = initialVal != null ? String(initialVal).trim() : "";
                            this.activeControl.value = iconVal;
                            if (typeof this.activeControl.set_formatted_input === "function") {
                                this.activeControl.set_formatted_input(iconVal);
                            } else if (this.activeControl.$input) {
                                this.activeControl.$input.val(iconVal);
                            }

                            const selIcon = this.controlContainer.querySelector(".selected-icon") as HTMLElement | null;
                            if (selIcon) {
                                selIcon.addEventListener("mousedown", (e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                });
                            }

                            if (this.activeControl.$input) {
                                this.activeControl.$input.on("input", () => {
                                    const cur = String(this.activeControl.$input.val() || "").trim();
                                    if (this.activeControl) this.activeControl.value = cur;
                                    const useEl = this.controlContainer.querySelector(".selected-icon use");
                                    if (useEl) {
                                        useEl.setAttribute("href", "#icon-" + (cur || "folder-normal"));
                                    }
                                });
                            }

                            if (this.activeControl.picker) {
                                const origPickerOnChange = this.activeControl.picker.on_change?.bind(this.activeControl.picker);
                                this.activeControl.picker.on_change = (icon: string) => {
                                    origPickerOnChange?.(icon);
                                    if (this.activeControl) {
                                        this.activeControl.value = icon;
                                        if (this.activeControl.$input) {
                                            this.activeControl.$input.val(icon);
                                        }
                                    }
                                    const useEl = this.controlContainer.querySelector(".selected-icon use");
                                    if (useEl) {
                                        useEl.setAttribute("href", "#icon-" + (icon || "folder-normal"));
                                    }
                                };
                            }
                        }

                        if (isCodeOrMarkdown) {
                            const setupAce = () => {
                                if (!this.activeControl || !this.isEditing) return;
                                const editor = this.activeControl.editor;
                                if (editor) {
                                    try {
                                        if (initialVal != null && initialVal !== "") {
                                            const currentAceVal = editor.getValue();
                                            if (!currentAceVal || currentAceVal !== initialVal) {
                                                editor.setValue(String(initialVal), -1);
                                            }
                                        }
                                        editor.resize(true);
                                        editor.renderer?.updateFull?.(true);

                                        if (!editor._cct_commands_added) {
                                            editor._cct_commands_added = true;
                                            editor.commands?.addCommand?.({
                                                name: "commitEdit",
                                                bindKey: { win: "Ctrl-Enter", mac: "Command-Enter" },
                                                exec: () => {
                                                    this.commitEdit();
                                                    this.requestRender();
                                                },
                                            });
                                            editor.commands?.addCommand?.({
                                                name: "cancelEdit",
                                                bindKey: { win: "Esc", mac: "Esc" },
                                                exec: () => {
                                                    this.cancelEdit();
                                                    this.requestRender();
                                                },
                                            });
                                        }
                                        editor.focus();
                                    } catch (e) { }
                                }
                            };

                            setTimeout(setupAce, 30);
                            setTimeout(setupAce, 100);
                            setTimeout(setupAce, 250);
                        }
                    }

                    const $input = this.activeControl.$input || (this.activeControl.input && (window as any).$ ? (window as any).$(this.activeControl.input) : null);
                    const inputEl = ($input && $input[0]) || this.activeControl.input || this.controlContainer.querySelector("textarea, input");

                    if (isMultiline && inputEl) {
                        if (inputEl.tagName === "TEXTAREA") {
                            const ta = inputEl as HTMLTextAreaElement;
                            ta.style.height = ft === "Long Text" || ft === "Code" ? "130px" : "90px";
                            ta.addEventListener("wheel", (e) => e.stopPropagation(), { passive: true });
                        }
                    }

                    if ($input && $input.length) {
                        if (!isMultiline && this.getColAlign(col) === "right") {
                            $input.css?.("text-align", "right");
                        }
                        $input.focus();
                        if (initialChar === undefined) {
                            $input.select?.();
                        }

                        $input.on("keydown", (e: any) => {
                            if (isMultiline || isRichText) {
                                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                                    e.preventDefault();
                                    this.commitEdit();
                                    if (this.activeRow < this.filteredData.length - 1) {
                                        this.activeRow++;
                                        this.selection = { r1: this.activeRow, c1: this.activeCol, r2: this.activeRow, c2: this.activeCol };
                                        this.ensureVisible(this.activeRow, this.activeCol);
                                        this.requestRender();
                                    }
                                } else if (e.key === "Escape") {
                                    e.preventDefault();
                                    this.cancelEdit();
                                    this.requestRender();
                                } else if (e.key === "Tab") {
                                    e.preventDefault();
                                    this.commitEdit();
                                    if (this.activeCol < this.columns.length - 1) {
                                        this.activeCol++;
                                        this.selection = { r1: this.activeRow, c1: this.activeCol, r2: this.activeRow, c2: this.activeCol };
                                        this.ensureVisible(this.activeRow, this.activeCol);
                                        this.requestRender();
                                    }
                                }
                                return;
                            }

                            if (e.key === "Enter") {
                                const openAwesomplete = this.controlContainer.querySelector('.awesomplete > [role="listbox"]:not([hidden])');
                                if (openAwesomplete) {
                                    return; // let Awesomplete handle item selection
                                }
                                e.preventDefault();
                                this.commitEdit();
                                if (this.activeRow < this.filteredData.length - 1) {
                                    this.activeRow++;
                                    this.selection = { r1: this.activeRow, c1: this.activeCol, r2: this.activeRow, c2: this.activeCol };
                                    this.ensureVisible(this.activeRow, this.activeCol);
                                    this.requestRender();
                                }
                            } else if (e.key === "Escape") {
                                e.preventDefault();
                                this.cancelEdit();
                                this.requestRender();
                            } else if (e.key === "Tab") {
                                e.preventDefault();
                                this.commitEdit();
                                if (this.activeCol < this.columns.length - 1) {
                                    this.activeCol++;
                                    this.selection = { r1: this.activeRow, c1: this.activeCol, r2: this.activeRow, c2: this.activeCol };
                                    this.ensureVisible(this.activeRow, this.activeCol);
                                    this.requestRender();
                                }
                            }
                        });

                        $input.on("awesomplete-selectcomplete", (e: any) => {
                            const raw = e?.originalEvent?.text?.value || $input.val();
                            if (typeof raw === "string" && raw.indexOf("__link_option") !== -1) {
                                return;
                            }
                            setTimeout(() => {
                                if (this.isEditing) {
                                    this.commitEdit();
                                    this.requestRender();
                                }
                            }, 50);
                        });

                        $input.on("blur", () => {
                            setTimeout(() => {
                                const activeEl = document.activeElement;
                                const stillInControl = activeEl && this.controlContainer.contains(activeEl);
                                if (!stillInControl && this.isEditing) {
                                    this.commitEdit();
                                    this.requestRender();
                                }
                            }, 150);
                        });
                    }

                    // Link/Dynamic Link edit actions: clear and open, like core Frappe
                    if (ft === "Link" || ft === "Dynamic Link") {
                        this.controlContainer.classList.add("cct-control-link-edit");
                        const actions = document.createElement("div");
                        actions.className = "cct-link-actions";

                        const clearBtn = document.createElement("button");
                        clearBtn.type = "button";
                        clearBtn.className = "cct-link-action-btn";
                        clearBtn.title = "Clear";
                        clearBtn.innerHTML = '<svg class="icon icon-xs" style="" aria-hidden="true"><use class="es-icon" href="#icon-close"></use></svg>';
                        clearBtn.addEventListener("mousedown", (ev) => {
                            ev.preventDefault();
                            ev.stopPropagation();
                        });
                        clearBtn.addEventListener("click", (ev) => {
                            ev.preventDefault();
                            ev.stopPropagation();
                            const activeRow = this.activeRow;
                            const activeCol = this.activeCol;
                            const rowRef = this.filteredData[activeRow] || row;
                            if (this.activeControl) {
                                this.activeControl.value = "";
                                if (this.activeControl.$input) this.activeControl.$input.val("");
                                if (this.activeControl.input) this.activeControl.input.value = "";
                            }
                            rowRef[col.fieldname] = "";
                            this.applyFetchFromForRow(rowRef, col, "", activeRow);
                            if (this.isEditing) {
                                this.commitEdit();
                            }
                            this.requestRender();
                        });

                        const openBtn = document.createElement("button");
                        openBtn.type = "button";
                        openBtn.className = "cct-link-action-btn";
                        openBtn.title = "Open Link";
                        openBtn.innerHTML = '<svg class="icon icon-xs" style="" aria-hidden="true"><use class="" href="#icon-arrow-right"></use></svg>';
                        openBtn.addEventListener("mousedown", (ev) => {
                            ev.preventDefault();
                            ev.stopPropagation();
                        });
                        openBtn.addEventListener("click", (ev) => {
                            ev.preventDefault();
                            ev.stopPropagation();
                            const ctrlVal = this.activeControl?.get_value?.() ?? this.activeControl?.value ?? "";
                            const val = ctrlVal != null ? String(ctrlVal).trim() : "";
                            if (!val) return;
                            let doctype = ft === "Dynamic Link"
                                ? (col.options && row ? String(row[col.options] || "") : "")
                                : (col.options ? String(col.options) : "");
                            if (!doctype) {
                                const frappe = (window as any).frappe;
                                const childDoctype = this.child_doctype || (this.frm && this.fieldname && this.frm.get_docfield?.(this.fieldname)?.options);
                                if (frappe?.meta?.get_docfield && childDoctype) {
                                    const dfMeta = frappe.meta.get_docfield(childDoctype, col.fieldname);
                                    if (dfMeta && dfMeta.options) doctype = String(dfMeta.options);
                                }
                            }
                            if (doctype) this.openLink(doctype, val, ev as any);
                        });

                        actions.appendChild(clearBtn);
                        actions.appendChild(openBtn);
                        this.controlContainer.appendChild(actions);

                        const updateLinkActions = () => {
                            const ctrlVal = this.activeControl?.get_value?.() ?? this.activeControl?.$input?.val?.() ?? this.activeControl?.input?.value ?? "";
                            const hasVal = String(ctrlVal || "").trim() !== "";
                            actions.style.display = hasVal ? "flex" : "none";
                        };
                        updateLinkActions();
                        if (this.activeControl?.$input) {
                            this.activeControl.$input.on("input.cctLinkActions change.cctLinkActions awesomplete-selectcomplete.cctLinkActions", updateLinkActions);
                        } else if (this.activeControl?.input) {
                            this.activeControl.input.addEventListener("input", updateLinkActions);
                            this.activeControl.input.addEventListener("change", updateLinkActions);
                        }
                    }
                    return;
                }
            } catch (err) {
                console.warn("[CanvasChildTable] make_control failed, falling back to input:", err);
            }
        }

        // Fallback to basic input or textarea
        this.controlContainer.innerHTML = "";
        if (isMultiline) {
            this.cellEditor.style.display = "none";
            this.controlContainer.style.display = "block";
            this.positionControlContainer(rect, col);

            const ta = document.createElement("textarea");
            ta.className = "form-control";
            ta.value = initialVal != null ? String(initialVal) : "";
            ta.style.height = ft === "Long Text" || ft === "Code" ? "130px" : "90px";
            ta.style.width = "100%";
            ta.style.resize = "vertical";
            ta.addEventListener("wheel", (e) => e.stopPropagation(), { passive: true });
            this.controlContainer.appendChild(ta);
            ta.focus();
            if (initialChar === undefined) ta.select();

            ta.addEventListener("keydown", (e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    this.commitEdit();
                } else if (e.key === "Escape") {
                    e.preventDefault();
                    this.cancelEdit();
                } else if (e.key === "Tab") {
                    e.preventDefault();
                    this.commitEdit();
                }
            });
            ta.addEventListener("blur", () => {
                setTimeout(() => {
                    const activeEl = document.activeElement;
                    const stillInControl = activeEl && this.controlContainer.contains(activeEl);
                    if (!stillInControl && this.isEditing) {
                        this.commitEdit();
                        this.requestRender();
                    }
                }, 150);
            });
            return;
        }

        this.controlContainer.style.display = "none";
        this.cellEditor.style.left = rect.x + "px";
        this.cellEditor.style.top = rect.y + "px";
        this.cellEditor.style.width = Math.max(rect.w, 100) + "px";
        this.cellEditor.style.height = rect.h + "px";
        this.cellEditor.style.display = "block";

        this.cellEditor.value = initialVal != null ? String(initialVal) : "";
        this.cellEditor.style.textAlign = this.getColAlign(col);
        this.cellEditor.focus();
        if (initialChar === undefined) {
            this.cellEditor.select();
        }
    }

    public commitEdit(): void {
        this.closeSelectMenu();
        if (!this.isEditing) return;
        this.isEditing = false;

        const col = this.columns[this.activeCol];
        const row = this.filteredData[this.activeRow];

        let val: any = undefined;
        if (this.activeControl) {
            const ft = col?.fieldtype;
            const inputEl = (this.activeControl.input || this.activeControl.$input?.get(0) || this.controlContainer.querySelector("input, textarea")) as HTMLInputElement | HTMLTextAreaElement | null;
            if (ft === "Signature") {
                if (typeof this.activeControl.get_value === "function") {
                    val = this.activeControl.get_value();
                }
                if (val === undefined) {
                    val = this.activeControl.value;
                }
            } else if (ft === "Rating") {
                if (typeof this.activeControl.get_value === "function") {
                    val = this.activeControl.get_value();
                }
                if (val === undefined) {
                    val = this.activeControl.value;
                }
                val = Number(val) || 0;
            } else if (ft === "Password") {
                val = inputEl && "value" in inputEl ? (inputEl as HTMLInputElement).value : (this.activeControl.value || "");
            } else if (ft === "Icon") {
                val = inputEl && "value" in inputEl ? (inputEl as HTMLInputElement).value.trim() : (this.activeControl.value || "");
            } else if (ft === "Markdown Editor" || ft === "HTML Editor" || ft === "Code" || ft === "JSON") {
                if (typeof this.activeControl.get_value === "function") {
                    val = this.activeControl.get_value();
                } else if (this.activeControl.editor) {
                    val = this.activeControl.editor.getValue();
                } else {
                    val = this.activeControl.value;
                }
            } else if (ft === "Phone") {
                const raw = inputEl && "value" in inputEl ? (inputEl as HTMLInputElement).value.trim() : "";
                if (!raw) {
                    val = "";
                } else {
                    const parsed = parsePhoneDisplay(raw);
                    if (!parsed.number || !parsed.number.trim()) {
                        val = "";
                    } else if (parsed.isd) {
                        val = `${parsed.isd} ${parsed.number.trim()}`;
                    } else {
                        val = raw;
                    }
                }
            } else if (typeof this.activeControl.get_input_value === "function") {
                val = this.activeControl.get_input_value();
            } else if (inputEl && "value" in inputEl) {
                val = inputEl.value;
            } else if (typeof this.activeControl.get_value === "function") {
                val = this.activeControl.get_value();
            } else {
                val = this.activeControl.value;
            }

            if (this.activePhoneObserver) {
                this.activePhoneObserver.disconnect();
                this.activePhoneObserver = null;
            }
            const ctrl = this.activeControl;
            if (ctrl) {
                ctrl.validate_and_set_in_model = () => Promise.resolve();
                ctrl.parse_validate_and_set_in_model = () => Promise.resolve();
                if (ctrl.$wrapper?.popover) {
                    try {
                        ctrl.$wrapper.popover("hide");
                        ctrl.$wrapper.popover("dispose");
                    } catch (e) { }
                }
                try {
                    ctrl.destroy?.();
                } catch (e) { }
            }
            if (typeof (window as any).$ !== "undefined") {
                (window as any).$("body").off("click.phone-popover click.icon-popover");
                (window as any).$(window).off("hashchange.phone-popover hashchange.icon-popover");
            }
            this.activeControl = null;
            this.controlContainer.innerHTML = "";
            this.controlContainer.style.display = "none";
            this.controlContainer.classList.remove("cct-control-multiline");
            this.controlContainer.classList.remove("cct-control-signature");
            this.controlContainer.classList.remove("cct-control-rating");
            this.controlContainer.classList.remove("cct-control-phone");
            this.controlContainer.classList.remove("cct-control-password");
            this.controlContainer.classList.remove("cct-control-icon");
            this.controlContainer.removeAttribute("data-fieldtype");
        } else {
            const ta = this.controlContainer.querySelector("textarea") as HTMLTextAreaElement | null;
            if (ta) {
                val = ta.value;
            } else {
                val = this.cellEditor.value;
            }
            this.controlContainer.innerHTML = "";
            this.controlContainer.style.display = "none";
            this.controlContainer.classList.remove("cct-control-multiline");
            this.controlContainer.classList.remove("cct-control-signature");
            this.controlContainer.classList.remove("cct-control-rating");
            this.controlContainer.classList.remove("cct-control-phone");
            this.controlContainer.classList.remove("cct-control-password");
            this.controlContainer.removeAttribute("data-fieldtype");
            this.cellEditor.style.display = "none";
        }

        if (!col || !row) return;
        if (!this.isCellEditable(this.activeRow, this.activeCol)) return;

        if (typeof val === "string") {
            const isMultiline = this.isMultilineColumn(col);
            if (!isMultiline) {
                val = val.trim();
            } else {
                val = val.trimEnd();
            }
        }

        if (col.fieldtype === "Date" || col.fieldtype === "Datetime" || col.fieldtype === "Time") {
            if (this.activeControl && typeof this.activeControl.parse === "function" && val) {
                const parsed = this.activeControl.parse(val);
                if (parsed && parsed !== "Invalid date") {
                    val = parsed;
                }
            }
        } else if (col.fieldtype === "Float" || col.fieldtype === "Currency") {
            if (val === "" || val == null) {
                val = 0;
            } else {
                const fltFn = (window as any).flt;
                if (typeof fltFn === "function") {
                    val = fltFn(val, col.precision);
                } else {
                    const n = parseFloat(String(val).replace(/[$,]/g, ""));
                    val = isNaN(n) ? 0 : n;
                }
            }
        } else if (col.fieldtype === "Int") {
            if (val === "" || val == null) {
                val = 0;
            } else {
                const cintFn = (window as any).cint;
                if (typeof cintFn === "function") {
                    val = cintFn(val);
                } else {
                    const n = parseInt(String(val), 10);
                    val = isNaN(n) ? 0 : n;
                }
            }
        }

        if (col.fieldtype === "Signature") {
            if (val && typeof val === "string" && (val.startsWith("data:image/") || val.startsWith("http://") || val.startsWith("https://") || val.startsWith("/"))) {
                const img = new Image();
                img.onload = () => {
                    this.imageCache.set(val, img);
                    this.requestRender();
                };
                img.src = val;
                this.imageCache.set(val, img);
            }
        }

        if (row[col.fieldname] !== val) {
            row[col.fieldname] = val;
            this.onRowChange(row, this.activeRow, col.fieldname);
            this.applyFetchFromForRow(row, col, val, this.activeRow);
            this.updateStats();
            this.requestRender();
        } else if (val) {
            this.applyFetchFromForRow(row, col, val, this.activeRow);
        }
    }

    public cancelEdit(): void {
        this.closeSelectMenu();
        if (!this.isEditing) return;
        this.isEditing = false;
        if (this.activePhoneObserver) {
            this.activePhoneObserver.disconnect();
            this.activePhoneObserver = null;
        }
        const ctrl = this.activeControl;
        if (ctrl) {
            ctrl.validate_and_set_in_model = () => Promise.resolve();
            ctrl.parse_validate_and_set_in_model = () => Promise.resolve();
            if (ctrl.$wrapper?.popover) {
                try {
                    ctrl.$wrapper.popover("hide");
                    ctrl.$wrapper.popover("dispose");
                } catch (e) { }
            }
            try {
                ctrl.destroy?.();
            } catch (e) { }
            this.activeControl = null;
        }
        if (typeof (window as any).$ !== "undefined") {
            (window as any).$("body").off("click.phone-popover click.icon-popover");
            (window as any).$(window).off("hashchange.phone-popover hashchange.icon-popover");
        }
        this.controlContainer.innerHTML = "";
        this.controlContainer.style.display = "none";
        this.controlContainer.classList.remove("cct-control-multiline");
        this.controlContainer.classList.remove("cct-control-signature");
        this.controlContainer.classList.remove("cct-control-rating");
        this.controlContainer.classList.remove("cct-control-phone");
        this.controlContainer.classList.remove("cct-control-password");
        this.controlContainer.classList.remove("cct-control-icon");
        this.controlContainer.removeAttribute("data-fieldtype");
        this.cellEditor.style.display = "none";
    }

    // --------------------------------------------------------------------------
    // Fetch From Resolution (Frappe Core Link Fetch)
    // --------------------------------------------------------------------------

    public applyFetchFromForRow(
        row: Record<string, any>,
        sourceColumn: CanvasChildTableColumn,
        linkValue: any,
        rowIndex: number
    ): void {
        if (!row || !sourceColumn?.fieldname) return;

        const isLinkField = sourceColumn.fieldtype === "Link" || sourceColumn.fieldtype === "Dynamic Link";

        // Find all columns in this table that fetch from this sourceColumn
        const targets: { col: CanvasChildTableColumn; remoteField: string }[] = [];
        for (const col of this.columns) {
            if (!col || !col.fieldname || col.fieldname === sourceColumn.fieldname) continue;
            let remoteField = "";
            const parsed = parseFetchFrom(col.fetch_from);
            if (parsed && parsed.sourceField === sourceColumn.fieldname) {
                remoteField = parsed.remoteField;
            } else if (this.frm?.fetch_dict) {
                const childDoctype = this.child_doctype || (this.fieldname && this.frm.get_docfield?.(this.fieldname)?.options);
                for (const key of [childDoctype, "*"]) {
                    if (key && this.frm.fetch_dict[key]?.[sourceColumn.fieldname]?.[col.fieldname]) {
                        remoteField = this.frm.fetch_dict[key][sourceColumn.fieldname][col.fieldname];
                        break;
                    }
                }
            }
            if (remoteField) {
                targets.push({ col, remoteField });
            }
        }

        // 1. If linkValue is cleared/empty, clear the field and all dependent fetched fields (unless fetch_if_empty)
        const trimmedVal = linkValue != null ? String(linkValue).trim() : "";
        if (!trimmedVal) {
            let changed = false;
            if (isLinkField && row[sourceColumn.fieldname] !== "") {
                row[sourceColumn.fieldname] = "";
                if (row.doctype && row.name && (window as any).locals?.[row.doctype]?.[row.name]) {
                    (window as any).locals[row.doctype][row.name][sourceColumn.fieldname] = "";
                }
                changed = true;
                if (this.frm?.script_manager?.trigger && row.doctype && row.name) {
                    this.frm.script_manager.trigger(sourceColumn.fieldname, row.doctype, row.name);
                }
                this.emit("change", { row, rowIndex, fieldname: sourceColumn.fieldname });
            }
            for (const target of targets) {
                if (target.col.fetch_if_empty) continue;
                if (row[target.col.fieldname] !== "" && row[target.col.fieldname] != null) {
                    row[target.col.fieldname] = "";
                    if (row.doctype && row.name && (window as any).locals?.[row.doctype]?.[row.name]) {
                        (window as any).locals[row.doctype][row.name][target.col.fieldname] = "";
                    }
                    changed = true;
                    if (this.frm?.script_manager?.trigger && row.doctype && row.name) {
                        this.frm.script_manager.trigger(target.col.fieldname, row.doctype, row.name);
                    }
                    this.emit("change", { row, rowIndex, fieldname: target.col.fieldname });
                }
            }
            if (changed) {
                if (this.frm && typeof this.frm.dirty === "function") this.frm.dirty();
                this.requestRender();
            }
            return;
        }

        // 2. Resolve target DocType of the link field
        let targetDoctype = "";
        if (sourceColumn.fieldtype === "Dynamic Link" && sourceColumn.options && row) {
            targetDoctype = String(row[sourceColumn.options] || "").trim();
        } else if (typeof sourceColumn.options === "string" && sourceColumn.options.trim()) {
            targetDoctype = sourceColumn.options.trim();
        } else {
            const frappe = (window as any).frappe;
            const childDoctype = this.child_doctype || (this.frm && this.fieldname && this.frm.get_docfield?.(this.fieldname)?.options);
            if (frappe?.meta?.get_docfield && childDoctype) {
                const df = frappe.meta.get_docfield(childDoctype, sourceColumn.fieldname);
                if (df && df.options) targetDoctype = String(df.options).trim();
            }
        }

        if (!targetDoctype || targetDoctype === "[Select]" || (sourceColumn as any).ignore_link_validation) {
            return;
        }
        if (!isLinkField && targets.length === 0) {
            return;
        }

        const frappe = (window as any).frappe;

        // 3. Check client-side locals cache for immediate synchronous population if already loaded
        const localDoc = frappe?.model?.get_doc
            ? frappe.model.get_doc(targetDoctype, trimmedVal)
            : (window as any).locals?.[targetDoctype]?.[trimmedVal];

        if (localDoc && localDoc.name) {
            let localChanged = false;
            if (isLinkField && row[sourceColumn.fieldname] !== localDoc.name) {
                row[sourceColumn.fieldname] = localDoc.name;
                if (row.doctype && row.name && (window as any).locals?.[row.doctype]?.[row.name]) {
                    (window as any).locals[row.doctype][row.name][sourceColumn.fieldname] = localDoc.name;
                }
                localChanged = true;
            }
            for (const target of targets) {
                if (target.col.fetch_if_empty && row[target.col.fieldname] != null && row[target.col.fieldname] !== "") {
                    continue;
                }
                if (localDoc[target.remoteField] !== undefined) {
                    const fetchedVal = localDoc[target.remoteField];
                    if (row[target.col.fieldname] !== fetchedVal) {
                        row[target.col.fieldname] = fetchedVal;
                        if (row.doctype && row.name && (window as any).locals?.[row.doctype]?.[row.name]) {
                            (window as any).locals[row.doctype][row.name][target.col.fieldname] = fetchedVal;
                        }
                        localChanged = true;
                        if (this.frm?.script_manager?.trigger && row.doctype && row.name) {
                            this.frm.script_manager.trigger(target.col.fieldname, row.doctype, row.name);
                        }
                        this.emit("change", { row, rowIndex, fieldname: target.col.fieldname });
                    }
                }
            }
            if (localChanged) {
                if (this.frm && typeof this.frm.dirty === "function") this.frm.dirty();
                this.requestRender();
            }
            const allTargetsPopulated = targets.length > 0 && targets.every((t) => localDoc[t.remoteField] !== undefined);
            if (allTargetsPopulated) {
                return;
            }
        }

        // 4. Validate Link & Fetch from Server via Frappe core's frappe.client.validate_link
        if (!frappe) return;
        const remoteFields = Array.from(new Set(targets.map((t) => t.remoteField)));

        const requestPromise = typeof frappe.xcall === "function"
            ? frappe.xcall("frappe.client.validate_link", {
                doctype: targetDoctype,
                docname: trimmedVal,
                fields: remoteFields,
            })
            : new Promise((resolve, reject) => {
                if (typeof frappe.call === "function") {
                    frappe.call({
                        method: "frappe.client.validate_link",
                        args: { doctype: targetDoctype, docname: trimmedVal, fields: remoteFields },
                        callback: (r: any) => resolve(r?.message),
                        error: reject,
                    });
                } else {
                    resolve(null);
                }
            });

        requestPromise
            .then((res: any) => {
                // If the link does NOT exist (res is null/empty or res.name is null/undefined)
                if (!res || !res.name) {
                    let cleared = false;
                    // Clear the Link field itself if it hasn't changed to another value in the meantime
                    if (isLinkField && (row[sourceColumn.fieldname] === trimmedVal || row[sourceColumn.fieldname] === linkValue)) {
                        row[sourceColumn.fieldname] = "";
                        if (row.doctype && row.name && (window as any).locals?.[row.doctype]?.[row.name]) {
                            (window as any).locals[row.doctype][row.name][sourceColumn.fieldname] = "";
                        }
                        cleared = true;
                        if (this.frm?.script_manager?.trigger && row.doctype && row.name) {
                            this.frm.script_manager.trigger(sourceColumn.fieldname, row.doctype, row.name);
                        }
                        this.emit("change", { row, rowIndex, fieldname: sourceColumn.fieldname });
                    }

                    // Clear all dependent fetched fields
                    for (const target of targets) {
                        if (target.col.fetch_if_empty) continue;
                        if (row[target.col.fieldname] !== "" && row[target.col.fieldname] != null) {
                            row[target.col.fieldname] = "";
                            if (row.doctype && row.name && (window as any).locals?.[row.doctype]?.[row.name]) {
                                (window as any).locals[row.doctype][row.name][target.col.fieldname] = "";
                            }
                            cleared = true;
                            if (this.frm?.script_manager?.trigger && row.doctype && row.name) {
                                this.frm.script_manager.trigger(target.col.fieldname, row.doctype, row.name);
                            }
                            this.emit("change", { row, rowIndex, fieldname: target.col.fieldname });
                        }
                    }

                    if (cleared) {
                        if (this.frm && typeof this.frm.dirty === "function") this.frm.dirty();
                        this.requestRender();

                        // Show Frappe warning alert that the document does not exist
                        if (frappe && typeof frappe.show_alert === "function") {
                            const msg = typeof frappe._ === "function"
                                ? frappe._("Document {0} {1} does not exist", [targetDoctype, trimmedVal])
                                : `${targetDoctype} ${trimmedVal} does not exist`;
                            frappe.show_alert({ message: msg, indicator: "orange" });
                        }
                    }
                    return;
                }

                // If the link DOES exist:
                let changed = false;

                // 1. Canonicalize the link value to res.name (matching database casing)
                if (isLinkField && res.name && row[sourceColumn.fieldname] !== res.name) {
                    row[sourceColumn.fieldname] = res.name;
                    if (row.doctype && row.name && (window as any).locals?.[row.doctype]?.[row.name]) {
                        (window as any).locals[row.doctype][row.name][sourceColumn.fieldname] = res.name;
                    }
                    changed = true;
                }

                // 2. Update dependent fetched fields
                for (const target of targets) {
                    if (target.col.fetch_if_empty && row[target.col.fieldname] != null && row[target.col.fieldname] !== "") {
                        continue;
                    }
                    if (Object.prototype.hasOwnProperty.call(res, target.remoteField)) {
                        const fetchedVal = res[target.remoteField];
                        if (row[target.col.fieldname] !== fetchedVal) {
                            row[target.col.fieldname] = fetchedVal;
                            if (row.doctype && row.name && (window as any).locals?.[row.doctype]?.[row.name]) {
                                (window as any).locals[row.doctype][row.name][target.col.fieldname] = fetchedVal;
                            }
                            changed = true;
                            if (this.frm?.script_manager?.trigger && row.doctype && row.name) {
                                this.frm.script_manager.trigger(target.col.fieldname, row.doctype, row.name);
                            }
                            this.emit("change", { row, rowIndex, fieldname: target.col.fieldname });
                        }
                    }
                }

                if (changed) {
                    if (this.frm && typeof this.frm.dirty === "function") this.frm.dirty();
                    this.requestRender();
                }
            })
            .catch((err: any) => {
                console.warn("[CanvasChildTable] validate_link error:", err);
                if (isLinkField && (row[sourceColumn.fieldname] === trimmedVal || row[sourceColumn.fieldname] === linkValue)) {
                    row[sourceColumn.fieldname] = "";
                    if (row.doctype && row.name && (window as any).locals?.[row.doctype]?.[row.name]) {
                        (window as any).locals[row.doctype][row.name][sourceColumn.fieldname] = "";
                    }
                    for (const target of targets) {
                        if (target.col.fetch_if_empty) continue;
                        row[target.col.fieldname] = "";
                        if (row.doctype && row.name && (window as any).locals?.[row.doctype]?.[row.name]) {
                            (window as any).locals[row.doctype][row.name][target.col.fieldname] = "";
                        }
                    }
                    if (this.frm && typeof this.frm.dirty === "function") this.frm.dirty();
                    this.requestRender();
                }
            });
    }

    public applyFetchFromForRows(rows: any[]): void {
        if (!Array.isArray(rows) || rows.length === 0) return;
        const sourceFields = new Set<string>();
        for (const col of this.columns) {
            const parsed = parseFetchFrom(col.fetch_from);
            if (parsed) sourceFields.add(parsed.sourceField);
            if (this.frm?.fetch_dict) {
                const childDoctype = this.child_doctype || (this.fieldname && this.frm.get_docfield?.(this.fieldname)?.options);
                for (const key of [childDoctype, "*"]) {
                    const dict = key ? this.frm.fetch_dict[key] : null;
                    if (dict) {
                        for (const src in dict) {
                            if (dict[src]?.[col.fieldname]) {
                                sourceFields.add(src);
                            }
                        }
                    }
                }
            }
        }
        if (sourceFields.size === 0) return;

        for (const sourceFieldname of sourceFields) {
            const sourceCol = this.columns.find((c) => c.fieldname === sourceFieldname);
            if (!sourceCol) continue;
            for (let i = 0; i < rows.length; i++) {
                const row = rows[i];
                if (!row) continue;
                const linkVal = row[sourceFieldname];
                if (linkVal != null && linkVal !== "") {
                    const needsFetch = this.columns.some((c) => {
                        const p = parseFetchFrom(c.fetch_from);
                        let isTarget = p && p.sourceField === sourceFieldname;
                        if (!isTarget && this.frm?.fetch_dict) {
                            const childDoctype = this.child_doctype || (this.fieldname && this.frm.get_docfield?.(this.fieldname)?.options);
                            for (const key of [childDoctype, "*"]) {
                                if (key && this.frm.fetch_dict[key]?.[sourceFieldname]?.[c.fieldname]) {
                                    isTarget = true;
                                    break;
                                }
                            }
                        }
                        return isTarget && (row[c.fieldname] == null || row[c.fieldname] === "");
                    });
                    if (needsFetch) {
                        this.applyFetchFromForRow(row, sourceCol, linkVal, i);
                    }
                }
            }
        }
    }

    public openSelectMenu(rowIndex: number, colIndex: number): void {
        const col = this.columns[colIndex];
        const row = this.filteredData[rowIndex];
        if (!col || !row || !this.isCellEditable(rowIndex, colIndex)) return;

        this.closeSelectMenu();

        this.isEditing = true;
        const rawOpts = parseSelectOptions(col.options);
        const currentStr = row[col.fieldname] == null ? "" : String(row[col.fieldname]);
        const opts = rawOpts.filter((o) => o.value !== "");

        const isDark = this.isDarkMode();
        const menu = document.createElement("div");
        menu.className = "my-child-table-select-menu cct-select-menu";
        if (isDark) {
            menu.classList.add("cct-dark");
            menu.setAttribute("data-theme", "dark");
        }
        menu.setAttribute("role", "listbox");
        menu.tabIndex = -1;

        let searchInput: HTMLInputElement | null = null;
        if (opts.length > 8) {
            const searchWrap = document.createElement("div");
            searchWrap.className = "my-child-table-select-search-wrap";
            searchInput = document.createElement("input");
            searchInput.type = "text";
            searchInput.className = "my-child-table-select-search";
            searchInput.placeholder = typeof (window as any).__ === "function" ? (window as any).__("Search...") : "Search...";
            searchWrap.appendChild(searchInput);
            menu.appendChild(searchWrap);
        }

        const listEl = document.createElement("div");
        listEl.className = "my-child-table-select-menu-list";
        menu.appendChild(listEl);

        if (currentStr !== "" || rawOpts.some((o) => o.value === "")) {
            const footerEl = document.createElement("div");
            footerEl.className = "my-child-table-select-menu-footer";
            const clearBtn = document.createElement("div");
            clearBtn.className = "my-child-table-select-option my-child-table-select-option-clear";
            clearBtn.textContent = typeof (window as any).__ === "function" ? (window as any).__("Clear") : "Clear";
            clearBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                selectAndCommit("");
            });
            footerEl.appendChild(clearBtn);
            menu.appendChild(footerEl);
        }

        let finished = false;
        let visibleEntries: { opt: SelectOptionItem; el: HTMLElement }[] = [];
        let focusedIdx = -1;

        const focusOptionAt = (idx: number) => {
            if (visibleEntries.length === 0) {
                focusedIdx = -1;
                return;
            }
            const bounded = ((idx % visibleEntries.length) + visibleEntries.length) % visibleEntries.length;
            visibleEntries.forEach((entry, i) => {
                entry.el.classList.toggle("is-focused", i === bounded);
            });
            focusedIdx = bounded;
            visibleEntries[bounded].el.scrollIntoView({ block: "nearest" });
        };

        const selectAndCommit = (val: string) => {
            if (finished) return;
            if (!this.isCellEditable(rowIndex, colIndex)) {
                this.closeSelectMenu();
                return;
            }
            finished = true;
            row[col.fieldname] = val;
            this.onRowChange(row, rowIndex, col.fieldname);
            this.applyFetchFromForRow(row, col, val, rowIndex);
            this.updateStats();
            this.requestRender();
            this.closeSelectMenu();
        };

        const renderOptions = (filterText: string = "") => {
            listEl.innerHTML = "";
            visibleEntries = [];
            const needle = filterText.trim().toLowerCase();
            const filtered = needle
                ? opts.filter((o) => o.label.toLowerCase().includes(needle) || o.value.toLowerCase().includes(needle))
                : opts;

            if (filtered.length === 0) {
                const emptyMsg = document.createElement("div");
                emptyMsg.className = "my-child-table-select-empty-msg";
                emptyMsg.textContent = typeof (window as any).__ === "function" ? (window as any).__("No matching options") : "No matching options";
                listEl.appendChild(emptyMsg);
                focusedIdx = -1;
                return;
            }

            let initialFocus = 0;
            filtered.forEach((opt, i) => {
                const rowEl = document.createElement("div");
                rowEl.className = "my-child-table-select-option";
                rowEl.setAttribute("role", "option");
                const isSelected = opt.value === currentStr;
                if (isSelected) {
                    rowEl.classList.add("is-selected");
                    initialFocus = i;
                }

                const pill = document.createElement("span");
                pill.className = "my-child-table-select-menu-pill";
                const colors = getSelectPillColors(col as any, opt.value, rawOpts, isDark);
                pill.style.backgroundColor = colors.bg;
                pill.style.color = colors.color;
                pill.textContent = opt.label;
                rowEl.appendChild(pill);

                if (isSelected) {
                    const check = document.createElement("span");
                    check.className = "my-child-table-select-option-check";
                    check.textContent = "✓";
                    rowEl.appendChild(check);
                }

                rowEl.addEventListener("mouseenter", () => focusOptionAt(i));
                rowEl.addEventListener("click", (e) => {
                    e.stopPropagation();
                    selectAndCommit(opt.value);
                });

                listEl.appendChild(rowEl);
                visibleEntries.push({ opt, el: rowEl });
            });

            focusOptionAt(initialFocus);
        };

        renderOptions("");

        // Position menu right under the active cell
        const vpRect = this.viewportEl.getBoundingClientRect();
        const cellRect = this.getCellRect(rowIndex, colIndex);
        const cellLeft = vpRect.left + cellRect.x;
        const cellTop = vpRect.top + cellRect.y;
        const cellWidth = cellRect.w;
        const cellHeight = cellRect.h;

        menu.style.position = "fixed";
        menu.style.zIndex = "10050";
        menu.style.left = cellLeft + "px";
        menu.style.minWidth = Math.max(cellWidth, 140) + "px";

        document.body.appendChild(menu);

        const menuRect = menu.getBoundingClientRect();
        const spaceBelow = window.innerHeight - (cellTop + cellHeight);
        if (spaceBelow < menuRect.height + 10 && cellTop > menuRect.height) {
            menu.style.top = (cellTop - menuRect.height - 2) + "px";
        } else {
            menu.style.top = (cellTop + cellHeight + 2) + "px";
        }

        if (cellLeft + menuRect.width > window.innerWidth - 10) {
            menu.style.left = Math.max(10, window.innerWidth - menuRect.width - 10) + "px";
        }

        if (searchInput) {
            searchInput.focus();
            searchInput.addEventListener("input", () => {
                renderOptions(searchInput?.value || "");
            });
        } else {
            menu.focus();
        }

        const onOutsidePointerDown = (e: MouseEvent) => {
            if (!menu.contains(e.target as Node)) {
                this.closeSelectMenu();
            }
        };

        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                e.preventDefault();
                this.closeSelectMenu();
            } else if (e.key === "ArrowDown") {
                e.preventDefault();
                focusOptionAt(focusedIdx + 1);
            } else if (e.key === "ArrowUp") {
                e.preventDefault();
                focusOptionAt(focusedIdx - 1);
            } else if (e.key === "Enter") {
                e.preventDefault();
                if (focusedIdx >= 0 && focusedIdx < visibleEntries.length) {
                    selectAndCommit(visibleEntries[focusedIdx].opt.value);
                }
            }
        };

        document.addEventListener("mousedown", onOutsidePointerDown, true);
        window.addEventListener("keydown", onKeyDown, true);

        this.activeSelectMenu = menu;
        this.selectMenuCleanup = () => {
            finished = true;
            this.lastSelectMenuClosedTime = Date.now();
            document.removeEventListener("mousedown", onOutsidePointerDown, true);
            window.removeEventListener("keydown", onKeyDown, true);
            menu.remove();
            this.activeSelectMenu = null;
            this.selectMenuCleanup = null;
            this.isEditing = false;
        };
    }

    public closeSelectMenu(): void {
        this.lastSelectMenuClosedTime = Date.now();
        if (this.selectMenuCleanup) {
            this.selectMenuCleanup();
        }
    }

    // --------------------------------------------------------------------------
    // Toolbar Dropdown Menu & Dynamic Custom Options
    // --------------------------------------------------------------------------

    private initToolbarDropdownItems(): void {
        this.toolbarDropdownItems = [
            {
                id: "column-settings",
                label: "Column Settings",
                icon: "fa fa-sliders",
                on_click: () => this.showColumnSettingsDialog(),
            },
            {
                id: "jump-to-column",
                label: "Jump to column",
                icon: "fa fa-level-down",
                shortcut: "Ctrl+J",
                on_click: () => this.jumpToColumn(),
            },
            {
                divider: true,
            },
            {
                id: "export-csv",
                label: "Export CSV",
                icon: "fa fa-download",
                on_click: () => this.exportCSV(),
            },
            {
                id: "copy-json",
                label: "Copy as JSON",
                icon: "fa fa-file-code-o",
                on_click: () => this.copyRowsAsJson(false),
            },
        ];
        if (Array.isArray(this.options.toolbar_dropdown_items)) {
            this.toolbarDropdownItems.push(...this.options.toolbar_dropdown_items);
        }
    }

    public addToolbarDropdownItem(item: CanvasToolbarDropdownItem): void {
        this.toolbarDropdownItems.push(item);
    }

    public setToolbarDropdownItems(items: CanvasToolbarDropdownItem[]): void {
        this.toolbarDropdownItems = [...items];
    }

    public getToolbarDropdownItems(): CanvasToolbarDropdownItem[] {
        return this.toolbarDropdownItems;
    }

    public toggleToolbarDropdown(anchorEl?: HTMLElement): void {
        this.clearSelection();
        if (this.activeToolbarDropdown) {
            this.closeToolbarDropdown();
            return;
        }
        if (!anchorEl) {
            anchorEl = (this.toolbarEl?.querySelector('[data-action="more-options"]') as HTMLElement | null) || undefined;
        }
        if (!anchorEl) return;
        this.openToolbarDropdown(anchorEl);
    }

    public openToolbarDropdown(anchorEl: HTMLElement): void {
        this.clearSelection();
        this.closeToolbarDropdown();
        if (!this.toolbarDropdownItems || !this.toolbarDropdownItems.length) return;

        const isDark = this.isDarkMode();
        const menu = document.createElement("div");
        menu.className = "cct-toolbar-dropdown";
        if (isDark) {
            menu.classList.add("cct-dark");
            menu.setAttribute("data-theme", "dark");
        }
        menu.setAttribute("role", "menu");

        for (const item of this.toolbarDropdownItems) {
            if (item.divider) {
                const sep = document.createElement("div");
                sep.className = "cct-toolbar-dropdown-sep";
                menu.appendChild(sep);
                continue;
            }

            const itemEl = document.createElement("div");
            itemEl.className = "cct-toolbar-dropdown-item" + (item.disabled ? " is-disabled" : "");
            itemEl.setAttribute("role", "menuitem");
            if (item.id) itemEl.dataset.id = item.id;

            if (item.icon) {
                const iconEl = document.createElement("i");
                iconEl.className = item.icon.includes(" ") ? item.icon : `fa ${item.icon}`;
                itemEl.appendChild(iconEl);
            }

            const labelEl = document.createElement("span");
            labelEl.className = "cct-dropdown-label";
            labelEl.textContent = typeof (window as any).__ === "function" ? (window as any).__(item.label) : item.label;
            itemEl.appendChild(labelEl);

            if (item.shortcut) {
                const scEl = document.createElement("span");
                scEl.className = "cct-dropdown-shortcut";
                scEl.textContent = item.shortcut;
                itemEl.appendChild(scEl);
            }

            itemEl.addEventListener("click", (e) => {
                e.stopPropagation();
                if (item.disabled) return;
                this.closeToolbarDropdown();
                if (typeof item.on_click === "function") {
                    item.on_click(this, item, e);
                }
            });

            menu.appendChild(itemEl);
        }

        document.body.appendChild(menu);
        this.activeToolbarDropdown = menu;

        // Position menu directly below anchorEl, aligned to right edge
        const rect = anchorEl.getBoundingClientRect();
        const menuRect = menu.getBoundingClientRect();
        const top = rect.bottom + 4;
        let left = rect.right - menuRect.width;
        if (left < 8) left = 8;
        if (left + menuRect.width > window.innerWidth - 8) {
            left = window.innerWidth - menuRect.width - 8;
        }

        menu.style.top = top + "px";
        menu.style.left = left + "px";

        // Dismiss listeners
        const onDocClick = (e: MouseEvent) => {
            const target = e.target as Node | null;
            if (target && !menu.contains(target) && !anchorEl.contains(target)) {
                this.closeToolbarDropdown();
            }
        };

        const onDocKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                this.closeToolbarDropdown();
            }
        };

        setTimeout(() => {
            window.addEventListener("click", onDocClick, { capture: true });
            window.addEventListener("keydown", onDocKeyDown);
        }, 0);

        this.toolbarDropdownCleanup = () => {
            window.removeEventListener("click", onDocClick, { capture: true });
            window.removeEventListener("keydown", onDocKeyDown);
            if (menu.parentNode) {
                menu.remove();
            }
        };
    }

    public closeToolbarDropdown(): void {
        if (this.toolbarDropdownCleanup) {
            this.toolbarDropdownCleanup();
            this.toolbarDropdownCleanup = null;
        }
        this.activeToolbarDropdown = null;
    }

    public toggleSearchDropdown(anchorEl?: HTMLElement): void {
        this.clearSelection();
        if (this.activeSearchDropdown) {
            this.closeSearchDropdown();
            return;
        }
        this.openSearchDropdown(anchorEl);
    }

    public openColumnFilterOptionsMenu(colIndex: number, anchorEl: HTMLElement): void {
        this.closeColumnFilterDropdown();
        this.closeSearchDropdown();
        this.closeToolbarDropdown();
        this.closeHeaderDropdown();

        const state = this.getColumnFilterState(colIndex);
        const isDark = this.isDarkMode();
        const __ = (text: string) => (typeof (window as any).__ === "function" ? (window as any).__(text) : text);

        const menu = document.createElement("div");
        menu.className = "cct-toolbar-dropdown cct-search-dropdown";
        menu.dataset.colIndex = String(colIndex);
        if (isDark) {
            menu.classList.add("cct-dark");
            menu.setAttribute("data-theme", "dark");
        }
        menu.setAttribute("role", "dialog");
        menu.setAttribute("aria-label", __("Search options"));

        type OptionKey = "hideUnmatchedRows" | "matchCase" | "matchWholeWord" | "matchEntireCell";
        const options: { key: OptionKey; label: string }[] = [
            { key: "hideUnmatchedRows", label: "Hide unmatched rows" },
            { key: "matchCase", label: "Match case" },
            { key: "matchWholeWord", label: "Match entire word" },
            { key: "matchEntireCell", label: "Match entire cell" },
        ];

        options.forEach((option, index) => {
            if (index === 1) {
                const sep = document.createElement("div");
                sep.className = "cct-toolbar-dropdown-sep";
                menu.appendChild(sep);
            }
            const item = document.createElement("label");
            item.className = "cct-search-dropdown-item";
            const chk = document.createElement("input");
            chk.type = "checkbox";
            chk.checked = Boolean(state[option.key]);
            const lbl = document.createElement("span");
            lbl.className = "cct-dropdown-label";
            lbl.textContent = __(option.label);
            item.appendChild(chk);
            item.appendChild(lbl);
            chk.addEventListener("change", () => {
                state[option.key] = chk.checked;
                const btn = this.filterOptionBtns.get(colIndex);
                if (btn) btn.classList.toggle("is-active", this.hasActiveColumnFilterOptions(state));
                this.applySearch(this.searchInput ? this.searchInput.value : "");
            });
            menu.appendChild(item);
        });

        document.body.appendChild(menu);
        this.activeColumnFilterDropdown = menu;

        const rect = anchorEl.getBoundingClientRect();
        const menuRect = menu.getBoundingClientRect();
        const top = rect.bottom + 4;
        let left = rect.right - menuRect.width;
        if (left < 8) left = 8;
        if (left + menuRect.width > window.innerWidth - 8) {
            left = window.innerWidth - menuRect.width - 8;
        }
        menu.style.top = top + "px";
        menu.style.left = left + "px";

        const onDocClick = (e: MouseEvent) => {
            const target = e.target as Node | null;
            if (target && !menu.contains(target) && !anchorEl.contains(target)) {
                this.closeColumnFilterDropdown();
            }
        };
        const onDocKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") this.closeColumnFilterDropdown();
        };
        const onScroll = () => this.closeColumnFilterDropdown();

        setTimeout(() => {
            window.addEventListener("click", onDocClick, { capture: true });
            window.addEventListener("keydown", onDocKeyDown);
            window.addEventListener("scroll", onScroll, { capture: true, passive: true });
        }, 0);

        this.columnFilterDropdownCleanup = () => {
            window.removeEventListener("click", onDocClick, { capture: true });
            window.removeEventListener("keydown", onDocKeyDown);
            window.removeEventListener("scroll", onScroll, { capture: true });
            if (menu.parentNode) menu.remove();
        };
    }

    public closeColumnFilterDropdown(): void {
        if (this.columnFilterDropdownCleanup) {
            this.columnFilterDropdownCleanup();
            this.columnFilterDropdownCleanup = null;
        }
        this.activeColumnFilterDropdown = null;
    }

    public openSearchDropdown(anchorEl?: HTMLElement): void {
        this.clearSelection();
        this.closeColumnFilterDropdown();
        this.closeSearchDropdown();
        this.closeToolbarDropdown();
        this.closeHeaderDropdown();

        const btn = anchorEl || this.searchOptionsBtn || (this.toolbarEl?.querySelector(".cct-search-options-btn") as HTMLElement | null);
        const searchBox = this.toolbarEl?.querySelector(".cct-search-box") as HTMLElement | null;
        const targetAnchor = btn || searchBox;
        if (!targetAnchor) return;

        const isDark = this.isDarkMode();
        const menu = document.createElement("div");
        menu.className = "cct-toolbar-dropdown cct-search-dropdown";
        if (isDark) {
            menu.classList.add("cct-dark");
            menu.setAttribute("data-theme", "dark");
        }
        menu.setAttribute("role", "dialog");
        menu.setAttribute("aria-label", "Search options");

        const __ = (text: string) => (typeof (window as any).__ === "function" ? (window as any).__(text) : text);

        // Item 1: Hide unmatched rows
        const itemHide = document.createElement("label");
        itemHide.className = "cct-search-dropdown-item";
        const chkHide = document.createElement("input");
        chkHide.type = "checkbox";
        chkHide.checked = this.hideUnmatchedRows;
        const lblHide = document.createElement("span");
        lblHide.className = "cct-dropdown-label";
        lblHide.textContent = __("Hide unmatched rows");
        itemHide.appendChild(chkHide);
        itemHide.appendChild(lblHide);

        chkHide.addEventListener("change", () => {
            this.hideUnmatchedRows = chkHide.checked;
            this.applySearch(this.searchInput ? this.searchInput.value : "");
        });

        // Separator
        const sep = document.createElement("div");
        sep.className = "cct-toolbar-dropdown-sep";

        // Item 2: Match case
        const itemCase = document.createElement("label");
        itemCase.className = "cct-search-dropdown-item";
        const chkCase = document.createElement("input");
        chkCase.type = "checkbox";
        chkCase.checked = this.matchCase;
        const lblCase = document.createElement("span");
        lblCase.className = "cct-dropdown-label";
        lblCase.textContent = __("Match case");
        itemCase.appendChild(chkCase);
        itemCase.appendChild(lblCase);

        chkCase.addEventListener("change", () => {
            this.matchCase = chkCase.checked;
            if (this.searchCaseBtn) {
                this.searchCaseBtn.classList.toggle("is-active", this.matchCase);
                this.searchCaseBtn.setAttribute("aria-pressed", String(this.matchCase));
            }
            this.applySearch(this.searchInput ? this.searchInput.value : "");
        });

        // Item 3: Match whole word
        const itemWord = document.createElement("label");
        itemWord.className = "cct-search-dropdown-item";
        const chkWord = document.createElement("input");
        chkWord.type = "checkbox";
        chkWord.checked = this.matchWholeWord;
        const lblWord = document.createElement("span");
        lblWord.className = "cct-dropdown-label";
        lblWord.textContent = __("Match entire word");
        itemWord.appendChild(chkWord);
        itemWord.appendChild(lblWord);

        chkWord.addEventListener("change", () => {
            this.matchWholeWord = chkWord.checked;
            if (this.searchWordBtn) {
                this.searchWordBtn.classList.toggle("is-active", this.matchWholeWord);
                this.searchWordBtn.setAttribute("aria-pressed", String(this.matchWholeWord));
            }
            this.applySearch(this.searchInput ? this.searchInput.value : "");
        });

        // Item 4: Match entire cell
        const itemCell = document.createElement("label");
        itemCell.className = "cct-search-dropdown-item";
        const chkCell = document.createElement("input");
        chkCell.type = "checkbox";
        chkCell.checked = this.matchEntireCell;
        const lblCell = document.createElement("span");
        lblCell.className = "cct-dropdown-label";
        lblCell.textContent = __("Match entire cell");
        itemCell.appendChild(chkCell);
        itemCell.appendChild(lblCell);

        chkCell.addEventListener("change", () => {
            this.matchEntireCell = chkCell.checked;
            this.applySearch(this.searchInput ? this.searchInput.value : "");
        });

        menu.appendChild(itemHide);
        menu.appendChild(sep);
        menu.appendChild(itemCase);
        menu.appendChild(itemWord);
        menu.appendChild(itemCell);

        document.body.appendChild(menu);
        this.activeSearchDropdown = menu;
        if (this.searchOptionsBtn) {
            this.searchOptionsBtn.classList.add("is-active");
        }

        // Position menu directly below search box or options btn, aligned to right edge
        const rect = targetAnchor.getBoundingClientRect();
        const menuRect = menu.getBoundingClientRect();
        const top = rect.bottom + 4;
        let left = rect.right - menuRect.width;
        if (left < 8) left = 8;
        if (left + menuRect.width > window.innerWidth - 8) {
            left = window.innerWidth - menuRect.width - 8;
        }

        menu.style.top = top + "px";
        menu.style.left = left + "px";

        // Dismiss listeners
        const onDocClick = (e: MouseEvent) => {
            const target = e.target as Node | null;
            if (target && !menu.contains(target) && !targetAnchor.contains(target)) {
                this.closeSearchDropdown();
            }
        };

        const onDocKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                this.closeSearchDropdown();
            }
        };

        const onScroll = () => {
            this.closeSearchDropdown();
        };

        setTimeout(() => {
            window.addEventListener("click", onDocClick, { capture: true });
            window.addEventListener("keydown", onDocKeyDown);
            window.addEventListener("scroll", onScroll, { capture: true, passive: true });
        }, 0);

        this.searchDropdownCleanup = () => {
            window.removeEventListener("click", onDocClick, { capture: true });
            window.removeEventListener("keydown", onDocKeyDown);
            window.removeEventListener("scroll", onScroll, { capture: true });
            if (menu.parentNode) {
                menu.remove();
            }
        };
    }

    public closeSearchDropdown(): void {
        if (this.searchOptionsBtn) {
            this.searchOptionsBtn.classList.remove("is-active");
        }
        if (this.searchDropdownCleanup) {
            this.searchDropdownCleanup();
            this.searchDropdownCleanup = null;
        }
        this.activeSearchDropdown = null;
    }

    public openHeaderDropdown(colIndex: number, btnLeft: number, btnBottom: number, btnRight: number): void {
        this.closeHeaderDropdown();
        this.closeSearchDropdown();
        this.closeToolbarDropdown();

        const col = this.columns[colIndex];
        if (!col) return;

        this.activeHeaderMenuCol = colIndex;
        this.requestRender();

        const isDark = this.isDarkMode();
        const menu = document.createElement("div");
        menu.className = "cct-header-menu";
        if (isDark) {
            menu.setAttribute("data-theme", "dark");
        }
        menu.setAttribute("role", "menu");

        const __ = (text: string) => (typeof (window as any).__ === "function" ? (window as any).__(text) : text);

        const makeItem = (label: string, onClick: () => void, disabled = false) => {
            const itemEl = document.createElement("div");
            itemEl.className = "cct-header-menu-item" + (disabled ? " is-disabled" : "");
            itemEl.setAttribute("role", "menuitem");
            if (disabled) itemEl.setAttribute("aria-disabled", "true");
            itemEl.textContent = __(label);
            itemEl.addEventListener("click", (e) => {
                e.stopPropagation();
                if (disabled) return;
                this.closeHeaderDropdown();
                onClick();
            });
            return itemEl;
        };

        const makeSeparator = () => {
            const sep = document.createElement("div");
            sep.className = "cct-header-menu-sep";
            return sep;
        };

        // 1. Copy column values
        menu.appendChild(makeItem("Copy column values", () => {
            const values: string[] = [];
            for (let i = 0; i < this.filteredData.length; i++) {
                const row = this.filteredData[i];
                const val = row ? row[col.fieldname] : "";
                const formatted = val !== null && val !== undefined && val !== "" ? this.formatValue(val, col, row) : "";
                values.push(String(formatted));
            }
            const text = values.join("\n");
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(text);
            }
            if (typeof (window as any).frappe?.show_alert === "function") {
                (window as any).frappe.show_alert({
                    message: __(`Copied ${values.length} values from column to clipboard`),
                    indicator: "green",
                });
            }
            this.flashMarchingAnts({ r1: 0, c1: colIndex, r2: Math.max(0, this.filteredData.length - 1), c2: colIndex }, 2000);
        }));

        // 2. Clear column values
        const hasWritePerm = !this.frm
            ? true
            : (typeof this.frm.has_perm === "function" ? this.frm.has_perm("write") : Boolean(this.frm.perm?.write));
        const docstatus = Number(this.frm?.doc?.docstatus || 0);
        const canClearColumn = Boolean(this.options.editable)
            && hasWritePerm
            && !col.read_only
            && docstatus !== 2
            && (docstatus !== 1 || Boolean((col as any).allow_on_submit));
        if (canClearColumn) {
            menu.appendChild(makeItem("Clear column values", () => {
                this.clearColumnValues(colIndex);
            }));
        }

        // Separator
        menu.appendChild(makeSeparator());

        // 3. Sort Ascending
        menu.appendChild(makeItem("Sort Ascending", () => {
            this.sortCol = colIndex;
            this.sortAsc = true;
            this.sortData();
            this.activeRow = 0;
            this.activeCol = colIndex;
            this.selection = { r1: 0, c1: colIndex, r2: Math.max(0, this.filteredData.length - 1), c2: colIndex };
            this.requestRender();
        }));

        // 4. Sort Descending
        menu.appendChild(makeItem("Sort Descending", () => {
            this.sortCol = colIndex;
            this.sortAsc = false;
            this.sortData();
            this.activeRow = 0;
            this.activeCol = colIndex;
            this.selection = { r1: 0, c1: colIndex, r2: Math.max(0, this.filteredData.length - 1), c2: colIndex };
            this.requestRender();
        }));

        // 5. Reset sorting
        menu.appendChild(makeItem("Reset sorting", () => {
            this.sortCol = null;
            this.sortAsc = true;
            const original = (this as any)._originalDataOrder;
            if (Array.isArray(original) && original.length) {
                // Keep only rows that still exist, preserve original order, append any new rows
                const current = new Set(this.data);
                const restored = original.filter((r: any) => current.has(r));
                for (const r of this.data) if (!restored.includes(r)) restored.push(r);
                this.data = restored;
                this.data.forEach((r: any, i: number) => { r.idx = i + 1; });
                this.syncDataToFrappeModel();
            }
            (this as any)._originalDataOrder = null;
            this.recomputeHierarchy();
            this.requestRender();
        }, this.sortCol === null));

        // Separator
        menu.appendChild(makeSeparator());

        // 6. Freeze column / Unfreeze column
        const freezeLabel = col.freeze ? "Unfreeze column" : "Freeze column";
        menu.appendChild(makeItem(freezeLabel, () => {
            if (col.freeze) {
                for (let i = colIndex; i < this.columns.length; i++) {
                    this.columns[i].freeze = false;
                }
            } else {
                for (let i = 0; i <= colIndex; i++) {
                    this.columns[i].freeze = true;
                }
            }
            this.requestRender();
        }));

        // Separator
        menu.appendChild(makeSeparator());

        // 7. Hide from list view
        const visibleCols = this.columns.filter((_, idx) => !this.isColHidden(idx));
        const canHide = visibleCols.length > 1;
        menu.appendChild(makeItem("Hide from list view", () => {
            if (!canHide) {
                if (typeof (window as any).frappe?.msgprint === "function") {
                    (window as any).frappe.msgprint(__("At least one column must remain visible."));
                }
                return;
            }
            col.in_list_view = 0;
            col.hidden = true;
            if (this.activeCol === colIndex) {
                const firstVis = this.getFirstVisibleColIndex();
                if (firstVis !== -1) {
                    this.activeCol = firstVis;
                    this.selection = { r1: this.activeRow, c1: firstVis, r2: this.activeRow, c2: firstVis };
                }
            }
            this.invalidateSearchCache();
            this.syncSpacer();
            this.requestRender();
        }, !canHide));

        document.body.appendChild(menu);
        this.activeHeaderDropdown = menu;

        // Position menu directly under the chevron button (matching MyChildTable)
        const menuRect = menu.getBoundingClientRect();
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const vpRect = this.viewportEl.getBoundingClientRect();

        let left = btnLeft;
        let top = btnBottom + 2;

        // If aligning to button's left edge causes the menu to overflow the right edge of viewport/window,
        // align the menu's right edge to the button's right edge instead.
        const maxRight = Math.min(vw - 8, vpRect.right);
        if (left + menuRect.width > maxRight) {
            left = btnRight - menuRect.width;
        }

        // Clamp to ensure it doesn't overflow off the left edge of the screen or viewport
        if (left < Math.max(8, vpRect.left)) {
            left = Math.max(8, vpRect.left);
        }

        // If it would overflow the bottom of the screen, open upwards
        if (top + menuRect.height > vh - 8) {
            top = Math.max(8, btnBottom - this.headerHeight - menuRect.height - 2);
        }

        menu.style.left = Math.round(left) + "px";
        menu.style.top = Math.round(top) + "px";

        const onDocClick = (e: MouseEvent) => {
            const target = e.target as Node | null;
            if (target && !menu.contains(target)) {
                this.closeHeaderDropdown();
            }
        };

        const onDocKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                this.closeHeaderDropdown();
            }
        };

        const onScroll = () => {
            this.closeHeaderDropdown();
        };

        setTimeout(() => {
            window.addEventListener("mousedown", onDocClick, { capture: true });
            window.addEventListener("keydown", onDocKeyDown);
            window.addEventListener("scroll", onScroll, { capture: true, passive: true });
        }, 0);

        this.headerDropdownCleanup = () => {
            window.removeEventListener("mousedown", onDocClick, { capture: true });
            window.removeEventListener("keydown", onDocKeyDown);
            window.removeEventListener("scroll", onScroll, { capture: true });
            if (menu.parentNode) {
                menu.remove();
            }
            this.activeHeaderMenuCol = -1;
            this.requestRender();
        };
    }

    public closeHeaderDropdown(): void {
        if (this.headerDropdownCleanup) {
            this.headerDropdownCleanup();
            this.headerDropdownCleanup = null;
        }
        this.activeHeaderDropdown = null;
        this.activeHeaderMenuCol = -1;
    }

    public clearColumnValues(colIndex: number): void {
        const col = this.columns[colIndex];
        if (!col || col.read_only || !this.options.editable) {
            if (typeof (window as any).frappe?.msgprint === "function") {
                (window as any).frappe.msgprint(typeof (window as any).__ === "function" ? (window as any).__("Column is read-only") : "Column is read-only");
            }
            return;
        }
        if (this.frm && (typeof this.frm.has_perm === "function" ? !this.frm.has_perm("write") : !this.frm.perm?.write)) return;
        const docstatus = Number(this.frm?.doc?.docstatus || 0);
        if (docstatus === 2) return;
        if (docstatus === 1 && !Boolean((col as any).allow_on_submit)) return;
        if (col.fieldname === "parent_row_name" || col.fieldname === "indent" || col.fieldname === "is_group") {
            return;
        }
        let clearedCount = 0;
        for (let r = 0; r < this.data.length; r++) {
            const row = this.data[r];
            if (!row) continue;
            if (!this.isCellEditable(r, colIndex)) continue;
            const emptyVal = col.fieldtype === "Check" ? 0 : null;
            if (row[col.fieldname] !== emptyVal) {
                row[col.fieldname] = emptyVal;
                clearedCount++;
                this.onRowChange(row, r);
            }
        }
        if (clearedCount > 0) {
            if (this.frm) {
                this.frm.dirty?.();
            }
            this.syncDataToFrappeModel();
            this.updateStats();
            this.requestRender();
            if (typeof (window as any).frappe?.show_alert === "function") {
                (window as any).frappe.show_alert({
                    message: typeof (window as any).__ === "function" ? (window as any).__(`Cleared ${clearedCount} values from column`) : `Cleared ${clearedCount} values from column`,
                    indicator: "blue",
                });
            }
        }
    }

    public onRowChange(row: any, rowIndex: number, changedFieldname?: string): void {
        this.invalidateSearchCache();
        if (this.frm) {
            if (row && row.doctype && row.name && (window as any).locals?.[row.doctype]) {
                (window as any).locals[row.doctype][row.name] = row;
            }
            if (typeof this.frm.dirty === "function") this.frm.dirty();
            if (this.fieldname && typeof this.frm.refresh_field === "function") {
                this.frm.refresh_field(this.fieldname);
            }
            const fn = changedFieldname || this.columns[this.activeCol]?.fieldname;
            if (fn && this.frm.script_manager?.trigger && row?.doctype && row?.name) {
                this.frm.script_manager.trigger(fn, row.doctype, row.name);
            }
        }
        this.emit("change", { row, rowIndex, fieldname: changedFieldname || this.columns[this.activeCol]?.fieldname });
    }

    // --------------------------------------------------------------------------
    // Keyboard Handling
    // --------------------------------------------------------------------------

    private onKeyDown(e: KeyboardEvent): void {
        const target = (e.target || document.activeElement) as HTMLElement | null;
        if (target) {
            const isInput = target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable;
            const isSearchBox = Boolean(target.closest(".cct-search-box"));
            // If focused in search box or any input outside canvas cell editor, ignore grid keyboard navigation!
            if ((isInput && target !== this.cellEditor) || isSearchBox) {
                return;
            }
        }

        if (this.isEditing) {
            if (e.key === "Enter") {
                e.preventDefault();
                this.commitEdit();
                if (this.activeRow < this.filteredData.length - 1) {
                    this.activeRow++;
                    this.selection = { r1: this.activeRow, c1: this.activeCol, r2: this.activeRow, c2: this.activeCol };
                    this.ensureVisible(this.activeRow, this.activeCol);
                    this.requestRender();
                }
            } else if (e.key === "Escape") {
                e.preventDefault();
                this.cancelEdit();
                this.requestRender();
            } else if (e.key === "Tab") {
                e.preventDefault();
                this.commitEdit();
                if (this.activeCol < this.columns.length - 1) {
                    this.activeCol++;
                    this.selection = { r1: this.activeRow, c1: this.activeCol, r2: this.activeRow, c2: this.activeCol };
                    this.ensureVisible(this.activeRow, this.activeCol);
                    this.requestRender();
                }
            }
            return;
        }

        if (e.key === "Escape") {
            if (this.copyRange) {
                e.preventDefault();
                this.clearCopyMarchingAnts();
                return;
            }
            if (this.hasSelection()) {
                e.preventDefault();
                this.clearSelection();
                return;
            }
        }

        if (!this.hasSelection()) {
            return;
        }

        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
            e.preventDefault();
            this.activeRow = 0;
            this.activeCol = 0;
            this.selectMode = "cell";
            this.selection = { r1: 0, c1: 0, r2: Math.max(0, this.filteredData.length - 1), c2: Math.max(0, this.columns.length - 1) };
            this.updateStats();
            this.requestRender();
            return;
        }

        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c") {
            e.preventDefault();
            this.copySelection();
            return;
        }

        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v") {
            e.preventDefault();
            this.pasteFromClipboard();
            return;
        }

        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "j") {
            e.preventDefault();
            this.jumpToColumn();
            return;
        }

        if (e.altKey && e.key === "ArrowDown" && this.columns[this.activeCol]?.fieldtype === "Select") {
            const col = this.columns[this.activeCol];
            if (this.options.editable && col && !col.read_only) {
                e.preventDefault();
                this.openSelectMenu(this.activeRow, this.activeCol);
                return;
            }
        }

        let handled = false;
        if (e.key === "ArrowDown") {
            if (e.shiftKey) {
                if (this.selection.r2 < this.filteredData.length - 1) this.selection.r2++;
            } else {
                if (this.activeRow < this.filteredData.length - 1) this.activeRow++;
                this.selection = { r1: this.activeRow, c1: this.activeCol, r2: this.activeRow, c2: this.activeCol };
            }
            handled = true;
        } else if (e.key === "ArrowUp") {
            if (e.shiftKey) {
                if (this.selection.r2 > 0) this.selection.r2--;
            } else {
                if (this.activeRow > 0) this.activeRow--;
                this.selection = { r1: this.activeRow, c1: this.activeCol, r2: this.activeRow, c2: this.activeCol };
            }
            handled = true;
        } else if (e.key === "ArrowRight") {
            if (e.shiftKey) {
                if (this.selection.c2 < this.columns.length - 1) this.selection.c2++;
            } else {
                if (this.activeCol < this.columns.length - 1) this.activeCol++;
                this.selection = { r1: this.activeRow, c1: this.activeCol, r2: this.activeRow, c2: this.activeCol };
            }
            handled = true;
        } else if (e.key === "ArrowLeft") {
            if (e.shiftKey) {
                if (this.selection.c2 > 0) this.selection.c2--;
            } else {
                if (this.activeCol > 0) this.activeCol--;
                this.selection = { r1: this.activeRow, c1: this.activeCol, r2: this.activeRow, c2: this.activeCol };
            }
            handled = true;
        } else if (e.key === "Enter") {
            const col = this.columns[this.activeCol];
            if (col?.fieldtype === "Button") {
                const row = this.filteredData[this.activeRow];
                if (row && this.isCellEditable(this.activeRow, this.activeCol)) {
                    this.triggerButtonClick(row, col);
                }
                e.preventDefault();
                return;
            }
            this.startEdit();
            e.preventDefault();
            return;
        } else if (e.key === " " && this.columns[this.activeCol]?.fieldtype === "Check") {
            const col = this.columns[this.activeCol];
            const row = this.filteredData[this.activeRow];
            if (row && col && this.isCellEditable(this.activeRow, this.activeCol)) {
                row[col.fieldname] = row[col.fieldname] ? 0 : 1;
                this.onRowChange(row, this.activeRow);
                this.requestRender();
                e.preventDefault();
                return;
            }
        } else if (e.key === " " && this.columns[this.activeCol]?.fieldtype === "Button") {
            const col = this.columns[this.activeCol];
            const row = this.filteredData[this.activeRow];
            if (row && col && this.isCellEditable(this.activeRow, this.activeCol)) {
                this.triggerButtonClick(row, col);
                e.preventDefault();
                return;
            }
        } else if (e.key === " " && this.columns[this.activeCol]?.fieldtype === "Select") {
            const col = this.columns[this.activeCol];
            if (col && this.isCellEditable(this.activeRow, this.activeCol)) {
                e.preventDefault();
                this.openSelectMenu(this.activeRow, this.activeCol);
                return;
            }
        } else if (e.key === " " && this.columns[this.activeCol]?.fieldtype === "Rating") {
            const col = this.columns[this.activeCol];
            const row = this.filteredData[this.activeRow];
            if (row && col && this.isCellEditable(this.activeRow, this.activeCol)) {
                const maxStars = parseInt(col.options as any) || 5;
                const currentStars = this.getRatingStars(row[col.fieldname], maxStars);
                const nextStars = currentStars >= maxStars ? 0 : Math.floor(currentStars + 1);
                row[col.fieldname] = maxStars > 0 ? (nextStars / maxStars) : nextStars;
                this.onRowChange(row, this.activeRow, col.fieldname);
                this.requestRender();
                e.preventDefault();
                return;
            }
        } else if (e.key >= "0" && e.key <= "9" && this.columns[this.activeCol]?.fieldtype === "Rating" && !e.ctrlKey && !e.metaKey && !e.altKey) {
            const col = this.columns[this.activeCol];
            const row = this.filteredData[this.activeRow];
            if (row && col && this.isCellEditable(this.activeRow, this.activeCol)) {
                const maxStars = parseInt(col.options as any) || 5;
                const num = parseInt(e.key, 10);
                const starVal = Math.min(num, maxStars);
                row[col.fieldname] = maxStars > 0 ? (starVal / maxStars) : starVal;
                this.onRowChange(row, this.activeRow, col.fieldname);
                this.requestRender();
                e.preventDefault();
                return;
            }
        } else if (e.key === "Delete" || e.key === "Backspace") {
            this.clearSelectionValues();
            return;
        } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
            const col = this.columns[this.activeCol];
            if (col?.fieldtype === "Button" || col?.fieldtype === "Signature" || col?.fieldtype === "Rating") {
                return;
            }
            this.startEdit(e.key);
            return;
        }

        if (handled) {
            e.preventDefault();
            const targetRow = e.shiftKey ? this.selection.r2 : this.activeRow;
            const targetCol = e.shiftKey ? this.selection.c2 : this.activeCol;
            this.ensureVisible(targetRow, targetCol);
            this.updateStats();
            this.requestRender();
        }
    }

    public ensureVisible(r: number, c: number): void {
        const rect = this.getCellRect(r, c);
        const bodyTop = this.getGridBodyTop();
        if (rect.y < bodyTop) {
            this.scrollOverlay.scrollTop += (rect.y - bodyTop);
        } else if (rect.y + rect.h > this.viewHeight) {
            this.scrollOverlay.scrollTop += (rect.y + rect.h - this.viewHeight);
        }

        if (rect.x < this.rowNumWidth) {
            this.scrollOverlay.scrollLeft += (rect.x - this.rowNumWidth);
        } else if (rect.x + rect.w > this.viewWidth) {
            this.scrollOverlay.scrollLeft += (rect.x + rect.w - this.viewWidth);
        }
    }

    // --------------------------------------------------------------------------
    // Navigation & Jump to Column
    // --------------------------------------------------------------------------

    public jumpToColumn(target?: string | number): void {
        if (target !== undefined && target !== null && target !== "") {
            this.scrollToColumn(target);
            return;
        }
        this.showJumpToColumnDialog();
    }

    public showJumpToColumnDialog(): void {
        if (!this.columns || this.columns.length === 0) return;

        if (typeof (window as any).frappe !== "undefined" && (window as any).frappe.ui?.Dialog) {
            const frappe = (window as any).frappe;
            const __ = typeof (window as any).__ === "function" ? (window as any).__ : (s: string) => s;

            const fields = this.columns.map((c) => {
                const rawLabel = c.label || c.fieldname;
                const transLabel = __(rawLabel);
                return {
                    label: `${transLabel} (${c.fieldname})`,
                    value: c.fieldname,
                };
            });

            const currentFieldname = (this.activeCol >= 0 && this.columns[this.activeCol])
                ? this.columns[this.activeCol].fieldname
                : (this.columns[0]?.fieldname || "");

            const dialog = new frappe.ui.Dialog({
                title: __("Jump to column"),
                fields: [
                    {
                        fieldtype: "Autocomplete",
                        fieldname: "column",
                        label: __("Select Column"),
                        options: fields,
                        default: currentFieldname,
                        reqd: 1,
                    },
                ],
                primary_action_label: __("Go"),
                primary_action: (values: { column?: string }) => {
                    const selected = values?.column || (dialog.get_value ? dialog.get_value("column") : "");
                    dialog.hide();
                    if (selected) {
                        this.scrollToColumn(selected);
                    }
                },
                animate: false,
            });

            dialog.show();

            setTimeout(() => {
                try {
                    const field = dialog.get_field ? dialog.get_field("column") : dialog.fields_dict?.column;
                    if (field && field.$input) {
                        field.$input.focus();
                        if (typeof field.$input.select === "function") {
                            field.$input.select();
                        }
                    }
                } catch (err) {
                    // ignore
                }
            }, 100);
        } else {
            const list = this.columns.map((c, i) => `${i + 1}. ${c.label || c.fieldname} (${c.fieldname})`).join("\n");
            const answer = window.prompt(`Jump to column:\n\n${list}\n\nEnter column name or number:`);
            if (answer) {
                const num = parseInt(answer.trim(), 10);
                if (!isNaN(num) && num >= 1 && num <= this.columns.length) {
                    this.scrollToColumn(num - 1);
                } else {
                    this.scrollToColumn(answer.trim());
                }
            }
        }
    }

    public scrollToColumn(target: string | number): void {
        let colIdx = -1;
        if (typeof target === "number") {
            colIdx = target;
        } else if (typeof target === "string") {
            const raw = target.trim();
            const query = raw.toLowerCase();

            // 1. Exact fieldname match
            colIdx = this.columns.findIndex((c) => (c.fieldname || "").toLowerCase() === query);

            // 2. Exact label match
            if (colIdx === -1) {
                colIdx = this.columns.findIndex((c) => (c.label || "").toLowerCase() === query);
            }

            // 3. Match format "Label (fieldname)"
            if (colIdx === -1) {
                const parenMatch = raw.match(/\(([^)]+)\)$/);
                if (parenMatch && parenMatch[1]) {
                    const extracted = parenMatch[1].trim().toLowerCase();
                    colIdx = this.columns.findIndex((c) => (c.fieldname || "").toLowerCase() === extracted);
                }
            }

            // 4. Substring / partial match on fieldname or label
            if (colIdx === -1) {
                colIdx = this.columns.findIndex((c) =>
                    (c.fieldname || "").toLowerCase().includes(query) ||
                    (c.label || "").toLowerCase().includes(query)
                );
            }
        }

        if (colIdx < 0 || colIdx >= this.columns.length) {
            return;
        }

        const k = this.getFrozenColCount();
        if (colIdx < k) {
            // Already visible in frozen column section
        } else {
            // Horizontal positioning & scroll
            const frozenW = this.getFrozenWidth();
            const colX = this.getColX(colIdx);
            const colW = this.getColWidth(colIdx);
            const curLeft = this.scrollOverlay.scrollLeft;
            const availW = Math.max(100, this.viewWidth - this.rowNumWidth - frozenW);

            const scrollableX = colX - this.getColX(k);
            if (scrollableX < curLeft) {
                this.scrollOverlay.scrollLeft = Math.max(0, scrollableX - 16);
            } else if (scrollableX + colW > curLeft + availW) {
                if (colW < availW) {
                    this.scrollOverlay.scrollLeft = Math.max(0, scrollableX + colW - availW + 16);
                } else {
                    this.scrollOverlay.scrollLeft = scrollableX;
                }
            }
        }

        if (this.jumpHighlightTimer) {
            clearTimeout(this.jumpHighlightTimer);
            this.jumpHighlightTimer = null;
        }

        // Set active column & select the FULL column across all rows for 1s
        this.selectMode = "col";
        this.activeCol = colIdx;
        this.activeRow = 0;

        const maxRow = Math.max(0, this.filteredData.length - 1);
        this.selection = {
            r1: 0,
            c1: colIdx,
            r2: maxRow,
            c2: colIdx,
        };

        this.updateStats();
        this.requestRender();

        // Highlight full column for 1s, then settle to single cell focus
        this.jumpHighlightTimer = setTimeout(() => {
            this.jumpHighlightTimer = null;
            if (this.selectMode === "col" && this.selection.c1 === colIdx && this.selection.c2 === colIdx) {
                this.selectMode = "cell";
                this.selection = {
                    r1: this.activeRow,
                    c1: colIdx,
                    r2: this.activeRow,
                    c2: colIdx,
                };
                this.updateStats();
                this.requestRender();
            }
        }, 1000);
    }

    public showColumnSettingsDialog(): void {
        const translate = (text: string): string => {
            return typeof (window as any).__ === "function" ? (window as any).__(text) : text;
        };

        const editableCols = this.columns.map((col, index) => ({
            col,
            index,
            width: this.getNominalColWidth(index),
            frozen: Boolean(col.freeze),
            inListView: col.in_list_view === undefined || Boolean(col.in_list_view),
        }));

        const totalCols = Math.max(1, editableCols.length);

        const dialog = new (window as any).frappe.ui.Dialog({
            title: translate("Column Settings"),
            fields: [
                {
                    fieldname: "column_settings_html",
                    fieldtype: "HTML",
                },
            ],
            size: "large",
            primary_action_label: translate("Apply"),
            primary_action: () => {
                const bodyEl = dialog.fields_dict.column_settings_html.$wrapper[0] as HTMLElement;
                const rows = bodyEl.querySelectorAll("tr[data-col-index]");

                let anyVisible = false;
                const updates: {
                    index: number;
                    width: number;
                    frozen: boolean;
                    inListView: boolean;
                }[] = [];

                rows.forEach((tr) => {
                    const colIndex = Number((tr as HTMLElement).dataset.colIndex);
                    const col = this.columns[colIndex];
                    if (!col) return;

                    const widthInput = tr.querySelector(".my-child-table-dialog-width-input") as HTMLInputElement | null;
                    const freezeCheck = tr.querySelector(".my-child-table-dialog-freeze-check") as HTMLInputElement | null;
                    const inListCheck = tr.querySelector(".my-child-table-dialog-in-list-check") as HTMLInputElement | null;

                    const nextWidth = Math.max(40, Math.min(1200, Math.round(Number(widthInput?.value) || 120)));
                    const nextFrozen = Boolean(freezeCheck?.checked);
                    const nextInListView = Boolean(inListCheck?.checked);

                    if (nextInListView) anyVisible = true;

                    updates.push({
                        index: colIndex,
                        width: nextWidth,
                        frozen: nextFrozen,
                        inListView: nextInListView,
                    });
                });

                if (editableCols.length > 0 && !anyVisible) {
                    if (typeof (window as any).frappe?.msgprint === "function") {
                        (window as any).frappe.msgprint(translate("At least one column must remain visible."));
                    }
                    return;
                }

                updates.forEach((u) => {
                    const col = this.columns[u.index];
                    if (col) {
                        col.width = u.width;
                        this.colWidths.set(u.index, u.width);
                        col.freeze = u.frozen;
                        col.in_list_view = u.inListView ? 1 : 0;
                        if (u.inListView) {
                            col.hidden = false;
                        }
                    }
                });

                this.invalidateSearchCache();
                this.syncSpacer();
                this.requestRender();
                dialog.hide();
            },
            secondary_action_label: translate("Cancel"),
            secondary_action: () => dialog.hide(),
        });

        const wrapper = dialog.fields_dict.column_settings_html.$wrapper[0] as HTMLElement;
        wrapper.innerHTML = "";

        const container = document.createElement("div");
        container.className = "my-child-table-dialog-settings";

        // Top actions
        const bulkBar = document.createElement("div");
        bulkBar.className = "my-child-table-dialog-top-actions";

        // Row 1: Bulk Width
        const bulkWidthGroup = document.createElement("div");
        bulkWidthGroup.className = "my-child-table-dialog-bulk-width";

        const bulkWidthInputs = document.createElement("div");
        bulkWidthInputs.className = "my-child-table-dialog-width-inputs";

        const bulkWidthActions = document.createElement("div");
        bulkWidthActions.className = "my-child-table-dialog-width-actions";

        const fromLabel = document.createElement("label");
        fromLabel.className = "my-child-table-dialog-bulk-label";
        fromLabel.textContent = translate("From No");

        const fromInput = document.createElement("input");
        fromInput.type = "number";
        fromInput.className = "form-control input-xs my-child-table-dialog-range-input";
        fromInput.min = "1";
        fromInput.max = String(totalCols);
        fromInput.step = "1";
        fromInput.value = "1";

        const toLabel = document.createElement("label");
        toLabel.className = "my-child-table-dialog-bulk-label";
        toLabel.textContent = translate("To");

        const toInput = document.createElement("input");
        toInput.type = "number";
        toInput.className = "form-control input-xs my-child-table-dialog-range-input";
        toInput.min = "1";
        toInput.max = String(totalCols);
        toInput.step = "1";
        toInput.value = String(totalCols);

        const bulkWidthLabel = document.createElement("label");
        bulkWidthLabel.className = "my-child-table-dialog-bulk-label";
        bulkWidthLabel.textContent = translate("Width");

        const bulkWidthInput = document.createElement("input");
        bulkWidthInput.type = "number";
        bulkWidthInput.className = "form-control input-xs my-child-table-dialog-bulk-width-input";
        bulkWidthInput.min = "40";
        bulkWidthInput.max = "1200";
        bulkWidthInput.step = "10";
        bulkWidthInput.value = String(editableCols[0]?.width || 220);

        const bulkWidthUnit = document.createElement("span");
        bulkWidthUnit.className = "text-muted small my-child-table-dialog-bulk-unit";
        bulkWidthUnit.textContent = "px";

        const setRangeWidthBtn = document.createElement("button");
        setRangeWidthBtn.type = "button";
        setRangeWidthBtn.className = "btn btn-xs btn-default my-child-table-dialog-bulk-btn";
        setRangeWidthBtn.textContent = translate("Set Range");

        const setAllWidthBtn = document.createElement("button");
        setAllWidthBtn.type = "button";
        setAllWidthBtn.className = "btn btn-xs btn-default my-child-table-dialog-bulk-btn";
        setAllWidthBtn.textContent = translate("Set All");

        const applyWidthToRowRange = (startNo: number, endNo: number) => {
            const clampedWidth = Math.max(40, Math.min(1200, Math.round(Number(bulkWidthInput.value) || 120)));
            bulkWidthInput.value = String(clampedWidth);

            const clampedFrom = Math.max(1, Math.min(totalCols, Math.round(startNo) || 1));
            const clampedTo = Math.max(1, Math.min(totalCols, Math.round(endNo) || totalCols));
            const minNo = Math.min(clampedFrom, clampedTo);
            const maxNo = Math.max(clampedFrom, clampedTo);

            fromInput.value = String(minNo);
            toInput.value = String(maxNo);

            const rowInputs = container.querySelectorAll<HTMLInputElement>(
                ".my-child-table-dialog-width-input"
            );
            rowInputs.forEach((inp, idx) => {
                const rowNo = idx + 1;
                if (rowNo >= minNo && rowNo <= maxNo) {
                    inp.value = String(clampedWidth);
                    const tr = inp.closest("tr");
                    if (tr) {
                        tr.classList.add("is-width-updated");
                        setTimeout(() => tr.classList.remove("is-width-updated"), 450);
                    }
                }
            });
        };

        const applyRangeFromInputs = () => {
            applyWidthToRowRange(
                Number(fromInput.value || 1),
                Number(toInput.value || totalCols)
            );
        };

        setRangeWidthBtn.addEventListener("click", applyRangeFromInputs);
        setAllWidthBtn.addEventListener("click", () => {
            applyWidthToRowRange(1, totalCols);
        });

        [fromInput, toInput, bulkWidthInput].forEach((inp) => {
            inp.addEventListener("keydown", (e) => {
                if (e.key === "Enter") {
                    e.preventDefault();
                    e.stopPropagation();
                    applyRangeFromInputs();
                }
            });
        });

        bulkWidthInputs.appendChild(fromLabel);
        bulkWidthInputs.appendChild(fromInput);
        bulkWidthInputs.appendChild(toLabel);
        bulkWidthInputs.appendChild(toInput);
        bulkWidthInputs.appendChild(bulkWidthLabel);
        bulkWidthInputs.appendChild(bulkWidthInput);
        bulkWidthInputs.appendChild(bulkWidthUnit);

        bulkWidthActions.appendChild(setRangeWidthBtn);
        bulkWidthActions.appendChild(setAllWidthBtn);

        bulkWidthGroup.appendChild(bulkWidthInputs);
        bulkWidthGroup.appendChild(bulkWidthActions);
        bulkBar.appendChild(bulkWidthGroup);

        container.appendChild(bulkBar);

        // Table
        const tableWrap = document.createElement("div");
        tableWrap.className = "my-child-table-dialog-table-wrap";

        const table = document.createElement("table");
        table.className = "table table-bordered table-condensed my-child-table-dialog-table";

        const thead = document.createElement("thead");
        thead.innerHTML = `
            <tr>
                <th class="my-child-table-dialog-col-no-header" style="width: 48px; text-align: center;">${translate("No")}</th>
                <th>${translate("Column")}</th>
                <th style="width: 120px; text-align: right;">${translate("Width (px)")}</th>
                <th style="width: 85px; text-align: center;"><label class="my-child-table-dialog-freeze-all-label"><input type="checkbox" class="my-child-table-dialog-freeze-master"> <span>${translate("Freeze")}</span></label></th>
                <th style="width: 110px; text-align: center;"><label class="my-child-table-dialog-in-list-all-label"><input type="checkbox" class="my-child-table-dialog-in-list-master"> <span>${translate("In List View")}</span></label></th>
            </tr>
        `;
        table.appendChild(thead);

        const tbody = document.createElement("tbody");
        const masterFreezeCheck = thead.querySelector(".my-child-table-dialog-freeze-master") as HTMLInputElement | null;
        const masterInListCheck = thead.querySelector(".my-child-table-dialog-in-list-master") as HTMLInputElement | null;

        const syncFreezeMasterState = () => {
            if (!masterFreezeCheck) return;
            const checks = Array.from(tbody.querySelectorAll<HTMLInputElement>(".my-child-table-dialog-freeze-check"));
            const checkedCount = checks.filter((c) => c.checked).length;
            masterFreezeCheck.checked = checks.length > 0 && checkedCount === checks.length;
            masterFreezeCheck.indeterminate = checkedCount > 0 && checkedCount < checks.length;
        };

        const syncInListMasterState = () => {
            if (!masterInListCheck) return;
            const checks = Array.from(tbody.querySelectorAll<HTMLInputElement>(".my-child-table-dialog-in-list-check"));
            const checkedCount = checks.filter((c) => c.checked).length;
            masterInListCheck.checked = checks.length > 0 && checkedCount === checks.length;
            masterInListCheck.indeterminate = checkedCount > 0 && checkedCount < checks.length;
        };

        const setAllRowsFrozen = (freeze: boolean) => {
            tbody.querySelectorAll<HTMLInputElement>(".my-child-table-dialog-freeze-check").forEach((cb) => {
                cb.checked = freeze;
                cb.closest("tr")?.classList.toggle("is-frozen", freeze);
            });
            syncFreezeMasterState();
        };

        const setAllRowsInListView = (inList: boolean) => {
            tbody.querySelectorAll<HTMLInputElement>(".my-child-table-dialog-in-list-check").forEach((cb) => {
                cb.checked = inList;
                cb.closest("tr")?.classList.toggle("is-not-in-list", !inList);
            });
            syncInListMasterState();
        };

        masterFreezeCheck?.addEventListener("change", () => setAllRowsFrozen(Boolean(masterFreezeCheck.checked)));
        masterInListCheck?.addEventListener("change", () => setAllRowsInListView(Boolean(masterInListCheck.checked)));

        editableCols.forEach(({ col, index, width, frozen, inListView }, listPos) => {
            const tr = document.createElement("tr");
            tr.dataset.colIndex = String(index);
            if (frozen) tr.classList.add("is-frozen");
            if (!inListView) tr.classList.add("is-not-in-list");

            const tdNo = document.createElement("td");
            tdNo.className = "my-child-table-dialog-col-no";
            tdNo.textContent = String(listPos + 1);
            tr.appendChild(tdNo);

            const tdLabel = document.createElement("td");
            const labelSpan = document.createElement("span");
            labelSpan.className = "my-child-table-dialog-col-name";
            labelSpan.textContent = col.label || col.fieldname;
            tdLabel.appendChild(labelSpan);
            tr.appendChild(tdLabel);

            const tdWidth = document.createElement("td");
            const input = document.createElement("input");
            input.type = "number";
            input.className = "form-control input-xs my-child-table-dialog-width-input";
            input.min = "40";
            input.max = "1200";
            input.step = "10";
            input.value = String(width);
            tdWidth.appendChild(input);
            tr.appendChild(tdWidth);

            const tdFreeze = document.createElement("td");
            tdFreeze.style.textAlign = "center";
            const freezeCheckbox = document.createElement("input");
            freezeCheckbox.type = "checkbox";
            freezeCheckbox.className = "my-child-table-dialog-freeze-check";
            freezeCheckbox.checked = frozen;
            freezeCheckbox.addEventListener("change", () => {
                const allChecks = Array.from(tbody.querySelectorAll<HTMLInputElement>(".my-child-table-dialog-freeze-check"));
                if (freezeCheckbox.checked) {
                    for (let i = 0; i <= listPos; i++) {
                        allChecks[i].checked = true;
                        allChecks[i].closest("tr")?.classList.add("is-frozen");
                    }
                } else {
                    for (let i = listPos; i < allChecks.length; i++) {
                        allChecks[i].checked = false;
                        allChecks[i].closest("tr")?.classList.remove("is-frozen");
                    }
                }
                syncFreezeMasterState();
            });
            tdFreeze.appendChild(freezeCheckbox);
            tr.appendChild(tdFreeze);

            const tdInList = document.createElement("td");
            tdInList.style.textAlign = "center";
            const inListCheckbox = document.createElement("input");
            inListCheckbox.type = "checkbox";
            inListCheckbox.className = "my-child-table-dialog-in-list-check";
            inListCheckbox.checked = inListView;
            inListCheckbox.addEventListener("change", () => {
                tr.classList.toggle("is-not-in-list", !inListCheckbox.checked);
                syncInListMasterState();
            });
            tdInList.appendChild(inListCheckbox);
            tr.appendChild(tdInList);

            tbody.appendChild(tr);
        });

        syncFreezeMasterState();
        syncInListMasterState();
        table.appendChild(tbody);
        tableWrap.appendChild(table);
        container.appendChild(tableWrap);

        const hint = document.createElement("div");
        hint.className = "text-muted small my-child-table-dialog-hint";
        hint.textContent = translate("Freezing a column freezes columns to its left as well.");
        container.appendChild(hint);

        wrapper.appendChild(container);
        dialog.show();
    }

    private clearSelectionValues(): void {
        if (!this.options.editable) return;
        if (this.frm && (typeof this.frm.has_perm === "function" ? !this.frm.has_perm("write") : !this.frm.perm?.write)) return;
        const docstatus = Number(this.frm?.doc?.docstatus || 0);
        if (docstatus === 2) return;
        if (docstatus === 1 && !this.columns.some((c: any) => Boolean(c.allow_on_submit))) return;
        if (!this.hasSelection()) return;
        this.clearCopyMarchingAnts();
        const rMin = Math.min(this.selection.r1, this.selection.r2);
        const rMax = Math.max(this.selection.r1, this.selection.r2);
        const cMin = Math.min(this.selection.c1, this.selection.c2);
        const cMax = Math.max(this.selection.c1, this.selection.c2);

        for (let r = rMin; r <= rMax; r++) {
            const row = this.filteredData[r];
            if (!row) continue;
            for (let c = cMin; c <= cMax; c++) {
                const col = this.columns[c];
                if (col && this.isCellEditable(r, c) && col.fieldtype !== "Button") {
                    row[col.fieldname] = (col.fieldtype === "Check" || col.fieldtype === "Rating") ? 0 : "";
                    this.applyFetchFromForRow(row, col, row[col.fieldname], r);
                }
            }
            this.onRowChange(row, r);
        }
        this.requestRender();
    }

    // --------------------------------------------------------------------------
    // Sorting & Data Actions
    // --------------------------------------------------------------------------

    public sortData(): void {
        if (this.sortCol === null) return;
        const col = this.columns[this.sortCol];
        if (!col) return;
        if (!(this as any)._originalDataOrder) {
            (this as any)._originalDataOrder = [...this.data];
        }

        const compare = (a: any, b: any) => {
            const va = a[col.fieldname];
            const vb = b[col.fieldname];
            if (va == null && vb == null) return 0;
            if (va == null) return 1;
            if (vb == null) return -1;
            if (typeof va === "number" && typeof vb === "number") {
                return this.sortAsc ? va - vb : vb - va;
            }
            const sa = String(va);
            const sb = String(vb);
            return this.sortAsc ? sa.localeCompare(sb) : sb.localeCompare(sa);
        };

        if (this.options.enable_hierarchy) {
            const indentField = this.options.indent_field || "indent";
            const hierarchyField = this.options.hierarchy_field || "parent_row_name";
            const rowKeyField = this.options.row_key_field || "name";

            const getKey = (r: any, i: number) => String(r[rowKeyField] || r.name || r.row_name || i);
            const getParent = (r: any) => String(r[hierarchyField] || "").trim();

            const byKey = new Map<string, any>();
            this.data.forEach((r, i) => byKey.set(getKey(r, i), r));

            // Group children by parent key; roots have empty parent or missing parent
            const childrenByParent = new Map<string, any[]>();
            const roots: any[] = [];
            this.data.forEach((r, i) => {
                const pk = getParent(r);
                if (pk && byKey.has(pk)) {
                    if (!childrenByParent.has(pk)) childrenByParent.set(pk, []);
                    childrenByParent.get(pk)!.push(r);
                } else {
                    roots.push(r);
                }
            });

            const sortList = (list: any[]) => {
                list.sort(compare);
                for (const r of list) {
                    const k = getKey(r, this.data.indexOf(r));
                    const kids = childrenByParent.get(k);
                    if (kids) sortList(kids);
                }
            };
            sortList(roots);

            const out: any[] = [];
            const visit = (r: any, depth: number) => {
                r[indentField] = depth;
                out.push(r);
                const k = getKey(r, -1);
                const kids = childrenByParent.get(k) || [];
                for (const child of kids) visit(child, depth + 1);
            };
            for (const r of roots) visit(r, 0);

            // Include any orphaned rows not visited (safety)
            if (out.length < this.data.length) {
                const seen = new Set(out);
                for (const r of this.data) if (!seen.has(r)) out.push(r);
            }

            this.data = out;
            this.data.forEach((r, i) => { r.idx = i + 1; });
            this.syncDataToFrappeModel();
            this.recomputeHierarchy();
            return;
        }

        this.filteredData.sort(compare);
    }

    public getSubtreeEndIndex(dataRowIndex: number): number {
        if (dataRowIndex < 0 || dataRowIndex >= this.data.length) return this.data.length;
        const parentRow = this.data[dataRowIndex];
        if (!parentRow) return this.data.length;
        const indentField = this.options.indent_field || "indent";
        const parentIndent = Number(parentRow[indentField]) || 0;
        let idx = dataRowIndex + 1;
        while (idx < this.data.length) {
            const candidate = this.data[idx];
            const candidateIndent = Number(candidate?.[indentField]) || 0;
            if (candidateIndent <= parentIndent) break;
            idx++;
        }
        return idx;
    }

    public addRow(rowData: any = {}): void {
        const indentField = this.options.indent_field || "indent";
        const isGroupField = this.options.is_group_field || "is_group";
        const hierarchyField = this.options.hierarchy_field || "parent_row_name";

        const defaults: any = {
            [indentField]: 0,
            [isGroupField]: 0,
            [hierarchyField]: "",
            ...rowData,
        };

        if (!defaults.row_code && this.columns.some((c) => c.fieldname === "row_code")) {
            let maxRootCode = 0;
            for (const r of this.data) {
                if (!r[indentField] || Number(r[indentField]) === 0) {
                    const codeNum = parseInt(String(r.row_code || ""), 10);
                    if (!isNaN(codeNum) && codeNum > maxRootCode) {
                        maxRootCode = codeNum;
                    }
                }
            }
            if (maxRootCode > 0) {
                defaults.row_code = String(maxRootCode + 1);
            } else if (this.data.length === 0) {
                defaults.row_code = "1";
            }
        }

        this.insertRow(this.data.length, defaults);
    }

    public insertRow(targetDataIndex?: number, rowData: any = {}): any {
        if (!this.isTableEditable()) return null;
        const indentField = this.options.indent_field || "indent";
        const isGroupField = this.options.is_group_field || "is_group";
        const hierarchyField = this.options.hierarchy_field || "parent_row_name";

        const newRow: any = {
            doctype: this.child_doctype,
            [indentField]: 0,
            [isGroupField]: 0,
            [hierarchyField]: "",
            ...rowData,
        };

        if (!newRow.row_name && this.columns.some((c) => c.fieldname === "row_name")) {
            newRow.row_name = `row_${Math.random().toString(36).slice(2, 10)}`;
        }
        const rowKeyField = this.options.row_key_field;
        if (rowKeyField && rowKeyField !== "name" && !newRow[rowKeyField]) {
            newRow[rowKeyField] = `row_${Math.random().toString(36).slice(2, 10)}`;
        }

        applyRowDefaults(newRow, this.columns as any, { frm: this.frm, fieldname: this.fieldname });

        const insertAt = (targetDataIndex !== undefined && targetDataIndex >= 0 && targetDataIndex <= this.data.length)
            ? targetDataIndex
            : this.data.length;

        let addedRow: any = newRow;

        if (this.frm && this.fieldname && typeof (window as any).frappe?.model?.add_child === "function") {
            const child = (window as any).frappe.model.add_child(this.frm.doc, this.child_doctype, this.fieldname);
            Object.assign(child, newRow);
            applyRowDefaults(child, this.columns as any, { frm: this.frm, fieldname: this.fieldname });
            addedRow = child;

            const items = this.frm.doc[this.fieldname] as any[];
            if (Array.isArray(items)) {
                if (insertAt < items.length - 1) {
                    const added = items.pop();
                    items.splice(insertAt, 0, added);
                }
                items.forEach((r, i) => { r.idx = i + 1; });
                this.data = items;
            }
            this.syncDataToFrappeModel();
        } else {
            this.data.splice(insertAt, 0, newRow);
            this.data.forEach((r, i) => { r.idx = i + 1; });
            this.syncDataToFrappeModel();
        }

        if (this.frm && typeof this.frm.dirty === "function") this.frm.dirty();
        this.invalidateSearchCache();
        this.recomputeHierarchy();

        const viewIdx = this.filteredData.indexOf(addedRow);
        if (viewIdx !== -1) {
            this.activeRow = viewIdx;
            this.activeCol = 0;
            this.selection = { r1: viewIdx, c1: 0, r2: viewIdx, c2: this.columns.length - 1 };
            this.ensureVisible(viewIdx, 0);
        }

        this.syncSpacer();
        this.updateStats();
        this.applyFetchFromForRows([addedRow]);
        this.requestRender();
        this.emit("add-row", { row: addedRow, rowIndex: viewIdx !== -1 ? viewIdx : insertAt });
        return addedRow;
    }

    public insertRowAbove(viewRowIndex: number = this.activeRow): any {
        const targetRow = this.filteredData[viewRowIndex];
        const dataIdx = targetRow ? this.data.indexOf(targetRow) : this.data.length;
        const indentField = this.options.indent_field || "indent";
        const hierarchyField = this.options.hierarchy_field || "parent_row_name";
        const isGroupField = this.options.is_group_field || "is_group";

        const rowData: any = {
            [indentField]: targetRow ? (Number(targetRow[indentField]) || 0) : 0,
            [hierarchyField]: targetRow ? (targetRow[hierarchyField] || "") : "",
            [isGroupField]: 0,
        };
        return this.insertRow(Math.max(0, dataIdx), rowData);
    }

    public insertRowBelow(viewRowIndex: number = this.activeRow): any {
        const targetRow = this.filteredData[viewRowIndex];
        const dataIdx = targetRow ? this.data.indexOf(targetRow) : this.data.length - 1;
        const insertIdx = targetRow ? this.getSubtreeEndIndex(dataIdx) : this.data.length;
        const indentField = this.options.indent_field || "indent";
        const hierarchyField = this.options.hierarchy_field || "parent_row_name";
        const isGroupField = this.options.is_group_field || "is_group";

        const rowData: any = {
            [indentField]: targetRow ? (Number(targetRow[indentField]) || 0) : 0,
            [hierarchyField]: targetRow ? (targetRow[hierarchyField] || "") : "",
            [isGroupField]: 0,
        };
        return this.insertRow(insertIdx, rowData);
    }

    public duplicateRow(viewRowIndex: number = this.activeRow): any {
        if (!this.isTableEditable()) return null;
        const sourceRow = this.filteredData[viewRowIndex];
        if (!sourceRow) return null;
        const dataIdx = this.data.indexOf(sourceRow);
        if (dataIdx === -1) return null;

        const subtreeEnd = this.getSubtreeEndIndex(dataIdx);
        const subtree = this.data.slice(dataIdx, subtreeEnd);
        if (!subtree.length) return null;

        const rowKeyField = this.options.row_key_field;
        const hierarchyField = this.options.hierarchy_field || "parent_row_name";
        const idMap = new Map<string, string>();

        // Pre-generate new IDs for all rows in subtree
        for (const row of subtree) {
            const oldKey = String(row[rowKeyField || "name"] || row.row_name || row.name || "").trim();
            if (oldKey) {
                idMap.set(oldKey, `row_${Math.random().toString(36).slice(2, 10)}`);
            }
        }

        let insertIdx = subtreeEnd;
        let firstInserted: any = null;
        for (let i = 0; i < subtree.length; i++) {
            const src = subtree[i];
            const cloned: any = { ...src };
            delete cloned.name;
            delete cloned.idx;
            delete cloned.__islocal;
            delete cloned.row_name;

            const oldKey = String(src[rowKeyField || "name"] || src.row_name || src.name || "").trim();
            if (rowKeyField && rowKeyField !== "name") {
                cloned[rowKeyField] = idMap.get(oldKey) || `row_${Math.random().toString(36).slice(2, 10)}`;
            }

            const oldParent = String(src[hierarchyField] || "").trim();
            if (oldParent && idMap.has(oldParent)) {
                cloned[hierarchyField] = idMap.get(oldParent);
            } else if (i === 0) {
                // Keep original parent for root of duplicated subtree
                cloned[hierarchyField] = src[hierarchyField] || "";
            }

            const inserted = this.insertRow(insertIdx, cloned);
            if (i === 0) firstInserted = inserted;
            insertIdx++;
        }

        return firstInserted;
    }

    public moveRow(fromViewIndex: number, toViewIndex: number): number {
        if (!this.isTableEditable()) return fromViewIndex;
        const fromRow = this.filteredData[fromViewIndex];
        if (!fromRow) return fromViewIndex;
        const fromDataIdx = this.data.indexOf(fromRow);
        if (fromDataIdx === -1) return fromViewIndex;

        const toRow = this.filteredData[toViewIndex];
        const toDataIdx = toRow ? this.data.indexOf(toRow) : Math.max(0, Math.min(this.data.length - 1, toViewIndex));
        if (toDataIdx === -1 || fromDataIdx === toDataIdx) return fromViewIndex;

        const [moved] = this.data.splice(fromDataIdx, 1);
        this.data.splice(toDataIdx, 0, moved);

        this.data.forEach((r, i) => { r.idx = i + 1; });
        this.syncDataToFrappeModel();
        if (this.frm && typeof this.frm.dirty === "function") this.frm.dirty();
        this.recomputeHierarchy();
        this.updateStats();
        this.requestRender();

        const newViewIdx = this.filteredData.indexOf(moved);
        return newViewIdx !== -1 ? newViewIdx : toViewIndex;
    }

    public openRowEditModal(rowIndex: number = this.activeRow): void {
        openRowEditModal(this, rowIndex);
    }

    public addChildRow(viewRowIndex: number = this.activeRow): void {
        if (!this.isTableEditable()) return;
        const parentRow = this.filteredData[viewRowIndex];
        if (!parentRow) return;
        const dataIdx = this.data.indexOf(parentRow);
        if (dataIdx === -1) return;

        const indentField = this.options.indent_field || "indent";
        const isGroupField = this.options.is_group_field || "is_group";
        const hierarchyField = this.options.hierarchy_field || "parent_row_name";

        parentRow[isGroupField] = 1;
        this.onRowChange(parentRow, viewRowIndex);

        const rowKeyField = this.options.row_key_field || "name";
        const parentKey = String(parentRow[rowKeyField] || parentRow.name || parentRow.row_name || dataIdx);
        this.collapsedRowKeys.delete(parentKey);

        const parentIndent = Number(parentRow[indentField]) || 0;
        const insertIdx = this.getSubtreeEndIndex(dataIdx);

        const childData: any = {
            [hierarchyField]: String(parentRow[rowKeyField] || parentRow.name || parentRow.row_name || ""),
            [indentField]: parentIndent + 1,
            [isGroupField]: 0,
        };

        if (parentRow.row_code && this.columns.some((c) => c.fieldname === "row_code")) {
            let childCount = 0;
            for (let i = dataIdx + 1; i < insertIdx; i++) {
                const r = this.data[i];
                if (Number(r[indentField]) === parentIndent + 1) {
                    childCount++;
                }
            }
            childData.row_code = `${parentRow.row_code}.${childCount + 1}`;
        }

        this.insertRow(insertIdx, childData);
    }

    public addSiblingRow(viewRowIndex: number = this.activeRow): void {
        if (!this.isTableEditable()) return;
        const currentRow = this.filteredData[viewRowIndex];
        if (!currentRow) return;
        const dataIdx = this.data.indexOf(currentRow);
        if (dataIdx === -1) return;

        const insertIdx = this.getSubtreeEndIndex(dataIdx);
        const indentField = this.options.indent_field || "indent";
        const isGroupField = this.options.is_group_field || "is_group";
        const hierarchyField = this.options.hierarchy_field || "parent_row_name";

        const siblingData: any = {
            [hierarchyField]: currentRow[hierarchyField] || "",
            [indentField]: Number(currentRow[indentField]) || 0,
            [isGroupField]: 0,
        };

        this.insertRow(insertIdx, siblingData);
    }

    public deleteChildRows(viewRowIndex: number = this.activeRow): void {
        if (!this.isTableEditable()) return;
        const parentRow = this.filteredData[viewRowIndex];
        if (!parentRow) return;
        const dataIdx = this.data.indexOf(parentRow);
        if (dataIdx === -1) return;

        const subtreeEnd = this.getSubtreeEndIndex(dataIdx);
        if (subtreeEnd <= dataIdx + 1) return;

        const toDelete = this.data.slice(dataIdx + 1, subtreeEnd);
        if (toDelete.length > 0) {
            const locals = (typeof (window as any).frappe !== "undefined" && (window as any).locals) ? (window as any).locals : null;
            this.data.splice(dataIdx + 1, subtreeEnd - (dataIdx + 1));
            for (const r of toDelete) {
                if (locals && r.doctype && r.name && locals[r.doctype]) {
                    delete locals[r.doctype][r.name];
                }
            }
            const indentField = this.options.indent_field || "indent";
            const isGroupField = this.options.is_group_field || "is_group";
            const parentIndent = Number(parentRow[indentField]) || 0;
            const next = this.data[dataIdx + 1];
            const hasChildren = !!(next && (Number(next[indentField]) || 0) > parentIndent);
            parentRow[isGroupField] = hasChildren ? 1 : 0;
            if (!hasChildren) {
                const rowKeyField = this.options.row_key_field || "name";
                const parentKey = String(parentRow[rowKeyField] || parentRow.name || parentRow.row_name || dataIdx);
                this.collapsedRowKeys.delete(parentKey);
            }
            if (this.frm && Array.isArray(this.frm.doc?.[this.fieldname])) {
                this.frm.doc[this.fieldname] = this.data;
                this.data.forEach((r, i) => { r.idx = i + 1; });
                if (typeof this.frm.dirty === "function") this.frm.dirty();
            }
            this.syncDataToFrappeModel();
            this.invalidateSearchCache();
            this.recomputeHierarchy();
            this.syncSpacer();
            this.updateStats();
            this.requestRender();
            this.emit("delete-rows", { rows: toDelete });
        }
    }

    public async copySelection(): Promise<void> {
        let rMin = Math.min(this.selection.r1, this.selection.r2);
        let rMax = Math.max(this.selection.r1, this.selection.r2);
        let cMin = Math.min(this.selection.c1, this.selection.c2);
        let cMax = Math.max(this.selection.c1, this.selection.c2);

        if (rMin < 0 || cMin < 0) {
            if (this.activeRow >= 0 && this.activeCol >= 0) {
                rMin = this.activeRow;
                rMax = this.activeRow;
                cMin = this.activeCol;
                cMax = this.activeCol;
                this.selection = { r1: rMin, c1: cMin, r2: rMax, c2: cMax };
            } else {
                return;
            }
        }

        const lines: string[] = [];
        const copiedRows: any[] = [];
        const copiedFields: string[] = [];
        for (let c = cMin; c <= cMax; c++) {
            const col = this.columns[c];
            if (!col || this.isColHidden(c)) continue;
            copiedFields.push(col.fieldname);
        }
        for (let r = rMin; r <= rMax; r++) {
            const row = this.filteredData[r];
            if (!row) continue;
            copiedRows.push({ ...row });
            const cells: string[] = [];
            for (let c = cMin; c <= cMax; c++) {
                const col = this.columns[c];
                if (!col || this.isColHidden(c)) continue;
                const val = row[col.fieldname];
                cells.push(val != null ? String(val) : "");
            }
            lines.push(cells.join("\t"));
        }

        // Show marching ants immediately for instant visual feedback
        this.showCopyMarchingAnts();

        const tsv = lines.join("\n");
        (this as any)._internalClipboard = { tsv, rows: copiedRows, fields: copiedFields, ts: Date.now() };
        await writeTextToClipboard(
            tsv,
            typeof (window as any).__ === "function" ? (window as any).__("Copied to clipboard") : "Copied to clipboard",
            [],
            (msg, ind) => {
                if (typeof (window as any).frappe?.show_alert === "function") {
                    (window as any).frappe.show_alert({ message: msg, indicator: ind });
                }
            }
        );
    }

    public async copyAllRows(): Promise<void> {
        if (!this.data.length || !this.columns.length) return;
        const lines: string[] = [];
        const copiedRows: any[] = [];
        const copiedFields = this.columns.filter(c => c && !this.isColHidden(this.columns.indexOf(c))).map(c => c.fieldname);
        for (let r = 0; r < this.data.length; r++) {
            const row = this.data[r];
            if (!row) continue;
            copiedRows.push({ ...row });
            const cells: string[] = [];
            for (let c = 0; c < this.columns.length; c++) {
                const col = this.columns[c];
                if (!col || this.isColHidden(c)) continue;
                const val = row[col.fieldname];
                cells.push(val != null ? String(val) : "");
            }
            lines.push(cells.join("\t"));
        }

        const tsv = lines.join("\n");
        (this as any)._internalClipboard = { tsv, rows: copiedRows, fields: copiedFields, ts: Date.now() };
        const rowCount = this.data.length;
        await writeTextToClipboard(
            tsv,
            typeof (window as any).__ === "function" ? (window as any).__(`Copied ${rowCount} rows to clipboard`) : `Copied ${rowCount} rows to clipboard`,
            [],
            (msg, ind) => {
                if (typeof (window as any).frappe?.show_alert === "function") {
                    (window as any).frappe.show_alert({ message: msg, indicator: ind });
                }
            }
        );

        if (this.filteredData.length > 0) {
            this.flashMarchingAnts({
                r1: 0,
                c1: 0,
                r2: this.filteredData.length - 1,
                c2: this.columns.length - 1,
            }, 1200);
        }
    }

    public async copyVisibleRows(): Promise<void> {
        if (!this.filteredData.length || !this.columns.length) return;
        const lines: string[] = [];
        const copiedRows: any[] = [];
        const copiedFields = this.columns.filter(c => c && !this.isColHidden(this.columns.indexOf(c))).map(c => c.fieldname);
        for (let r = 0; r < this.filteredData.length; r++) {
            const row = this.filteredData[r];
            if (!row) continue;
            copiedRows.push({ ...row });
            const cells: string[] = [];
            for (let c = 0; c < this.columns.length; c++) {
                const col = this.columns[c];
                if (!col || this.isColHidden(c)) continue;
                const val = row[col.fieldname];
                cells.push(val != null ? String(val) : "");
            }
            lines.push(cells.join("\t"));
        }

        const tsv = lines.join("\n");
        (this as any)._internalClipboard = { tsv, rows: copiedRows, fields: copiedFields, ts: Date.now() };
        const rowCount = this.filteredData.length;
        await writeTextToClipboard(
            tsv,
            typeof (window as any).__ === "function" ? (window as any).__(`Copied ${rowCount} visible rows to clipboard`) : `Copied ${rowCount} visible rows to clipboard`,
            [],
            (msg, ind) => {
                if (typeof (window as any).frappe?.show_alert === "function") {
                    (window as any).frappe.show_alert({ message: msg, indicator: ind });
                }
            }
        );

        this.flashMarchingAnts({
            r1: 0,
            c1: 0,
            r2: this.filteredData.length - 1,
            c2: this.columns.length - 1,
        }, 1200);
    }

    public async copyRowsAsJson(onlyVisible: boolean = false): Promise<void> {
        const sourceRows = onlyVisible ? this.filteredData : this.data;
        if (!sourceRows || !sourceRows.length) {
            if (typeof (window as any).frappe?.show_alert === "function") {
                (window as any).frappe.show_alert({ message: "No data to copy", indicator: "orange" });
            }
            return;
        }

        const cleanRows = sourceRows.map((row) => {
            const clean: Record<string, any> = {};
            for (let c = 0; c < this.columns.length; c++) {
                const col = this.columns[c];
                if (col.fieldname && (!onlyVisible || !this.isColHidden(c))) {
                    clean[col.fieldname] = row[col.fieldname] != null ? row[col.fieldname] : "";
                }
            }
            for (const k of Object.keys(row)) {
                if (!k.startsWith("__") && !clean.hasOwnProperty(k)) {
                    clean[k] = row[k];
                }
            }
            return clean;
        });

        const jsonStr = JSON.stringify(cleanRows, null, 2);
        const rowCount = cleanRows.length;
        await writeTextToClipboard(
            jsonStr,
            typeof (window as any).__ === "function" ? (window as any).__(`Copied ${rowCount} rows as JSON to clipboard`) : `Copied ${rowCount} rows as JSON to clipboard`,
            [],
            (msg, ind) => {
                if (typeof (window as any).frappe?.show_alert === "function") {
                    (window as any).frappe.show_alert({ message: msg, indicator: ind });
                }
            }
        );

        if (this.filteredData.length > 0) {
            this.flashMarchingAnts({
                r1: 0,
                c1: 0,
                r2: this.filteredData.length - 1,
                c2: this.columns.length - 1,
            }, 1200);
        }
    }

    // --------------------------------------------------------------------------
    // Marching Ants Border Animation
    // --------------------------------------------------------------------------

    public showCopyMarchingAnts(duration?: number): void {
        if (this.options.enable_marching_ants === false) return;
        let rMin = Math.min(this.selection.r1, this.selection.r2);
        let rMax = Math.max(this.selection.r1, this.selection.r2);
        let cMin = Math.min(this.selection.c1, this.selection.c2);
        let cMax = Math.max(this.selection.c1, this.selection.c2);

        if (rMin < 0 || cMin < 0) {
            if (this.activeRow >= 0 && this.activeCol >= 0) {
                rMin = this.activeRow;
                rMax = this.activeRow;
                cMin = this.activeCol;
                cMax = this.activeCol;
            } else {
                return;
            }
        }
        this.flashMarchingAnts({ r1: rMin, c1: cMin, r2: rMax, c2: cMax }, duration);
    }

    public flashMarchingAnts(range: CellRange, duration?: number): void {
        if (this.options.enable_marching_ants === false || !range) return;
        this.copyRange = { ...range };

        if (this.marchingAntsTimer) {
            clearTimeout(this.marchingAntsTimer);
            this.marchingAntsTimer = null;
        }

        this.startMarchingAntsAnimation();

        if (duration && duration > 0) {
            this.marchingAntsTimer = setTimeout(() => {
                this.clearCopyMarchingAnts();
            }, duration);
        }
    }

    public clearCopyMarchingAnts(): void {
        if (this.marchingAntsTimer) {
            clearTimeout(this.marchingAntsTimer);
            this.marchingAntsTimer = null;
        }
        if (this.marchingAntsAnimFrame) {
            cancelAnimationFrame(this.marchingAntsAnimFrame);
            this.marchingAntsAnimFrame = null;
        }
        this.copyRange = null;
        this.requestRender();
    }

    public getCopyRange(): CellRange | null {
        return this.copyRange ? { ...this.copyRange } : null;
    }

    private startMarchingAntsAnimation(): void {
        if (this.marchingAntsAnimFrame) return;
        let lastTime = performance.now();
        const step = (time: number) => {
            if (!this.copyRange) {
                this.marchingAntsAnimFrame = null;
                this.requestRender();
                return;
            }
            const dt = time - lastTime;
            lastTime = time;
            // Advance offset ~16 pixels per second (classic Excel speed)
            this.marchingAntsOffset = (this.marchingAntsOffset + (dt * 0.016)) % 10;
            this.renderScheduled = false;
            this.render(time);
            this.marchingAntsAnimFrame = requestAnimationFrame(step);
        };
        this.marchingAntsAnimFrame = requestAnimationFrame(step);
    }

    public async pasteFromClipboard(): Promise<void> {
        if (!this.options.editable) return;
        if (this.frm && (typeof this.frm.has_perm === "function" ? !this.frm.has_perm("write") : !this.frm.perm?.write)) return;
        const docstatus = Number(this.frm?.doc?.docstatus || 0);
        if (docstatus === 2) return;
        if (docstatus === 1 && !this.columns.some((c: any) => Boolean(c.allow_on_submit))) return;
        const text = await readTextFromClipboard((msg, ind) => {
            if (typeof (window as any).frappe?.show_alert === "function") {
                (window as any).frappe.show_alert({ message: msg, indicator: ind });
            }
        });
        if (text) {
            this.pasteText(text);
        }
    }

    public pasteText(text: string): void {
        if (!this.options.editable || !text) return;

        const grid = parseClipboardGrid(text);
        if (!grid.length) return;

        const startRow = Math.min(this.selection.r1, this.selection.r2);
        const startCol = Math.min(this.selection.c1, this.selection.c2);
        const rowKeyField = this.options.row_key_field;
        const hierarchyField = this.options.hierarchy_field || "parent_row_name";
        const idRemap = new Map<string, string>();
        const pastedRows: any[] = [];

        let rowsModified = 0;
        for (let r = 0; r < grid.length; r++) {
            const targetRowIdx = startRow + r;
            if (targetRowIdx >= this.filteredData.length) {
                if (!this.isTableEditable()) break;
                this.addRow();
                if (targetRowIdx >= this.filteredData.length) break;
            }
            const row = this.filteredData[targetRowIdx];
            if (!row) continue;
            pastedRows.push(row);

            const rowValues = grid[r];
            for (let c = 0; c < rowValues.length; c++) {
                const targetColIdx = startCol + c;
                if (targetColIdx >= this.columns.length) break;
                const col = this.columns[targetColIdx];
                if (!col || col.fieldtype === "Button") continue;

                let val: any = rowValues[c];
                if (col.fieldtype === "Float" || col.fieldtype === "Currency") {
                    const fltFn = (window as any).flt;
                    if (typeof fltFn === "function") {
                        val = fltFn(val, col.precision);
                    } else {
                        const n = parseFloat(String(val).replace(/[$,]/g, ""));
                        val = isNaN(n) ? 0 : n;
                    }
                } else if (col.fieldtype === "Int") {
                    const cintFn = (window as any).cint;
                    if (typeof cintFn === "function") {
                        val = cintFn(val);
                    } else {
                        const n = parseInt(String(val), 10);
                        val = isNaN(n) ? 0 : n;
                    }
                } else if (col.fieldtype === "Check") {
                    val = isChecked(val) ? 1 : 0;
                } else if (col.fieldtype === "Rating") {
                    const maxStars = parseInt(col.options as any) || 5;
                    const str = String(val).trim();
                    let n = 0;
                    if (str.includes("/")) {
                        n = parseFloat(str.split("/")[0]) || 0;
                    } else {
                        n = parseFloat(str) || 0;
                    }
                    if (n > 1) {
                        n = Math.min(n, maxStars) / maxStars;
                    } else {
                        n = Math.max(0, Math.min(1, n));
                    }
                    val = Math.round(n * maxStars * 2) / (maxStars * 2);
                }

                // Preserve auto-managed row key; capture old->new mapping for hierarchy remap.
                if (rowKeyField && col.fieldname === rowKeyField) {
                    const oldId = String(val || "").trim();
                    const newId = String(row[rowKeyField] || "").trim();
                    if (oldId && newId && oldId !== newId) idRemap.set(oldId, newId);
                    continue;
                }

                if (!this.isCellEditable(targetRowIdx, targetColIdx)) continue;

                row[col.fieldname] = val;
                this.applyFetchFromForRow(row, col, val, targetRowIdx);
            }
            this.onRowChange(row, targetRowIdx);
            rowsModified++;
        }

        // Remap hierarchy parent references inside the pasted block.
        const pastedFieldnames = new Set<string>();
        for (let c = 0; c < (Math.max(...grid.map(r => r.length), 0)); c++) {
            const col = this.columns[startCol + c];
            if (col) pastedFieldnames.add(col.fieldname);
        }
        if (idRemap.size === 0 && rowKeyField && hierarchyField && pastedFieldnames.has(hierarchyField) && !pastedFieldnames.has(rowKeyField)) {
            const ic = (this as any)._internalClipboard;
            if (ic && ic.tsv === text && Array.isArray(ic.rows)) {
                for (let i = 0; i < pastedRows.length && i < ic.rows.length; i++) {
                    const oldId = String(ic.rows[i]?.[rowKeyField] || "").trim();
                    const newId = String(pastedRows[i]?.[rowKeyField] || "").trim();
                    if (oldId && newId && oldId !== newId) idRemap.set(oldId, newId);
                }
            }
        }
        if (idRemap.size > 0 && hierarchyField) {
            for (const row of pastedRows) {
                const parentVal = String(row[hierarchyField] || "").trim();
                if (parentVal && idRemap.has(parentVal)) {
                    row[hierarchyField] = idRemap.get(parentVal);
                }
            }
        }

        this.recomputeHierarchy();
        this.updateStats();

        // Flash marching ants on the pasted target area for 1.2s
        const maxCols = Math.max(...grid.map((r) => r.length), 1);
        const endRow = Math.min(startRow + grid.length - 1, this.filteredData.length - 1);
        const endCol = Math.min(startCol + maxCols - 1, this.columns.length - 1);
        this.flashMarchingAnts({ r1: startRow, c1: startCol, r2: endRow, c2: endCol }, 1200);

        this.requestRender();

        if (typeof (window as any).frappe?.show_alert === "function") {
            (window as any).frappe.show_alert({
                message: typeof (window as any).__ === "function" ? (window as any).__(`Pasted ${rowsModified} row(s)`) : `Pasted ${rowsModified} row(s)`,
                indicator: "green",
            });
        }
    }

    public handleContextMenu(e: MouseEvent): void {
        if (this.options.show_context_menu === false) return;
        e.preventDefault();
        if (this.isEditing) {
            this.commitEdit();
        }

        const rect = this.viewportEl.getBoundingClientRect();
        const screenX = e.clientX - rect.left;
        const screenY = e.clientY - rect.top;
        const hit = this.hitTest(screenX, screenY);

        if (hit.type === "col-header" || hit.type === "col-menu-btn") {
            const vpRect = this.viewportEl.getBoundingClientRect();
            const k = this.getFrozenColCount();
            const colX = hit.col < k ? (this.rowNumWidth + this.getColX(hit.col)) : (this.rowNumWidth - this.scrollOverlay.scrollLeft + this.getColX(hit.col));
            const cw = this.getColWidth(hit.col);
            const btnX = colX + cw - 23;
            const btnScreenLeft = vpRect.left + btnX;
            const btnScreenRight = btnScreenLeft + 18;
            const btnScreenBottom = vpRect.top + this.headerHeight;
            this.openHeaderDropdown(hit.col, btnScreenLeft, btnScreenBottom, btnScreenRight);
            return;
        }

        if (hit.type === "cell" || hit.type === "row-header") {
            const rMin = Math.min(this.selection.r1, this.selection.r2);
            const rMax = Math.max(this.selection.r1, this.selection.r2);
            const cMin = Math.min(this.selection.c1, this.selection.c2);
            const cMax = Math.max(this.selection.c1, this.selection.c2);

            const isInside = hit.row >= rMin && hit.row <= rMax &&
                (hit.type === "row-header" || (hit.col >= cMin && hit.col <= cMax));

            if (!isInside) {
                if (hit.type === "row-header") {
                    this.selectMode = "row";
                    this.activeRow = hit.row;
                    this.activeCol = 0;
                    this.selection = { r1: hit.row, c1: 0, r2: hit.row, c2: this.columns.length - 1 };
                } else {
                    this.selectMode = "cell";
                    this.activeRow = hit.row;
                    this.activeCol = hit.col;
                    this.selection = { r1: hit.row, c1: hit.col, r2: hit.row, c2: hit.col };
                }
                this.updateStats();
                this.requestRender();
            } else {
                if (hit.type === "row-header") {
                    this.activeRow = hit.row;
                } else {
                    this.activeRow = hit.row;
                    this.activeCol = hit.col;
                }
            }
        }

        const items = this.buildContextMenuItems(this.activeRow, this.activeCol);
        if (!items || !items.length) return;

        if (!this.contextMenu) {
            this.contextMenu = new MyContextMenu();
        }

        this.contextMenu.show_menu(e, {
            items,
        });

        if (this.contextMenu && (this.contextMenu as any).menu) {
            if (this.isDarkMode()) {
                (this.contextMenu as any).menu.setAttribute("data-theme", "dark");
            } else {
                (this.contextMenu as any).menu.removeAttribute("data-theme");
            }
        }
    }

    public buildContextMenuItems(rowIndex: number, colIndex: number): MyContextMenuItem[] {
        const items: MyContextMenuItem[] = [];
        const row = rowIndex >= 0 && rowIndex < this.filteredData.length ? this.filteredData[rowIndex] : null;
        const col = colIndex >= 0 && colIndex < this.columns.length ? this.columns[colIndex] : null;
        const isEditable = Boolean(this.options.editable);
        const canMutateRows = this.isTableEditable();
        const hasWritePerm = !this.frm
            ? true
            : (typeof this.frm.has_perm === "function" ? this.frm.has_perm("write") : Boolean(this.frm.perm?.write));

        const rMin = Math.min(this.selection.r1, this.selection.r2);
        const rMax = Math.max(this.selection.r1, this.selection.r2);
        const cMin = Math.min(this.selection.c1, this.selection.c2);
        const cMax = Math.max(this.selection.c1, this.selection.c2);
        const selectedRowCount = rMax - rMin + 1;

        // 0. Open Link Action
        if (row && col && (col.fieldtype === "Link" || col.fieldtype === "Dynamic Link")) {
            const rawVal = row[col.fieldname];
            const val = rawVal != null && rawVal !== "" ? String(rawVal) : "";
            let doctype = col.fieldtype === "Dynamic Link"
                ? (col.options && row ? String(row[col.options] || "") : "")
                : (col.options ? String(col.options) : "");
            if (!doctype) {
                const frappe = (window as any).frappe;
                const childDoctype = this.child_doctype || (this.frm && this.fieldname && this.frm.get_docfield?.(this.fieldname)?.options);
                if (frappe?.meta?.get_docfield && childDoctype) {
                    const df = frappe.meta.get_docfield(childDoctype, col.fieldname);
                    if (df && df.options) doctype = String(df.options);
                }
            }
            if (val && doctype) {
                items.push({
                    label: `Open ${doctype}: ${val}`,
                    action: "open-link",
                    icon: "fa fa-external-link",
                    on_click: () => this.openLink(doctype, val),
                });
            }
        }

        // 1. Edit Actions
        if (rowIndex >= 0 && row && isEditable) {
            items.push({
                label: "View Details",
                action: "edit-row-modal",
                icon: "fa fa-list-alt",
                on_click: () => this.openRowEditModal(rowIndex),
            });
        }

        if (row && col && isEditable && this.isCellEditable(rowIndex, colIndex) && col.fieldtype !== "Check" && col.fieldtype !== "Button") {
            items.push({
                label: "Edit Cell",
                action: "edit-cell",
                icon: "fa fa-pencil",
                shortcut: "Enter",
                on_click: () => this.startEdit(),
            });
        }

        if (items.length > 0) {
            items.push({ divider: true });
        }

        // 2. Clipboard Actions
        items.push({
            label: "Copy",
            action: "copy",
            icon: "fa fa-clone",
            shortcut: "Ctrl+C",
            on_click: () => this.copySelection(),
        });

        const docstatus = Number(this.frm?.doc?.docstatus || 0);
        const canEditCellValues = isEditable && hasWritePerm && docstatus !== 2 && (docstatus !== 1 || this.columns.some((c: any) => Boolean(c.allow_on_submit)));
        let hasEditableSelection = false;
        if (canEditCellValues) {
            if (rMin >= 0 && cMin >= 0) {
                for (let r = rMin; r <= rMax && !hasEditableSelection; r++) {
                    for (let c = cMin; c <= cMax && !hasEditableSelection; c++) {
                        if (this.isCellEditable(r, c)) hasEditableSelection = true;
                    }
                }
            } else if (rowIndex >= 0 && colIndex >= 0) {
                hasEditableSelection = this.isCellEditable(rowIndex, colIndex);
            }
        }
        if (hasEditableSelection) {
            items.push({
                label: "Paste",
                action: "paste",
                icon: "fa fa-clipboard",
                shortcut: "Ctrl+V",
                on_click: () => this.pasteFromClipboard(),
            });

            items.push({
                label: "Clear Cell(s)",
                action: "clear-cells",
                icon: "fa fa-eraser",
                shortcut: "Del",
                on_click: () => this.clearSelectionValues(),
            });
        }

        // 3. Row Insertion Group
        if (canMutateRows) {
            items.push({ divider: true });

            const insertSubmenu: MyContextMenuItem[] = [
                {
                    label: "Insert Row Above",
                    action: "insert-row-above",
                    icon: "fa fa-level-up",
                    on_click: () => this.insertRowAbove(rowIndex >= 0 ? rowIndex : undefined),
                },
                {
                    label: "Insert Row Below",
                    action: "insert-row-below",
                    icon: "fa fa-level-down",
                    on_click: () => this.insertRowBelow(rowIndex >= 0 ? rowIndex : undefined),
                },
            ];

            if (this.options.enable_hierarchy && row) {
                insertSubmenu.push(
                    {
                        label: "Add Child Row",
                        action: "add-child-row",
                        icon: "fa fa-indent",
                        on_click: () => this.addChildRow(rowIndex),
                    },
                    {
                        label: "Add Sibling Row",
                        action: "add-sibling-row",
                        icon: "fa fa-plus-square-o",
                        on_click: () => this.addSiblingRow(rowIndex),
                    }
                );
            }

            if (row) {
                insertSubmenu.push({
                    label: "Duplicate Row",
                    action: "duplicate-row",
                    icon: "fa fa-copy",
                    on_click: () => this.duplicateRow(rowIndex),
                });
            }

            items.push({
                label: "Insert Row",
                action: "insert-row-menu",
                icon: "fa fa-plus",
                submenu: insertSubmenu,
            });

            // 4. Delete Group
            const deleteSubmenu: MyContextMenuItem[] = [];
            if (row) {
                deleteSubmenu.push({
                    label: "Delete Row",
                    action: "delete-row",
                    icon: "fa fa-trash",
                    class: "is-danger",
                    on_click: () => this.deleteActiveRow(rowIndex),
                });
            }

            if (selectedRowCount > 1) {
                deleteSubmenu.push({
                    label: `Delete Selected Rows (${selectedRowCount})`,
                    action: "delete-selected-rows",
                    icon: "fa fa-trash",
                    class: "is-danger",
                    on_click: () => this.deleteActiveRow(),
                });
            }

            if (this.options.enable_hierarchy && row) {
                const indentField = this.options.indent_field || "indent";
                const parentIndent = Number(row[indentField]) || 0;
                const nextRow = this.filteredData[rowIndex + 1];
                const hasChildren = nextRow && (Number(nextRow[indentField]) || 0) > parentIndent;
                if (hasChildren) {
                    deleteSubmenu.push({
                        label: "Delete Child Rows",
                        action: "delete-child-rows",
                        icon: "fa fa-trash",
                        class: "is-danger",
                        on_click: () => this.deleteChildRows(rowIndex),
                    });
                }
            }

            if (this.data.length > 0) {
                deleteSubmenu.push({
                    label: `Delete All Rows (${this.data.length})`,
                    action: "delete-all-rows",
                    icon: "fa fa-trash-o",
                    class: "is-danger",
                    on_click: () => {
                        if (!this.isTableEditable()) return;
                        const locals = (typeof (window as any).frappe !== "undefined" && (window as any).locals) ? (window as any).locals : null;
                        if (locals && this.child_doctype && locals[this.child_doctype]) {
                            for (const r of this.data) {
                                if (r && r.name) delete locals[this.child_doctype][r.name];
                            }
                        }
                        this.data = [];
                        this.invalidateSearchCache();
                        if (this.frm && this.fieldname) {
                            this.frm.doc[this.fieldname] = [];
                            if (this.frm.dirty) this.frm.dirty();
                        }
                        this.recomputeHierarchy();
                        this.syncSpacer();
                        this.updateStats();
                        this.requestRender();
                    },
                });
            }

            if (deleteSubmenu.length > 0) {
                items.push({
                    label: "Delete",
                    action: "delete-menu",
                    icon: "fa fa-trash",
                    class: "is-danger",
                    submenu: deleteSubmenu,
                });
            }
        }

        // 5. Custom context menu items if provided via options
        if (typeof (this.options as any).context_menu_items === "function") {
            const custom = (this.options as any).context_menu_items({
                row,
                rowIndex,
                colIndex,
                column: col,
                selection: this.selection,
                defaultItems: items,
                table: this,
            });
            if (Array.isArray(custom)) {
                return custom;
            }
        } else if (Array.isArray((this.options as any).context_menu_items)) {
            items.push({ divider: true }, ...(this.options as any).context_menu_items);
        }

        return items;
    }

    public deleteActiveRow(targetRowIndex?: number): void {
        if (!this.isTableEditable()) return;
        let rMin = Math.min(this.selection.r1, this.selection.r2);
        let rMax = Math.max(this.selection.r1, this.selection.r2);

        if (targetRowIndex !== undefined && targetRowIndex >= 0 && targetRowIndex < this.filteredData.length) {
            if (rMin < 0 || rMax < 0 || targetRowIndex < rMin || targetRowIndex > rMax) {
                rMin = targetRowIndex;
                rMax = targetRowIndex;
            }
        } else if (rMin < 0 || rMin >= this.filteredData.length) {
            if (this.activeRow >= 0 && this.activeRow < this.filteredData.length) {
                rMin = this.activeRow;
                rMax = this.activeRow;
            } else {
                return;
            }
        }

        const indicesToDelete = new Set<number>();
        for (let r = rMin; r <= Math.min(rMax, this.filteredData.length - 1); r++) {
            const row = this.filteredData[r];
            if (!row) continue;
            const dataIdx = this.data.indexOf(row);
            if (dataIdx === -1) continue;

            indicesToDelete.add(dataIdx);

            // If hierarchy is enabled, also collect all descendant child rows in the subtree!
            if (this.options.enable_hierarchy) {
                const subtreeEnd = this.getSubtreeEndIndex(dataIdx);
                for (let childIdx = dataIdx + 1; childIdx < subtreeEnd; childIdx++) {
                    indicesToDelete.add(childIdx);
                }
            }
        }

        if (indicesToDelete.size === 0) return;

        const sortedIndices = Array.from(indicesToDelete).sort((a, b) => b - a);
        const rowsToDelete: any[] = [];
        const locals = (typeof (window as any).frappe !== "undefined" && (window as any).locals) ? (window as any).locals : null;

        for (const idx of sortedIndices) {
            const row = this.data[idx];
            if (!row) continue;
            rowsToDelete.push(row);
            this.data.splice(idx, 1);
            if (locals && row.doctype && row.name && locals[row.doctype]) {
                delete locals[row.doctype][row.name];
            }
            const rowKey = String(row[this.options.row_key_field || "name"] || row.name || row.row_name || idx);
            this.collapsedRowKeys.delete(rowKey);
        }

        if (this.frm && Array.isArray(this.frm.doc?.[this.fieldname])) {
            this.frm.doc[this.fieldname] = this.data;
            this.data.forEach((r, i) => { r.idx = i + 1; });
            if (typeof this.frm.dirty === "function") this.frm.dirty();
        }
        // Sync has_children flags after arbitrary row deletions
        const indentField = this.options.indent_field || "indent";
        const isGroupField = this.options.is_group_field || "is_group";
        for (let i = 0; i < this.data.length; i++) {
            const row = this.data[i];
            const indent = Number(row[indentField]) || 0;
            const next = this.data[i + 1];
            const hasChildren = !!(next && (Number(next[indentField]) || 0) > indent);
            row[isGroupField] = hasChildren ? 1 : 0;
            if (!hasChildren) {
                const k = String(row[this.options.row_key_field || "name"] || row.name || row.row_name || i);
                this.collapsedRowKeys.delete(k);
            }
        }

        this.syncDataToFrappeModel();
        this.invalidateSearchCache();

        this.recomputeHierarchy();
        this.syncSpacer();
        this.clearSelection();
        this.updateStats();
        this.requestRender();
        this.emit("delete-rows", { rows: rowsToDelete });
    }

    public exportCSV(): void {
        const headers = this.columns.map((c) => `"${c.label}"`).join(",");
        const rows = this.data.map((row) =>
            this.columns.map((c) => `"${String(row[c.fieldname] ?? "").replace(/"/g, '""')}"`).join(",")
        );
        const csvContent = "data:text/csv;charset=utf-8," + [headers, ...rows].join("\n");
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `${this.child_doctype || "child_table"}.csv`);
        document.body.appendChild(link);
        link.click();
        link.remove();
    }

    public isPointOverCellText(screenX: number, screenY: number, rowIdx: number, colIdx: number): boolean {
        if (rowIdx < 0 || rowIdx >= this.filteredData.length || colIdx < 0 || colIdx >= this.columns.length) {
            return false;
        }
        const col = this.columns[colIdx];
        const row = this.filteredData[rowIdx];
        if (!col || !row) return false;
        const rawVal = row[col.fieldname];
        if (rawVal == null || rawVal === "") return false;
        const text = this.formatValue(rawVal, col, row);
        if (!text) return false;

        const cellRect = this.getCellRect(rowIdx, colIdx);
        if (screenY < cellRect.y + 2 || screenY > cellRect.y + cellRect.h - 2) {
            return false;
        }

        const colAlign = this.getColAlign(col);
        this.ctx.save();
        this.ctx.font = "13px sans-serif";
        const totalW = this.ctx.measureText(text).width;
        this.ctx.restore();

        let textX = cellRect.x + 8;
        if (this.options.enable_hierarchy && colIdx === 0) {
            const meta = this.rowMeta.get(rowIdx);
            if (meta) {
                textX += (meta.indent || 0) * 16;
                if (meta.isGroup) textX += 16;
            }
        }
        if (colAlign === "right") {
            textX = cellRect.x + cellRect.w - 8 - totalW;
        } else if (colAlign === "center") {
            textX = cellRect.x + cellRect.w / 2 - totalW / 2;
        }

        return screenX >= textX - 4 && screenX <= textX + totalW + 4;
    }

    public isPointOverCheckbox(screenX: number, screenY: number, rowIdx: number, colIdx: number): boolean {
        if (rowIdx < 0 || rowIdx >= this.filteredData.length || colIdx < 0 || colIdx >= this.columns.length) {
            return false;
        }
        const col = this.columns[colIdx];
        if (col?.fieldtype !== "Check") return false;

        const cellRect = this.getCellRect(rowIdx, colIdx);
        const chkX = cellRect.x + cellRect.w / 2 - 7;
        const chkY = cellRect.y + this.rowHeight / 2 - 7;
        const boxSize = 14;
        const pad = 3;

        return (
            screenX >= chkX - pad &&
            screenX <= chkX + boxSize + pad &&
            screenY >= chkY - pad &&
            screenY <= chkY + boxSize + pad
        );
    }

    public getButtonRect(rowIdx: number, colIdx: number, btnLabel: string): { x: number; y: number; w: number; h: number } {
        const cellRect = this.getCellRect(rowIdx, colIdx);
        const btnH = Math.min(22, this.rowHeight - 6);
        const btnY = cellRect.y + (this.rowHeight - btnH) / 2;

        this.ctx.save();
        this.ctx.font = '500 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        const textW = this.ctx.measureText(btnLabel).width;
        this.ctx.restore();

        const idealW = textW + 20;
        const maxW = Math.max(16, cellRect.w - 8);
        const btnW = Math.max(32, Math.min(maxW, idealW));
        const btnX = cellRect.x + (cellRect.w - btnW) / 2;

        return { x: btnX, y: btnY, w: btnW, h: btnH };
    }

    public isPointOverButton(screenX: number, screenY: number, rowIdx: number, colIdx: number): boolean {
        if (rowIdx < 0 || rowIdx >= this.filteredData.length || colIdx < 0 || colIdx >= this.columns.length) {
            return false;
        }
        const col = this.columns[colIdx];
        if (col?.fieldtype !== "Button") return false;

        const row = this.filteredData[rowIdx];
        const btnLabel = String(row?.[col.fieldname] || col.label || col.fieldname || "Button");
        const rect = this.getButtonRect(rowIdx, colIdx, btnLabel);

        return (
            screenX >= rect.x &&
            screenX <= rect.x + rect.w &&
            screenY >= rect.y &&
            screenY <= rect.y + rect.h
        );
    }

    public triggerButtonClick(row: any, col: CanvasChildTableColumn): void {
        if (!row || !col) return;

        const cdt = row.doctype || this.child_doctype || (this.frm && this.fieldname && this.frm.get_docfield?.(this.fieldname)?.options);
        const cdn = row.name;

        // 1. Frappe script manager trigger
        if (this.frm?.script_manager) {
            try {
                this.frm.script_manager.trigger(col.fieldname, cdt, cdn);
                // Also trigger parent form handler if defined on parent doctype
                if (this.frm.doctype && cdt && cdt !== this.frm.doctype) {
                    const parentHandlers = (window as any).frappe?.ui?.form?.handlers?.[this.frm.doctype]?.[col.fieldname];
                    if (Array.isArray(parentHandlers) && parentHandlers.length > 0) {
                        this.frm.script_manager.trigger(col.fieldname, this.frm.doctype, cdn);
                    }
                }
            } catch (err) {
                console.warn("[CanvasChildTable] script_manager.trigger error:", err);
            }
        }

        // 2. Custom click handler on column
        if (typeof (col as any).click === "function") {
            try {
                (col as any).click(row, this.frm);
            } catch (err) {
                console.warn("[CanvasChildTable] col.click error:", err);
            }
        }

        // 3. Callback in options
        if (typeof (this.options as any).on_button_click === "function") {
            try {
                (this.options as any).on_button_click(col.fieldname, row, this.frm);
            } catch (err) {
                console.warn("[CanvasChildTable] on_button_click error:", err);
            }
        }

        // 4. Component event emit
        this.emit("button-click", { fieldname: col.fieldname, row, col, cdt, cdn });
    }

    public getRatingStars(value: any, maxStars: number): number {
        if (value === null || value === undefined || value === "") return 0;
        const num = Number(value);
        if (isNaN(num) || num <= 0) return 0;
        let stars = num;
        if (num <= 1 && maxStars > 1) {
            stars = num * maxStars;
        } else {
            stars = Math.min(num, maxStars);
        }
        return Math.max(0, Math.min(maxStars, Math.round(stars * 2) / 2));
    }

    public getRatingHit(screenX: number, screenY: number, rowIdx: number, colIdx: number): number | null {
        if (rowIdx < 0 || rowIdx >= this.filteredData.length || colIdx < 0 || colIdx >= this.columns.length) {
            return null;
        }
        const col = this.columns[colIdx];
        if (!col || col.fieldtype !== "Rating") return null;

        const cellRect = this.getCellRect(rowIdx, colIdx);
        if (screenY < cellRect.y || screenY > cellRect.y + cellRect.h) {
            return null;
        }

        const maxStars = parseInt(col.options as any) || 5;
        const starSize = 18;
        const starGap = 2;
        const totalW = maxStars * starSize + (maxStars - 1) * starGap;
        const colAlign = this.getColAlign(col);

        let startX = cellRect.x + 8;
        if (colAlign === "center") {
            startX = cellRect.x + (cellRect.w - totalW) / 2;
        } else if (colAlign === "right") {
            startX = cellRect.x + cellRect.w - 8 - totalW;
        }

        if (screenX < startX - 4 || screenX > startX + totalW + 4) {
            return null;
        }

        for (let i = 0; i < maxStars; i++) {
            const sX = startX + i * (starSize + starGap);
            const sW = starSize;
            if (screenX >= sX && screenX <= sX + sW + starGap) {
                if (screenX < sX + sW / 2) {
                    return i + 0.5;
                } else {
                    return i + 1;
                }
            }
        }

        if (screenX >= startX + totalW - 4) return maxStars;
        if (screenX <= startX + 4) return 0.5;

        return null;
    }

    public isPointOverRating(screenX: number, screenY: number, rowIdx: number, colIdx: number): boolean {
        return this.getRatingHit(screenX, screenY, rowIdx, colIdx) !== null;
    }

    public drawStar(
        ctx: CanvasRenderingContext2D,
        cx: number,
        cy: number,
        outerRadius: number,
        innerRadius: number
    ): void {
        let rot = (Math.PI / 2) * 3;
        let x = cx;
        let y = cy;
        const step = Math.PI / 5;

        ctx.beginPath();
        ctx.moveTo(cx, cy - outerRadius);
        for (let i = 0; i < 5; i++) {
            x = cx + Math.cos(rot) * outerRadius;
            y = cy + Math.sin(rot) * outerRadius;
            ctx.lineTo(x, y);
            rot += step;

            x = cx + Math.cos(rot) * innerRadius;
            y = cy + Math.sin(rot) * innerRadius;
            ctx.lineTo(x, y);
            rot += step;
        }
        ctx.lineTo(cx, cy - outerRadius);
        ctx.closePath();
    }

    public openLink(doctype: string, docname: string, e?: MouseEvent): void {
        if (!doctype || !docname) return;
        const frappe = (window as any).frappe;
        const slug = frappe?.router?.slug ? frappe.router.slug(doctype) : doctype.toLowerCase().replace(/ /g, "-");
        const url = `/app/${slug}/${encodeURIComponent(docname)}`;

        if (e && (e.ctrlKey || e.metaKey || e.button === 1)) {
            window.open(url, "_blank");
            return;
        }

        if (frappe?.set_route) {
            frappe.set_route("Form", doctype, docname);
        } else {
            window.open(url, "_blank");
        }
    }

    // --------------------------------------------------------------------------
    // Formatters & Currency Resolution
    // --------------------------------------------------------------------------

    public resolveCurrency(col?: CanvasChildTableColumn | null, row?: any): string {
        const activeFrm = this.frm || (window as any).cur_frm;

        // 1. Check options
        const options = typeof col?.options === "string" ? col.options.trim() : "";
        if (options) {
            if (row && row[options]) return String(row[options]);
            if (activeFrm?.doc && activeFrm.doc[options]) return String(activeFrm.doc[options]);
            if (!options.includes(":") && !options.includes(" ") && options.length <= 4) {
                return options;
            }
        }

        // 2. Check row currency
        if (row && row.currency) return String(row.currency);

        // 3. Check frm.doc.currency
        if (activeFrm?.doc && activeFrm.doc.currency) return String(activeFrm.doc.currency);

        // 4. Try resolveFieldCurrency from format.ts
        const resolved = resolveFieldCurrency(col as any, row);
        if (resolved) return resolved;

        // 5. Frappe boot default
        const frappe = (window as any).frappe;
        return frappe?.boot?.sysdefaults?.currency || "USD";
    }

    public formatValue(value: any, col: CanvasChildTableColumn, row?: any): string {
        if (col.fieldtype === "Button") {
            return String(value || col.label || col.fieldname || "Button");
        }

        if (value === null || value === undefined || value === "") {
            return "";
        }

        if (typeof col.format === "function") {
            try {
                const formatted = col.format(value, row, col);
                if (formatted != null) return String(formatted);
            } catch (e) {
                console.warn("[CanvasChildTable] Custom format error:", e);
            }
        }
        if (typeof col.formatter === "function") {
            try {
                const formatted = col.formatter(value, row, col);
                if (formatted != null) return String(formatted);
            } catch (e) {
                console.warn("[CanvasChildTable] Custom formatter error:", e);
            }
        }

        const fieldtype = col.fieldtype || "Data";

        if (fieldtype === "Signature") {
            return value ? "[Signature]" : "";
        }

        if (fieldtype === "Password") {
            return value ? "••••••••" : "";
        }

        if (fieldtype === "Icon") {
            return String(value || "");
        }

        if (fieldtype === "Rating") {
            const maxStars = parseInt(col.options as any) || 5;
            const stars = this.getRatingStars(value, maxStars);
            return stars > 0 ? `${stars}/${maxStars}` : "";
        }

        if (fieldtype === "Check") {
            return value ? "1" : "0";
        }

        if (fieldtype === "Select") {
            return String(value);
        }

        if (
            fieldtype === "Text" ||
            fieldtype === "Small Text" ||
            fieldtype === "Long Text" ||
            fieldtype === "Code" ||
            fieldtype === "JSON" ||
            fieldtype === "Markdown Editor" ||
            fieldtype === "HTML Editor"
        ) {
            return String(value).replace(/[\r\n]+/g, " ");
        }

        const frappe = (window as any).frappe;
        const activeFrm = this.frm || (window as any).cur_frm;
        const doc = row || activeFrm?.doc;
        const colPrecision = col.precision != null
            ? (typeof (window as any).cint === "function" ? (window as any).cint(col.precision) : Number(col.precision))
            : undefined;

        // Currency formatting via Frappe number_format.js / frappe.format
        if (fieldtype === "Currency") {
            const currency = this.resolveCurrency(col, row);
            const formatCurrencyFn = (window as any).format_currency;
            if (typeof formatCurrencyFn === "function") {
                let prec = colPrecision;
                if (prec === undefined) {
                    const sysPrec = frappe?.boot?.sysdefaults?.currency_precision;
                    if (sysPrec != null && sysPrec !== "") {
                        prec = typeof (window as any).cint === "function"
                            ? (window as any).cint(sysPrec)
                            : Number(sysPrec);
                    }
                }
                return formatCurrencyFn(value, currency, prec);
            }
            if (frappe?.format) {
                try {
                    const df = {
                        ...col,
                        parent: this.child_doctype || row?.doctype || activeFrm?.doc?.doctype,
                        options: col.options || currency,
                        precision: colPrecision,
                        formatter: undefined,
                    };
                    const formatted = frappe.format(value, df, { only_value: true }, doc);
                    if (formatted != null) return getOnlyText(formatted);
                } catch { }
            }
            return `$${Number(value || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        }

        // Float formatting via Frappe core formatters / number_format.js
        if (fieldtype === "Float") {
            if (col.options && typeof col.options === "string" && col.options.trim()) {
                const currency = this.resolveCurrency(col, row);
                const formatCurrencyFn = (window as any).format_currency;
                if (typeof formatCurrencyFn === "function") {
                    return formatCurrencyFn(value, currency, colPrecision);
                }
            }

            let precision = colPrecision;
            if (precision === undefined) {
                if (typeof frappe?.meta?.get_field_precision === "function") {
                    precision = frappe.meta.get_field_precision(col, doc);
                }
                if (precision == null) {
                    const sysFloatPrec = frappe?.boot?.sysdefaults?.float_precision ?? frappe?.defaults?.get_default?.("float_precision");
                    precision = sysFloatPrec != null && sysFloatPrec !== ""
                        ? ((window as any).cint?.(sysFloatPrec) ?? Number(sysFloatPrec))
                        : 2;
                }
            }

            if (frappe?.format) {
                try {
                    const df = {
                        ...col,
                        parent: this.child_doctype || row?.doctype || activeFrm?.doc?.doctype,
                        precision: precision,
                        formatter: undefined,
                    };
                    const formatted = frappe.format(value, df, { only_value: true, always_show_decimals: true }, doc);
                    if (formatted != null) return getOnlyText(formatted);
                } catch { }
            }
            const formatNumberFn = (window as any).format_number;
            if (typeof formatNumberFn === "function") {
                return formatNumberFn(value, null, precision);
            }
            return Number(value || 0).toLocaleString(undefined, {
                minimumFractionDigits: precision ?? 2,
                maximumFractionDigits: precision ?? 2,
            });
        }

        // Int formatting via Frappe cint / formatters
        if (fieldtype === "Int") {
            if (frappe?.format) {
                try {
                    const df = {
                        ...col,
                        parent: this.child_doctype || row?.doctype || activeFrm?.doc?.doctype,
                        formatter: undefined,
                    };
                    const formatted = frappe.format(value, df, { only_value: true }, doc);
                    if (formatted != null) return getOnlyText(formatted);
                } catch { }
            }
            const cintFn = (window as any).cint;
            if (typeof cintFn === "function") {
                return String(cintFn(value));
            }
            return String(parseInt(value, 10) || 0);
        }

        // Percent formatting via Frappe core formatters / number_format.js
        if (fieldtype === "Percent") {
            if (frappe?.format) {
                try {
                    const df = {
                        ...col,
                        parent: this.child_doctype || row?.doctype || activeFrm?.doc?.doctype,
                        precision: colPrecision,
                        formatter: undefined,
                    };
                    const formatted = frappe.format(value, df, { only_value: true }, doc);
                    if (formatted != null) return getOnlyText(formatted);
                } catch { }
            }
            const formatNumberFn = (window as any).format_number;
            if (typeof formatNumberFn === "function") {
                return formatNumberFn(value, null, colPrecision || 2) + "%";
            }
            return `${Number(value) || 0}%`;
        }

        // Date formatting via Frappe datetime
        if (fieldtype === "Date") {
            if (frappe?.datetime?.str_to_user) {
                const formatted = frappe.datetime.str_to_user(value, false, true);
                if (formatted && formatted !== "Invalid date") {
                    return formatted;
                }
            }
            if (frappe?.format) {
                try {
                    const df = {
                        ...col,
                        parent: this.child_doctype || row?.doctype || activeFrm?.doc?.doctype,
                        formatter: undefined,
                    };
                    const formatted = frappe.format(value, df, { only_value: true }, doc);
                    if (formatted != null) return getOnlyText(formatted);
                } catch { }
            }
            return String(value);
        }

        // Datetime formatting via Frappe datetime
        if (fieldtype === "Datetime") {
            if (frappe?.datetime?.str_to_user) {
                const formatted = frappe.datetime.str_to_user(value);
                if (formatted && formatted !== "Invalid date") {
                    return formatted;
                }
            }
            if (frappe?.format) {
                try {
                    const df = {
                        ...col,
                        parent: this.child_doctype || row?.doctype || activeFrm?.doc?.doctype,
                        formatter: undefined,
                    };
                    const formatted = frappe.format(value, df, { only_value: true }, doc);
                    if (formatted != null) return getOnlyText(formatted);
                } catch { }
            }
            return String(value);
        }

        // Time formatting via Frappe datetime
        if (fieldtype === "Time") {
            if (frappe?.datetime?.str_to_user) {
                const formatted = frappe.datetime.str_to_user(value, true);
                if (formatted && formatted !== "Invalid date") {
                    return formatted;
                }
            }
            if (frappe?.format) {
                try {
                    const df = {
                        ...col,
                        parent: this.child_doctype || row?.doctype || activeFrm?.doc?.doctype,
                        formatter: undefined,
                    };
                    const formatted = frappe.format(value, df, { only_value: true }, doc);
                    if (formatted != null) return getOnlyText(formatted);
                } catch { }
            }
            return String(value);
        }

        // General Frappe core formatter fallback (Duration, Rating, Link, Data, etc.)
        if (frappe?.format) {
            try {
                const df = {
                    ...col,
                    parent: this.child_doctype || row?.doctype || activeFrm?.doc?.doctype,
                    formatter: undefined,
                };
                const formatted = frappe.format(value, df, { only_value: true }, doc);
                if (formatted != null) {
                    return getOnlyText(formatted);
                }
            } catch { }
        }

        return String(value);
    }

    private drawHighlightedText(
        text: string,
        startX: number,
        centerY: number,
        colAlign: "left" | "center" | "right",
        cellLeft: number,
        cellWidth: number,
        textColor: string,
        colIndex: number = -1,
        isActiveMatch: boolean = false
    ): { textX: number; totalW: number } {
        const padding = 8;
        let maxAvailableW = 0;
        if (colAlign === "right" || colAlign === "center") {
            maxAvailableW = Math.max(0, cellWidth - padding * 2);
        } else {
            maxAvailableW = Math.max(0, cellLeft + cellWidth - padding - startX);
        }

        const originalW = this.ctx.measureText(text).width;
        const displayText = (maxAvailableW > 0 && originalW > maxAvailableW)
            ? getEllipsisText(this.ctx, text, maxAvailableW)
            : text;

        const totalW = this.ctx.measureText(displayText).width;

        let textX = startX;
        if (colAlign === "right") {
            textX = cellLeft + cellWidth - padding - totalW;
        } else if (colAlign === "center") {
            textX = cellLeft + cellWidth / 2 - totalW / 2;
        }

        const matchers = this.getCellMatchers(colIndex);
        const matches: { index: number; length: number }[] = [];
        for (const matcher of matchers) {
            matcher.lastIndex = 0;
            let match: RegExpExecArray | null;
            while ((match = matcher.exec(displayText)) !== null) {
                const start = match.index;
                const end = start + match[0].length;
                if (!matches.some((m) => start < m.index + m.length && end > m.index)) {
                    matches.push({ index: start, length: match[0].length });
                }
                if (match[0].length === 0) {
                    matcher.lastIndex++;
                }
            }
        }

        if (matches.length > 0) {
                const theme = this.getThemeColors();
                this.ctx.save();
                if (isActiveMatch) {
                    this.ctx.fillStyle = theme.highlightActiveBg;
                    this.ctx.strokeStyle = theme.highlightActiveBorder;
                    this.ctx.lineWidth = 1.5;
                } else {
                    this.ctx.fillStyle = theme.highlightMatchBg;
                    this.ctx.strokeStyle = theme.highlightMatchBorder;
                    this.ctx.lineWidth = 1;
                }

                const highlightH = 17;
                const highlightY = centerY - highlightH / 2;

                for (const m of matches) {
                    const beforeW = this.ctx.measureText(displayText.slice(0, m.index)).width;
                    const matchW = this.ctx.measureText(displayText.slice(m.index, m.index + m.length)).width;
                    const matchX = textX + beforeW;

                    if (matchX > cellLeft + cellWidth) break;

                    if (typeof (this.ctx as any).roundRect === "function") {
                        this.ctx.beginPath();
                        (this.ctx as any).roundRect(matchX - 1, highlightY, matchW + 2, highlightH, 3);
                        this.ctx.fill();
                        this.ctx.stroke();
                    } else {
                        this.ctx.fillRect(matchX - 1, highlightY, matchW + 2, highlightH);
                        this.ctx.strokeRect(matchX - 1, highlightY, matchW + 2, highlightH);
                    }
                }
                this.ctx.restore();
        }

        this.ctx.fillStyle = textColor;
        this.ctx.textAlign = "left";
        this.ctx.textBaseline = "middle";
        this.ctx.fillText(displayText, textX, centerY);
        return { textX, totalW };
    }

    // --------------------------------------------------------------------------
    // Canvas Render Engine
    // --------------------------------------------------------------------------

    public requestRender(): void {
        if (!this.renderScheduled) {
            this.renderScheduled = true;
            requestAnimationFrame((now) => this.render(now));
        }
    }

    private drawChevron(
        x: number,
        y: number,
        direction: "right" | "down",
        isHovered: boolean = false
    ): void {
        const theme = this.getThemeColors();
        this.ctx.save();

        if (isHovered) {
            this.ctx.fillStyle = theme.chevronHoverBg;
            this.ctx.beginPath();
            if (typeof (this.ctx as any).roundRect === "function") {
                (this.ctx as any).roundRect(x - 7, y - 7, 14, 14, 3);
            } else {
                this.ctx.rect(x - 7, y - 7, 14, 14);
            }
            this.ctx.fill();
        }

        this.ctx.strokeStyle = isHovered ? theme.chevronHoverColor : theme.chevronColor;
        this.ctx.lineWidth = 1.6;
        this.ctx.lineCap = "round";
        this.ctx.lineJoin = "round";
        this.ctx.beginPath();
        if (direction === "down") {
            // fa-chevron-down
            this.ctx.moveTo(x - 3.5, y - 1.5);
            this.ctx.lineTo(x, y + 2);
            this.ctx.lineTo(x + 3.5, y - 1.5);
        } else {
            // fa-chevron-right
            this.ctx.moveTo(x - 1.5, y - 3.5);
            this.ctx.lineTo(x + 2, y);
            this.ctx.lineTo(x - 1.5, y + 3.5);
        }
        this.ctx.stroke();
        this.ctx.restore();
    }

    private getIconImage(iconName: string, isDark: boolean): HTMLImageElement | null {
        if (!iconName) return null;
        const key = `icon:${iconName}:${isDark ? "dark" : "light"}`;
        if (this.imageCache.has(key)) {
            return this.imageCache.get(key) || null;
        }

        const symbolId = iconName.startsWith("es-") ? iconName : "icon-" + iconName;
        let symbolEl = document.getElementById(symbolId);
        if (!symbolEl) {
            symbolEl = document.getElementById(iconName) || document.getElementById("icon-" + iconName);
        }
        if (!symbolEl) {
            return null;
        }

        const viewBox = symbolEl.getAttribute("viewBox") || "0 0 24 24";
        const strokeColor = isDark ? "#cbd5e1" : "#475569";
        const inner = symbolEl.innerHTML.replace(/currentColor/g, strokeColor);

        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="16" height="16" fill="none" stroke="${strokeColor}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
        const dataUri = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);

        const img = new Image();
        img.onload = () => {
            this.imageCache.set(key, img);
            this.requestRender();
        };
        img.onerror = () => {
            this.imageCache.set(key, null as any);
        };
        img.src = dataUri;
        this.imageCache.set(key, img);
        return img;
    }

    private renderCell(
        r: number,
        c: number,
        row: any,
        meta: any,
        curX: number,
        curY: number,
        cw: number
    ): void {
        const isDark = this.isDarkMode();
        const theme = this.getThemeColors(isDark);
        const col = this.columns[c];
        const val = row ? row[col.fieldname] : "";
        const dec = col.cell_decorator?.body
            ? evaluateCanvasDecorator(col.cell_decorator.body, "body", {
                table: this,
                row,
                col,
                value: val,
                rowIndex: r,
                colIndex: c,
            })
            : null;

        // Row background (e.g. decorator, zebra striping, or group row)
        if (dec?.bg && dec.bg !== "transparent") {
            this.ctx.fillStyle = dec.bg;
            this.ctx.fillRect(curX, curY, cw, this.rowHeight);
        } else if (r % 2 === 1) {
            this.ctx.fillStyle = theme.rowOddBg;
            this.ctx.fillRect(curX, curY, cw, this.rowHeight);
        } else {
            this.ctx.fillStyle = theme.rowEvenBg;
            this.ctx.fillRect(curX, curY, cw, this.rowHeight);
        }

        // Grid border
        this.ctx.strokeStyle = dec?.borderColor || theme.gridBorder;
        this.ctx.lineWidth = dec?.borderWidth != null ? dec.borderWidth : 1;
        this.ctx.strokeRect(curX - 0.5, curY - 0.5, cw, this.rowHeight);
        this.ctx.lineWidth = 1;

        // Cell content
        const isEmpty = val === null || val === undefined || val === "";
        let text = !isEmpty ? this.formatValue(val, col, row) : "";

        this.ctx.save();
        this.ctx.beginPath();
        this.ctx.rect(curX + 2, curY, cw - 4, this.rowHeight);
        this.ctx.clip();

        // Draw Checkbox
        if (col.fieldtype === "Check") {
            const isChecked = Boolean(val);
            const chkX = curX + cw / 2 - 7;
            const chkY = curY + this.rowHeight / 2 - 7;
            this.ctx.fillStyle = isChecked ? theme.checkboxCheckedBg : theme.checkboxBg;
            this.ctx.strokeStyle = isChecked ? theme.checkboxCheckedBg : theme.checkboxBorder;
            this.ctx.lineWidth = 1.5;
            this.ctx.fillRect(chkX, chkY, 14, 14);
            this.ctx.strokeRect(chkX, chkY, 14, 14);
            if (isChecked) {
                this.ctx.fillStyle = theme.checkboxCheckmark;
                this.ctx.font = "bold 10px sans-serif";
                this.ctx.textAlign = "center";
                this.ctx.fillText("✓", chkX + 7, chkY + 7);
            }
        } else if (col.fieldtype === "Select") {
            const opts = parseSelectOptions(col.options);
            const rawStr = isEmpty ? "" : String(val);
            const matchedOpt = opts.find((o) => o.value === rawStr);
            const displayLabel = rawStr === "" ? "" : (matchedOpt ? matchedOpt.label : rawStr);
            const pillColors = getSelectPillColors(col as any, val, opts, isDark);

            const pillH = Math.min(22, this.rowHeight - 6);
            const pillY = curY + (this.rowHeight - pillH) / 2;
            const pillPadX = 6;
            const pillX = curX + pillPadX;
            const pillW = Math.max(20, cw - pillPadX * 2);

            if (displayLabel) {
                // 1. Draw rounded rectangle pill background
                this.ctx.save();
                this.ctx.fillStyle = pillColors.bg;
                this.ctx.beginPath();
                if (typeof (this.ctx as any).roundRect === "function") {
                    (this.ctx as any).roundRect(pillX, pillY, pillW, pillH, 9999);
                } else {
                    const radius = pillH / 2;
                    this.ctx.moveTo(pillX + radius, pillY);
                    this.ctx.lineTo(pillX + pillW - radius, pillY);
                    this.ctx.arc(pillX + pillW - radius, pillY + radius, radius, -Math.PI / 2, Math.PI / 2);
                    this.ctx.lineTo(pillX + radius, pillY + pillH);
                    this.ctx.arc(pillX + radius, pillY + radius, radius, Math.PI / 2, -Math.PI / 2);
                }
                this.ctx.closePath();
                this.ctx.fill();

                // 2. Text & Chevron Arrow inside pill
                this.ctx.save();
                this.ctx.beginPath();
                this.ctx.rect(pillX + 2, pillY, pillW - 4, pillH);
                this.ctx.clip();

                this.ctx.font = '500 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
                this.ctx.fillStyle = pillColors.color;
                this.ctx.textAlign = "left";
                this.ctx.textBaseline = "middle";

                const arrowW = 12;
                const textAvailableW = Math.max(0, pillW - 14 - arrowW);
                const textStartX = pillX + 8;
                const centerY = pillY + pillH / 2;
                const pillDisplay = getEllipsisText(this.ctx, displayLabel, textAvailableW);

                const isActiveMatch = this.isActiveCellMatch(r, c);

                const matchers = this.getCellMatchers(c);
                const pillMatches: { index: number; length: number }[] = [];
                for (const matcher of matchers) {
                    matcher.lastIndex = 0;
                    let match: RegExpExecArray | null;
                    while ((match = matcher.exec(pillDisplay)) !== null) {
                        const start = match.index;
                        const end = start + match[0].length;
                        if (!pillMatches.some((m) => start < m.index + m.length && end > m.index)) {
                            pillMatches.push({ index: start, length: match[0].length });
                        }
                        if (match[0].length === 0) matcher.lastIndex++;
                    }
                }

                if (pillMatches.length > 0) {
                        this.ctx.save();
                        if (isActiveMatch) {
                            this.ctx.fillStyle = theme.highlightActiveBg;
                            this.ctx.strokeStyle = theme.highlightActiveBorder;
                            this.ctx.lineWidth = 1.5;
                        } else {
                            this.ctx.fillStyle = theme.highlightMatchBg;
                            this.ctx.strokeStyle = theme.highlightMatchBorder;
                            this.ctx.lineWidth = 1;
                        }
                        const hlH = Math.min(16, pillH - 4);
                        const hlY = centerY - hlH / 2;

                        for (const m of pillMatches) {
                            const beforeW = this.ctx.measureText(pillDisplay.slice(0, m.index)).width;
                            const matchW = this.ctx.measureText(pillDisplay.slice(m.index, m.index + m.length)).width;
                            const matchX = textStartX + beforeW;
                            if (matchX + matchW <= textStartX + textAvailableW + 4) {
                                if (typeof (this.ctx as any).roundRect === "function") {
                                    this.ctx.beginPath();
                                    (this.ctx as any).roundRect(matchX - 1, hlY, matchW + 2, hlH, 2);
                                    this.ctx.fill();
                                    this.ctx.stroke();
                                } else {
                                    this.ctx.fillRect(matchX - 1, hlY, matchW + 2, hlH);
                                    this.ctx.strokeRect(matchX - 1, hlY, matchW + 2, hlH);
                                }
                            }
                        }
                        this.ctx.restore();
                    }

                this.ctx.fillText(pillDisplay, textStartX, centerY);

                // Draw dropdown arrow triangle ▾
                const arrowX = pillX + pillW - 10;
                this.ctx.beginPath();
                this.ctx.moveTo(arrowX - 3.5, centerY - 1.5);
                this.ctx.lineTo(arrowX + 3.5, centerY - 1.5);
                this.ctx.lineTo(arrowX, centerY + 2.5);
                this.ctx.closePath();
                this.ctx.fillStyle = pillColors.color;
                this.ctx.globalAlpha = 0.8;
                this.ctx.fill();

                this.ctx.restore();
                this.ctx.restore();
            } else {
                // Empty Select cell
                const placeholder = col.placeholder || "";
                if (placeholder) {
                    this.ctx.fillStyle = theme.placeholderColor;
                    this.ctx.font = '12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
                    this.ctx.textAlign = "left";
                    this.ctx.textBaseline = "middle";
                    this.ctx.fillText(placeholder, curX + 8, curY + this.rowHeight / 2);
                }
                const centerY = curY + this.rowHeight / 2;
                const arrowX = curX + cw - 12;
                this.ctx.beginPath();
                this.ctx.moveTo(arrowX - 3, centerY - 1.5);
                this.ctx.lineTo(arrowX + 3, centerY - 1.5);
                this.ctx.lineTo(arrowX, centerY + 2);
                this.ctx.closePath();
                this.ctx.fillStyle = theme.textMuted;
                this.ctx.globalAlpha = 0.6;
                this.ctx.fill();
                this.ctx.globalAlpha = 1.0;
            }
        } else if (col.fieldtype === "Button") {
            const btnLabel = String(row?.[col.fieldname] || col.label || col.fieldname || "Button");
            const btnH = Math.min(22, this.rowHeight - 6);
            const btnY = curY + (this.rowHeight - btnH) / 2;

            this.ctx.font = '500 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
            const textW = this.ctx.measureText(btnLabel).width;
            const idealW = textW + 20;
            const maxW = Math.max(16, cw - 8);
            const btnW = Math.max(32, Math.min(maxW, idealW));
            const btnX = curX + (cw - btnW) / 2;

            const isEditable = this.isCellEditable(r, c);
            const isHover = isEditable && this.hoverButtonCell?.row === r && this.hoverButtonCell?.col === c;
            const isActive = isEditable && this.activeButtonCell?.row === r && this.activeButtonCell?.col === c;

            this.ctx.save();
            this.ctx.fillStyle = !isEditable
                ? (isDark ? "#1e293b" : "#f1f5f9")
                : (isActive ? theme.buttonActiveBg : (isHover ? theme.buttonHoverBg : theme.buttonBg));
            this.ctx.strokeStyle = !isEditable
                ? (isDark ? "#334155" : "#e2e8f0")
                : theme.buttonBorder;
            this.ctx.lineWidth = 1;

            const radius = 4;
            this.ctx.beginPath();
            if (typeof (this.ctx as any).roundRect === "function") {
                (this.ctx as any).roundRect(btnX, btnY, btnW, btnH, radius);
            } else {
                this.ctx.rect(btnX, btnY, btnW, btnH);
            }
            this.ctx.fill();
            this.ctx.stroke();

            // Button label
            this.ctx.beginPath();
            this.ctx.rect(btnX + 2, btnY, btnW - 4, btnH);
            this.ctx.clip();

            this.ctx.fillStyle = !isEditable ? theme.textMuted : theme.buttonText;
            this.ctx.textAlign = "center";
            this.ctx.textBaseline = "middle";
            const displayBtnText = getEllipsisText(this.ctx, btnLabel, Math.max(0, btnW - 8));
            this.ctx.fillText(displayBtnText, btnX + btnW / 2, btnY + btnH / 2);

            this.ctx.restore();
        } else if (col.fieldtype === "Signature") {
            const hasSig = typeof val === "string" && (val.startsWith("data:image/") || val.startsWith("http://") || val.startsWith("https://") || val.startsWith("/"));
            if (hasSig) {
                let img = this.imageCache.get(val);
                if (!img) {
                    img = new Image();
                    img.crossOrigin = "anonymous";
                    img.onload = () => {
                        this.imageCache.set(val, img!);
                        this.requestRender();
                    };
                    img.onerror = () => {
                        this.imageCache.set(val, null as any);
                    };
                    img.src = val;
                    this.imageCache.set(val, img);
                }

                if (img && img.complete && img.naturalWidth > 0) {
                    const pad = 4;
                    const maxW = Math.max(10, cw - pad * 2);
                    const maxH = Math.max(10, this.rowHeight - pad * 2);

                    const aspect = img.naturalWidth / img.naturalHeight;
                    let renderW = maxW;
                    let renderH = maxW / aspect;
                    if (renderH > maxH) {
                        renderH = maxH;
                        renderW = maxH * aspect;
                    }

                    const imgX = curX + (cw - renderW) / 2;
                    const imgY = curY + (this.rowHeight - renderH) / 2;

                    this.ctx.save();
                    this.ctx.beginPath();
                    this.ctx.rect(curX + 2, curY + 2, cw - 4, this.rowHeight - 4);
                    this.ctx.clip();

                    if (isDark) {
                        this.ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
                        const radius = 2;
                        this.ctx.beginPath();
                        if (typeof (this.ctx as any).roundRect === "function") {
                            (this.ctx as any).roundRect(imgX - 2, imgY - 1, renderW + 4, renderH + 2, radius);
                        } else {
                            this.ctx.rect(imgX - 2, imgY - 1, renderW + 4, renderH + 2);
                        }
                        this.ctx.fill();
                    }

                    this.ctx.drawImage(img, imgX, imgY, renderW, renderH);
                    this.ctx.restore();
                }
            } else {
                const placeholder = col.placeholder || "";
                if (placeholder) {
                    this.ctx.fillStyle = theme.placeholderColor;
                    this.ctx.font = '12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
                    this.ctx.textAlign = "center";
                    this.ctx.textBaseline = "middle";
                    this.ctx.fillText(placeholder, curX + cw / 2, curY + this.rowHeight / 2);
                }
            }
        } else if (col.fieldtype === "Phone") {
            const raw = String(val ?? "").trim();
            if (!raw) {
                const placeholder = col.placeholder || "";
                if (placeholder) {
                    this.ctx.fillStyle = theme.placeholderColor;
                    this.ctx.font = '12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
                    this.ctx.textAlign = "left";
                    this.ctx.textBaseline = "middle";
                    this.ctx.fillText(placeholder, curX + 8, curY + this.rowHeight / 2);
                }
            } else {
                const parsed = parsePhoneDisplay(raw);
                const flagCode = parsed.countryCode ? parsed.countryCode.toLowerCase() : "";
                let textX = curX + 8;
                const centerY = curY + this.rowHeight / 2;

                // Draw Flag if country code found
                if (flagCode) {
                    const flagW = 20;
                    const flagH = 14;
                    const flagY = curY + (this.rowHeight - flagH) / 2;
                    const flagPngUrl = `https://flagcdn.com/w40/${flagCode}.png`;
                    const flagSvgUrl = `https://flagcdn.com/${flagCode}.svg`;

                    let img = this.imageCache.get(flagPngUrl);
                    if (!img) {
                        img = new Image();
                        img.crossOrigin = "anonymous";
                        img.onload = () => {
                            this.imageCache.set(flagPngUrl, img!);
                            this.requestRender();
                        };
                        img.onerror = () => {
                            const svgImg = new Image();
                            svgImg.crossOrigin = "anonymous";
                            svgImg.onload = () => {
                                this.imageCache.set(flagPngUrl, svgImg);
                                this.requestRender();
                            };
                            svgImg.src = flagSvgUrl;
                        };
                        img.src = flagPngUrl;
                        this.imageCache.set(flagPngUrl, img);
                    }

                    if (img && img.complete && (img.naturalWidth > 0 || img.width > 0)) {
                        this.ctx.save();
                        const radius = 2;
                        this.ctx.beginPath();
                        if (typeof (this.ctx as any).roundRect === "function") {
                            (this.ctx as any).roundRect(textX, flagY, flagW, flagH, radius);
                        } else {
                            this.ctx.rect(textX, flagY, flagW, flagH);
                        }
                        this.ctx.clip();
                        this.ctx.drawImage(img, textX, flagY, flagW, flagH);
                        this.ctx.restore();
                    } else {
                        this.ctx.save();
                        this.ctx.fillStyle = isDark ? "#334155" : "#e2e8f0";
                        this.ctx.beginPath();
                        if (typeof (this.ctx as any).roundRect === "function") {
                            (this.ctx as any).roundRect(textX, flagY, flagW, flagH, 2);
                        } else {
                            this.ctx.rect(textX, flagY, flagW, flagH);
                        }
                        this.ctx.fill();
                        this.ctx.restore();
                    }
                    textX += flagW + 6;
                }

                this.ctx.font = '12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
                this.ctx.textBaseline = "middle";

                // Draw ISD code (e.g. +855 )
                if (parsed.isd) {
                    this.ctx.fillStyle = isDark ? "#94a3b8" : "#64748b";
                    this.ctx.textAlign = "left";
                    const isdText = parsed.isd + " ";
                    this.ctx.fillText(isdText, textX, centerY);
                    textX += this.ctx.measureText(isdText).width;
                }

                // Draw phone number
                const numText = parsed.number || (parsed.isd ? "" : raw);
                if (numText) {
                    this.ctx.fillStyle = theme.textColor;
                    this.ctx.textAlign = "left";
                    const availableW = Math.max(0, curX + cw - 8 - textX);
                    const displayNum = getEllipsisText(this.ctx, numText, availableW);
                    this.ctx.fillText(displayNum, textX, centerY);
                }
            }
        } else if (col.fieldtype === "Icon") {
            const raw = String(val ?? "").trim();
            if (!raw) {
                const placeholder = col.placeholder || "";
                if (placeholder) {
                    this.ctx.fillStyle = theme.placeholderColor;
                    this.ctx.font = '12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
                    this.ctx.textAlign = "left";
                    this.ctx.textBaseline = "middle";
                    this.ctx.fillText(placeholder, curX + 8, curY + this.rowHeight / 2);
                }
            } else {
                const iconSize = 16;
                const iconX = curX + 8;
                const iconY = curY + (this.rowHeight - iconSize) / 2;
                const img = this.getIconImage(raw, isDark);

                if (img && img.complete && (img.naturalWidth > 0 || img.width > 0)) {
                    this.ctx.drawImage(img, iconX, iconY, iconSize, iconSize);
                }

                const textX = iconX + iconSize + 6;
                const textColor = dec?.color || theme.textColor;
                const colAlign = this.getColAlign(col);

                this.ctx.font = '13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
                this.ctx.textBaseline = "middle";

                const isActiveMatch = this.isActiveCellMatch(r, c);

                this.drawHighlightedText(
                    raw,
                    textX,
                    curY + this.rowHeight / 2,
                    colAlign,
                    curX,
                    cw,
                    textColor,
                    c,
                    isActiveMatch
                );
            }
        } else if (col.fieldtype === "Rating") {
            const maxStars = parseInt(col.options as any) || 5;
            const currentStars = this.getRatingStars(val, maxStars);
            const isHoverCell = this.hoverRatingCell?.row === r && this.hoverRatingCell?.col === c;
            const hoverStars = isHoverCell && this.hoverRatingCell ? this.hoverRatingCell.stars : 0;
            const effectiveStars = hoverStars > 0 ? hoverStars : currentStars;

            const starSize = 18;
            const starGap = 2;
            const totalW = maxStars * starSize + (maxStars - 1) * starGap;
            const colAlign = this.getColAlign(col);

            let startX = curX + 8;
            if (colAlign === "center") {
                startX = curX + (cw - totalW) / 2;
            } else if (colAlign === "right") {
                startX = curX + cw - 8 - totalW;
            }
            const starY = curY + (this.rowHeight - starSize) / 2;
            const scale = starSize / 24;

            // Exact Frappe theme colors (Frappe --yellow-300: #f5e171, --gray-300: #e2e2e2)
            const activeColor = "#f5e171";
            const hoverColor = "#fde047";
            const emptyColor = isDark ? "#475569" : "#e2e2e2";

            for (let i = 0; i < maxStars; i++) {
                const starX = startX + i * (starSize + starGap);
                const starVal = i + 1;
                const isLeftActive = effectiveStars >= starVal - 0.5;
                const isRightActive = effectiveStars >= starVal;
                const isHovered = hoverStars > 0 && hoverStars >= starVal - 0.5;

                const leftColor = isLeftActive ? (isHovered ? hoverColor : activeColor) : emptyColor;
                const rightColor = isRightActive ? (isHovered ? hoverColor : activeColor) : emptyColor;

                this.ctx.save();
                this.ctx.translate(starX, starY);
                this.ctx.scale(scale, scale);

                // Left half (Frappe exact star geometry)
                this.ctx.fillStyle = leftColor;
                this.ctx.strokeStyle = leftColor;
                this.ctx.lineWidth = 1;
                if (FRAPPE_STAR_LEFT_PATH) {
                    this.ctx.fill(FRAPPE_STAR_LEFT_PATH);
                    this.ctx.stroke(FRAPPE_STAR_LEFT_PATH);
                }

                // Right half (Frappe exact star geometry)
                this.ctx.fillStyle = rightColor;
                this.ctx.strokeStyle = rightColor;
                this.ctx.lineWidth = 1;
                if (FRAPPE_STAR_RIGHT_PATH) {
                    this.ctx.fill(FRAPPE_STAR_RIGHT_PATH);
                    this.ctx.stroke(FRAPPE_STAR_RIGHT_PATH);
                }

                this.ctx.restore();
            }
        } else {
            // Other fields (Date, Currency, Data, etc.)
            const colAlign = this.getColAlign(col);
            // Draw Hierarchy Indent & Chevron Toggle on first column (even when empty)
            let textX = curX + 8;
            if (this.options.enable_hierarchy && c === 0 && meta) {
                const indent = meta.indent || 0;
                textX += indent * 16;
                if (meta.isGroup) {
                    const chevronX = textX + 5;
                    const chevronY = curY + this.rowHeight / 2;
                    const direction = meta.collapsed ? "right" : "down";
                    const isHovered = this.hoverToggleRow === r;
                    this.drawChevron(chevronX, chevronY, direction, isHovered);
                    textX += 16;
                }
            }

            if (isEmpty) {
                const placeholder = col.placeholder || (col.fieldtype === "Date" ? "dd-mm-yyyy" : "");
                if (placeholder) {
                    this.ctx.fillStyle = theme.placeholderColor;
                    this.ctx.font = '12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
                    this.ctx.textBaseline = "middle";
                    if (colAlign === "right") {
                        this.ctx.textAlign = "right";
                        this.ctx.fillText(placeholder, curX + cw - 8, curY + this.rowHeight / 2);
                    } else if (colAlign === "center") {
                        this.ctx.textAlign = "center";
                        this.ctx.fillText(placeholder, curX + cw / 2, curY + this.rowHeight / 2);
                    } else {
                        this.ctx.textAlign = "left";
                        this.ctx.fillText(placeholder, textX, curY + this.rowHeight / 2);
                    }
                }
            } else {
                // Format Text
                const textColor = dec?.color || theme.textColor;

                const fontWeight = dec?.fontWeight ? String(dec.fontWeight) : "normal";
                const fontStyle = dec?.fontStyle || "normal";
                const fontSize = dec?.fontSize ? (typeof dec.fontSize === "number" ? `${dec.fontSize}px` : dec.fontSize) : "13px";
                this.ctx.font = `${fontStyle} ${fontWeight} ${fontSize} -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;

                const isActiveMatch = this.isActiveCellMatch(r, c);

                const textBounds = this.drawHighlightedText(
                    text,
                    textX,
                    curY + this.rowHeight / 2,
                    colAlign,
                    curX,
                    cw,
                    textColor,
                    c,
                    isActiveMatch
                );
                const isHoveredLink = (col.fieldtype === "Link" || col.fieldtype === "Dynamic Link")
                    && this.hoverLinkCell?.row === r
                    && this.hoverLinkCell?.col === c;
                if (isHoveredLink && textBounds.totalW > 0) {
                    this.ctx.save();
                    this.ctx.strokeStyle = "#2490ef";
                    this.ctx.lineWidth = 1;
                    this.ctx.beginPath();
                    const underlineY = curY + this.rowHeight / 2 + 8;
                    this.ctx.moveTo(textBounds.textX, underlineY);
                    this.ctx.lineTo(textBounds.textX + textBounds.totalW, underlineY);
                    this.ctx.stroke();
                    this.ctx.restore();
                }
            }
        }

        this.ctx.restore();
    }

    public rebuildAdditionalHeaderRows(): void {
        const input = Array.isArray(this.options.additional_header_rows)
            ? this.options.additional_header_rows
            : [];
        const total = this.columns.length;

        const reset = () => {
            this.additionalHeaderRows = [];
            this.additionalHeaderCoverage = [];
            this.additionalHeaderHeight = 0;
            this.headerHeight = this.primaryHeaderHeight;
        };

        if (input.length === 0 || total === 0) {
            reset();
            return;
        }

        const startRaw = Number(this.options.additional_header_start_index);
        const startIndex = Number.isFinite(startRaw)
            ? Math.max(0, Math.min(total, Math.floor(startRaw)))
            : Math.min(1, total);

        const fieldIndex = new Map<string, number>();
        this.columns.forEach((col, i) => {
            if (col?.fieldname) fieldIndex.set(col.fieldname, i);
        });
        fieldIndex.set("sequence_number", 0);
        fieldIndex.set("sequence_code", 0);

        const warnUnknownField = (fieldname: string, keyName: string) => {
            if (fieldIndex.has(fieldname)) return;
            const key = `${keyName}:${fieldname}`;
            if (this.warnedAdditionalHeaderFields.has(key)) return;
            this.warnedAdditionalHeaderFields.add(key);
            console.warn(
                `[CanvasChildTable] ${keyName} '${fieldname}' in additional_header_rows was not found in columns.`
            );
        };

        const rows: CanvasNormalizedAdditionalHeaderCell[][] = [];
        for (const rawRow of input) {
            const def: CanvasAdditionalHeaderRowDefinition = Array.isArray(rawRow)
                ? { cells: rawRow }
                : (rawRow || { cells: [] }) as CanvasAdditionalHeaderRowDefinition;
            const rawCells = Array.isArray(def.cells) ? def.cells : [];
            const cells: CanvasNormalizedAdditionalHeaderCell[] = [];
            let used = 0;

            for (let i = 0; i < startIndex; i++) {
                cells.push({
                    row: 0,
                    startCol: i,
                    colspan: 1,
                    rowspan: 1,
                    label: "",
                    align: "center",
                    isFiller: true,
                });
                used += 1;
            }

            for (const rawCell of rawCells) {
                const cell: CanvasAdditionalHeaderCell = typeof rawCell === "string"
                    ? { label: rawCell }
                    : (rawCell || {});
                const label = cell.label == null ? (cell.title == null ? "" : String(cell.title)) : String(cell.label);

                if (typeof cell.fieldname === "string" && cell.fieldname.trim()) {
                    warnUnknownField(cell.fieldname, "fieldname");
                }
                if (typeof cell.endFieldname === "string" && cell.endFieldname.trim()) {
                    warnUnknownField(cell.endFieldname, "endFieldname");
                }

                const ref = typeof cell.fieldname === "string" ? fieldIndex.get(cell.fieldname) : undefined;
                if (ref != null && ref < used && ref < startIndex) {
                    const leading = cells[ref];
                    if (leading) {
                        leading.label = label;
                        leading.styles = cell.styles;
                        leading.classname = cell.classname;
                        leading.isFiller = false;
                        const leadingRowspan = Math.floor(Number(cell.rowspan));
                        leading.rowspan = Number.isFinite(leadingRowspan) && leadingRowspan > 1 ? leadingRowspan : 1;
                    }
                    continue;
                }

                if (used >= total) continue;

                if (ref != null && ref > used) {
                    while (used < ref && used < total) {
                        cells.push({
                            row: 0,
                            startCol: used,
                            colspan: 1,
                            rowspan: 1,
                            label: "",
                            align: "center",
                            isFiller: true,
                        });
                        used += 1;
                    }
                }

                if (used >= total) continue;

                const endIndex = typeof cell.endFieldname === "string"
                    ? fieldIndex.get(cell.endFieldname)
                    : undefined;
                let colspan = Math.floor(Number(cell.colspan));
                if (!Number.isFinite(colspan) || colspan < 1) {
                    colspan = ref != null ? Math.max(1, (endIndex ?? ref) - ref + 1) : 1;
                }
                colspan = Math.max(1, Math.min(colspan, total - used));

                let rowspan = Math.floor(Number(cell.rowspan));
                if (!Number.isFinite(rowspan) || rowspan < 1) rowspan = 1;

                const align = cell.align === "left" || cell.align === "right" ? cell.align : "center";
                cells.push({
                    row: 0,
                    startCol: used,
                    colspan,
                    rowspan,
                    label,
                    align,
                    styles: cell.styles,
                    classname: cell.classname,
                    isFiller: false,
                });
                used += colspan;
            }

            while (used < total) {
                cells.push({
                    row: 0,
                    startCol: used,
                    colspan: 1,
                    rowspan: 1,
                    label: "",
                    align: "center",
                    isFiller: true,
                });
                used += 1;
            }

            rows.push(cells);
        }

        const totalRows = rows.length + 1;
        this.additionalHeaderRows = rows.map((cells, r) => cells.map((cell) => ({
            ...cell,
            row: r,
            rowspan: Math.max(1, Math.min(cell.rowspan, totalRows - r)),
        })));
        this.additionalHeaderCoverage = Array.from(
            { length: totalRows },
            () => Array.from({ length: total }, () => false)
        );

        this.additionalHeaderRows.forEach((cells) => {
            cells.forEach((cell) => {
                const endCol = Math.min(total, cell.startCol + cell.colspan);
                const endRow = Math.min(totalRows, cell.row + cell.rowspan);
                for (let r = cell.row; r < endRow; r++) {
                    for (let c = cell.startCol; c < endCol; c++) {
                        this.additionalHeaderCoverage[r][c] = true;
                    }
                }
            });
        });

        this.additionalHeaderHeight = rows.length * this.additionalHeaderRowHeight;
        this.headerHeight = this.primaryHeaderHeight + this.additionalHeaderHeight;
    }

    public isPrimaryHeaderCellCovered(col: number): boolean {
        const row = this.additionalHeaderRows.length;
        return Boolean(this.additionalHeaderCoverage[row]?.[col]);
    }

    private renderHeaderCell(
        c: number,
        hX: number,
        cw: number,
        isColSelected: boolean
    ): void {
        const isDark = this.isDarkMode();
        const theme = this.getThemeColors(isDark);
        const headerY = this.additionalHeaderHeight;
        const headerH = this.primaryHeaderHeight;
        const col = this.columns[c];
        const dec = col.cell_decorator?.header
            ? evaluateCanvasDecorator(col.cell_decorator.header, "header", {
                table: this,
                row: null,
                col,
                value: col.label || col.fieldname,
                rowIndex: -1,
                colIndex: c,
            })
            : null;

        if (isColSelected) {
            this.ctx.fillStyle = theme.headerSelectedBg;
            this.ctx.fillRect(hX, headerY, cw, headerH);
        } else if (dec?.bg && dec.bg !== "transparent") {
            this.ctx.fillStyle = dec.bg;
            this.ctx.fillRect(hX, headerY, cw, headerH);
        } else {
            this.ctx.fillStyle = theme.headerBg;
            this.ctx.fillRect(hX, headerY, cw, headerH);
        }

        const headerBorderColor = dec?.borderColor || (isColSelected ? theme.headerSelectedBg : theme.headerBorder);
        const headerBorderWidth = dec?.borderWidth != null ? dec.borderWidth : 1;
        this.ctx.strokeStyle = headerBorderColor;
        this.ctx.lineWidth = headerBorderWidth;
        this.ctx.strokeRect(hX - 0.5, headerY - 0.5, cw, headerH);
        this.ctx.lineWidth = 1;

        this.ctx.save();
        this.ctx.beginPath();
        this.ctx.rect(hX + 1, headerY, Math.max(0, cw - 2), headerH);
        this.ctx.clip();

        const headerColor = isColSelected ? theme.headerSelectedText : (dec?.color || theme.headerText);
        const headerWeight = isColSelected ? "bold" : (dec?.fontWeight ? String(dec.fontWeight) : "600");
        const headerStyle = dec?.fontStyle || "normal";
        const headerSize = dec?.fontSize ? (typeof dec.fontSize === "number" ? `${dec.fontSize}px` : dec.fontSize) : "12px";

        this.ctx.fillStyle = headerColor;
        this.ctx.font = `${headerStyle} ${headerWeight} ${headerSize} sans-serif`;
        const label = col.label || col.fieldname;
        const textY = headerY + headerH / 2;
        const textX = hX + 8;
        let rightReserved = 8;
        if (this.isColReqd(col)) rightReserved += this.ctx.measureText(" *").width;
        if (this.sortCol === c) rightReserved += 16;
        if (cw >= 45) rightReserved += 22; // Reserve space for dropdown menu button
        const availableHeaderW = Math.max(0, cw - 16 - rightReserved);
        const headerDisplay = getEllipsisText(this.ctx, label, availableHeaderW);

        this.ctx.fillText(headerDisplay, textX, textY);
        let curX = textX + this.ctx.measureText(headerDisplay).width;

        if (this.isColReqd(col)) {
            this.ctx.fillStyle = "#e24c4c";
            this.ctx.fillText(" *", curX, textY);
            curX += this.ctx.measureText(" *").width;
        }

        if (this.sortCol === c) {
            this.ctx.save();
            this.ctx.fillStyle = headerColor;
            this.ctx.strokeStyle = headerColor;
            const sortChar = this.sortAsc ? "\uf176" : "\uf175";
            this.ctx.font = "normal 11px FontAwesome";
            const faWidth = this.ctx.measureText(sortChar).width;
            const hasFA = typeof document !== "undefined" &&
                (!document.fonts || document.fonts.check("11px FontAwesome")) &&
                faWidth > 3;

            if (hasFA) {
                this.ctx.fillText(sortChar, curX + 4, textY);
            } else {
                const arrowX = curX + 8;
                const arrowY = textY;
                this.ctx.lineWidth = 1.4;
                this.ctx.lineCap = "round";
                this.ctx.lineJoin = "round";
                this.ctx.beginPath();
                if (this.sortAsc) {
                    this.ctx.moveTo(arrowX, arrowY + 5);
                    this.ctx.lineTo(arrowX, arrowY - 5);
                    this.ctx.moveTo(arrowX - 2.5, arrowY - 2.5);
                    this.ctx.lineTo(arrowX, arrowY - 5);
                    this.ctx.lineTo(arrowX + 2.5, arrowY - 2.5);
                } else {
                    this.ctx.moveTo(arrowX, arrowY - 5);
                    this.ctx.lineTo(arrowX, arrowY + 5);
                    this.ctx.moveTo(arrowX - 2.5, arrowY + 2.5);
                    this.ctx.lineTo(arrowX, arrowY + 5);
                    this.ctx.lineTo(arrowX + 2.5, arrowY + 2.5);
                }
                this.ctx.stroke();
            }
            this.ctx.restore();
        }

        // Draw Header Dropdown Chevron Button (matching MyChildTable header menu button)
        if (cw >= 45) {
            const btnW = 18;
            const btnH = 18;
            const btnX = hX + cw - 23;
            const btnY = headerY + (headerH - btnH) / 2;
            const isHovered = this.hoverHeaderMenuCol === c;
            const isActive = this.activeHeaderMenuCol === c;

            if (isHovered || isActive) {
                this.ctx.fillStyle = isDark ? "rgba(255, 255, 255, 0.15)" : "rgba(0, 0, 0, 0.08)";
                if (typeof (this.ctx as any).roundRect === "function") {
                    this.ctx.beginPath();
                    (this.ctx as any).roundRect(btnX, btnY, btnW, btnH, 3);
                    this.ctx.fill();
                } else {
                    this.ctx.fillRect(btnX, btnY, btnW, btnH);
                }
            }

            // Draw Chevron Down icon
            const iconCenterX = btnX + btnW / 2;
            const iconCenterY = btnY + btnH / 2;
            this.ctx.beginPath();
            this.ctx.moveTo(iconCenterX - 3.5, iconCenterY - 1.5);
            this.ctx.lineTo(iconCenterX, iconCenterY + 2);
            this.ctx.lineTo(iconCenterX + 3.5, iconCenterY - 1.5);
            this.ctx.strokeStyle = (isHovered || isActive)
                ? (isDark ? "#f1f5f9" : "#1e293b")
                : (isDark ? "#94a3b8" : "#64748b");
            this.ctx.lineWidth = 1.5;
            this.ctx.lineCap = "round";
            this.ctx.lineJoin = "round";
            this.ctx.stroke();
        }

        this.ctx.restore();
    }

    private renderAdditionalHeaderRows(
        theme: CanvasThemeColors,
        scrollLeft: number,
        k: number,
        frozenWidth: number
    ): void {
        const rowCount = this.additionalHeaderRows.length;
        if (rowCount === 0) return;

        const drawCell = (cell: CanvasNormalizedAdditionalHeaderCell, isFrozen: boolean) => {
            let width = 0;
            const endCol = Math.min(this.columns.length, cell.startCol + cell.colspan);
            for (let c = cell.startCol; c < endCol; c++) width += this.getColWidth(c);
            if (width <= 0) return;

            const remainingRows = rowCount + 1 - cell.row;
            const rowSpan = Math.max(1, Math.min(cell.rowspan, remainingRows));
            const additionalRowsSpanned = Math.min(rowSpan, rowCount - cell.row);
            const primaryRowsSpanned = Math.max(0, rowSpan - additionalRowsSpanned);
            const y = cell.row * this.additionalHeaderRowHeight;
            const h = additionalRowsSpanned * this.additionalHeaderRowHeight +
                primaryRowsSpanned * this.primaryHeaderHeight;
            if (h <= 0) return;

            const x = this.rowNumWidth + (isFrozen ? 0 : -scrollLeft) + this.getColX(cell.startCol);

            this.ctx.save();
            this.ctx.beginPath();
            if (isFrozen) {
                this.ctx.rect(this.rowNumWidth, 0, frozenWidth, this.headerHeight);
            } else {
                this.ctx.rect(
                    this.rowNumWidth + frozenWidth,
                    0,
                    Math.max(0, this.viewWidth - (this.rowNumWidth + frozenWidth)),
                    this.headerHeight
                );
            }
            this.ctx.clip();

            const styles = cell.styles || {};
            const bg = styles.background || styles.backgroundColor || theme.headerBg;
            this.ctx.fillStyle = String(bg);
            this.ctx.fillRect(x, y, width, h);
            this.ctx.strokeStyle = theme.headerBorder;
            this.ctx.lineWidth = 1;
            this.ctx.strokeRect(x + 0.5, y + 0.5, Math.max(0, width - 1), Math.max(0, h - 1));

            if (cell.label) {
                const fontWeight = styles.fontWeight == null ? "600" : String(styles.fontWeight);
                const fontStyle = styles.fontStyle == null ? "normal" : String(styles.fontStyle);
                const fontSize = styles.fontSize == null ? "12px"
                    : (typeof styles.fontSize === "number" ? `${styles.fontSize}px` : String(styles.fontSize));
                this.ctx.font = `${fontStyle} ${fontWeight} ${fontSize} sans-serif`;
                this.ctx.fillStyle = String(styles.color || theme.headerText);
                this.ctx.textBaseline = "middle";
                this.ctx.textAlign = cell.align;
                const padding = 8;
                const display = getEllipsisText(this.ctx, cell.label, Math.max(0, width - padding * 2));
                const textX = cell.align === "left"
                    ? x + padding
                    : cell.align === "right"
                        ? x + width - padding
                        : x + width / 2;
                this.ctx.fillText(display, textX, y + h / 2);
            }

            this.ctx.restore();
        };

        for (let r = 0; r < rowCount; r++) {
            for (const cell of this.additionalHeaderRows[r]) {
                const endCol = cell.startCol + cell.colspan;
                const isFrozen = k > 0 && endCol <= k;
                if (!isFrozen) drawCell(cell, false);
            }
        }
        for (let r = 0; r < rowCount; r++) {
            for (const cell of this.additionalHeaderRows[r]) {
                const endCol = cell.startCol + cell.colspan;
                const isFrozen = k > 0 && endCol <= k;
                if (isFrozen) drawCell(cell, true);
            }
        }
    }

    private render(now: number): void {
        this.renderScheduled = false;
        this.updateEmptyState();
        if (this.viewWidth <= 0 || this.viewHeight <= 0) return;

        // FPS meter
        this.frameCount++;
        if (now - this.lastFpsTime >= 500) {
            this.currentFps = Math.round((this.frameCount * 1000) / (now - this.lastFpsTime));
            this.frameCount = 0;
            this.lastFpsTime = now;
            if (this.statusBarEl) {
                const fpsEl = this.statusBarEl.querySelector(".cct-fps");
                if (fpsEl) fpsEl.textContent = String(this.currentFps);
            }
        }

        const scrollLeft = this.scrollOverlay.scrollLeft;
        const scrollTop = this.scrollOverlay.scrollTop;
        const k = this.getFrozenColCount();
        const frozenWidth = this.getFrozenWidth();
        const bodyTop = this.getGridBodyTop();

        const isDark = this.isDarkMode();
        const theme = this.getThemeColors(isDark);

        this.ctx.save();
        this.ctx.fillStyle = theme.canvasBg;
        this.ctx.fillRect(0, 0, this.viewWidth, this.viewHeight);

        // Calculate visible viewport slice
        const startRow = Math.max(0, Math.floor((scrollTop - bodyTop) / this.rowHeight));
        const endRow = Math.min(this.filteredData.length - 1, Math.ceil((scrollTop - bodyTop + this.viewHeight) / this.rowHeight));

        let startCol = k;
        let currentX = this.getColX(k);
        while (startCol < this.columns.length && currentX + this.getColWidth(startCol) < scrollLeft + frozenWidth) {
            currentX += this.getColWidth(startCol);
            startCol++;
        }
        let endCol = startCol;
        let visW = currentX - scrollLeft;
        while (endCol < this.columns.length && visW < this.viewWidth) {
            visW += this.getColWidth(endCol);
            endCol++;
        }
        endCol = Math.min(this.columns.length - 1, endCol);

        const startY = bodyTop - scrollTop + startRow * this.rowHeight;

        // 1a. Draw Scrollable Grid Cells
        this.ctx.save();
        this.ctx.beginPath();
        this.ctx.rect(this.rowNumWidth + frozenWidth, bodyTop, Math.max(0, this.viewWidth - (this.rowNumWidth + frozenWidth)), this.viewHeight - bodyTop);
        this.ctx.clip();
        this.ctx.textBaseline = "middle";
        this.ctx.font = '13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

        for (let r = startRow; r <= endRow; r++) {
            const row = this.filteredData[r];
            const meta = this.rowMeta.get(r);
            const curY = startY + (r - startRow) * this.rowHeight;

            for (let c = startCol; c <= endCol; c++) {
                if (c < k || this.isColHidden(c)) continue;
                const cw = this.getColWidth(c);
                if (cw <= 0) continue;
                const curX = this.rowNumWidth - scrollLeft + this.getColX(c);
                this.renderCell(r, c, row, meta, curX, curY, cw);
            }
        }
        this.ctx.restore();

        // 1b. Draw Frozen Grid Cells
        if (k > 0 && frozenWidth > 0) {
            this.ctx.save();
            this.ctx.beginPath();
            this.ctx.rect(this.rowNumWidth, bodyTop, frozenWidth, this.viewHeight - bodyTop);
            this.ctx.clip();
            this.ctx.textBaseline = "middle";
            this.ctx.font = '13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

            for (let r = startRow; r <= endRow; r++) {
                const row = this.filteredData[r];
                const meta = this.rowMeta.get(r);
                const curY = startY + (r - startRow) * this.rowHeight;

                for (let c = 0; c < k; c++) {
                    if (this.isColHidden(c)) continue;
                    const cw = this.getColWidth(c);
                    if (cw <= 0) continue;
                    const curX = this.rowNumWidth + this.getColX(c);
                    this.renderCell(r, c, row, meta, curX, curY, cw);
                }
            }
            this.ctx.restore();

            // Frozen Column Separator Line
            this.ctx.save();
            this.ctx.strokeStyle = theme.frozenDivider;
            this.ctx.lineWidth = 2;
            this.ctx.beginPath();
            this.ctx.moveTo(this.rowNumWidth + frozenWidth - 0.5, bodyTop);
            this.ctx.lineTo(this.rowNumWidth + frozenWidth - 0.5, this.viewHeight);
            this.ctx.stroke();
            this.ctx.restore();
        }

        // 2. Draw Range Selection
        const hasSelection = this.hasSelection();
        const rMin = hasSelection ? Math.min(this.selection.r1, this.selection.r2) : -1;
        const rMax = hasSelection ? Math.max(this.selection.r1, this.selection.r2) : -1;
        const cMin = hasSelection ? Math.min(this.selection.c1, this.selection.c2) : -1;
        const cMax = hasSelection ? Math.max(this.selection.c1, this.selection.c2) : -1;

        const hasCopyAntsOnSelection = this.copyRange && hasSelection &&
            Math.min(this.copyRange.r1, this.copyRange.r2) === rMin &&
            Math.max(this.copyRange.r1, this.copyRange.r2) === rMax &&
            Math.min(this.copyRange.c1, this.copyRange.c2) === cMin &&
            Math.max(this.copyRange.c1, this.copyRange.c2) === cMax;

        if (hasSelection && this.filteredData.length > 0 && rMin >= 0 && rMin <= this.filteredData.length - 1 && cMin >= 0 && cMin <= this.columns.length - 1) {
            const drawSelRect = (clipX1: number, clipW: number, fromC: number, toC: number) => {
                if (fromC > toC || clipW <= 0) return;
                const selTopLeft = this.getCellRect(rMin, fromC);
                const selBottomRight = this.getCellRect(rMax, toC);
                const selW = selBottomRight.x + selBottomRight.w - selTopLeft.x;
                const selH = selBottomRight.y + selBottomRight.h - selTopLeft.y;

                this.ctx.save();
                this.ctx.beginPath();
                this.ctx.rect(clipX1, bodyTop, clipW, this.viewHeight - bodyTop);
                this.ctx.clip();

                this.ctx.fillStyle = theme.selectionBg;
                this.ctx.fillRect(selTopLeft.x, selTopLeft.y, selW, selH);

                if (!hasCopyAntsOnSelection) {
                    this.ctx.strokeStyle = theme.selectionBorder;
                    this.ctx.lineWidth = 2;
                    this.ctx.strokeRect(selTopLeft.x - 0.5, selTopLeft.y - 0.5, selW, selH);
                    this.ctx.fillStyle = theme.selectionBorder;
                    this.ctx.fillRect(selTopLeft.x + selW - 3, selTopLeft.y + selH - 3, 6, 6);
                }
                this.ctx.restore();
            };

            if (k > 0 && cMin < k) {
                drawSelRect(this.rowNumWidth, frozenWidth, cMin, Math.min(k - 1, cMax));
            }
            if (cMax >= k) {
                drawSelRect(this.rowNumWidth + frozenWidth, Math.max(0, this.viewWidth - (this.rowNumWidth + frozenWidth)), Math.max(k, cMin), cMax);
            }
        }

        // 2b. Draw Animated Marching Ants Border (Copied or Flashed Range)
        if (this.copyRange && this.filteredData.length > 0) {
            const crMin = Math.min(this.copyRange.r1, this.copyRange.r2);
            const crMax = Math.max(this.copyRange.r1, this.copyRange.r2);
            const ccMin = Math.min(this.copyRange.c1, this.copyRange.c2);
            const ccMax = Math.max(this.copyRange.c1, this.copyRange.c2);

            if (crMin <= this.filteredData.length - 1 && ccMin <= this.columns.length - 1) {
                const drawAnts = (clipX1: number, clipW: number, fromC: number, toC: number) => {
                    if (fromC > toC || clipW <= 0) return;
                    const copyTopLeft = this.getCellRect(crMin, fromC);
                    const copyBottomRight = this.getCellRect(
                        Math.min(crMax, this.filteredData.length - 1),
                        Math.min(toC, this.columns.length - 1)
                    );
                    const cpW = copyBottomRight.x + copyBottomRight.w - copyTopLeft.x;
                    const cpH = copyBottomRight.y + copyBottomRight.h - copyTopLeft.y;

                    this.ctx.save();
                    this.ctx.beginPath();
                    this.ctx.rect(clipX1, bodyTop, clipW, this.viewHeight - bodyTop);
                    this.ctx.clip();

                    this.ctx.strokeStyle = "#ffffff";
                    this.ctx.lineWidth = 2;
                    this.ctx.setLineDash([5, 5]);
                    this.ctx.lineDashOffset = -this.marchingAntsOffset;
                    this.ctx.strokeRect(copyTopLeft.x - 0.5, copyTopLeft.y - 0.5, cpW, cpH);

                    this.ctx.strokeStyle = "#2563eb";
                    this.ctx.lineWidth = 2;
                    this.ctx.setLineDash([5, 5]);
                    this.ctx.lineDashOffset = -(this.marchingAntsOffset + 5);
                    this.ctx.strokeRect(copyTopLeft.x - 0.5, copyTopLeft.y - 0.5, cpW, cpH);

                    this.ctx.setLineDash([]);
                    this.ctx.restore();
                };

                if (k > 0 && ccMin < k) {
                    drawAnts(this.rowNumWidth, frozenWidth, ccMin, Math.min(k - 1, ccMax));
                }
                if (ccMax >= k) {
                    drawAnts(this.rowNumWidth + frozenWidth, Math.max(0, this.viewWidth - (this.rowNumWidth + frozenWidth)), Math.max(k, ccMin), ccMax);
                }
            }
        }

        // 3. Draw Sticky Column Headers
        this.ctx.fillStyle = theme.headerBg;
        this.ctx.fillRect(this.rowNumWidth, 0, this.viewWidth - this.rowNumWidth, this.headerHeight);

        // 3a. Scrollable Column Headers
        this.ctx.save();
        this.ctx.beginPath();
        this.ctx.rect(this.rowNumWidth + frozenWidth, 0, Math.max(0, this.viewWidth - (this.rowNumWidth + frozenWidth)), this.headerHeight);
        this.ctx.clip();
        this.ctx.textAlign = "left";
        this.ctx.textBaseline = "middle";
        this.ctx.font = "600 12px sans-serif";

        for (let c = startCol; c <= endCol; c++) {
            if (c < k || this.isColHidden(c) || this.isPrimaryHeaderCellCovered(c)) continue;
            const cw = this.getColWidth(c);
            if (cw <= 0) continue;
            const hX = this.rowNumWidth - scrollLeft + this.getColX(c);
            const isColSelected = hasSelection && c >= cMin && c <= cMax && (this.selectMode === "col" || (rMin === 0 && rMax === Math.max(0, this.filteredData.length - 1)));
            this.renderHeaderCell(c, hX, cw, isColSelected);
        }
        this.ctx.restore();

        // 3b. Frozen Column Headers
        if (k > 0 && frozenWidth > 0) {
            this.ctx.save();
            this.ctx.beginPath();
            this.ctx.rect(this.rowNumWidth, 0, frozenWidth, this.headerHeight);
            this.ctx.clip();
            this.ctx.textAlign = "left";
            this.ctx.textBaseline = "middle";
            this.ctx.font = "600 12px sans-serif";

            for (let c = 0; c < k; c++) {
                if (this.isColHidden(c) || this.isPrimaryHeaderCellCovered(c)) continue;
                const cw = this.getColWidth(c);
                if (cw <= 0) continue;
                const hX = this.rowNumWidth + this.getColX(c);
                const isColSelected = hasSelection && c >= cMin && c <= cMax && (this.selectMode === "col" || (rMin === 0 && rMax === Math.max(0, this.filteredData.length - 1)));
                this.renderHeaderCell(c, hX, cw, isColSelected);
            }
            this.ctx.restore();

            // Header Frozen Separator Line
            this.ctx.save();
            this.ctx.strokeStyle = theme.headerFrozenDivider;
            this.ctx.lineWidth = 2;
            this.ctx.beginPath();
            this.ctx.moveTo(this.rowNumWidth + frozenWidth - 0.5, 0);
            this.ctx.lineTo(this.rowNumWidth + frozenWidth - 0.5, this.headerHeight);
            this.ctx.stroke();
            this.ctx.restore();
        }

        this.renderAdditionalHeaderRows(theme, scrollLeft, k, frozenWidth);

        // 4. Draw Sticky Row Number Headers
        this.ctx.fillStyle = theme.rowNumBg;
        this.ctx.fillRect(0, bodyTop, this.rowNumWidth, this.viewHeight - bodyTop);

        let rY = startY;
        this.ctx.textAlign = "center";
        this.ctx.font = "11px sans-serif";
        this.ctx.fillStyle = theme.rowNumText;

        for (let r = startRow; r <= endRow; r++) {
            const isRowSelected = hasSelection && r >= rMin && r <= rMax;
            if (isRowSelected) {
                this.ctx.fillStyle = theme.rowNumSelectedBg;
                this.ctx.fillRect(0, rY, this.rowNumWidth, this.rowHeight);
            } else {
                this.ctx.fillStyle = theme.rowNumBg;
                this.ctx.fillRect(0, rY, this.rowNumWidth, this.rowHeight);
            }
            this.ctx.strokeStyle = theme.rowNumBorder;
            this.ctx.lineWidth = 1;
            this.ctx.strokeRect(-0.5, rY - 0.5, this.rowNumWidth, this.rowHeight);
            this.ctx.fillStyle = isRowSelected ? theme.rowNumSelectedText : theme.rowNumText;
            this.ctx.font = isRowSelected ? "bold 11px sans-serif" : "11px sans-serif";
            this.ctx.fillText(String(r + 1), this.rowNumWidth / 2, rY + this.rowHeight / 2);
            rY += this.rowHeight;
        }

        // 5. Draw Top-Left Corner Box
        this.ctx.fillStyle = theme.cornerBoxBg;
        this.ctx.fillRect(0, 0, this.rowNumWidth, this.headerHeight);
        this.ctx.strokeStyle = theme.cornerBoxBorder;
        this.ctx.lineWidth = 1;
        this.ctx.strokeRect(-0.5, -0.5, this.rowNumWidth, this.headerHeight);

        this.ctx.restore();
    }

    // --------------------------------------------------------------------------
    // Stats & Summary Bar
    // --------------------------------------------------------------------------

    public updateStats(): void {
        if (!this.statusBarEl) return;
        const rowCountEl = this.statusBarEl.querySelector(".cct-row-count");
        if (rowCountEl) rowCountEl.textContent = String(this.filteredData.length);

        const countEl = this.statusBarEl.querySelector(".cct-count");
        const sumEl = this.statusBarEl.querySelector(".cct-sum");
        const avgEl = this.statusBarEl.querySelector(".cct-avg");
        const minEl = this.statusBarEl.querySelector(".cct-min");
        const maxEl = this.statusBarEl.querySelector(".cct-max");

        const formatNumberFn = (window as any).format_number;
        const formatStat = (value: number): string => typeof formatNumberFn === "function"
            ? formatNumberFn(value, null, 2)
            : value.toLocaleString(undefined, { maximumFractionDigits: 2 });

        if (!this.hasSelection()) {
            if (countEl) countEl.textContent = "0";
            if (sumEl) sumEl.textContent = "0";
            if (avgEl) avgEl.textContent = "0";
            if (minEl) minEl.textContent = "0";
            if (maxEl) maxEl.textContent = "0";
            return;
        }

        const rMin = Math.min(this.selection.r1, this.selection.r2);
        const rMax = Math.max(this.selection.r1, this.selection.r2);
        const cMin = Math.min(this.selection.c1, this.selection.c2);
        const cMax = Math.max(this.selection.c1, this.selection.c2);

        let count = 0;
        let sum = 0;
        let numCount = 0;
        let min = Number.POSITIVE_INFINITY;
        let max = Number.NEGATIVE_INFINITY;

        for (let r = rMin; r <= rMax; r++) {
            const row = this.filteredData[r];
            if (!row) continue;
            for (let c = cMin; c <= cMax; c++) {
                const col = this.columns[c];
                if (!col) continue;
                const val = row[col.fieldname];
                if (val != null && val !== "") {
                    count++;
                    const fltFn = (window as any).flt;
                    const n = typeof fltFn === "function"
                        ? fltFn(val)
                        : parseFloat(String(val).replace(/[$,%]/g, ""));
                    if (!isNaN(n) && (typeof val === "number" || /^-?\d/.test(String(val).trim()))) {
                        sum += n;
                        numCount++;
                        if (n < min) min = n;
                        if (n > max) max = n;
                    }
                }
            }
        }

        if (countEl) countEl.textContent = String(count);
        if (sumEl) sumEl.textContent = numCount > 0 ? formatStat(sum) : "0";
        if (avgEl) avgEl.textContent = numCount > 0 ? formatStat(sum / numCount) : "0";
        if (minEl) minEl.textContent = numCount > 0 ? formatStat(min) : "0";
        if (maxEl) maxEl.textContent = numCount > 0 ? formatStat(max) : "0";
    }

    // --------------------------------------------------------------------------
    // Public API
    // --------------------------------------------------------------------------

    public setData(newData: any[]): void {
        this.data = Array.isArray(newData) ? [...newData] : [];
        this.collapsedRowKeys.clear();
        this.selection = { r1: 0, c1: 0, r2: 0, c2: 0 };
        this.invalidateSearchCache();
        this.searchQuery = "";
        this.searchMatches = [];
        this.activeMatchIndex = -1;
        if (this.searchInput) {
            this.searchInput.value = "";
        }
        if (this.searchCountEl) {
            this.searchCountEl.textContent = "";
            this.searchCountEl.classList.remove("is-visible", "has-no-results");
        }
        if (this.searchPrevBtn) this.searchPrevBtn.disabled = true;
        if (this.searchNextBtn) this.searchNextBtn.disabled = true;
        this.syncDataToFrappeModel();
        applyDefaultsToRows(this.data, this.columns as any, { frm: this.frm, fieldname: this.fieldname });
        this.applyFetchFromForRows(this.data);
        this.filteredData = [...this.data];
        this.preColumnFilterData = null;
        this.recomputeHierarchy();
        this.applyColumnFilters();
        this.updateStats();
        this.updateClearButton();
        this.requestRender();
    }

    public getData(): any[] {
        return this.data;
    }

    public setMatchEntireCell(enabled: boolean): this {
        this.matchEntireCell = Boolean(enabled);
        this.applySearch(this.searchInput ? this.searchInput.value : "");
        return this;
    }

    public setMatchWholeWord(enabled: boolean): this {
        this.matchWholeWord = Boolean(enabled);
        if (this.searchWordBtn) {
            this.searchWordBtn.classList.toggle("is-active", this.matchWholeWord);
            this.searchWordBtn.setAttribute("aria-pressed", String(this.matchWholeWord));
        }
        this.applySearch(this.searchInput ? this.searchInput.value : "");
        return this;
    }

    public setMatchCase(enabled: boolean): this {
        this.matchCase = Boolean(enabled);
        if (this.searchCaseBtn) {
            this.searchCaseBtn.classList.toggle("is-active", this.matchCase);
            this.searchCaseBtn.setAttribute("aria-pressed", String(this.matchCase));
        }
        this.applySearch(this.searchInput ? this.searchInput.value : "");
        return this;
    }

    public setHideUnmatchedRows(enabled: boolean): this {
        this.hideUnmatchedRows = Boolean(enabled);
        this.applySearch(this.searchInput ? this.searchInput.value : "");
        return this;
    }

    public setColumns(cols: CanvasChildTableColumn[]): void {
        const childDoctype = this.child_doctype || (this.frm && this.fieldname && this.frm.get_docfield?.(this.fieldname)?.options);
        this.columns = cols.map((c) => {
            const metaDf = (typeof (window as any).frappe !== "undefined" && childDoctype && (window as any).frappe.meta?.get_docfield)
                ? (window as any).frappe.meta.get_docfield(childDoctype, c.fieldname)
                : undefined;
            let inListView: boolean | number = 1;
            if (c.in_list_view !== undefined) {
                inListView = c.in_list_view;
            } else if (metaDf && metaDf.in_list_view !== undefined) {
                inListView = metaDf.in_list_view;
            }
            return {
                ...c,
                in_list_view: inListView,
                align: this.getColAlign(c),
                read_only: c.read_only !== undefined ? Boolean(c.read_only) : Boolean(metaDf?.read_only),
                reqd: c.reqd !== undefined ? Boolean(c.reqd) : Boolean(metaDf?.reqd),
                fetch_from: c.fetch_from || metaDf?.fetch_from,
                fetch_if_empty: c.fetch_if_empty !== undefined ? Boolean(c.fetch_if_empty) : Boolean(metaDf?.fetch_if_empty),
                allow_on_submit: c.allow_on_submit !== undefined ? Boolean(c.allow_on_submit) : Boolean(metaDf?.allow_on_submit),
                permlevel: c.permlevel !== undefined ? Number(c.permlevel) : Number(metaDf?.permlevel || 0),
            };
        });
        this.colWidths.clear();
        this.columns.forEach((c, i) => this.colWidths.set(i, c.width || 120));
        if (typeof this.options.freeze_columns === "number" && this.options.freeze_columns > 0) {
            for (let i = 0; i < Math.min(this.options.freeze_columns, this.columns.length); i++) {
                this.columns[i].freeze = true;
            }
        }
        this.rebuildAdditionalHeaderRows();
        this.syncSpacer();
        this.rebuildFilterInputs();
        this.preColumnFilterData = null;
        this.applyColumnFilters();

        if (this.isEditing && this.activeRow >= 0 && this.activeCol >= 0) {
            const rect = this.getCellRect(this.activeRow, this.activeCol);
            const col = this.columns[this.activeCol];
            if (this.controlContainer && this.controlContainer.style.display !== "none" && col) {
                this.positionControlContainer(rect, col);
            }
            if (this.cellEditor && this.cellEditor.style.display !== "none") {
                this.cellEditor.style.left = rect.x + "px";
                this.cellEditor.style.top = rect.y + "px";
            }
        }

        this.requestRender();
    }

    public setAdditionalHeaderRows(rows?: CanvasAdditionalHeaderRow[]): this {
        this.options.additional_header_rows = Array.isArray(rows) ? rows : [];
        this.rebuildAdditionalHeaderRows();
        this.layoutFilterInputs();
        this.syncSpacer();
        this.requestRender();
        return this;
    }

    public getAdditionalHeaderRows(): CanvasAdditionalHeaderRow[] {
        return Array.isArray(this.options.additional_header_rows) ? this.options.additional_header_rows : [];
    }

    public clearAdditionalHeaderRows(): this {
        return this.setAdditionalHeaderRows([]);
    }

    /**
     * Sets or clears `cell_decorator` (`header` / `body`) on one, several, or all columns
     * from the CanvasChildTable instance and immediately requests a re-render.
     *
     * @param target fieldname (string), array of fieldnames, null/undefined/"*" for all columns
     * @param decorator { header?: CanvasCellDecoratorFn, body?: CanvasCellDecoratorFn } or CanvasCellDecoratorFn or null to clear
     * @param options { includeSelect?: boolean, merge?: boolean }
     */
    public setColumnDecorator(
        target: string | string[] | null | undefined,
        decorator: CanvasColumnCellDecorator | CanvasCellDecoratorFn | null,
        options?: { includeSelect?: boolean; merge?: boolean }
    ): this {
        const isAll = target == null || target === "*";
        const targetSet =
            typeof target === "string"
                ? new Set([target])
                : Array.isArray(target)
                    ? new Set(target)
                    : null;
        const merge = options?.merge !== false;

        const normDecorator: CanvasColumnCellDecorator | null =
            typeof decorator === "function"
                ? { body: decorator }
                : decorator;

        for (const col of this.columns) {
            if (!col) continue;
            if (isAll) {
                if (col.fieldname === "__row_select" && !options?.includeSelect) continue;
            } else if (!col.fieldname || !targetSet?.has(col.fieldname)) {
                continue;
            }

            if (normDecorator === null) {
                delete col.cell_decorator;
            } else if (merge && col.cell_decorator && typeof col.cell_decorator === "object") {
                col.cell_decorator = {
                    ...col.cell_decorator,
                    ...normDecorator,
                };
            } else {
                col.cell_decorator = { ...normDecorator };
            }
        }

        this.requestRender();
        return this;
    }

    public getColumnDecorator(fieldname: string): CanvasColumnCellDecorator | undefined {
        const col = this.columns.find((c) => c && c.fieldname === fieldname);
        return col?.cell_decorator;
    }

    public refreshCellDecorators(): void {
        this.requestRender();
    }

    public refreshHeaderDecorators(): void {
        this.requestRender();
    }

    /**
     * Sets or clears `get_query` on one or more columns from the table instance.
     */
    public setQuery(
        fieldnameOrMap: string | Record<string, any>,
        query?: any
    ): this {
        const updates: Array<[string, any]> =
            typeof fieldnameOrMap === "string"
                ? [[fieldnameOrMap, query]]
                : fieldnameOrMap && typeof fieldnameOrMap === "object"
                    ? Object.entries(fieldnameOrMap)
                    : [];

        for (const [fieldname, nextQuery] of updates) {
            if (!fieldname) continue;
            for (const col of this.columns) {
                if (col && col.fieldname === fieldname) {
                    if (nextQuery === null || nextQuery === undefined) {
                        delete col.get_query;
                    } else {
                        col.get_query = nextQuery;
                    }
                }
            }
        }
        return this;
    }

    /**
     * Set or clear the dynamic per-cell read-only rule callback for all rows.
     * Rule signature: ({ row, col, column, fieldname, rowIndex, table }) => boolean
     * Returns true if the cell should be read-only, false if editable.
     */
    public setCellReadOnlyRule(rule: CanvasCellReadOnlyRule | null): this {
        this.cellReadOnlyRule = typeof rule === "function" ? rule : null;
        if (this.isEditing) {
            if (!this.isCellEditable(this.activeRow, this.activeCol)) {
                this.cancelEdit();
            }
        }
        this.requestRender();
        return this;
    }

    public getCellReadOnlyRule(): CanvasCellReadOnlyRule | null {
        return this.cellReadOnlyRule;
    }

    public clearCellReadOnlyRule(): this {
        return this.setCellReadOnlyRule(null);
    }

    /**
     * Evaluates whether a specific cell in a specific row is editable.
     * Checks table editable option, column read_only, and any dynamic cellReadOnlyRule.
     */
    public isCellEditable(
        rowOrIndex: number | any,
        colOrIndex: number | CanvasChildTableColumn | string
    ): boolean {
        if (!this.options.editable) return false;

        const row = typeof rowOrIndex === "number"
            ? this.filteredData[rowOrIndex]
            : rowOrIndex;
        const rowIndex = typeof rowOrIndex === "number"
            ? rowOrIndex
            : (row ? this.filteredData.indexOf(row) : -1);

        let col: CanvasChildTableColumn | undefined;
        if (typeof colOrIndex === "number") {
            col = this.columns[colOrIndex];
        } else if (typeof colOrIndex === "string") {
            col = this.columns.find((c) => c && c.fieldname === colOrIndex);
        } else {
            col = colOrIndex;
        }

        if (!col || col.read_only) return false;

        if (this.frm?.doc) {
            const getFieldDisplayStatus = (window as any).frappe?.perm?.get_field_display_status;
            if (typeof getFieldDisplayStatus === "function") {
                const status = getFieldDisplayStatus(col, this.frm.doc, this.frm.perm);
                if (status !== "Write") return false;
            } else {
                const cint = (v: any) => {
                    const n = parseInt(v, 10);
                    return Number.isNaN(n) ? 0 : n;
                };
                const docstatus = cint(this.frm.doc.docstatus);
                if (docstatus === 2) return false;
                if (docstatus === 1 && !cint((col as any).allow_on_submit)) return false;
            }
        }

        if (this.cellReadOnlyRule && typeof this.cellReadOnlyRule === "function" && row) {
            try {
                let isReadOnly = this.cellReadOnlyRule({
                    row,
                    col,
                    column: col,
                    fieldname: col.fieldname,
                    rowIndex,
                    table: this,
                });
                if (isReadOnly === undefined && this.cellReadOnlyRule.length > 1) {
                    isReadOnly = (this.cellReadOnlyRule as any)(row, col.fieldname, col, rowIndex);
                }
                if (isReadOnly) return false;
            } catch (err) {
                console.warn("[CanvasChildTable] cellReadOnlyRule error:", err);
            }
        }

        return true;
    }

    public isTableEditable(): boolean {
        if (!this.options.editable) return false;
        if (!this.frm?.doc) return true;

        const parentDf = typeof this.frm.get_docfield === "function"
            ? this.frm.get_docfield(this.fieldname)
            : (window as any).frappe?.meta?.get_docfield?.(this.frm.doctype, this.fieldname);
        if (!parentDf) return true;

        const getFieldDisplayStatus = (window as any).frappe?.perm?.get_field_display_status;
        if (typeof getFieldDisplayStatus === "function") {
            return getFieldDisplayStatus(parentDf, this.frm.doc, this.frm.perm) === "Write";
        }

        const cint = (v: any) => {
            const n = parseInt(v, 10);
            return Number.isNaN(n) ? 0 : n;
        };
        const docstatus = cint(this.frm.doc.docstatus);
        if (docstatus === 2) return false;
        if (docstatus === 1 && !cint((parentDf as any).allow_on_submit)) return false;
        return true;
    }

    public refresh(): void {
        this.recomputeHierarchy();
        this.resize();
    }

    public destroy(): void {
        document.removeEventListener("mousedown", this.onDocumentMouseDownHandler);
        if (this.activePhoneObserver) {
            this.activePhoneObserver.disconnect();
            this.activePhoneObserver = null;
        }
        if (this.jumpHighlightTimer) {
            clearTimeout(this.jumpHighlightTimer);
            this.jumpHighlightTimer = null;
        }
        if (this.searchDebounceTimer) {
            clearTimeout(this.searchDebounceTimer);
            this.searchDebounceTimer = null;
        }
        this.columnFilterTimers.forEach((timer) => clearTimeout(timer));
        this.columnFilterTimers.clear();
        this.filterInputs.clear();
        this.filterFields.clear();
        this.filterOptionBtns.clear();
        this.filterCounts.clear();
        this.filterPrevBtns.clear();
        this.filterNextBtns.clear();
        this.columnFilterMatches.clear();
        this.columnFilterActiveIndex.clear();
        this.filterRowEl = undefined;
        this.rowSearchCache = null;
        this.closeColumnFilterDropdown();
        this.closeSearchDropdown();
        this.closeToolbarDropdown();
        this.closeHeaderDropdown();
        this.clearCopyMarchingAnts();
        if (this.contextMenu) {
            this.contextMenu.destroy();
            this.contextMenu = null;
        }
        if (this.themeObserver) {
            this.themeObserver.disconnect();
            this.themeObserver = null;
        }
        if (this.resizeObserver) {
            this.resizeObserver.disconnect();
            this.resizeObserver = null;
        }
        if (this.windowResizeHandler) {
            window.removeEventListener("resize", this.windowResizeHandler);
            this.windowResizeHandler = null;
        }
        if (this.resizeRafId !== null) {
            cancelAnimationFrame(this.resizeRafId);
            this.resizeRafId = null;
        }
        if (this.layoutFilterRafId !== null) {
            cancelAnimationFrame(this.layoutFilterRafId);
            this.layoutFilterRafId = null;
        }
        if (this.sidebarToggleHandler && typeof (window as any).$ !== "undefined") {
            (window as any).$(document.body).off("toggleSidebar", this.sidebarToggleHandler);
            this.sidebarToggleHandler = null;
        }
        if (this.mediaQueryList && this.mediaQueryHandler) {
            if (this.mediaQueryList.removeEventListener) {
                this.mediaQueryList.removeEventListener("change", this.mediaQueryHandler);
            } else if ((this.mediaQueryList as any).removeListener) {
                (this.mediaQueryList as any).removeListener(this.mediaQueryHandler);
            }
            this.mediaQueryList = null;
            this.mediaQueryHandler = null;
        }
        this.container.innerHTML = "";
    }

    public on(event: string, handler: (...args: any[]) => void): void {
        if (!this.eventHandlers.has(event)) {
            this.eventHandlers.set(event, []);
        }
        this.eventHandlers.get(event)!.push(handler);
    }

    public emit(event: string, data?: any): void {
        const handlers = this.eventHandlers.get(event);
        if (handlers) {
            handlers.forEach((fn) => fn(data));
        }
    }
}

// Global window registration for Frappe
declare const frappe: any;
if (typeof frappe !== "undefined" && frappe.provide) {
    frappe.provide("ditech.ui");
}

if (typeof (window as any) !== "undefined") {
    (window as any).ditech = (window as any).ditech || {};
    (window as any).ditech.ui = (window as any).ditech.ui || {};
    (window as any).ditech.ui.CanvasChildTable = CanvasChildTable;
}

export default CanvasChildTable;
