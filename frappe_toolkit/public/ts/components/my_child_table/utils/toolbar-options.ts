import type { TableStore } from "../state/store";
import type {
    CustomButtonOption,
    HiddenOptionsRule,
    OptionCondition,
    TableMoreOption,
    TableOptionContext,
} from "../types";
import { containsTotal, evaluateDependsOnValue } from "./format";

export const BUILTIN_MORE_OPTION_IDS = {
    COLUMN_SETTINGS: "column_settings",
    JUMP_TO_COLUMN: "jump_to_column",
    COPY_JSON: "copy_json",
} as const;

const TOOLBAR_ACTION_TO_OPTION_ID: Record<string, string> = {
    "column-settings": "more_options",
};

export interface ResolvedMoreOption {
    id: string;
    option: TableMoreOption;
    isBuiltIn: boolean;
    disabled: boolean;
    ctx: TableOptionContext;
}

/**
 * Normalize an option identifier so `copy-json`, `copy_json`, and `Copy JSON` map consistently.
 */
export function normalizeOptionId(id?: string): string {
    return String(id || "")
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, "_");
}

function normalizeIconClass(icon?: string): string {
    if (!icon) return "";
    const trimmed = String(icon).trim();
    if (!trimmed) return "";
    return trimmed.includes(" ") || trimmed.startsWith("fa ") ? trimmed : `fa ${trimmed}`;
}

type BaseOptionContext = Omit<TableOptionContext, "id" | "option">;

/**
 * Build shared table snapshot context once per evaluation pass.
 */
export function createBaseOptionContext(store: TableStore): BaseOptionContext {
    const allRows = Array.isArray(store.originalData) ? store.originalData : [];
    const rows: Record<string, any>[] = [];
    const visibleRows: Record<string, any>[] = [];
    const selectedRows: Record<string, any>[] = [];

    for (const row of allRows) {
        if (!row) continue;
        if (row === store.lastRow && containsTotal(row)) continue;
        rows.push(row);
        if (!row.__tr || row.__tr.style.display !== "none") {
            visibleRows.push(row);
        }
        if (store._selectedRows?.has(row)) {
            selectedRows.push(row);
        }
    }

    return {
        table: store.tableInstance,
        store,
        frm: store.frm,
        rows,
        visibleRows,
        selectedRows,
        selectionRange: store.getRange(),
        hasFilters: store.hasActiveFilters(),
        editable: store.editable,
        rowCount: rows.length,
        visibleRowCount: visibleRows.length,
        selectedRowCount: selectedRows.length,
    };
}

function buildOptionContext(
    baseCtx: BaseOptionContext,
    id: string,
    option?: TableMoreOption | CustomButtonOption
): TableOptionContext {
    return {
        ...baseCtx,
        id,
        option,
    };
}

/**
 * Evaluate a boolean, callback `(ctx) => boolean`, or Frappe expression string (`eval:...`).
 */
export function evaluateOptionFlag(
    condition: OptionCondition | undefined,
    ctx: TableOptionContext,
    fallback: boolean
): boolean {
    if (condition === undefined) return fallback;
    if (typeof condition === "boolean") return condition;
    if (typeof condition === "function") {
        try {
            return Boolean(condition(ctx));
        } catch (err) {
            console.warn(`[MyChildTable] Option condition error for "${ctx.id}":`, err);
            return false;
        }
    }
    if (typeof condition === "string") {
        const doc = ctx.frm?.doc || ctx.selectedRows[0] || ctx.rows[0] || {};
        return evaluateDependsOnValue(condition, doc, ctx.frm);
    }
    return Boolean(condition);
}

function isHiddenByStoreRules(
    store: TableStore,
    normId: string,
    ctx: TableOptionContext
): boolean {
    const rule = store._hiddenOptionRules.get(normId);
    if (rule !== undefined && evaluateOptionFlag(rule, ctx, false)) {
        return true;
    }

    for (const predicate of store._hiddenOptionPredicates) {
        try {
            if (predicate(normId, ctx)) return true;
        } catch (err) {
            console.warn(`[MyChildTable] Hidden option predicate error for "${normId}":`, err);
        }
    }

    return false;
}

function isBuiltInEnabled(store: TableStore, normId: string): boolean {
    if (normId === "add_row") return store.allow_add_row;
    if (normId === "paste") return store.allow_paste;
    if (normId === "expand_all" || normId === "collapse_all") return store.indent_report;
    if (normId === BUILTIN_MORE_OPTION_IDS.COLUMN_SETTINGS) return store.show_column_settings;
    if (normId === BUILTIN_MORE_OPTION_IDS.JUMP_TO_COLUMN) return store.show_jump_to_column;
    if (normId === BUILTIN_MORE_OPTION_IDS.COPY_JSON) return store.show_copy_json;
    return true;
}

