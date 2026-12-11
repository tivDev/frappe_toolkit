declare global {
    interface Window {
        frappe?: any;
        ditech?: any;
        __?: (text: string, args?: any[]) => string;
    }
}

import type { MyContextMenuItem } from "../my_contextmenu/types";

export type { MyContextMenuItem };

export type FieldType =
    | "Data"
    | "Int"
    | "Float"
    | "Currency"
    | "Percent"
    | "Check"
    | "Date"
    | "Datetime"
    | "Time"
    | "Link"
    | "Dynamic Link"
    | "Select"
    | "Small Text"
    | "Text"
    | "Long Text"
    | "Text Editor"
    | "Attach Image"
    | string;

export interface DecoratorStyle {
    [property: string]: string | number;
}

export interface DecoratorAttributes {
    [attr: string]: string | number | boolean;
}

export interface CellDecoratorResult {
    class?: string | string[];
    classname?: string;
    className?: string;
    classList?: string | string[];
    style?: DecoratorStyle | string;
    styles?: DecoratorStyle;
    attributes?: DecoratorAttributes;
    [cssProperty: string]: any;
}

export interface CellDecoratorContext {
    value: any;
    row: Record<string, any>;
    column: TableColumn;
    rowIndex: number;
    colIndex: number;
    table: any;
    store: any;
}

export type CellDecoratorFn = (
    value: any,
    row: Record<string, any> | null,
    column: TableColumn,
    table: any
) => CellDecoratorResult | DecoratorStyle | string | void;

export interface ColumnCellDecorator {
    header?: CellDecoratorFn;
    body?: CellDecoratorFn;
}

export type CellDecorator =
    | ColumnCellDecorator
    | ((context: CellDecoratorContext) => CellDecoratorResult | void);

export interface HeaderDecoratorContext {
    column?: TableColumn;
    cellConfig?: AdditionalHeaderCell;
    colIndex: number;
    rowIndex: number;
    table: any;
    store: any;
}

export type HeaderDecorator = (
    context: HeaderDecoratorContext
) => CellDecoratorResult | void;

export interface CellChangeContext {
    row: Record<string, any>;
    fieldname: string;
    value: any;
    oldValue: any;
    rowIndex: number;
    colIndex: number;
    column: TableColumn;
    table: any;
}

export interface PasteChangeItem {
    rowIndex: number;
    colIndex: number;
    fieldname: string;
    value: any;
    oldValue: any;
    row: Record<string, any>;
}

export interface PasteContext {
    changes: PasteChangeItem[];
    addedRows: Record<string, any>[];
    skippedCount: number;
    range: { r1: number; r2: number; c1: number; c2: number };
    table: any;
}

export interface TableContextMenuContext {
    row: Record<string, any> | null;
    rowIndex: number;
    colIndex: number;
    column?: TableColumn;
    td: HTMLElement | null;
    value: any;
    selectionRange: { r1: number; r2: number; c1: number; c2: number } | null;
    defaultItems: MyContextMenuItem[];
    event: MouseEvent;
    table: any;
}

export type SelectOptionColorSpec =
    | string
    | {
          bg?: string;
          background?: string;
          color?: string;
          text_color?: string;
          textColor?: string;
      };

export type EditablePredicate =
    | boolean
    | ((row: Record<string, any>, column: TableColumn, rowIndex: number) => boolean);

export type DependsOnExpression =
    | boolean
    | string
    | ((doc: Record<string, any>, parent?: Record<string, any> | null) => boolean);

export interface CellReadOnlyContext {
    row: Record<string, any>;
    column: TableColumn;
    fieldname: string;
    rowIndex: number;
    table: any;
}

export type CellReadOnlyRule = (context: CellReadOnlyContext) => boolean;

export type TableQueryFn = (doc: any, cdt: string, cdn: string) => any;
export type TableQuerySpec = TableQueryFn | Record<string, any> | string;

