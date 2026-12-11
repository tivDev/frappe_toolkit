# CanvasChildTable Architecture Reference

All paths below are relative to `apps/frappe_toolkit/frappe_toolkit/` unless otherwise noted.

---

## 1. Component Overview & Purpose

`CanvasChildTable` is a high-performance HTML5 Canvas-based grid component engineered for Frappe and standalone web apps to render massive datasets (10,000+ to 100,000+ rows) smoothly at 60 FPS with zero DOM node explosion.

- **Source File**: `public/ts/components/canvas_child_table/index.ts`
- **Stylesheet**: `public/scss/canvas_child_table.scss`
- **Bundle Export**: `public/ts/index.ts` (`window.ditech.ui.CanvasChildTable`)
- **Test Harness / Test DocType**:
  - `apps/testing/testing/testing/doctype/canvas_test/canvas_test.js`
  - `apps/testing/testing/testing/doctype/canvas_test/canvas_test.json`
  - `apps/testing/testing/testing/doctype/canvas_test_item/canvas_test_item.json`

---

## 2. Architecture Map & Subsystems in `index.ts`

`CanvasChildTable` manages rendering, state, interactions, and editing within a clean, single-file modular architecture:

```
CanvasChildTable
├── DOM Layer & Virtual Scroller (viewportEl, canvas, scrollOverlay, scrollSpacer)
├── Canvas Render Engine (requestAnimationFrame, DPR scaling, viewport slicing)
├── State & Selection Engine (cell/row/col modes, multi-row drag, statistics)
├── Hierarchy / Tree Engine (indent, parent_row_name, is_group, folding)
├── Formatters & Currency Resolver (Frappe core parity, number formatting)
├── In-Cell Floating Editors (make_control, floating input, select menu)
├── Context Menu (MyContextMenu integration, submenus, actions)
└── Clipboard & I/O (TSV Copy, Matrix Paste, CSV Export)
```

### 2.1 DOM Layer & Scroller
- **`viewportEl` (`.cct-viewport`)**: Relative container bounding the grid.
- **`canvas` (`.cct-canvas`)**: Absolute `canvas` scaled by `window.devicePixelRatio` for sharp typography and borders on Retina/HiDPI screens.
- **`scrollOverlay` (`.cct-scroll-overlay`)**: Absolute native scrolling container (`overflow: scroll; z-index: 2; pointer-events: auto`). It drives virtual scrolling smoothly using native browser momentum and scrollbars.
- **`scrollSpacer` (`.cct-scroll-spacer`)**: Sized to total virtual grid height (`filteredData.length * rowHeight + headerHeight + optional 30px filter row`) and width, forcing the native scrollbar thumb to reflect total data volume.

### 2.2 Canvas Render Engine
- **Visible Viewport Slicing**:
  Calculates `startRow`, `endRow`, `startCol`, `endCol` from `scrollTop` and `scrollLeft`. Only visible cells are stroked and filled.
- **Header Rendering**:
  - Sticky column headers drawn across columns with sort indicators (`▲`/`▼`).
  - Sticky row number headers (`#f8f9fa`, width 46px) with highlighted selected row numbers (`#e0e7ff`).
- **Cell Drawing**:
  - Zebra striping (`#ffffff` / `#fafafa`) and group row backgrounds (`#f1f5f9`).
  - Cell border stroke (`#e2e8f0`).
  - Native Canvas Checkbox rendering (`fieldtype: "Check"`).
  - Rounded pastel badge pills with dropdown arrows for `Select` fieldtype.
  - Hierarchy indents and expandable chevron toggles (`▸` / `▾`) on first column.
  - Text alignment (left, center, right) and clipping to cell boundaries.
- **Selection Overlays**:
  - Cell selection box (`rgba(36, 144, 239, 0.15)` fill with `#2490ef` border and bottom-right corner drag handle).
  - Multi-row selection highlight (`rgba(36, 144, 239, 0.2)` covering full row width).
  - **Outside & Toolbar Click Deselect**: Clicking anywhere outside the cell grid viewport (including on toolbar buttons, search input, `...` dropdown menu, status bar, or outside the table on the page) or pressing `Escape` cleanly clears all selected cells (`clearSelection()`), resets row and column header highlights, and resets status bar counters to zero.

