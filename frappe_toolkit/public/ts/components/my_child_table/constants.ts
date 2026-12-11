export const CALCULATION_FIELD_TYPES: Set<string> = new Set([
    "Float",
    "Currency",
    "Int",
    "Percent",
    "Data",
]);

export const TOTAL_FIELD_TYPES: Set<string> = new Set([
    "Currency",
    "Float",
    "Int",
    "Percent",
]);

export const ARROW_STEPS: Record<string, [number, number]> = {
    ArrowUp: [-1, 0],
    ArrowDown: [1, 0],
    ArrowLeft: [0, -1],
    ArrowRight: [0, 1],
};

export const DEFAULT_PAGE_SIZES: number[] = [20, 25, 50, 100, 200, 500, 1000];

export const DEFAULT_PAGE_SIZE: number = 25;

export const LAYOUT_FIELD_TYPES: Set<string> = new Set([
    "Section Break",
    "Column Break",
    "Tab Break",
    "Fold",
    "HTML",
    "Button",
    "Heading",
    "Image",
]);

export const NON_EDITABLE_FIELD_TYPES: Set<string> = new Set([
    "Read Only",
    "HTML",
    "Button",
    "Heading",
    "Image",
    "Section Break",
    "Column Break",
    "Tab Break",
    "Table",
    "Table MultiSelect",
]);

export const EVENTS = {
    MOUNT: "table:mount",
    RENDER: "table:render",
    RENDER_BODY: "table:render-body",
    DESTROY: "table:destroy",

    COLUMN_RESIZE: "column:resize",
    COLUMN_REORDER: "column:reorder",
    COLUMN_FREEZE: "column:freeze",
    COLUMN_REMOVE: "column:remove",
    SELECT_COLORS_CHANGE: "column:select-colors-change",

    FILTER_CHANGE: "filter:change",
    FILTER_CLEAR: "filter:clear",
    FILTER_MATCH_CASE: "filter:match-case",

    ROW_TOGGLE: "row:toggle",
    ROW_RESIZE: "row:resize",
    EXPAND_ALL: "row:expand-all",
    COLLAPSE_ALL: "row:collapse-all",

    SORT_CHANGE: "sort:change",
    SORT_RESET: "sort:reset",

    PAGE_CHANGE: "pagination:page-change",
    PAGE_SIZE_CHANGE: "pagination:page-size-change",
    PAGINATION_RESET: "pagination:reset",

    SELECTION_CHANGE: "selection:change",
    SELECTION_CLEAR: "selection:clear",
    SELECTION_ALL: "selection:all",

    VISIBILITY_UPDATE: "visibility:update",
    HIGHLIGHT_UPDATE: "highlight:update",

    CONFIG_SAVE: "config:save",
    CONFIG_LOAD: "config:load",
    CONFIG_APPLY: "config:apply",

    CELL_EDIT_START: "cell:edit-start",
    CELL_EDIT_COMMIT: "cell:edit-commit",
    CELL_EDIT_CANCEL: "cell:edit-cancel",
    CELL_VALUE_CHANGE: "cell:value-change",
    ROW_ADD: "row:add",
    ROW_DELETE: "row:delete",
    ROW_SELECT_CHANGE: "row:select-change",
    PASTE: "table:paste",
} as const;

export type EventName = (typeof EVENTS)[keyof typeof EVENTS] | string;