export interface TableColumn {
    fieldname: string;
    label?: string;
    fieldtype?: FieldType;
    width?: number;
    hidden?: boolean | number;
    align?: "left" | "right" | "center" | string;
    formatter?: (
        value: any,
        row: Record<string, any>,
        column: TableColumn,
        data?: any
    ) => string;
    cell_decorator?: CellDecorator;
    header_cell_decorator?: HeaderDecorator;
    frozen?: boolean;
    freeze?: boolean;
    options?: any;
    option_colors?: Record<string, SelectOptionColorSpec>;
    select_colors?: Record<string, SelectOptionColorSpec>;
    pill_colors?: boolean;
    precision?: number;
    default?: any;
    editable?: EditablePredicate;
    read_only?: boolean | number;
    readOnly?: boolean | number;
    allow_on_submit?: boolean | number;
    permlevel?: number;
    reqd?: boolean | number;
    mandatory_depends_on?: DependsOnExpression;
    read_only_depends_on?: DependsOnExpression;
    in_list_view?: boolean | number;
    placeholder?: string;
    fetch_from?: string;
    fetch_if_empty?: boolean | number;
    ignore_link_validation?: boolean | number;
    get_query?: TableQuerySpec;
    on_change?: (context: CellChangeContext) => void;
    validate?: (
        value: any,
        row: Record<string, any>,
        column: TableColumn
    ) => boolean | string | void;
    [key: string]: any;
}

export interface AdditionalHeaderCell {
    title?: string;
    label?: string;
    fieldname?: string;
    endFieldname?: string;
    colspan?: number;
    rowspan?: number;
    align?: "left" | "center" | "right";
    classname?: string;
    class?: string;
    className?: string;
    styles?: Record<string, any>;
    style?: Record<string, any>;
    attributes?: Record<string, any>;
    header_cell_decorator?: HeaderDecorator;
    [key: string]: any;
}

export type AdditionalHeaderRow = AdditionalHeaderCell[] | {
    classname?: string;
    styles?: Record<string, any>;
    attributes?: Record<string, any>;
    cells: AdditionalHeaderCell[];
};

export interface MergeHeaderCellsOptions {
    rowIndex?: number;
    label?: string;
    title?: string;
    fieldname?: string;
    endFieldname?: string;
    colspan?: number;
    rowspan?: number;
    align?: "left" | "center" | "right";
    classname?: string;
    styles?: Record<string, any>;
    style?: Record<string, any>;
    attributes?: Record<string, any>;
    header_cell_decorator?: HeaderDecorator;
}

export interface PaginationOptions {
    enabled?: boolean;
    pageSize?: number;
    pageSizes?: number[];
    toolbar_right?: boolean;
    show_toolbar_right?: boolean;
    remove_toolbar_right?: boolean;
    hide_toolbar_right?: boolean;
}

export interface TableOptionContext {
    id: string;
    option?: TableMoreOption | CustomButtonOption;
    table: any;
    store: any;
    frm: any;
    rows: Record<string, any>[];
    visibleRows: Record<string, any>[];
    selectedRows: Record<string, any>[];
    selectionRange: { r1: number; r2: number; c1: number; c2: number } | null;
    hasFilters: boolean;
    editable: boolean;
    rowCount: number;
    visibleRowCount: number;
    selectedRowCount: number;
}

export type OptionConditionFn = (ctx: TableOptionContext) => boolean;
export type OptionCondition = boolean | string | OptionConditionFn;

export interface TableMoreOption {
    id?: string;
    label: string;
    icon?: string;
    class?: string;
    classname?: string;
    className?: string;
    tooltip?: string;
    title?: string;
    divider?: boolean;
    order?: number;
    placement?: "menu" | "toolbar";
    visible?: OptionCondition;
    hidden?: OptionCondition;
    condition?: OptionCondition;
    disabled?: OptionCondition;
    action?: (ctx: TableOptionContext, event: MouseEvent) => void;
    onclick?: (ctx: TableOptionContext, event: MouseEvent) => void;
    onClick?: (ctx: TableOptionContext, event: MouseEvent) => void;
}

export type HiddenOptionsRule =
    | string
    | string[]
    | Record<string, OptionCondition>
    | ((id: string, ctx: TableOptionContext) => boolean);

export interface CustomButtonOption {
    id?: string;
    label?: string;
    action?: (event: MouseEvent, ctx?: TableOptionContext) => void;
    class?: string;
    classname?: string;
    className?: string;
    classList?: string | string[];
    icon?: string;
    tooltip?: string;
    title?: string;
    disabled?: OptionCondition;
    visible?: OptionCondition;
    hidden?: OptionCondition;
    condition?: OptionCondition;
    styles?: Record<string, any>;
    style?: Record<string, any>;
    onclick?: (event: MouseEvent, ctx?: TableOptionContext) => void;
    onClick?: (event: MouseEvent, ctx?: TableOptionContext) => void;
    [key: string]: any;
}

export interface TableConfigColumn {
    fieldname: string;
    width?: number;
    hidden?: boolean;
    frozen?: boolean;
    [key: string]: any;
}