### 2.3 Value Formatting & Currency Resolution
- **`formatValue(val, col, row)`**:
  - Matches Frappe core formatting (`frappe.format(val, col, { only_value: true }, doc)`).
  - `Currency`: Resolves currency via `resolveCurrency()`, calls Frappe's `format_currency(val, currency, precision)`.
  - `Float`: Formats numbers with thousand separators via `format_number(val, null, precision)`.
  - `Int`: Formats integer via `cint()`.
  - `Percent`: Formats percentage with `%`.
  - `Date` / `Datetime` / `Time`: Formats using user locale settings via `frappe.datetime.str_to_user()`.
  - Strips HTML tags using `getOnlyText` before invoking Canvas text rendering.
- **`resolveCurrency(col, row)`**:
  - Hierarchy: `col.options` (field or currency code) $\rightarrow$ `row.currency` $\rightarrow$ `this.frm.doc.currency` $\rightarrow$ `frappe.meta.get_field_currency` $\rightarrow$ `frappe.boot.sysdefaults.currency || "USD"`.

### 2.4 In-Cell Editing (`startEdit` / `commitEdit`)
- **Floating Frappe Control Container (`.cct-control-container`)**:
  - Dynamically mounted over the active cell (`z-index: 25`).
  - Created via `frappe.ui.form.make_control({ df, parent, doc, doctype, docname, frm })`.
  - Stubs `validate_and_set_in_model` and `parse_validate_and_set_in_model` to prevent premature parent form mutations.
  - Explicitly populates input using `control.set_input(initialVal)` so existing values are preserved on edit.
- **Fallback Basic Input (`.cct-cell-editor`)**:
  - Used if Frappe control fails or for standard standalone usage.
- **Commit Logic (`commitEdit`)**:
  - Reads value via `get_input_value()`, `input.value`, or `get_value()`.
  - Parses dates via `control.parse(val)`.
  - Compares with previous cell value before mutating row to prevent unnecessary dirty state.

### 2.5 Select Pill & Popover Menu
- **Pills**:
  - Rendered with rounded pastel background badges (radius 9999px, height 22px) and chevron arrow `▾`.
  - Palette defined in `my_child_table/utils/format.ts` (`getSelectPillColors`).
- **Menu (`openSelectMenu`)**:
  - Notion / Sheets style floating search popover.
  - Keyboard navigation (`ArrowUp`, `ArrowDown`, `Enter`, `Escape`).
  - Search filter input when options count > 8.

### 2.6 Context Menu (`MyContextMenu`)
- **Integration**:
  - Uses `MyContextMenu` from `my_contexmenu/index.ts`.
  - Triggers on `contextmenu` event across rows and cells.
  - Actions:
    - **Edit Cell** (`Enter`)
    - **Copy** (`Ctrl+C`): TSV format.
    - **Paste** (`Ctrl+V`): Multiline/matrix tabular paste.
    - **Clear Cell(s)** (`Del`)
    - **Insert Row**: Submenu (`Above`, `Below`, `Add Child Row`, `Add Sibling Row`, `Duplicate Row`).
    - **Delete**: Submenu (`Delete Row`, `Delete Selected Rows (N)`, `Delete Child Rows`, `Delete All Rows`).
    - **Hierarchy**: `Expand All`, `Collapse All`.
    - **Export**: `Export to CSV`.
    - Custom items via `options.context_menu_items`.

### 2.7 Hierarchy Management
- **Fields**: Configurable via `options.hierarchy_field` (`parent_row_name`), `options.indent_field` (`indent`), `options.is_group_field` (`is_group`).
- **`recomputeHierarchy()`**: Filters and flattens rows, hiding children of collapsed parent nodes (`collapsedRowKeys`).
- **Node Helpers**: `addChildRow()`, `addSiblingRow()`, `deleteChildRows()`.

### 2.8 Marching Ants Border Animation
- **Excel-Style Continuous Animation**: Copied ranges (`Ctrl+C` or "Copy" context menu) trigger dual-phase alternating dashes (5px white, 5px blue) rotating at ~16px/sec.
- **High Contrast on Any Background**: Dual-phase alternating passes ensure 100% visibility over white, dark, group rows, and colored badge pills.
- **Lifecycle & Dismissal**:
  - `Escape`: Cancels copy buffer and clears ants.
  - `Paste`: Pastes data and flashes marching ants over target cells for 1.2s.
  - Cell Edit (`startEdit`): Automatically clears active copy buffer.
- **Methods**: `showCopyMarchingAnts()`, `flashMarchingAnts(range, duration)`, `clearCopyMarchingAnts()`, `getCopyRange()`.