export const RESIZE_STYLES: string = `
    .my-child-table-th { position: relative; }

    .my-child-table-th {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 4px;
    }
    .my-child-table-th-label {
        flex: 1 1 auto;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .my-child-table-th-menu-btn {
        flex: 0 0 auto;
        border: none;
        background: transparent;
        padding: 0 4px;
        cursor: pointer;
        color: inherit;
        opacity: 0;
        line-height: 1;
        font-size: 12px;
        transition: opacity 0.15s ease;
    }
    .my-child-table-th-menu-btn:hover,
    .my-child-table-th-menu-btn.my-child-table-th-menu-btn-active {
        opacity: 0.5;
    }

    .my-child-table-additional-header-row {
        background: var(--rp-color-bg-header) !important;
        min-height: 30px;
    }
    .my-child-table-additional-header-row > .my-child-table-th-group {
        justify-content: center;
        text-align: center;
        font-weight: 600;
        color: var(--rp-color-text-dark);
        background: var(--rp-color-bg-header);
        height: 30px;
        border-bottom: 1px solid var(--rp-color-border-dark);
        letter-spacing: 0.02em;
    }
    .my-child-table-additional-header-row > .my-child-table-th-group.my-child-table-frozen {
        background: var(--rp-color-bg-header);
        z-index: 11;
    }
    .my-child-table-additional-header-row > .my-child-table-th-group.my-child-table-th-group-leading {
        background: var(--rp-color-bg-sequence);
        border-right: 1px solid var(--rp-color-border-dark);
    }

    .my-child-table-th[draggable="true"] {
        cursor: grab;
        user-select: none;
        -webkit-user-select: none;
    }
    .my-child-table-th.my-child-table-th-dragging {
        opacity: 0.4;
        cursor: grabbing;
    }
    .my-child-table-sort-icon {
        flex: 0 0 auto;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        margin-left: 6px;
        font-size: 11px;
        line-height: 1;
        color: inherit;
        opacity: 0.9;
        pointer-events: none;
        vertical-align: middle;
    }
    .my-child-table-th.my-child-table-sort-asc .my-child-table-sort-icon,
    .my-child-table-th.my-child-table-sort-desc .my-child-table-sort-icon,
    .my-child-table-sort-asc .my-child-table-sort-icon,
    .my-child-table-sort-desc .my-child-table-sort-icon {
        color: inherit;
        opacity: 1;
    }

    .my-child-table-th-drop-left::before,
    .my-child-table-th-drop-right::before {
        content: "";
        position: absolute;
        top: 0;
        bottom: 0;
        width: 3px;
        background: var(--rp-color-primary);
        z-index: 6;
        pointer-events: none;
        border-radius: 1px;
    }
    .my-child-table-th-drop-left::before { left: -1px; }
    .my-child-table-th-drop-right::before { right: -1px; }

    .my-child-table-resizer {
        position: absolute;
        top: 0;
        right: -3px;
        width: 6px;
        height: 100%;
        cursor: col-resize;
        user-select: none;
        touch-action: none;
        z-index: 5;
    }
    .my-child-table-th:last-child .my-child-table-resizer {
        right: 0;
    }
    .my-child-table-resizer::after {
        content: "";
        position: absolute;
        top: 15%;
        bottom: 15%;
        left: 50%;
        width: 2px;
        transform: translateX(-50%);
        background: transparent;
        transition: background 0.12s;
    }
    .my-child-table-resizer:hover::after,
    .my-child-table-resizer.my-child-table-resizer-active::after {
        background: var(--rp-color-resizer-hover);
    }
    body.my-child-table-resizing,
    body.my-child-table-resizing * {
        cursor: col-resize !important;
        user-select: none !important;
    }

    .my-child-table-body .my-child-table-row {
        position: relative;
    }
    .my-child-table-row-resizer {
        position: absolute;
        left: 0;
        right: 0;
        bottom: -3px;
        height: 6px;
        cursor: row-resize;
        user-select: none;
        touch-action: none;
        z-index: 6;
    }
    .my-child-table-row-resizer::after {
        content: "";
        position: absolute;
        left: 0;
        right: 0;
        top: 50%;
        height: 2px;
        transform: translateY(-50%);
        background: transparent;
        transition: background 0.12s;
    }
    .my-child-table-row-resizer:hover::after,
    .my-child-table-row-resizer.my-child-table-row-resizer-active::after {
        background: var(--rp-color-resizer-hover);
    }
    body.my-child-table-row-resizing,
    body.my-child-table-row-resizing * {
        cursor: row-resize !important;
        user-select: none !important;
    }

    .my-child-table-header-menu {
        position: fixed;
        min-width: 180px;
        background: var(--rp-color-menu-bg);
        border: 1px solid var(--rp-color-menu-border);
        border-radius: 6px;
        box-shadow: 0 6px 24px var(--rp-color-menu-shadow);
        padding: 4px 0;
        z-index: 10000;
        font-size: 13px;
        color: var(--rp-color-menu-text);
    }
    .my-child-table-header-menu-item {
        padding: 5px 10px;
        cursor: pointer;
        white-space: nowrap;
        user-select: none;
    }
    .my-child-table-header-menu-item:hover {
        background: var(--rp-color-menu-hover);
    }
    .my-child-table-header-menu-item[aria-disabled="true"] {
        opacity: 0.45;
        cursor: not-allowed;
    }
    .my-child-table-header-menu-sep {
        height: 1px;
        background: var(--rp-color-menu-separator);
        margin: 4px 0;
    }

    .my-child-table-highlight {
        background: var(--rp-color-highlight-bg);
        color: var(--rp-color-highlight-text) !important;
        padding: 0px;
        border-radius: 2px;
        display: inline;
    }
    .my-child-table-cell-value a {
        color: inherit;
        text-decoration: none;
    }
    .my-child-table-cell-value a:hover {
        text-decoration: underline;
    }
    .my-child-table-cell-value a .my-child-table-highlight {
        background: var(--rp-color-highlight-bg);
        color: var(--rp-color-highlight-text) !important;
    }

    .my-child-table-filter-wrap {
        display: flex;
        align-items: center;
        gap: 2px;
        width: 100%;
        height: 100%;
        min-width: 0;
        background: var(--rp-control-bg);
        border-radius: 5px;
    }
    .my-child-table-filter-wrap .my-child-table-filter-input {
        flex: 1 1 auto;
        min-width: 0;
    }
    .my-child-table-filter-case-btn {
        flex: 0 0 auto;
        border: none;
        background: transparent;
        color: var(--rp-color-text-muted);
        font-size: 11px;
        font-weight: 600;
        font-family: inherit;
        line-height: 1;
        padding: 3px 4px;
        cursor: pointer;
        border-radius: 4px;
        opacity: 0.45;
        transition: opacity 0.15s, background 0.15s, color 0.15s;
        user-select: none;
    }
    .my-child-table-filter-case-btn:hover {
        opacity: 1;
        background: var(--rp-color-control-hover);
    }
    .my-child-table-filter-case-btn.active {
        opacity: 1;
        color: var(--rp-color-primary);
        background: var(--rp-color-primary-soft);
    }

    .my-child-table-filter-check-wrap { background: transparent; }
    .my-child-table-filter-check-select {
        width: 100%;
        height: 100%;
        border: none;
        background: var(--rp-control-bg);
        color: var(--rp-color-text-dark);
        padding: 0 6px;
        font-size: 12px;
        font-family: inherit;
        outline: none;
        border-radius: 5px;
        cursor: pointer;
        transition: box-shadow 0.15s, background-color 0.15s;
        -webkit-appearance: none;
        -moz-appearance: none;
        appearance: none;
    }
    .my-child-table-filter-check-select:hover {
        background: var(--rp-color-bg-white);
    }
    .my-child-table-filter-check-select:focus {
        background: var(--rp-color-bg-white);
        box-shadow: inset 0 0 0 1px var(--rp-color-primary);
    }

    .my-child-table-cell[data-fieldtype="Check"] {
        justify-content: center;
    }
    .my-child-table-cell[data-fieldtype="Check"] .my-child-table-cell-value {
        display: flex;
        justify-content: center;
        align-items: center;
        width: 100%;
    }

    .my-child-table-body .my-child-table-cell,
    .my-child-table-total .my-child-table-cell {
        cursor: cell;
        user-select: none;
        -webkit-user-select: none;
    }
    .my-child-table-body .my-child-table-cell.my-child-table-editable {
        cursor: text;
    }
    .my-child-table-body .my-child-table-cell[data-fieldtype="Check"].my-child-table-editable {
        cursor: pointer;
    }
    .my-child-table .my-child-table-cell.my-child-table-selected {
        background-color: var(--rp-color-selection) !important;
    }
    .my-child-table .my-child-table-cell.my-child-table-frozen.my-child-table-selected {
        background-color: var(--rp-color-selection-frozen) !important;
    }
    .my-child-table-body .my-child-table-row:hover .my-child-table-cell.my-child-table-selected,
    .my-child-table-total .my-child-table-row:hover .my-child-table-cell.my-child-table-selected {
        background-color: var(--rp-color-selection-hover) !important;
    }
    .my-child-table-body .my-child-table-row:hover .my-child-table-cell.my-child-table-frozen.my-child-table-selected,
    .my-child-table-total .my-child-table-row:hover .my-child-table-cell.my-child-table-frozen.my-child-table-selected {
        background-color: var(--rp-color-selection-frozen-hover) !important;
    }
    .my-child-table:focus { outline: none; }
`;