export interface TableConfig {
    exists?: boolean;
    data?: {
        columns?: TableConfigColumn[];
        [key: string]: any;
    };
    [key: string]: any;
}

export interface MyChildTableOptions {
    parent: HTMLElement | any | string;
    columns?: TableColumn[];
    report_columns?: TableColumn[];
    data?: Record<string, any>[];
    report_name?: string;
    doctype?: string;
    table_config?: TableConfig;
    get_cache_table?: boolean;
    pagination?: PaginationOptions | boolean;
    additional_header_rows?: AdditionalHeaderRow[];
    additional_header_start_index?: number;
    custom_button?: CustomButtonOption[];
    more_options?: TableMoreOption[];
    hidden_options?: HiddenOptionsRule;
    hide_options?: HiddenOptionsRule;
    disableColumnAction?: boolean;
    disableColumnMove?: boolean;
    disableSort?: boolean;
    disableFreeze?: boolean;
    disableRemove?: boolean;
    toolbar_right?: boolean;
    show_toolbar_right?: boolean;
    hide_toolbar_right?: boolean;
    remove_toolbar_right?: boolean;
    before_render?: (report: any) => void;

    // Editable & Child Table specific options
    indent_report?: boolean;
    indent_field?: string;
    collapse_all?: boolean;
    editable?: boolean;
    cell_read_only?: CellReadOnlyRule;
    edit_trigger?: "dblclick" | "click";
    allow_add_row?: boolean;
    allow_delete_row?: boolean;
    allow_paste?: boolean;
    paste_add_rows?: boolean;
    show_context_menu?: boolean;
    context_menu_title?: string;
    context_menu_mode?: "append" | "replace";
    context_menu_items?: MyContextMenuItem[] | ((ctx: TableContextMenuContext) => MyContextMenuItem[]);
    contextMenuItems?: MyContextMenuItem[] | ((ctx: TableContextMenuContext) => MyContextMenuItem[]);
    show_row_checkbox?: boolean;
    show_toolbar?: boolean;
    show_column_settings?: boolean;
    show_jump_to_column?: boolean;
    show_copy_json?: boolean;
    show_stats_bar?: boolean;
    show_filter_row?: boolean;
    height?: string;
    max_height?: string;

    // Frappe Form child table binding
    frm?: any;
    fieldname?: string;
    child_doctype?: string;
    auto_sync_frm?: boolean;

    // Lifecycle & editing callbacks
    on_cell_change?: (context: CellChangeContext) => void;
    on_row_add?: (context: { row: Record<string, any>; rowIndex: number; table: any }) => void;
    on_row_delete?: (context: { rows: Record<string, any>[]; indices: number[]; table: any }) => void;
    on_row_select?: (context: { selectedRows: Record<string, any>[]; table: any }) => void;
    on_paste?: (context: PasteContext) => void;

    [key: string]: any;
}

export interface SortState {
    column?: TableColumn;
    fieldname: string;
    direction: "asc" | "desc";
}

export interface CellCoord {
    row: number;
    col: number;
}

export interface SelectionState {
    start: CellCoord;
    end: CellCoord;
}

export interface SelectionCellsInfo {
    cells: HTMLElement[];
    values: any[];
    numericValues: number[];
}

export interface ResizeState {
    index?: number;
    th?: HTMLElement;
    column?: TableColumn;
    startX: number;
    startWidth: number;
    minWidth?: number;
    resizerEl?: HTMLElement;
    hasResized?: boolean;
}

export interface RowResizeState {
    row: Record<string, any>;
    rows: Record<string, any>[];
    tr: HTMLElement;
    startY: number;
    startHeight: number;
    resizerEl?: HTMLElement;
    hasResized?: boolean;
}

export interface ActiveEditState {
    rowIndex: number;
    colIndex: number;
    row: Record<string, any>;
    column: TableColumn;
    td: HTMLElement;
    oldValue: any;
    overlayEl?: HTMLElement | null;
    control?: any;
    inputEl?: HTMLElement | null;
    cleanup?: () => void;
    committing?: boolean;
}

export interface HierarchyNode {
    row: Record<string, any>;
    level: number;
    children: HierarchyNode[];
    parent?: HierarchyNode | null;
    index: number;
}

export interface ColumnCorners {
    startCell: HTMLElement;
    endCell: HTMLElement;
}

export interface GridCorners {
    startCell: HTMLElement;
    endCell: HTMLElement;
}
