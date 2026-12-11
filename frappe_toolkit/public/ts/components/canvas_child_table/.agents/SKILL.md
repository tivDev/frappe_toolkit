---
name: canvas-child-table
description: >-
  Fast navigation, architecture map, rendering pipeline, conventions, and
  build/test workflow for the CanvasChildTable Frappe component in frappe_toolkit
  and its CanvasTest test harness. Use whenever editing, debugging, or extending
  CanvasChildTable canvas rendering, DPR scaling, in-cell Frappe form controls,
  Select badge pills, context menus, hierarchy/tree folding, cell/row selection,
  clipboard copy/paste, or formatting.
---

# CanvasChildTable Skill

Use this skill to jump directly to the right `CanvasChildTable` files, follow existing component conventions, and verify edits without scanning the full repository.

For detailed subsystem architecture, options reference, and component lifecycle, read [references/architecture.md](./references/architecture.md).

## Key Paths

- **Component Root**: `apps/frappe_toolkit/frappe_toolkit/public/ts/components/canvas_child_table/`
- **Primary Implementation**: `apps/frappe_toolkit/frappe_toolkit/public/ts/components/canvas_child_table/index.ts`
- **Stylesheet**: `apps/frappe_toolkit/frappe_toolkit/public/scss/canvas_child_table.scss`
- **Context Menu Integration**: `apps/frappe_toolkit/frappe_toolkit/public/ts/components/my_contexmenu/index.ts`
- **Public Bundle Entry**: `apps/frappe_toolkit/frappe_toolkit/public/ts/index.ts` (`window.ditech.ui.CanvasChildTable`)
- **Test Harness Form Script**: `apps/testing/testing/testing/doctype/canvas_test/canvas_test.js`
- **Test DocTypes**:
  - `apps/testing/testing/testing/doctype/canvas_test/canvas_test.json`
  - `apps/testing/testing/testing/doctype/canvas_test_item/canvas_test_item.json`

## Quick Edit Lookup (Jump Straight Here)

| Task / Area | Primary File & Method / Range |
| :--- | :--- |
| **In-Cell Floating Frappe Controls** (`make_control`, input binding, blur/commit) | `index.ts` &rarr; `startEdit()`, `commitEdit()`, `cancelEdit()` (~L990–L1200) |
| **Select Badge Pills & Popover Menu** (pastel pill badges, Notion-style search) | `index.ts` &rarr; `openSelectMenu()`, `renderCells()` (~L1209–L1400, L2460–L2520) |
| **Context Menu (`MyContextMenu`)** (Right-click menu, submenus, actions) | `index.ts` &rarr; `buildContextMenuItems()`, `showContextMenu()` (~L1860–L2050) |
| **Clipboard TSV & Matrix Paste** (Copy selection, Copy All, Copy Visible, Paste) | `index.ts` &rarr; `copySelection()`, `copyAllRows()`, `copyVisibleRows()`, `pasteFromClipboard()` (~L1830–L1960) |
| **Marching Ants Animated Border** (Excel-style crawling dashes on copy/paste) | `index.ts` &rarr; `showCopyMarchingAnts()`, `flashMarchingAnts()`, `clearCopyMarchingAnts()` (~L1780–L1860, L2680–L2730) |
| **Frappe Core Value Formatting & Currency** (`resolveCurrency`, `formatValue`) | `index.ts` &rarr; `resolveCurrency()`, `formatValue()` (~L2150–L2300) |
| **Canvas Render Loop & Viewport Slicing** (60 FPS virtual slicing, DPR scaling) | `index.ts` &rarr; `render()`, `renderCells()`, `renderHeader()` (~L2340–L2700) |
| **Additional Header Rows** (`additional_header_rows`, grouped/spanning labels above primary header) | `index.ts` &rarr; `rebuildAdditionalHeaderRows()`, `renderAdditionalHeaderRows()`, `renderHeaderCell()`, `hitTest()`, `setAdditionalHeaderRows()` |
| **DOM Layout & Native Virtual Scroller** (`viewportEl`, `scrollOverlay`, `spacer`) | `index.ts` &rarr; `buildDOM()`, `syncSpacer()`, `resize()` (~L410–L535) |
| **Per-Column Search, Highlights, Counters & Prev/Next Buttons** (`show_column_filters`, `columnFilters`) | `index.ts` &rarr; `buildFilterRow()`, `openColumnFilterOptionsMenu()`, `getColumnFilterRegex()`, `applyColumnFilters()`, `appendColumnFilterMatches()`, `navigateColumnFilterMatch()`, `getCellMatchers()`, `getGridBodyTop()` |
| **Mouse Selection, Drag & Outside Click Deselect** (Cell click, drag, outside click clear) | `index.ts` &rarr; `bindEvents()`, `onDocumentMouseDown()`, `clearSelection()` (~L790–L1200) |
| **Hierarchy / Tree Folding** (Indents, group folding, child row insertion) | `index.ts` &rarr; `recomputeHierarchy()`, `toggleGroupCollapse()` (~L540–L620, L2030–L2130) |
| **Toolbar, Status Bar & CSV Export** (Search box visibility, row counter, count/sum/avg/min/max, CSV) | `index.ts` &rarr; `buildDOM()`, `isSearchBoxVisible()`, `setSearchBoxVisible()`, `updateStats()`, `exportToCsv()` |
| **Toolbar Dropdown `...` Menu** (Copy as JSON, dynamic instance options) | `index.ts` &rarr; `toggleToolbarDropdown()`, `addToolbarDropdownItem()`, `copyRowsAsJson()` (~L1530–L1650, L1960–L2010) |
| **Jump to Column Dialog & Scroll** (Autocomplete modal, `Ctrl+J`, focus & highlight) | `index.ts` &rarr; `jumpToColumn()`, `showJumpToColumnDialog()`, `scrollToColumn()` (~L1880–L2010) |
| **Empty State Image & Text** (Frappe generic SVG icon, "Nothing to show") | `index.ts` &rarr; `updateEmptyState()`, `buildDOM()` (~L515–L535, L600–L615) |
| **Test Harness Docfield Mapping** (DocType loader, DocField-to-Column sync) | `apps/testing/.../canvas_test/canvas_test.js` &rarr; `getRealDocfieldColumns()` |

