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

    if (!store.tbody) return;

    let bottomDelta = 0;
    let topDelta = 0;
    let lastPageSwitchTime = 0;
    const COOLDOWN_MS = 280;
    const DELTA_THRESHOLD = 20;

    const onWheel = (e: WheelEvent) => {
        if (!store.paginationEnabled || !store.tbody) return;
        const now = Date.now();
        if (now - lastPageSwitchTime < COOLDOWN_MS) return;

        const el = store.tbody;
        const total = store.getTotalPages();
        if (total <= 1) return;

        const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 4;
        const atTop = el.scrollTop <= 4;

        if (e.deltaY > 0) {
            topDelta = 0;
            if (atBottom && store.currentPage < total) {
                bottomDelta += e.deltaY;
                if (bottomDelta >= DELTA_THRESHOLD) {
                    bottomDelta = 0;
                    lastPageSwitchTime = Date.now();
                    store.currentPage++;
                    bus.emit(EVENTS.PAGE_CHANGE, { page: store.currentPage });
                    applyVisibility(store, bus);
                    requestAnimationFrame(() => {
                        if (store.tbody) store.tbody.scrollTop = 0;
                    });
                }
            } else {
                bottomDelta = 0;
            }
        } else if (e.deltaY < 0) {
            bottomDelta = 0;
            if (atTop && store.currentPage > 1) {
                topDelta += Math.abs(e.deltaY);
                if (topDelta >= DELTA_THRESHOLD) {
                    topDelta = 0;
                    lastPageSwitchTime = Date.now();
                    store.currentPage--;
                    bus.emit(EVENTS.PAGE_CHANGE, { page: store.currentPage });
                    applyVisibility(store, bus);
                    requestAnimationFrame(() => {
                        if (store.tbody) {
                            store.tbody.scrollTop = Math.max(0, store.tbody.scrollHeight - store.tbody.clientHeight);
                        }
                    });
                }
            } else {
                topDelta = 0;
            }
        }
    };

    let touchStartY = 0;
    const onTouchStart = (e: TouchEvent) => {
        if (e.touches && e.touches.length) {
            touchStartY = e.touches[0].clientY;
        }
    };
    const onTouchMove = (e: TouchEvent) => {
        if (!store.paginationEnabled || !store.tbody || !e.touches || !e.touches.length) return;
        const now = Date.now();
        if (now - lastPageSwitchTime < COOLDOWN_MS) return;

        const currentY = e.touches[0].clientY;
        const diffY = touchStartY - currentY;
        const el = store.tbody;
        const total = store.getTotalPages();
        if (total <= 1) return;

        const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 4;
        const atTop = el.scrollTop <= 4;

        if (diffY > 35 && atBottom && store.currentPage < total) {
            lastPageSwitchTime = Date.now();
            touchStartY = currentY;
            store.currentPage++;
            bus.emit(EVENTS.PAGE_CHANGE, { page: store.currentPage });
            applyVisibility(store, bus);
            requestAnimationFrame(() => {
                if (store.tbody) store.tbody.scrollTop = 0;
            });
        } else if (diffY < -35 && atTop && store.currentPage > 1) {
            lastPageSwitchTime = Date.now();
            touchStartY = currentY;
            store.currentPage--;
            bus.emit(EVENTS.PAGE_CHANGE, { page: store.currentPage });
            applyVisibility(store, bus);
            requestAnimationFrame(() => {
                if (store.tbody) {
                    store.tbody.scrollTop = Math.max(0, store.tbody.scrollHeight - store.tbody.clientHeight);
                }
            });
        }
    };

    store.tbody.addEventListener("wheel", onWheel, { passive: true });
    store.tbody.addEventListener("touchstart", onTouchStart, { passive: true });
    store.tbody.addEventListener("touchmove", onTouchMove, { passive: true });

    store._scrollPaginationHandler = onWheel as any;
    store._scrollPaginationHandlerEl = store.tbody;
    (store as any)._touchStartHandler = onTouchStart;
    (store as any)._touchMoveHandler = onTouchMove;
}

export function handleScrollPagination(store: TableStore, bus: EventBus): void {
    if (!store.paginationEnabled || !store.tbody) return;
    const el = store.tbody;
    const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 4;
    const total = store.getTotalPages();
    if (atBottom && store.currentPage < total) {
        store.currentPage++;
        bus.emit(EVENTS.PAGE_CHANGE, { page: store.currentPage });
        applyVisibility(store, bus);
        requestAnimationFrame(() => {
            if (store.tbody) store.tbody.scrollTop = 0;
        });
    }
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