function evaluateVisibilityForEntry(
    store: TableStore,
    normId: string,
    option: TableMoreOption | CustomButtonOption | undefined,
    baseCtx: BaseOptionContext
): boolean {
    if (!isBuiltInEnabled(store, normId)) return false;

    const ctx = buildOptionContext(baseCtx, normId, option);
    if (option) {
        if (option.visible !== undefined && !evaluateOptionFlag(option.visible, ctx, true)) {
            return false;
        }
        if (option.condition !== undefined && !evaluateOptionFlag(option.condition, ctx, true)) {
            return false;
        }
        if (option.hidden !== undefined && evaluateOptionFlag(option.hidden, ctx, false)) {
            return false;
        }
    }

    if (isHiddenByStoreRules(store, normId, ctx)) {
        return false;
    }

    return true;
}

/**
 * Determine whether any built-in or custom option is currently visible.
 */
export function isOptionVisible(
    store: TableStore,
    id: string,
    option?: TableMoreOption | CustomButtonOption,
    baseCtx?: BaseOptionContext
): boolean {
    const normId = normalizeOptionId(id);
    if (!normId) return false;
    const resolvedBase = baseCtx || createBaseOptionContext(store);

    if (normId === "more_options") {
        if (!evaluateVisibilityForEntry(store, normId, undefined, resolvedBase)) {
            return false;
        }
        return getVisibleMoreOptions(store, resolvedBase).length > 0;
    }

    const targetOption = option || findMoreOrCustomOption(store, normId);
    return evaluateVisibilityForEntry(store, normId, targetOption, resolvedBase);
}

function findMoreOrCustomOption(
    store: TableStore,
    normId: string
): TableMoreOption | CustomButtonOption | undefined {
    for (const opt of store.more_options) {
        const optId = normalizeOptionId(opt.id || opt.label);
        if (optId === normId) return opt;
    }
    for (const btn of store.customButtons) {
        const btnId = normalizeOptionId(btn.id || btn.label);
        if (btnId === normId) return btn;
    }
    return undefined;
}

/**
 * Collect built-in and custom `...` More Options entries ordered stably by `order`.
 */
export function getMoreOptionDefinitions(
    store: TableStore
): Array<{ id: string; option: TableMoreOption; isBuiltIn: boolean; seq: number }> {
    const builtIns: Array<{ id: string; option: TableMoreOption; isBuiltIn: boolean; seq: number }> = [
        {
            id: BUILTIN_MORE_OPTION_IDS.COLUMN_SETTINGS,
            option: {
                id: BUILTIN_MORE_OPTION_IDS.COLUMN_SETTINGS,
                label: "Column Settings",
                icon: "fa-sliders",
                order: 10,
            },
            isBuiltIn: true,
            seq: 0,
        },
        {
            id: BUILTIN_MORE_OPTION_IDS.JUMP_TO_COLUMN,
            option: {
                id: BUILTIN_MORE_OPTION_IDS.JUMP_TO_COLUMN,
                label: "Jump to Column",
                icon: "fa-arrows-h",
                order: 15,
            },
            isBuiltIn: true,
            seq: 1,
        },
        {
            id: BUILTIN_MORE_OPTION_IDS.COPY_JSON,
            option: {
                id: BUILTIN_MORE_OPTION_IDS.COPY_JSON,
                label: "Copy as JSON",
                icon: "fa-code",
                order: 20,
            },
            isBuiltIn: true,
            seq: 2,
        },
    ];

    const customEntries = store.more_options
        .filter((opt) => opt && opt.placement !== "toolbar")
        .map((opt, idx) => ({
            id: normalizeOptionId(opt.id || opt.label || `custom_option_${idx}`),
            option: opt,
            isBuiltIn: false,
            seq: builtIns.length + idx,
        }));

    const combined = [...builtIns, ...customEntries];
    combined.sort((a, b) => {
        const orderA = typeof a.option.order === "number" ? a.option.order : 100;
        const orderB = typeof b.option.order === "number" ? b.option.order : 100;
        if (orderA !== orderB) return orderA - orderB;
        return a.seq - b.seq;
    });

    return combined;
}

/**
 * Evaluate and return visible `...` More Options items under the current table state.
 */
