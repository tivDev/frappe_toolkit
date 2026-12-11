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

export const EVENTS = {

    MOUNT: "table:mount",
    RENDER: "table:render",
    RENDER_BODY: "table:render-body",
    DESTROY: "table:destroy",

    COLUMN_RESIZE: "column:resize",
    COLUMN_REORDER: "column:reorder",
    COLUMN_FREEZE: "column:freeze",
    COLUMN_REMOVE: "column:remove",

    FILTER_CHANGE: "filter:change",
    FILTER_CLEAR: "filter:clear",
    FILTER_MATCH_CASE: "filter:match-case",

    ROW_TOGGLE: "row:toggle",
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
} as const;

export type EventName = (typeof EVENTS)[keyof typeof EVENTS] | string;

export const RESIZE_STYLES: string = `
    .easy-table-th { position: relative; }

    .easy-table-th {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 4px;
    }
    .easy-table-th-label {
        flex: 1 1 auto;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .easy-table-th-menu-btn {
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
    .easy-table-th-menu-btn:hover,
    .easy-table-th-menu-btn.easy-table-th-menu-btn-active {
        opacity: 0.5;
    }

    .easy-table-additional-header-row {
        background: var(--rp-color-bg-header) !important;
        min-height: 30px;
    }
    .easy-table-additional-header-row > .easy-table-th-group {
        justify-content: center;
        text-align: center;
        font-weight: 600;
        color: var(--rp-color-text-dark);
        background: var(--rp-color-bg-header);
        height: 30px;
        border-bottom: 1px solid var(--rp-color-border-dark);
        letter-spacing: 0.02em;
    }
    .easy-table-additional-header-row > .easy-table-th-group.easy-table-frozen {
        background: var(--rp-color-bg-header);
        z-index: 11;
    }
    .easy-table-additional-header-row > .easy-table-th-group.easy-table-th-group-leading {
        background: var(--rp-color-bg-sequence);
        border-right: 1px solid var(--rp-color-border-dark);
    }

    .easy-table-th[draggable="true"] {
        cursor: grab;
        user-select: none;
        -webkit-user-select: none;
    }
    .easy-table-th.easy-table-th-dragging {
        opacity: 0.4;
        cursor: grabbing;
    }
    .easy-table-th-label {
        flex: 1 1 auto;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .easy-table-sort-icon {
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
    .easy-table-th.easy-table-sort-asc .easy-table-sort-icon,
    .easy-table-th.easy-table-sort-desc .easy-table-sort-icon,
    .easy-table-sort-asc .easy-table-sort-icon,
    .easy-table-sort-desc .easy-table-sort-icon {
        color: inherit;
        opacity: 1;
    }

    .easy-table-th-drop-left::before,
    .easy-table-th-drop-right::before {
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
    .easy-table-th-drop-left::before { left: -1px; }
    .easy-table-th-drop-right::before { right: -1px; }

    .easy-table-resizer {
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
    .easy-table-th:last-child .easy-table-resizer {
        right: 0;
    }
    .easy-table-resizer::after {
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
    .easy-table-resizer:hover::after,
    .easy-table-resizer.easy-table-resizer-active::after {
        background: var(--rp-color-resizer-hover);
    }
    body.easy-table-resizing,
    body.easy-table-resizing * {
        cursor: col-resize !important;
        user-select: none !important;
    }

    .easy-table-header-menu {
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
    .easy-table-header-menu-item {
        padding: 5px 10px;
        cursor: pointer;
        white-space: nowrap;
        user-select: none;
    }
    .easy-table-header-menu-item:hover {
        background: var(--rp-color-menu-hover);
    }
    .easy-table-header-menu-item[aria-disabled="true"] {
        opacity: 0.45;
        cursor: not-allowed;
    }
    .easy-table-header-menu-sep {
        height: 1px;
        background: var(--rp-color-menu-separator);
        margin: 4px 0;
    }

    .easy-table-highlight {
        background: var(--rp-color-highlight-bg);
        color: var(--rp-color-highlight-text) !important;
        padding: 0px;
        border-radius: 2px;
        display: inline;
    }
    .easy-table-cell-value a {
        color: inherit;
        text-decoration: none;
    }
    .easy-table-cell-value a:hover {
        text-decoration: underline;
    }
    .easy-table-cell-value a .easy-table-highlight {
        background: var(--rp-color-highlight-bg);
        color: var(--rp-color-highlight-text) !important;
    }

    .easy-table-filter-wrap {
        display: flex;
        align-items: center;
        gap: 2px;
        width: 100%;
        height: 100%;
        min-width: 0;
        background: var(--rp-control-bg);
        border-radius: 5px;
    }
    .easy-table-filter-wrap .easy-table-filter-input {
        flex: 1 1 auto;
        min-width: 0;
    }
    .easy-table-filter-case-btn {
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
    .easy-table-filter-case-btn:hover {
        opacity: 1;
        background: var(--rp-color-control-hover);
    }
    .easy-table-filter-case-btn.active {
        opacity: 1;
        color: var(--rp-color-primary);
        background: var(--rp-color-primary-soft);
    }

    .easy-table-filter-check-wrap { background: transparent; }
    .easy-table-filter-check-select {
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
    .easy-table-filter-check-select:hover {
        background: var(--rp-color-bg-white);
    }
    .easy-table-filter-check-select:focus {
        background: var(--rp-color-bg-white);
        box-shadow: inset 0 0 0 1px var(--rp-color-primary);
    }

    .easy-table-cell[data-fieldtype="Check"] {
        justify-content: center;
    }
    .easy-table-cell[data-fieldtype="Check"] .easy-table-cell-value {
        display: flex;
        justify-content: center;
        align-items: center;
        width: 100%;
    }

    .easy-table-body .easy-table-cell,
    .easy-table-total .easy-table-cell {
        cursor: cell;
        user-select: none;
        -webkit-user-select: none;
    }
    .easy-table .easy-table-cell.easy-table-selected {
        background-color: var(--rp-color-selection) !important;
    }
    .easy-table .easy-table-cell.easy-table-frozen.easy-table-selected {
        background-color: var(--rp-color-selection-frozen) !important;
    }
    .easy-table-body .easy-table-row:hover .easy-table-cell.easy-table-selected,
    .easy-table-total .easy-table-row:hover .easy-table-cell.easy-table-selected {
        background-color: var(--rp-color-selection-hover) !important;
    }
    .easy-table-body .easy-table-row:hover .easy-table-cell.easy-table-frozen.easy-table-selected,
    .easy-table-total .easy-table-row:hover .easy-table-cell.easy-table-frozen.easy-table-selected {
        background-color: var(--rp-color-selection-frozen-hover) !important;
    }
    .easy-table:focus { outline: none; }
`;

