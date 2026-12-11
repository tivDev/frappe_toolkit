import { EVENTS, RESIZE_STYLES } from "../constants";
import {
    createHeader,
    updateLastColumnFill,
    syncContentWidth,
    syncHorizontalScroll,
    updateFrozenOffsets,
    updateSortIndicators,
    closeHeaderMenu,
} from "../renderers/header";
import { closeColumnSettingsMenu } from "../renderers/column-settings";
import { closeSelectOptionColorsPopover } from "../renderers/select-colors";
import { createFilterRow } from "../renderers/filters";
import { renderBody, reorderBody, refreshCellDecorators, reapplyIndentCells } from "../renderers/body";
import { computeHierarchy } from "../utils/hierarchy";
import { refreshToolbarOptions } from "../utils/toolbar-options";
import {
    handleCellPointerDown,
    handleCellDoubleClick,
    handleTableKeyDown,
    handleTablePaste,
    handleTableContextMenu,
    clearSelection,
    cancelCellEdit,
} from "../state/actions";
import { handleTableCopy, clearCopyMarchingAnts } from "../utils/clipboard";
import { TableStore } from "../state/store";
import { EventBus } from "../bus";

export function ensureResizeStyles(): void {
    if (typeof document === "undefined") return;
    if (document.getElementById("my-child-table-resize-styles")) return;
    const style = document.createElement("style");
    style.id = "my-child-table-resize-styles";
    style.textContent = RESIZE_STYLES;
    document.head.appendChild(style);
}

