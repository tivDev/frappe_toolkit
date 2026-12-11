# EasyTable

> High-performance, spreadsheet-grade interactive datatable component written in TypeScript for Frappe & ERPNext reports and web applications.

---

## 📖 Table of Contents

- [Introduction](#-introduction)
  - [Key Highlights](#key-highlights)
- [Architecture & Class Hierarchy](#-architecture--class-hierarchy)
  - [Class Inheritance Structure](#class-inheritance-structure)
  - [Directory & Module Structure](#directory--module-structure)
  - [Lifecycle & Execution Flow](#lifecycle--execution-flow)
  - [Event-Driven Data Flow](#event-driven-data-flow)
- [Usage Guide](#-usage-guide)
  - [1. Frappe Query Report Integration](#1-frappe-query-report-integration)
  - [2. Column & Cell Decorators](#2-column--cell-decorators)
  - [3. Multi-Level / Grouped Headers](#3-multi-level--grouped-headers)
  - [4. Hierarchical / Tree Tables](#4-hierarchical--tree-tables)
  - [5. Custom Toolbar Buttons](#5-custom-toolbar-buttons)
  - [6. Standalone DOM Initialization](#6-standalone-dom-initialization)
- [Features & Interactions](#-features--interactions)
  - [Excel-Grade Selection & Math Stats](#excel-grade-selection--math-stats)
  - [Toolbar Controls Layout](#toolbar-controls-layout)
  - [Real-Time Filtering & Text Highlights](#real-time-filtering--text-highlights)
  - [Non-Destructive Sorting](#non-destructive-sorting)
  - [Column Freezing & Resizing](#column-freezing--resizing)
  - [Clipboard & Marching Ants Animation](#clipboard--marching-ants-animation)
- [Configuration Reference](#-configuration-reference)
  - [EasyTable Options](#easytable-options)
  - [Column Definition](#column-definition)
  - [Additional Header Rows Definition](#additional-header-rows-definition)
  - [Cell Decorator Format](#cell-decorator-format)
- [EventBus Reference](#-eventbus-reference)
- [TypeScript Definitions](#-typescript-definitions)

---

## 🌟 Introduction

**EasyTable** is a modern, modular, event-driven data table built specifically for Frappe Framework and ERPNext. It replaces standard report tables with an interactive, Excel-like grid that provides high performance, rich formatting, real-time math calculation, hierarchical tree expansion, and clipboard interoperability.

### Key Highlights

- **Spreadsheet Selection & Real-Time Stats**: Click-and-drag cell selection, Shift+Arrow navigation, and automatic live computation of `Sum`, `Diff`, `Avg`, `Min`, `Max`, and `Selected Count` in the bottom status bar with one-click copy.
- **Multi-Level / Grouped Headers**: Support for multi-tiered headers (`additional_header_rows`) with column spanning (`colspan`), row spanning (`rowspan`), and build-time validation against report fields.
- **Granular Cell & Header Decorators**: Programmatic styling, CSS class injection, and HTML attribute bindings via `cell_decorator` functions for both headers and data cells.
- **Hierarchical Tree Reports**: Automatic detection of parent-child rows based on `indent`, expandable/collapsible row branches, and bulk Expand/Collapse actions.
- **Non-Destructive Fast Sorting**: Utilizes CSS `order` property to instantly reorder rows without unmounting or rebuilding DOM nodes, complete with ascending and descending sort arrow indicators.
- **Interactive Column Filters**: Real-time per-column text filtering, case-sensitive toggle (`Aa`), checkbox boolean filters (`TRUE`/`FALSE`), and instant search term highlighting (`<mark>`).
- **Flexible Column Layout**: Draggable column reordering, pointer-based column resizing, and column freezing (sticky pinned columns).
- **Clipboard Integration**: Copy visible rows, all rows, or selected cells as Tab-Separated Values (TSV) directly compatible with Microsoft Excel and Google Sheets, accompanied by animated "marching ants" visual feedback.
- **Layout Persistence**: Automatically saves column widths, custom order, freeze status, and tree collapse states to the backend database via Frappe RPC.
- **Strictly Typed TypeScript**: Fully typed interfaces, state stores, and class hierarchies.

---

## 🏗 Architecture & Class Hierarchy

### Class Inheritance Structure

EasyTable is built upon a clean **Class Extension Pattern** where each layer encapsulates a specific responsibility of the datatable lifecycle:

```mermaid
classDiagram
    BaseTable <|-- TableHeaderTable
    TableHeaderTable <|-- TableDataTable
    TableDataTable <|-- TableInteractionTable
    TableInteractionTable <|-- EasyTable

    class BaseTable {
        +bus: EventBus
        +store: TableStore
        +mount()
        +ensureResizeStyles()
        +createToolbar()
        +createTableWrapper()
        +createStatsBar()
        +init()
        +destroy()
        +showAlert()
    }

    class TableHeaderTable {
        +ensureSequenceColumn()
        +normalizeAdditionalHeaderRows()
        +syncAdditionalHeaderRowspans()
        +showHeaderMenu()
        +toggleColumnFreeze()
        +startResize()
        +updateFrozenOffsets()
        +updateSortIndicators()
        +onHeaderDragStart()
        +reorderColumn()
    }

    class TableDataTable {
        +renderBody()
        +applyCellDecorator()
        +updateTotalRow()
        +setFilter()
        +clearFilters()
        +sortRows()
        +resetSort()
        +applyVisibility()
        +goToPage()
        +setPageSize()
        +toggleRow()
        +expandAll()
        +collapseAll()
    }

    class TableInteractionTable {
        +clearSelection()
        +selectAllCells()
        +onCellPointerDown()
        +updateSelectionStats()
        +onTableKeyDown()
        +copyAllRows()
        +copyVisibleRows()
        +copySelection()
        +showCopyMarchingAnts()
    }

    class EasyTable {
        +CALCULATION_FIELD_TYPES
        +TOTAL_FIELD_TYPES
        +ARROW_STEPS
        +isChecked()
        +normalizeCheck()
        +validateAdditionalHeaderRows()
        +configureReport()
    }
```

1. **`BaseTable`**: Manages the container lifecycle, DOM wrappers, resize styles, toolbar structure, statistics bar, and subscriber initialization.
2. **`TableHeaderTable`**: Handles multi-tier grouped headers (`additional_header_rows`), rowspans, column resizing, drag-and-drop reordering, column freezing (sticky positioning), and header context menus.
3. **`TableDataTable`**: Controls data body rendering, cell decorators, tree hierarchy (`indent`), client-side filtering, CSS non-destructive sorting, pagination, and config caching.
4. **`TableInteractionTable`**: Manages spreadsheet cell selection, keyboard navigation (<kbd>Shift</kbd>+Arrow keys), clipboard copy actions (TSV output), and animated marching ants feedback.
5. **`EasyTable`**: The top-level facade extending `TableInteractionTable`. Provides the static report integration `EasyTable.configureReport(report, options)` and validation utilities.

---

### Directory & Module Structure

```
easy_table/
├── index.ts                      # Central library entry point & re-exports
├── EasyTable.ts                  # Main Facade component & report configuration
├── bus.ts                        # EventBus implementation (pub/sub)
├── constants.ts                  # Event constants, fieldtype sets, CSS stylesheet
├── types.ts                      # Central TypeScript interfaces & types
├── base/                         # Class inheritance layers
│   ├── BaseTable.ts              # Lifecycle, DOM wrappers, toolbar, stats bar
│   ├── TableHeaderTable.ts       # Headers, multi-tier rows, column resize/drag/freeze
│   ├── TableDataTable.ts         # Body rendering, decorators, trees, filters, pagination
│   └── TableInteractionTable.ts  # Cell selection, clipboard, keyboard navigation, marching ants
├── renderers/                    # Specialized DOM rendering modules
│   ├── header.ts                 # Header cell rendering & multi-tier synchronization
│   ├── body.ts                   # Body rows, cell decorators, indent logic
│   ├── filters.ts                # Column header filter dropdowns
│   └── total-row.ts              # Total / summary row calculation & rendering
├── state/                        # State store & table actions
│   ├── store.ts                  # TableStore (single source of truth)
│   └── actions.ts                # Pure action dispatchers (mutations + event emissions)
├── subscribers/                  # Event-driven subscribers
│   ├── render.subscriber.ts      # DOM render & scroll synchronization
│   ├── visibility.subscriber.ts  # Row visibility, tree toggles, highlighting
│   ├── selection.subscriber.ts   # Range selection styles & aggregate statistics
│   ├── pagination.subscriber.ts  # Pagination controls & infinite scroll
│   └── persistence.subscriber.ts # DB & cache synchronization
└── utils/                        # Formatting & utility functions
    ├── format.ts                 # Value formatting, tooltips, currency, comparator
    ├── hierarchy.ts              # Tree computation, forest builder, flattening
    └── clipboard.ts              # TSV generators, clipboard writer, marching ants
```

---

### Lifecycle & Execution Flow

```mermaid
sequenceDiagram
    autonumber
    actor Dev as Developer / Frappe Report
    participant ET as EasyTable Facade
    participant Store as TableStore
    participant Bus as EventBus
    participant Sub as Subscribers
    participant Rend as Renderers
    participant DOM as Browser DOM

    Dev->>ET: EasyTable.configureReport(report, options)
    Note over Dev,ET: Monkey-patches report.render_datatable
    ET->>Store: new TableStore(options)
    Store->>Store: ensureSequenceColumn(), computeHierarchy()
    ET->>Bus: new EventBus()
    ET->>Sub: Initialize Subscribers (render, visibility, selection, pagination, persistence)
    Sub->>Bus: bus.on(EVENT, handler)
    ET->>Store: Mount (Toolbar, TableWrapper, StatsBar)
    ET->>Bus: emit("table:render")
    Bus->>Sub: handle RENDER event
    Sub->>Rend: createHeader(), createFilterRow(), renderBody()
    Rend->>DOM: Build DOM Nodes & Attach WeakMap References
    Sub->>DOM: Sync horizontal scroll & start ResizeObserver
    Bus->>Sub: emit("visibility:update")
    Sub->>DOM: Apply row display, highlights & stats bar counts
```

---

### Event-Driven Data Flow

When a user interacts with the table, the flow follows a unidirectional cycle:

```mermaid
flowchart LR
    A["User Action<br/>Filter / Sort / Select / Resize"] --> B["State Action<br/>actions.ts"]
    B --> C["TableStore<br/>Mutate State"]
    C --> D["EventBus<br/>Emit EVENT"]
    D --> E["Subscribers<br/>React to EVENT"]
    E --> F["Renderers / DOM<br/>Update UI / Styles"]
```

1. **User Interaction**: User types into a column filter input or drags to select cells.
2. **Action Dispatch**: The event listener calls a function in `actions.ts` (e.g. `setFilter(store, bus, fieldname, value)`).
3. **Store Mutation**: `store.filters[fieldname] = value`.
4. **Event Emission**: `bus.emit(EVENTS.FILTER_CHANGE, ...)`.
5. **Subscriber Reaction**: `visibility.subscriber.ts` receives the event and debounces via `requestAnimationFrame`.
6. **DOM Update**: Rows matching filters remain visible; non-matching rows receive `display: none`; search terms are wrapped in `<mark class="easy-table-highlight">`; stats bar row counts refresh.

---

## 💻 Usage Guide

### 1. Frappe Query Report Integration

The standard way to use EasyTable in ERPNext/Frappe is via `ditech.ui.EasyTable.configureReport()` inside the report's JavaScript file (e.g., `item_details.js`):

```javascript
frappe.query_reports["Item Details"] = {
    filters: [
        {
            fieldname: "item_group",
            label: __("Item Group"),
            fieldtype: "Link",
            options: "Item Group",
        },
    ],

    onload: function (report) {
        // Configure Frappe Query Report to render using EasyTable
        ditech.ui.EasyTable.configureReport(report, {
            // Optional callback run right before rendering
            before_render: function () {
                // Modify or decorate columns dynamically
            },
            pagination: {
                enabled: true,
                pageSize: 100,
            },
        });
    },
};
```

---

### 2. Column & Cell Decorators

Columns can define custom `cell_decorator` objects to style headers and body cells dynamically.

```javascript
frappe.query_reports["Item Details"] = {
    onload: function (report) {
        ditech.ui.EasyTable.configureReport(report, {
            before_render: function () {
                const stockCol = this.columns.find(col => col.fieldname === "stock_qty");
                if (stockCol) {
                    stockCol.cell_decorator = {
                        // Header styling
                        header(value, row, column, table) {
                            return {
                                styles: {
                                    backgroundColor: "#0b5394",
                                    color: "#ffffff",
                                    textAlign: "center",
                                },
                            };
                        },

                        // Body cell styling
                        body(value, row, column, table) {
                            const qty = Number(value);
                            if (qty < 0) {
                                return {
                                    classname: "text-danger font-weight-bold",
                                    styles: { backgroundColor: "#fee2e2" },
                                    attributes: { "data-negative": "true" },
                                };
                            } else if (row.is_group) {
                                return {
                                    styles: { fontWeight: "bold", background: "#fef9c3" },
                                };
                            }
                        },
                    };
                }
            },
        });
    },
};
```

#### Supported Decorator Return Formats

The decorator function can return:
1. **String**: CSS class names added to the cell element (e.g., `"font-weight-bold text-center"`).
2. **Object**:
   - `styles` or `style`: Key-value map of CSS rules (supports camelCase and kebab-case).
   - `classname` / `className` / `classList`: CSS class strings or string arrays.
   - `attributes`: Key-value map of custom HTML attributes (e.g., `{ "data-status": "active" }`).

---

### 3. Multi-Level / Grouped Headers

EasyTable supports stacked, grouped header rows above the standard column headers using `additional_header_rows`.

```javascript
ditech.ui.EasyTable.configureReport(report, {
    additional_header_rows: [
        {
            cells: [
                {
                    label: __("General Information"),
                    fieldname: "item_code",
                    endFieldname: "item_name",
                    align: "center",
                },
                {
                    label: __("Inventory Balances"),
                    fieldname: "actual_qty",
                    endFieldname: "val_rate",
                    align: "center",
                },
            ],
        },
    ],
});
```

> [!NOTE]
> - `fieldname`: Field where the group starts.
> - `endFieldname`: Field where the group ends. EasyTable computes the `colspan` automatically.
> - `colspan`: Optional explicit span length.
> - `rowspan`: Optional vertical cell span across header tiers.
> - EasyTable automatically validates that all referenced fieldnames exist in the report columns, alerting developers to any mismatches immediately.

---

### 4. Hierarchical / Tree Tables

If rows contain an `indent` property (e.g. `indent: 0`, `indent: 1`), EasyTable automatically renders tree hierarchy controls:

- Child rows are indented proportionately (`indent * 20 + 8 px`).
- Parent rows display interactive chevron toggles (`▼` / `►`).
- Clicking a parent row expands or collapses its sub-tree.
- Toolbar displays **Expand All** and **Collapse All** buttons.

To collapse all branches by default on load:

```javascript
ditech.ui.EasyTable.configureReport(report, {
    collapse_all: true,
});
```

---

### 5. Custom Toolbar Buttons

Add custom action buttons directly to the table toolbar:

```javascript
ditech.ui.EasyTable.configureReport(report, {
    custom_button: [
        {
            label: __("Help"),
            classname: "btn-secondary btn-sm text-info",
            tooltip: __("Click for help on this report"),
            onclick: function (event) {
                frappe.msgprint({
                    title: __("Help"),
                    message: __("Instructions for using this report..."),
                    indicator: "blue",
                });
            },
        },
    ],
});
```

---

### 6. Standalone DOM Initialization

EasyTable can also be instantiated directly outside of Frappe Query Reports:

```typescript
import { EasyTable } from "/assets/frappe_toolkit/js/frappe_toolkit.bundle.js";

const container = document.getElementById("my-table-container");

const table = new EasyTable({
    parent: container,
    columns: [
        { fieldname: "id", label: "ID", width: 80, freeze: true },
        { fieldname: "title", label: "Title", width: 220 },
        { fieldname: "amount", label: "Amount", fieldtype: "Currency", width: 140 },
    ],
    data: [
        { id: 101, title: "Invoice A", amount: 2500 },
        { id: 102, title: "Invoice B", amount: 4800 },
    ],
    pagination: {
        enabled: true,
        pageSize: 50,
    },
});
```

---

## ⚡ Features & Interactions

### Excel-Grade Selection & Math Stats

- **Click & Drag**: Select a 2D range of cells across any row and column boundary.
- **Keyboard Navigation**: Use <kbd>↑</kbd>, <kbd>↓</kbd>, <kbd>←</kbd>, <kbd>→</kbd> to navigate, and hold <kbd>Shift</kbd> to expand the selected range.
- **Live Statistics**: As cells are selected, the status bar calculates aggregate math instantly for numeric fields:
  - **Total Rows** | **Visible Rows**
  - **Selected Cells**: Count of selected elements
  - **Sum**: Cumulative total
  - **Diff**: Difference (first cell minus subsequent cells)
  - **Avg**: Mean value
  - **Min** / **Max**: Extremes within the selection
- **Click to Copy Stat**: Clicking any metric in the status bar copies its value to the clipboard.

### Toolbar Controls Layout

The toolbar buttons are organized logically from left to right:

```
[ Expand All ] [ Collapse All ]  [ Copy All ] [ Copy Visible ]  [ Clear Filters ]  [ Custom Buttons... ]  ...  [ Page Navigation ]
```

1. **Expand All / Collapse All**: Rendered dynamically whenever rows contain `indent` data.
2. **Copy All**: Copies all records in TSV format.
3. **Copy Visible**: Copies only currently visible/unfiltered rows in TSV format.
4. **Clear Filters**: Resets all active search and filter inputs across all columns.
5. **Custom Buttons**: Application-specific action triggers (e.g., Help).
6. **Pagination**: Page size selector and page navigation arrows (when pagination is enabled).

### Real-Time Filtering & Text Highlights

- Each column includes an integrated search input directly beneath its header.
- **Case-Sensitivity**: Click the <kbd>Aa</kbd> button on any filter input to toggle case-sensitive search.
- **Boolean Fields**: Columns with `fieldtype: "Check"` automatically render a `TRUE` / `FALSE` dropdown selector.
- **Search Highlighting**: Text matching filter criteria is immediately highlighted across all visible cells using `<mark class="easy-table-highlight">`.

### Non-Destructive Sorting

- Sort any column ascending or descending via the column header menu or click.
- Visual arrows (`fa fa-long-arrow-up` / `fa fa-long-arrow-down`) clearly indicate active sort direction.
- Rows are rearranged in the browser view via the CSS `order` property without detaching DOM nodes, preserving scroll positions, active selections, and DOM references.

### Column Freezing & Resizing

- **Freeze Columns**: Pin key columns (like `sequence_number` or code IDs) to the left edge of the table. Sticky offsets are automatically updated so horizontal scrolling stays seamless.
- **Resize Columns**: Drag resizer bars on column headers to adjust widths. Last column auto-stretches to fill unused wrapper space.
- **Column Reordering**: Drag-and-drop column headers to reorder them horizontally.

### Clipboard & Marching Ants Animation

- <kbd>Ctrl</kbd> + <kbd>C</kbd> / <kbd>Cmd</kbd> + <kbd>C</kbd>: Copies currently selected cells formatted as TSV.
- **Toolbar Actions**:
  - **All Rows**: Copies the complete dataset as TSV.
  - **Visible Rows**: Copies only currently filtered and expanded rows.
- **Column Menu**: Copy all values belonging to a single column.
- **Marching Ants**: Copied cells flash with an animated dashed boundary indicating successful clipboard extraction.

---

## ⚙️ Configuration Reference

### EasyTable Options

| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `parent` | `HTMLElement` | `null` | DOM container element to mount EasyTable into. |
| `columns` | `TableColumn[]` | `[]` | List of column definitions. |
| `data` | `Record<string, any>[]` | `[]` | Dataset row objects. |
| `report_name` | `string` | `""` | Name of the report (used for backend settings caching). |
| `doctype` | `string` | `""` | Reference DocType for permissions and configuration saving. |
| `pagination` | `PaginationOptions` | `{ enabled: true, pageSize: 25 }` | Pagination settings (`enabled`, `pageSize`, `toolbar_right`). |
| `collapse_all` | `boolean` | `false` | Whether to collapse all tree branches initially on mount. |
| `custom_button` | `CustomButtonOption[]` | `[]` | Toolbar action button definitions. |
| `additional_header_rows` | `AdditionalHeaderRow[]` | `[]` | Multi-level / grouped header tier configurations. |
| `sequence_column` | `Partial<TableColumn>` | `null` | Custom configuration override for the sequence number column. |
| `disableColumnAction` | `boolean` | `false` | Disable column header dropdown menu. |
| `disableColumnMove` | `boolean` | `false` | Disable dragging column headers to reorder. |
| `disableSort` | `boolean` | `false` | Disable column sorting. |
| `disableFreeze` | `boolean` | `false` | Disable freezing/unfreezing columns. |
| `disableRemove` | `boolean` | `false` | Disable hiding/removing columns from the menu. |

---

### Column Definition

| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `fieldname` | `string` | **Required** | Unique property name corresponding to row data keys. |
| `label` | `string` | `""` | Header title displayed in the column header. |
| `fieldtype` | `string` | `"Data"` | Fieldtype (`"Data"`, `"Currency"`, `"Float"`, `"Int"`, `"Check"`, `"Link"`, etc.). |
| `width` | `number` | `150` | Default width in pixels. |
| `freeze` | `boolean` | `false` | Whether the column is pinned to the left edge. |
| `no_filter` | `boolean` | `false` | Set to `true` to disable the filter input for this column. |
| `custom_class` | `string` | `""` | CSS classes applied to header, filter, and body cells. |
| `cell_decorator` | `CellDecorator` | `null` | Hook containing `header(value, row, col, table)` and `body(value, row, col, table)`. |

---

### Additional Header Rows Definition

Each item in `additional_header_rows` defines a tier of headers with a `cells` array:

| Property | Type | Description |
| :--- | :--- | :--- |
| `label` | `string` | Group header title text. |
| `fieldname` | `string` | Column `fieldname` where the header span begins. |
| `endFieldname` | `string` | Column `fieldname` where the header span ends (inclusive). |
| `colspan` | `number` | Optional explicit span length (auto-calculated if omitted). |
| `rowspan` | `number` | Vertical span count across stacked header rows. |
| `align` | `"left" \| "center" \| "right"` | Text alignment. |
| `styles` | `Record<string, string>` | Inline styles map for this header group cell. |
| `classname` | `string` | Custom CSS classes for this header group cell. |

---

## 📡 EventBus Reference

EasyTable components communicate via decoupled events on `this.bus`:

| Event Name | Constant | Emitted When |
| :--- | :--- | :--- |
| `table:mount` | `EVENTS.MOUNT` | Table DOM elements are created and mounted. |
| `table:render` | `EVENTS.RENDER` | Full table layout render pass is executed. |
| `table:destroy` | `EVENTS.DESTROY` | Table instance is dismantled and observers disconnected. |
| `column:resize` | `EVENTS.COLUMN_RESIZE` | A column width has been resized. |
| `column:reorder` | `EVENTS.COLUMN_REORDER` | Column order has been shifted via drag-and-drop. |
| `column:freeze` | `EVENTS.COLUMN_FREEZE` | A column's frozen status is toggled. |
| `filter:change` | `EVENTS.FILTER_CHANGE` | User enters text into any column filter input. |
| `filter:clear` | `EVENTS.FILTER_CLEAR` | Filters are reset via the Clear Filters button. |
| `sort:change` | `EVENTS.SORT_CHANGE` | Column sort direction changes (asc/desc). |
| `sort:reset` | `EVENTS.SORT_RESET` | Sorting is cleared back to original data sequence. |
| `row:toggle` | `EVENTS.ROW_TOGGLE` | A hierarchical parent row is expanded or collapsed. |
| `selection:change` | `EVENTS.SELECTION_CHANGE` | Active cell selection box changes. |
| `visibility:update`| `EVENTS.VISIBILITY_UPDATE` | Visibility pass is triggered (filtering, pagination, tree). |
| `config:save` | `EVENTS.CONFIG_SAVE` | Table layout is persisted to database. |

---

## 🏷 TypeScript Definitions

All primary types can be imported directly from the module:

```typescript
import {
    EasyTable,
    TableColumn,
    EasyTableOptions,
    CustomButtonOption,
    AdditionalHeaderRow,
    AdditionalHeaderCell,
    SortState,
    ResizeState,
    PaginationOptions,
} from "frappe_toolkit/public/ts/components/easy_table";
```

---

## 📄 License

EasyTable is maintained under the MIT License. Developed for **frappe_toolkit** / Frappe Framework.