## Important Invariants & Gotchas

1. **Retina / HiDPI DPR Scaling**:
   - Canvas width and height are scaled by `window.devicePixelRatio`.
   - `ctx.scale(dpr, dpr)` is applied before every render frame.
   - Internal coordinate math (`hitTest`, cell rectangles) uses CSS (logical) pixels, NOT physical canvas backing pixels.

2. **Native Virtual Scrolling Architecture**:
   - The canvas itself does NOT handle wheel events manually.
   - `.cct-scroll-overlay` (`overflow: scroll; pointer-events: auto; z-index: 2`) overlays the canvas.
   - `.cct-scroll-spacer` expands to `(filteredData.length * rowHeight + headerHeight + optional 30px filter row)` and total column width.
   - Native browser momentum, touch, and scrollbar drag effortlessly drive `scrollTop` and `scrollLeft`, which trigger `requestAnimationFrame` render slicing.

3. **In-Cell Floating Frappe Controls**:
   - Rendered inside a floating `.cct-control-container` at `z-index: 25`.
   - Populated using `control.set_input(initialVal)` rather than `control.set_value()` to prevent premature parent form dirtiness.
   - `validate_and_set_in_model` and `parse_validate_and_set_in_model` are stubbed during active editing.
   - Edits are committed on `Enter`, blur, or navigation via `commitEdit()`, which parses inputs (e.g. `control.parse()`) and writes back to `row` and parent form model.

4. **Plain Text on HTML5 Canvas**:
   - Core Frappe formatters (`frappe.format`) frequently return HTML markup (`<span class="...">`, `<div>`).
   - `formatValue()` strips HTML tags using `getOnlyText` before returning string to `renderCells()` to avoid raw HTML string pollution on the canvas.

5. **Currency Field Formatting**:
   - Currency resolution priority: `col.options` (currency field or code) &rarr; `row.currency` &rarr; `frm.doc.currency` &rarr; `frappe.meta.get_field_currency` &rarr; `frappe.boot.sysdefaults.currency || "USD"`.
   - Formatted via Frappe's native `format_currency(val, currency, precision)`.

6. **Hierarchy & Folding**:
   - Configurable field mapping via `options.hierarchy_field` (`parent_row_name`), `options.indent_field` (`indent`), and `options.is_group_field` (`is_group`).
   - Calling `recomputeHierarchy()` updates `filteredData` by skipping children of collapsed parent nodes in `collapsedRowKeys`.

7. **Numeric & Currency Right-Alignment**:
   - Fields of type `"Currency"`, `"Float"`, `"Int"`, and `"Percent"` automatically align to `"right"` via `getColAlign(col)`.
   - Text, placeholders, and in-cell editing inputs (`$input`) are right-aligned with 8px margin from the right border.

8. **Required / Mandatory Header Columns**:
   - Fields where `reqd: 1` (or `reqd: true`) display a red asterisk (` *`, `#e24c4c`) next to their label in sticky column headers, adhering to standard Frappe mandatory field styling.
   - Column reqd resolution checks `col.reqd`, falling back to `child_doctype` meta docfield `reqd` via `isColReqd()`.

9. **Frappe Model & Locals Synchronization (`syncDataToFrappeModel`)**:
   - Frappe form validation and save (`frappe.ui.form.check_mandatory`) reads values strictly from `locals[child_doctype][doc.name]` and inspects `frappe.meta.docfield_map[doc.parenttype][doc.parentfield]`.
   - All child rows must possess `parent`, `parenttype`, `parentfield`, `idx`, and be registered in `locals[child_doctype]`.
    - `syncDataToFrappeModel()` guarantees this across `initData()`, `setData()`, `insertRow()`, and row deletions.

10. **Additional Header Rows**:
    - `options.header_height` is the primary column-label row height; `additional_header_row_height * row count` is added above it.
    - Cells may be strings or objects with `label`/`title`, `fieldname`, `endFieldname`, `colspan`, `rowspan`, `align`, and `styles`.
    - `additional_header_start_index` defaults to `1`; set it to `0` to cover the first displayed column.
    - `rebuildAdditionalHeaderRows()` computes span/rowspan coverage; covered primary header cells are skipped during render.
    - Use `table.setAdditionalHeaderRows(rows)` / `table.clearAdditionalHeaderRows()` to update after initialization.

## Verification Commands

Run both commands after modifying component code:

```bash
bench build --app frappe_toolkit
```

```bash
apps/frappe/node_modules/.bin/tsc --noEmit --target es2020 --module esnext --moduleResolution node --esModuleInterop --skipLibCheck apps/frappe_toolkit/frappe_toolkit/public/ts/components/canvas_child_table/index.ts | grep -v "TS2304" || true
```
