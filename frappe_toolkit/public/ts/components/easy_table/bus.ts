export type EventHandler<T = any> = (...args: T[]) => void;
export type UnsubscribeFn = () => void;

export class EventBus {
    private _listeners: Map<string, Set<EventHandler>>;

    constructor() {
        this._listeners = new Map();
    }

    on(event: string, handler: EventHandler): UnsubscribeFn {
        if (!event || typeof handler !== "function") return () => {};

        if (!this._listeners.has(event)) {
            this._listeners.set(event, new Set());
        }
        this._listeners.get(event)!.add(handler);

        return () => this.off(event, handler);
    }

    once(event: string, handler: EventHandler): UnsubscribeFn {
        if (!event || typeof handler !== "function") return () => {};

        const wrapper: EventHandler = (...args: any[]) => {
            this.off(event, wrapper);
            handler(...args);
        };
        return this.on(event, wrapper);
    }

    off(event: string, handler: EventHandler): void {
        if (!event || !this._listeners.has(event)) return;

        const set = this._listeners.get(event)!;
        set.delete(handler);
        if (set.size === 0) {
            this._listeners.delete(event);
        }
    }

    emit(event: string, ...args: any[]): void {
        if (!event || !this._listeners.has(event)) return;

        const set = this._listeners.get(event)!;
        for (const handler of Array.from(set)) {
            try {
                handler(...args);
            } catch (err) {
                console.error(`[EventBus] Error in listener for event "${event}":`, err);
            }
        }
    }

    clear(): void {
        this._listeners.clear();
    }
}

export default EventBus;

