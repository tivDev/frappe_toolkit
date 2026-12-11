import { EVENTS } from "../constants";
import { applyVisibility } from "./visibility.subscriber";
import { TableStore } from "../state/store";
import { EventBus } from "../bus";

export function updatePaginationUI(store: TableStore): void {
    if (!store.paginationEnabled || !store._pageInfoEl) return;

    const total = store.getTotalPages();
    store._pageInfoEl.textContent = `Page ${store.currentPage} / ${total}`;

    const atFirst = store.currentPage <= 1;
    const atLast = store.currentPage >= total;

    if (store._pagePrevBtn) store._pagePrevBtn.disabled = atFirst;
    if (store._pageFirstBtn) store._pageFirstBtn.disabled = atFirst;
    if (store._pageNextBtn) store._pageNextBtn.disabled = atLast;
    if (store._pageLastBtn) store._pageLastBtn.disabled = atLast;

    if (store._pageSizeSelect && store._pageSizeSelect.value !== String(store.pageSize)) {
        store._pageSizeSelect.value = String(store.pageSize);
    }
}

export function setupScrollPagination(store: TableStore, bus: EventBus): void {
    if (!store.paginationEnabled) return;

    if (store._scrollPaginationHandler && store._scrollPaginationHandlerEl) {
        store._scrollPaginationHandlerEl.removeEventListener("scroll", store._scrollPaginationHandler);
        store._scrollPaginationHandler = null;
        store._scrollPaginationHandlerEl = null;
    }

    if (!store.tbody) return;

    const onScroll = () => {
        if (store._scrollPaginationRaf) return;
        store._scrollPaginationRaf = requestAnimationFrame(() => {
            store._scrollPaginationRaf = null;
            handleScrollPagination(store, bus);
        });
    };

    store.tbody.addEventListener("scroll", onScroll, { passive: true });
    store._scrollPaginationHandler = onScroll;
    store._scrollPaginationHandlerEl = store.tbody;

    handleScrollPagination(store, bus);
}

export function handleScrollPagination(store: TableStore, bus: EventBus): void {
    if (!store.paginationEnabled || !store.tbody) return;
    if (store.paginationJumpInProgress) return;

    const el = store.tbody;
    const nearBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 30;
    if (!nearBottom) return;

    const total = store.getTotalPages();
    if (store.currentPage >= total) return;

    store.paginationJumpInProgress = true;
    store.currentPage++;
    applyVisibility(store, bus);

    requestAnimationFrame(() => {
        store.paginationJumpInProgress = false;
    });
}

export function initPaginationSubscriber(store: TableStore, bus: EventBus): void {
    bus.on(EVENTS.RENDER, () => {
        setupScrollPagination(store, bus);
        updatePaginationUI(store);
    });

    bus.on(EVENTS.PAGE_CHANGE, () => {
        updatePaginationUI(store);
    });

    bus.on(EVENTS.PAGE_SIZE_CHANGE, () => {
        updatePaginationUI(store);
    });

    bus.on(EVENTS.PAGINATION_RESET, () => {
        updatePaginationUI(store);
    });
}
