import { EVENTS } from "../constants";
import {
    SELECT_PILL_COLOR_PRESETS,
    SelectOptionItem,
    getContrastTextColor,
    getSelectPillColors,
    parseSelectOptions,
} from "../utils/format";
import { refreshSelectColumnCells } from "./body";
import { TableStore } from "../state/store";
import { EventBus } from "../bus";
import { TableColumn } from "../types";

const t = (text: string): string => (typeof __ === "function" ? __(text) : text);

function toColorInputHex(colorStr: string | undefined, fallback: string = "#e8eaed"): string {
    const raw = String(colorStr || "").trim();
    if (/^#[0-9a-f]{6}$/i.test(raw)) return raw.toLowerCase();
    if (/^#[0-9a-f]{3}$/i.test(raw)) {
        return `#${raw[1]}${raw[1]}${raw[2]}${raw[2]}${raw[3]}${raw[3]}`.toLowerCase();
    }
    return fallback;
}

function collectSelectOptions(store: TableStore, column: TableColumn): SelectOptionItem[] {
    const rawOpts = parseSelectOptions(column.options);
    const seen = new Set<string>();
    const items: SelectOptionItem[] = [];

    for (const opt of rawOpts) {
        if (!opt.value || seen.has(opt.value)) continue;
        seen.add(opt.value);
        items.push(opt);
    }

    if (column.fieldname) {
        for (const row of store.originalData) {
            const val = row?.[column.fieldname];
            if (val == null || val === "") continue;
            const str = String(val);
            if (!seen.has(str)) {
                seen.add(str);
                items.push({ value: str, label: str });
            }
        }
    }

    return items;
}

function positionPopover(popover: HTMLElement, anchorEl: HTMLElement): void {
    const anchorRect = anchorEl.getBoundingClientRect();
    const popRect = popover.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;

    let left = anchorRect.left;
    if (left + popRect.width > vw - margin) {
        left = Math.max(margin, vw - popRect.width - margin);
    }
    if (left < margin) left = margin;

    const spaceBelow = vh - anchorRect.bottom - margin;
    const spaceAbove = anchorRect.top - margin;
    let top = anchorRect.bottom + 4;
    if (popRect.height > spaceBelow && spaceAbove > spaceBelow) {
        top = Math.max(margin, anchorRect.top - popRect.height - 4);
    } else if (top + popRect.height > vh - margin) {
        top = Math.max(margin, vh - popRect.height - margin);
    }

    popover.style.left = `${Math.round(left)}px`;
    popover.style.top = `${Math.round(top)}px`;
}

export function closeSelectOptionColorsPopover(store: TableStore): void {
    if (store._selectColorPopoverCleanup) {
        const cleanup = store._selectColorPopoverCleanup;
        store._selectColorPopoverCleanup = null;
        cleanup();
    }
}

export function openSelectOptionColorsPopover(
    store: TableStore,
    bus: EventBus,
    column: TableColumn,
    anchorEl: HTMLElement
): void {
    closeSelectOptionColorsPopover(store);
    if (!column) return;

    const popover = document.createElement("div");
    popover.className = "my-child-table-select-colors-popover";
    popover.setAttribute("role", "dialog");
    popover.setAttribute("aria-label", `${t("Option Colors")} — ${column.label || column.fieldname}`);

    const header = document.createElement("div");
    header.className = "my-child-table-select-colors-header";

    const title = document.createElement("span");
    title.className = "my-child-table-select-colors-title";
    title.textContent = `${t("Option Colors")} — ${column.label || column.fieldname}`;
    header.appendChild(title);

    const headerActions = document.createElement("div");
    headerActions.className = "my-child-table-select-colors-header-actions";

    const resetAllBtn = document.createElement("button");
    resetAllBtn.type = "button";
    resetAllBtn.className = "my-child-table-select-colors-reset-all";
    resetAllBtn.textContent = t("Reset");
    headerActions.appendChild(resetAllBtn);

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "my-child-table-select-colors-close";
    closeBtn.setAttribute("aria-label", t("Close"));
    closeBtn.innerHTML = "&times;";
    headerActions.appendChild(closeBtn);

    header.appendChild(headerActions);
    popover.appendChild(header);

    const body = document.createElement("div");
    body.className = "my-child-table-select-colors-body";
    popover.appendChild(body);

    const rawOpts = parseSelectOptions(column.options);
    const items = collectSelectOptions(store, column);

    const rowRefs: Array<{
        opt: SelectOptionItem;
        pill: HTMLElement;
        swatchBtns: Array<{ btn: HTMLButtonElement; bg: string }>;
        bgPicker: HTMLInputElement;
        textPicker: HTMLInputElement;
        clearBtn: HTMLButtonElement;
    }> = [];

    const syncRowUI = () => {
        const customMap = column.option_colors || column.select_colors || {};
        for (const ref of rowRefs) {
            const colors = getSelectPillColors(column, ref.opt.value, rawOpts);
            ref.pill.style.backgroundColor = colors.bg;
            ref.pill.style.color = colors.color;
            for (const sw of ref.swatchBtns) {
                sw.btn.classList.toggle("is-active", colors.bg.toLowerCase() === sw.bg.toLowerCase());
            }
            const nextBgHex = toColorInputHex(colors.bg, "#e8eaed");
            if (ref.bgPicker.value !== nextBgHex) ref.bgPicker.value = nextBgHex;
            const nextTextHex = toColorInputHex(colors.color, "#1f2937");
            if (ref.textPicker.value !== nextTextHex) ref.textPicker.value = nextTextHex;
            ref.clearBtn.disabled = !Object.prototype.hasOwnProperty.call(customMap, ref.opt.value);
        }
    };

    const applyAndPersist = (optValue: string | null, spec: { bg: string; color: string } | null) => {
        if (!column.option_colors || typeof column.option_colors !== "object") {
            column.option_colors = column.select_colors ? { ...column.select_colors } : {};
        }

        if (optValue === null) {
            column.option_colors = {};
            if (column.select_colors) {
                column.select_colors = {};
            }
        } else if (spec === null) {
            delete column.option_colors[optValue];
            if (column.select_colors) {
                delete column.select_colors[optValue];
            }
        } else {
            column.option_colors[optValue] = { ...spec };
            if (column.select_colors) {
                column.select_colors[optValue] = { ...spec };
            }
        }

        refreshSelectColumnCells(store, column);
        syncRowUI();
        bus.emit(EVENTS.SELECT_COLORS_CHANGE, {
            column,
            option_colors: column.option_colors,
        });
        bus.emit(EVENTS.CONFIG_SAVE);
    };

    const renderRows = () => {
        body.innerHTML = "";
        rowRefs.length = 0;

        if (items.length === 0) {
            const empty = document.createElement("div");
            empty.className = "my-child-table-select-colors-empty";
            empty.textContent = t("No options defined");
            body.appendChild(empty);
            return;
        }

        const customMap = column.option_colors || column.select_colors || {};

        for (const opt of items) {
            const row = document.createElement("div");
            row.className = "my-child-table-select-colors-row";

            const colors = getSelectPillColors(column, opt.value, rawOpts);

            const pill = document.createElement("span");
            pill.className = "my-child-table-select-menu-pill my-child-table-select-colors-preview";
            pill.style.backgroundColor = colors.bg;
            pill.style.color = colors.color;
            pill.textContent = opt.label;
            pill.title = opt.label;
            row.appendChild(pill);

            const controls = document.createElement("div");
            controls.className = "my-child-table-select-colors-controls";

            const swatches = document.createElement("div");
            swatches.className = "my-child-table-select-colors-swatches";
            const swatchBtns: Array<{ btn: HTMLButtonElement; bg: string }> = [];

            for (const [presetName, preset] of Object.entries(SELECT_PILL_COLOR_PRESETS)) {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "my-child-table-select-colors-swatch";
                btn.style.backgroundColor = preset.bg;
                btn.title = presetName;
                btn.setAttribute("aria-label", `${opt.label}: ${presetName}`);
                if (colors.bg.toLowerCase() === preset.bg.toLowerCase()) {
                    btn.classList.add("is-active");
                }
                btn.addEventListener("click", (e) => {
                    e.stopPropagation();
                    applyAndPersist(opt.value, { bg: preset.bg, color: preset.color });
                });
                swatches.appendChild(btn);
                swatchBtns.push({ btn, bg: preset.bg });
            }

            controls.appendChild(swatches);

            const bgPicker = document.createElement("input");
            bgPicker.type = "color";
            bgPicker.className = "my-child-table-select-colors-picker";
            bgPicker.value = toColorInputHex(colors.bg, "#e8eaed");
            bgPicker.title = t("Background color");
            bgPicker.setAttribute("aria-label", `${opt.label}: ${t("Background color")}`);
            bgPicker.addEventListener("input", () => {
                const nextBg = bgPicker.value;
                applyAndPersist(opt.value, {
                    bg: nextBg,
                    color: getContrastTextColor(nextBg),
                });
            });
            controls.appendChild(bgPicker);

            const textPicker = document.createElement("input");
            textPicker.type = "color";
            textPicker.className = "my-child-table-select-colors-picker is-text";
            textPicker.value = toColorInputHex(colors.color, "#1f2937");
            textPicker.title = t("Text color");
            textPicker.setAttribute("aria-label", `${opt.label}: ${t("Text color")}`);
            textPicker.addEventListener("input", () => {
                const current = getSelectPillColors(column, opt.value, rawOpts);
                applyAndPersist(opt.value, {
                    bg: current.bg,
                    color: textPicker.value,
                });
            });
            controls.appendChild(textPicker);

            const clearBtn = document.createElement("button");
            clearBtn.type = "button";
            clearBtn.className = "my-child-table-select-colors-clear";
            clearBtn.title = t("Reset option color");
            clearBtn.setAttribute("aria-label", `${t("Reset")} ${opt.label}`);
            clearBtn.innerHTML = "&times;";
            clearBtn.disabled = !Object.prototype.hasOwnProperty.call(customMap, opt.value);
            clearBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                applyAndPersist(opt.value, null);
            });
            controls.appendChild(clearBtn);

            row.appendChild(controls);
            body.appendChild(row);
            rowRefs.push({ opt, pill, swatchBtns, bgPicker, textPicker, clearBtn });
        }
    };

    renderRows();
    document.body.appendChild(popover);
    positionPopover(popover, anchorEl);

    resetAllBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        applyAndPersist(null, null);
    });
    closeBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        closeSelectOptionColorsPopover(store);
    });

    const onOutsidePointerDown = (e: PointerEvent) => {
        const target = e.target as Node | null;
        if (target && popover.contains(target)) return;
        closeSelectOptionColorsPopover(store);
    };
    const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
            e.stopPropagation();
            closeSelectOptionColorsPopover(store);
        }
    };

    const timer = window.setTimeout(() => {
        document.addEventListener("pointerdown", onOutsidePointerDown, true);
    }, 0);
    document.addEventListener("keydown", onKeyDown, true);

    store._selectColorPopoverCleanup = () => {
        window.clearTimeout(timer);
        document.removeEventListener("pointerdown", onOutsidePointerDown, true);
        document.removeEventListener("keydown", onKeyDown, true);
        popover.remove();
    };
}