export function getVisibleMoreOptions(
    store: TableStore,
    baseCtx?: BaseOptionContext
): ResolvedMoreOption[] {
    const resolvedBase = baseCtx || createBaseOptionContext(store);
    const definitions = getMoreOptionDefinitions(store);
    const visible: ResolvedMoreOption[] = [];

    for (const def of definitions) {
        if (!evaluateVisibilityForEntry(store, def.id, def.option, resolvedBase)) {
            continue;
        }
        const ctx = buildOptionContext(resolvedBase, def.id, def.option);
        const disabled = evaluateOptionFlag(def.option.disabled, ctx, false);
        visible.push({
            id: def.id,
            option: def.option,
            isBuiltIn: def.isBuiltIn,
            disabled,
            ctx,
        });
    }

    return visible;
}

/**
 * Register a flexible hide rule (string, string[], map `{ id: condition }`, or global predicate).
 */
export function applyHiddenOptionsRule(
    store: TableStore,
    target: HiddenOptionsRule | null | undefined,
    condition?: OptionCondition,
    replace: boolean = false
): void {
    if (replace) {
        store._hiddenOptionRules.clear();
        store._hiddenOptionPredicates = [];
    }
    if (!target) return;

    if (typeof target === "function") {
        store._hiddenOptionPredicates.push(target);
        return;
    }

    const cond: OptionCondition = condition !== undefined ? condition : true;

    if (typeof target === "string") {
        const normId = normalizeOptionId(target);
        if (normId) store._hiddenOptionRules.set(normId, cond);
        return;
    }

    if (Array.isArray(target)) {
        for (const item of target) {
            const normId = normalizeOptionId(item);
            if (normId) store._hiddenOptionRules.set(normId, cond);
        }
        return;
    }

    if (typeof target === "object") {
        for (const [key, value] of Object.entries(target)) {
            const normId = normalizeOptionId(key);
            if (!normId) continue;
            if (value === false || value === undefined || value === null) {
                store._hiddenOptionRules.delete(normId);
            } else {
                store._hiddenOptionRules.set(normId, value);
            }
        }
    }
}

/**
 * Remove per-ID hide rules (and re-enable built-in More Options flags if explicitly shown).
 */
export function showHiddenOptions(store: TableStore, target: string | string[]): void {
    const ids = Array.isArray(target) ? target : [target];
    for (const rawId of ids) {
        const normId = normalizeOptionId(rawId);
        if (!normId) continue;
        store._hiddenOptionRules.delete(normId);
        if (normId === BUILTIN_MORE_OPTION_IDS.COLUMN_SETTINGS) {
            store.show_column_settings = true;
        } else if (normId === BUILTIN_MORE_OPTION_IDS.JUMP_TO_COLUMN) {
            store.show_jump_to_column = true;
        } else if (normId === BUILTIN_MORE_OPTION_IDS.COPY_JSON) {
            store.show_copy_json = true;
        }
    }
}

/**
 * Add or update a custom option in the More Options menu (or toolbar when `placement === "toolbar"`).
 */
export function addCustomOption(
    store: TableStore,
    option: TableMoreOption,
    index?: number
): void {
    if (!option) return;
    const normId = normalizeOptionId(
        option.id || option.label || `custom_option_${store.more_options.length + 1}`
    );
    const entry: TableMoreOption = { ...option, id: normId };

    if (entry.placement === "toolbar") {
        const existingIdx = store.customButtons.findIndex(
            (b) => normalizeOptionId(b?.id || b?.label) === normId
        );
        const origHandler = entry.action || entry.onclick || entry.onClick;
        const toolbarBtn: CustomButtonOption = {
            id: entry.id,
            label: entry.label,
            icon: entry.icon,
            class: entry.class,
            classname: entry.classname,
            className: entry.className,
            tooltip: entry.tooltip,
            title: entry.title,
            visible: entry.visible,
            hidden: entry.hidden,
            condition: entry.condition,
            disabled: entry.disabled,
            action: origHandler
                ? function (this: any, event: MouseEvent, ctx?: TableOptionContext) {
                      return origHandler.call(
                          this,
                          ctx || buildOptionContext(createBaseOptionContext(store), normId, entry),
                          event
                      );
                  }
                : undefined,
        };
        if (existingIdx >= 0) {
            store.customButtons[existingIdx] = toolbarBtn;
        } else if (typeof index === "number" && index >= 0 && index <= store.customButtons.length) {
            store.customButtons.splice(index, 0, toolbarBtn);
        } else {
            store.customButtons.push(toolbarBtn);
        }
        renderCustomToolbarButtons(store);
        refreshToolbarOptions(store);
        return;
    }

    const existingIdx = store.more_options.findIndex(
        (o) => normalizeOptionId(o?.id || o?.label) === normId
    );
    if (existingIdx >= 0) {
        if (typeof index === "number" && index >= 0 && index < store.more_options.length) {
            store.more_options.splice(existingIdx, 1);
            store.more_options.splice(index, 0, entry);
        } else {
            store.more_options[existingIdx] = entry;
        }
    } else if (typeof index === "number" && index >= 0 && index <= store.more_options.length) {
        store.more_options.splice(index, 0, entry);
    } else {
        store.more_options.push(entry);
    }

    refreshToolbarOptions(store);
}

