declare global {
    interface Window {
        frappe?: any;
        ditech?: any;
        __?: (text: string, args?: any[]) => string;
    }
}

export type FieldType =
    | "Data"
    | "Int"
    | "Float"
    | "Currency"
    | "Percent"
    | "Check"
    | "Date"
    | "Datetime"
    | "Link"
    | "Dynamic Link"
    | "Select"
    | "Small Text"
    | "Text"
    | string;

export interface DecoratorStyle {
    [property: string]: string | number;
}

export interface DecoratorAttributes {
    [attr: string]: string | number | boolean;
}

export interface CellDecoratorResult {
    class?: string | string[];
    style?: DecoratorStyle | string;
    attributes?: DecoratorAttributes;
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

export type CellDecorator = (
    context: CellDecoratorContext
) => CellDecoratorResult | void;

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
    options?: any;
    precision?: number;
    default?: any;
    [key: string]: any;
}

export interface AdditionalHeaderCell {
    title: string;
    fieldname?: string;
    endFieldname?: string;
    colspan?: number;
    rowspan?: number;
    header_cell_decorator?: HeaderDecorator;
    [key: string]: any;
}

export type AdditionalHeaderRow = AdditionalHeaderCell[];

export interface PaginationOptions {
    enabled?: boolean;
    pageSize?: number;
    pageSizes?: number[];
}

export interface CustomButtonOption {
    label?: string;
    action?: (event: MouseEvent) => void;
    class?: string;
    classname?: string;
    className?: string;
    classList?: string | string[];
    icon?: string;
    tooltip?: string;
    title?: string;
    disabled?: boolean;
    styles?: Record<string, any>;
    style?: Record<string, any>;
    onclick?: (event: MouseEvent) => void;
    onClick?: (event: MouseEvent) => void;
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

export interface EasyTableOptions {
    parent: HTMLElement | any | string;
    columns: TableColumn[];
    report_columns?: TableColumn[];
    data?: Record<string, any>[];
    report_name?: string;
    doctype?: string;
    table_config?: TableConfig;
    get_cache_table?: boolean;
    pagination?: PaginationOptions;
    additional_header_rows?: AdditionalHeaderRow[];
    additional_header_start_index?: number;
    custom_button?: CustomButtonOption[];
    disableColumnAction?: boolean;
    disableColumnMove?: boolean;
    disableSort?: boolean;
    disableFreeze?: boolean;
    disableRemove?: boolean;
    toolbar_right?: boolean;
    before_render?: (report: any) => void;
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
    th: HTMLElement;
    column: TableColumn;
    startX: number;
    startWidth: number;
    minWidth: number;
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