export function initRenderSubscriber(store: TableStore, bus: EventBus): void {
    bus.on(EVENTS.RENDER, () => {
        if (!store.parent) return;

        ensureResizeStyles();

        if (store._horizontalScrollHandler && store._horizontalScrollHandlerEl) {
            store._horizontalScrollHandlerEl.removeEventListener("scroll", store._horizontalScrollHandler);
            store._horizontalScrollHandler = null;
            store._horizontalScrollHandlerEl = null;
        }

        if (store._docPointerDownHandler) {
            document.removeEventListener("pointerdown", store._docPointerDownHandler, true);
            store._docPointerDownHandler = null;
        }

        if (store.resizeObserver) {
            store.resizeObserver.disconnect();
            store.resizeObserver = null;
        }

        if ((store as any)._windowResizeHandler) {
            window.removeEventListener("resize", (store as any)._windowResizeHandler);
            (store as any)._windowResizeHandler = null;
        }

        const table = document.createElement("div");
        table.className = "my-child-table";
        table.tabIndex = -1;
        if (store.height) table.style.height = store.height;
        if (store.max_height) table.style.maxHeight = store.max_height;

        const thead = createHeader(store, bus);
        if (store.show_filter_row) {
            const filterRow = createFilterRow(store, bus);
            thead.appendChild(filterRow);
        }
        table.appendChild(thead);

        const tbody = document.createElement("div");
        tbody.className = "my-child-table-body";
        store.tbody = tbody;
        table.appendChild(tbody);

        const totalRowContainer = document.createElement("div");
        totalRowContainer.className = "my-child-table-total";
        store.totalRowContainer = totalRowContainer;
        table.appendChild(totalRowContainer);

        store.parent.replaceChildren(table);
        store.table = table;

        store._horizontalScrollHandler = () => {
            syncHorizontalScroll(store);
            store._contextMenu?.hide_menu();
        };
        store._horizontalScrollHandlerEl = tbody;
        tbody.addEventListener("scroll", store._horizontalScrollHandler, { passive: true });

        table.addEventListener("mousedown", (e) => handleCellPointerDown(store, bus, e));
        table.addEventListener("dblclick", (e) => handleCellDoubleClick(store, bus, e));
        table.addEventListener("keydown", (e) => handleTableKeyDown(store, bus, e));
        table.addEventListener("copy", (e) => handleTableCopy(store, e as ClipboardEvent));
        table.addEventListener("paste", (e) => handleTablePaste(store, bus, e as ClipboardEvent));
        table.addEventListener("contextmenu", (e) => handleTableContextMenu(store, bus, e));

        store._docPointerDownHandler = (e: PointerEvent) => {
            if (!store._selection) return;
            const target = e.target as Node | null;
            if (!target) return;
            if (store.table && store.table.contains(target)) return;
            if (store.statsBar && store.statsBar.contains(target)) return;
            if (store.toolbar && store.toolbar.contains(target)) return;
            if (store._activeEdit?.overlayEl && store._activeEdit.overlayEl.contains(target)) return;
            if (store._contextMenu?.menu && store._contextMenu.menu.contains(target)) return;
            clearSelection(store, bus);
        };
        document.addEventListener("pointerdown", store._docPointerDownHandler, true);

        renderBody(store, bus);
        updateSortIndicators(store);
        updateLastColumnFill(store);
        syncContentWidth(store);
        updateFrozenOffsets(store);
        syncHorizontalScroll(store);

        if (typeof ResizeObserver !== "undefined") {
            store.resizeObserver = new ResizeObserver(() => {
                updateLastColumnFill(store);
                syncContentWidth(store);
                updateFrozenOffsets(store);
                syncHorizontalScroll(store);
            });
            store.resizeObserver.observe(table);
            if (store._headerRow) {
                store.resizeObserver.observe(store._headerRow);
            }
            store.resizeObserver.observe(tbody);
        }

        const winResizeHandler = () => {
            updateLastColumnFill(store);
            syncContentWidth(store);
            updateFrozenOffsets(store);
            syncHorizontalScroll(store);
        };
        (store as any)._windowResizeHandler = winResizeHandler;
        window.addEventListener("resize", winResizeHandler);
    });

    bus.on(EVENTS.SORT_CHANGE, ({ scrollTop }: { scrollTop?: number }) => {
        reorderBody(store, bus);
        if (scrollTop != null && store.tbody) {
            const prev = store.tbody.style.scrollBehavior;
            store.tbody.style.scrollBehavior = "auto";
            store.tbody.scrollTop = scrollTop;
            store.tbody.style.scrollBehavior = prev;
        }
        updateSortIndicators(store);
        refreshCellDecorators(store);
    });

    bus.on(EVENTS.SORT_RESET, ({ scrollTop }: { scrollTop?: number }) => {
        reorderBody(store, bus);
        if (scrollTop != null && store.tbody) {
            const prev = store.tbody.style.scrollBehavior;
            store.tbody.style.scrollBehavior = "auto";
            store.tbody.scrollTop = scrollTop;
            store.tbody.style.scrollBehavior = prev;
        }
        updateSortIndicators(store);
        refreshCellDecorators(store);
    });

    bus.on(EVENTS.DESTROY, () => {
        if (store._activeEdit) {
            cancelCellEdit(store, bus);
        }
        if (store._visibilityRaf) {
            cancelAnimationFrame(store._visibilityRaf);
            store._visibilityRaf = null;
        }
        if (store._scrollPaginationRaf) {
            cancelAnimationFrame(store._scrollPaginationRaf);
            store._scrollPaginationRaf = null;
        }
        if (store._scrollPaginationHandler && store._scrollPaginationHandlerEl) {
            store._scrollPaginationHandlerEl.removeEventListener("wheel", store._scrollPaginationHandler as any);
            store._scrollPaginationHandlerEl.removeEventListener("scroll", store._scrollPaginationHandler as any);
            if ((store as any)._touchStartHandler) {
                store._scrollPaginationHandlerEl.removeEventListener("touchstart", (store as any)._touchStartHandler);
                (store as any)._touchStartHandler = null;
            }
            if ((store as any)._touchMoveHandler) {
                store._scrollPaginationHandlerEl.removeEventListener("touchmove", (store as any)._touchMoveHandler);
                (store as any)._touchMoveHandler = null;
            }
            store._scrollPaginationHandler = null;
            store._scrollPaginationHandlerEl = null;
        }
        if (store._horizontalScrollHandler && store._horizontalScrollHandlerEl) {
            store._horizontalScrollHandlerEl.removeEventListener("scroll", store._horizontalScrollHandler);
            store._horizontalScrollHandler = null;
            store._horizontalScrollHandlerEl = null;
        }
        if (store._resizeListeners) {
            const { onMove, onUp } = store._resizeListeners;
            document.removeEventListener("pointermove", onMove as any);
            document.removeEventListener("pointerup", onUp as any);
            document.removeEventListener("pointercancel", onUp as any);
            store._resizeListeners = null;
        }
        if (store._rowResizeListeners) {
            const { onMove, onUp } = store._rowResizeListeners;
            document.removeEventListener("pointermove", onMove as any);
            document.removeEventListener("pointerup", onUp as any);
            document.removeEventListener("pointercancel", onUp as any);
            store._rowResizeListeners = null;
        }
        store._rowResizeState = null;
        if (store._docPointerDownHandler) {
            document.removeEventListener("pointerdown", store._docPointerDownHandler, true);
            store._docPointerDownHandler = null;
        }
        if (store._dragSourceEl) {
            store._dragSourceEl.classList.remove("my-child-table-th-dragging");
            store._dragSourceEl = null;
        }
        if (store.resizeObserver) {
            store.resizeObserver.disconnect();
            store.resizeObserver = null;
        }
        if ((store as any)._windowResizeHandler) {
            window.removeEventListener("resize", (store as any)._windowResizeHandler);
            (store as any)._windowResizeHandler = null;
        }
        document.body.classList.remove("my-child-table-resizing");
        document.body.classList.remove("my-child-table-row-resizing");
        closeHeaderMenu(store);
        closeColumnSettingsMenu(store);
        closeSelectOptionColorsPopover(store);
        clearCopyMarchingAnts(store);
        if (store._contextMenu) {
            store._contextMenu.destroy();
            store._contextMenu = null;
        }
        if (store.frm?.__myChildTables instanceof Set && store.tableInstance) {
            store.frm.__myChildTables.delete(store.tableInstance);
        }

        store.table = null;
        store.tbody = null;
        store.totalRowContainer = null;
        store._emptyEl = null;
        store._headerRow = null;
        store._additionalHeaderRowEls = [];
    });

    bus.on(EVENTS.CELL_EDIT_COMMIT, ({ column }: any) => {
        if (column?.fieldname !== "indent") return;
        if (!store._hasExplicitIndentReport && !store.indent_report) {
            store.indent_report = true;
            refreshToolbarOptions(store);
        }
        computeHierarchy(store.originalData);
        reapplyIndentCells(store, bus);
        bus.emit(EVENTS.VISIBILITY_UPDATE);
    });
}