/**
 * Remove a custom option by ID from both More Options menu and custom toolbar buttons.
 */
export function removeCustomOption(store: TableStore, id: string): boolean {
    const normId = normalizeOptionId(id);
    if (!normId) return false;

    let removed = false;
    const menuBefore = store.more_options.length;
    store.more_options = store.more_options.filter(
        (o) => normalizeOptionId(o?.id || o?.label) !== normId
    );
    if (store.more_options.length !== menuBefore) removed = true;

    const btnBefore = store.customButtons.length;
    store.customButtons = store.customButtons.filter(
        (b) => normalizeOptionId(b?.id || b?.label) !== normId
    );
    if (store.customButtons.length !== btnBefore) {
        removed = true;
        renderCustomToolbarButtons(store);
    }

    if (removed) {
        refreshToolbarOptions(store);
    }
    return removed;
}

/**
 * Render `store.customButtons` into `.custom-buttons` inside the toolbar.
 */
export function renderCustomToolbarButtons(store: TableStore): void {
    const wrapper = store.toolbar?.querySelector(".custom-buttons") as HTMLElement | null;
    if (!wrapper) return;

    wrapper.innerHTML = "";
    if (!Array.isArray(store.customButtons)) return;

    store.customButtons.forEach((btnConfig, idx) => {
        if (!btnConfig) return;
        const optId = normalizeOptionId(btnConfig.id || btnConfig.label || `custom_btn_${idx}`);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `btn btn-sm ${btnConfig.class || btnConfig.classname || btnConfig.className || "btn-default"} mr-1`;
        btn.dataset.myChildTableCustomOptionId = optId;

        const iconClass = normalizeIconClass(btnConfig.icon);
        if (iconClass) {
            const iEl = document.createElement("i");
            iEl.className = iconClass;
            iEl.setAttribute("aria-hidden", "true");
            btn.appendChild(iEl);
            if (btnConfig.label) {
                btn.appendChild(document.createTextNode(` ${btnConfig.label}`));
            }
        } else {
            btn.textContent = btnConfig.label || "";
        }

        if (btnConfig.tooltip || btnConfig.title) {
            btn.title = btnConfig.tooltip || btnConfig.title || "";
        }

        const handler = btnConfig.action || btnConfig.onclick || btnConfig.onClick;
        if (typeof handler === "function") {
            btn.addEventListener("click", (e) => {
                e.stopPropagation();
                const ctx = buildOptionContext(
                    createBaseOptionContext(store),
                    optId,
                    btnConfig
                );
                if (evaluateOptionFlag(btnConfig.disabled, ctx, false)) return;
                handler.call(store.tableInstance, e, ctx);
            });
        }

        wrapper.appendChild(btn);
    });
}

/**
 * Re-evaluate and apply visibility/disabled states to all toolbar buttons and `...` More Options trigger.
 */
export function refreshToolbarOptions(store: TableStore): void {
    if (!store.toolbar) return;

    const baseCtx = createBaseOptionContext(store);
    const builtInButtons = store.toolbar.querySelectorAll<HTMLElement>("[data-my-child-table-action]");
    builtInButtons.forEach((btn) => {
        const rawAction = btn.dataset.myChildTableAction || "";
        const optionId = TOOLBAR_ACTION_TO_OPTION_ID[rawAction] || normalizeOptionId(rawAction);
        const visible = isOptionVisible(store, optionId, undefined, baseCtx);
        btn.style.display = visible ? "" : "none";
    });

    const customBtns = store.toolbar.querySelectorAll<HTMLButtonElement>(
        "[data-my-child-table-custom-option-id]"
    );
    customBtns.forEach((btn, idx) => {
        const optId = btn.dataset.myChildTableCustomOptionId || "";
        const config =
            store.customButtons.find(
                (b, i) => normalizeOptionId(b?.id || b?.label || `custom_btn_${i}`) === optId
            ) || store.customButtons[idx];
        const visible = isOptionVisible(store, optId, config, baseCtx);
        btn.style.display = visible ? "" : "none";
        if (config) {
            const ctx = buildOptionContext(baseCtx, optId, config);
            btn.disabled = evaluateOptionFlag(config.disabled, ctx, false);
        }
    });
}
