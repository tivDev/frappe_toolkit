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
import { createFilterRow } from "../renderers/filters";
import { renderBody, reorderBody, refreshCellDecorators } from "../renderers/body";
import { handleCellPointerDown, handleTableKeyDown, clearSelection } from "../state/actions";
import { handleTableCopy, clearCopyMarchingAnts } from "../utils/clipboard";
import { TableStore } from "../state/store";
import { EventBus } from "../bus";

export function ensureResizeStyles(): void {
    if (typeof document === "undefined") return;
    if (document.getElementById("easy-table-resize-styles")) return;
    const style = document.createElement("style");
    style.id = "easy-table-resize-styles";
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
        table.className = "easy-table";
        table.tabIndex = -1;

        const thead = createHeader(store, bus);
        const filterRow = createFilterRow(store, bus);
        thead.appendChild(filterRow);
        table.appendChild(thead);

        const tbody = document.createElement("div");
        tbody.className = "easy-table-body";
        store.tbody = tbody;
        table.appendChild(tbody);

        const totalRowContainer = document.createElement("div");
        totalRowContainer.className = "easy-table-total";
        store.totalRowContainer = totalRowContainer;
        table.appendChild(totalRowContainer);

        store.parent.replaceChildren(table);
        store.table = table;

        store._horizontalScrollHandler = () => syncHorizontalScroll(store);
        store._horizontalScrollHandlerEl = tbody;
        tbody.addEventListener("scroll", store._horizontalScrollHandler, { passive: true });

        table.addEventListener("mousedown", (e) => handleCellPointerDown(store, bus, e));
        table.addEventListener("keydown", (e) => handleTableKeyDown(store, bus, e));
        table.addEventListener("copy", (e) => handleTableCopy(store, e as ClipboardEvent));

        store._docPointerDownHandler = (e: PointerEvent) => {
            if (!store._selection) return;
            const target = e.target as Node;
            if (store.table && store.table.contains(target)) return;
            if (store.statsBar && store.statsBar.contains(target)) return;
            if (store.toolbar && store.toolbar.contains(target)) return;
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
        if (store._visibilityRaf) {
            cancelAnimationFrame(store._visibilityRaf);
            store._visibilityRaf = null;
        }
        if (store._scrollPaginationRaf) {
            cancelAnimationFrame(store._scrollPaginationRaf);
            store._scrollPaginationRaf = null;
        }
        if (store._scrollPaginationHandler && store._scrollPaginationHandlerEl) {
            store._scrollPaginationHandlerEl.removeEventListener("scroll", store._scrollPaginationHandler);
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
        if (store._docPointerDownHandler) {
            document.removeEventListener("pointerdown", store._docPointerDownHandler, true);
            store._docPointerDownHandler = null;
        }
        if (store._dragSourceEl) {
            store._dragSourceEl.classList.remove("easy-table-th-dragging");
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
        document.body.classList.remove("easy-table-resizing");
        closeHeaderMenu(store);
        clearCopyMarchingAnts(store);

        store.table = null;
        store.tbody = null;
        store.totalRowContainer = null;
        store._emptyEl = null;
        store._headerRow = null;
        store._additionalHeaderRowEls = [];
    });
}