### 2.9 Toolbar Dropdown & Custom Instance Options
- **Button `...`**: Placed directly after "Export CSV" in the right toolbar group.
- **Default Dropdown**: "Copy as JSON" (`copyRowsAsJson()`), exports clean JSON dataset to clipboard with Frappe alert and marching ants.
- **Instance API**:
  - `table.addToolbarDropdownItem({ id, label, icon, on_click })`
  - `table.setToolbarDropdownItems(items)`
  - `table.getToolbarDropdownItems()`

---

## 3. Options & Configuration Reference

```ts
export interface CanvasChildTableOptions {
    parent?: HTMLElement | string | any;
    frm?: any;                             // Parent Frappe form instance
    fieldname?: string;                    // Table fieldname on parent DocType
    child_doctype?: string;                // Child DocType name
    columns?: CanvasChildTableColumn[];    // Column schema definitions
    data?: any[];                          // Row data array
    editable?: boolean;                    // Default true
    enable_marching_ants?: boolean;        // Default true: show animated dashed border on copied/pasted cells
    row_height?: number;                   // Default 28px
    header_height?: number;                // Default 32px; height of the primary column-label row
    additional_header_rows?: CanvasAdditionalHeaderRow[]; // Optional grouped/spanning rows above the primary header
    additional_header_start_index?: number;// Default 1; first column index covered by additional header rows
    additional_header_row_height?: number; // Default 26px
    show_toolbar?: boolean;                // Default true
    show_search_box?: boolean;             // Default true; hides the global .cct-search-box when false
    hide_search_box_global?: boolean;      // Alias-style key to hide the global .cct-search-box
    hide_search_box_globle?: boolean;      // Misspelled alias kept for compatibility with requested key
    show_add_button?: boolean;             // Default true; "+ Add Row" also hides when editable is false
    show_column_filters?: boolean;         // Default false; per-column search row with options, match highlights, and 1/n counters below the main header
    show_status_bar?: boolean;             // Default true
    show_row_numbers?: boolean;            // Default true
    show_checkbox?: boolean;               // Default false
    show_copy_buttons?: boolean;           // Default true
    show_context_menu?: boolean;           // Default true
    toolbar_dropdown_items?: CanvasToolbarDropdownItem[]; // Custom [...] dropdown options
    context_menu_items?: MyContextMenuItem[] | ((ctx: any) => MyContextMenuItem[]);
    enable_hierarchy?: boolean;            // Default false
    empty_state_image?: string;            // Default "/assets/frappe/images/ui-states/list-empty-state.svg"
    empty_state_text?: string;             // Default "Nothing to show"
    hierarchy_field?: string;              // Default "parent_row_name"
    indent_field?: string;                 // Default "indent"
    is_group_field?: string;               // Default "is_group"
    theme?: "frappe" | "excel";
}
```

---

## 4. Navigation & "Jump to Column"

Following Frappe core form's native **"Jump to field"** (`frappe.ui.form.Form.prototype.show_jump_to_field_dialog`), CanvasChildTable provides built-in **"Jump to column"**:

1. **Trigger Points**:
   - **Toolbar `...` Menu**: Click the `...` button next to *Export CSV* and select **Jump to column**.
   - **Context Menu**: Right-click any cell and select **Jump to Column**.
   - **Keyboard Shortcut**: Press `Ctrl+J` when interacting with the table or when a cell is active.
   - **Instance API**: `table.jumpToColumn()` or `table.scrollToColumn("amount")`.

2. **Dialog Interaction**:
   - Opens a native `frappe.ui.Dialog` with title `Jump to column` and an `Autocomplete` field listing all available columns in format `Label (fieldname)`.
   - Autofocuses and selects input text immediately upon opening.
   - Automatically supports keyboard `Enter` to confirm and `Escape` to cancel.
   - Graceful fallback for non-Frappe environments using `window.prompt`.

3. **Viewport Scroll & Full Column Highlight**:
   - Calculates column offset `getColX(colIdx)` and column width.
   - Smoothly adjusts `scrollOverlay.scrollLeft` so the destination column is brought fully into view with margin.
   - Sets `selectMode = "col"` and highlights the entire column range from row 0 through the last row (`r1: 0, c1: colIdx, r2: maxRow, c2: colIdx`) for 1 second.
   - Highlights the sticky column header with `#e0e7ff` fill, bold `#1e40af` text, and accent border.
   - Encloses the full column with the translucent selection fill and solid boundary border for 1 second, then automatically settles to single-cell focus (`selectMode = "cell"`, cell `(activeRow, colIdx)`).
   - Updates status bar statistics (`Count`, `Sum`, `Avg`) for all values in that column.

