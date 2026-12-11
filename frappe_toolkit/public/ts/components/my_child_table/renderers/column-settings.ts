import { EVENTS } from "../constants";
import { EventBus } from "../bus";
import { TableStore } from "../state/store";
import { TableColumn } from "../types";
import {
    applyColumnHiddenStates,
    applyColumnWidth,
    syncContentWidth,
    syncHorizontalScroll,
    toggleColumnFreeze,
    updateAdditionalHeaderFrozenState,
    updateFrozenOffsets,
} from "./header";
import { containsTotal, isColumnHidden } from "../utils/format";
import { copyRowsAsJson } from "../utils/clipboard";
import {
    BUILTIN_MORE_OPTION_IDS,
    getVisibleMoreOptions,
    ResolvedMoreOption,
} from "../utils/toolbar-options";

declare const frappe: any;
declare const __: ((str: string, args?: any[]) => string) | undefined;

const INTERNAL_FIELDS = new Set(["__row_select", "sequence_number"]);
const MIN_COLUMN_WIDTH = 40;
const MAX_COLUMN_WIDTH = 1200;

function translate(text: string): string {
    return typeof __ === "function" ? __(text) : text;
}

function isInternalColumn(col?: TableColumn | null): boolean {
    return !col || INTERNAL_FIELDS.has(col.fieldname);
}

function getColumnCurrentWidth(store: TableStore, index: number, col: TableColumn): number {
    if (!isColumnHidden(col)) {
        const th = store._headerRow?.children[index] as HTMLElement | undefined;
        const measured = th?.getBoundingClientRect().width;
        if (measured && measured > 0) {
            return Math.round(measured);
        }
    }
    return Math.round(Number(col.width) || 150);
}

function clampWidth(rawWidth: number): number {
    if (!Number.isFinite(rawWidth)) return 150;
    return Math.max(MIN_COLUMN_WIDTH, Math.min(MAX_COLUMN_WIDTH, Math.round(rawWidth)));
}

/**
 * Sets a column's pixel width, refreshes frozen offsets and scroll width, and persists config.
 */
export function setColumnWidth(
    store: TableStore,
    bus: EventBus,
    index: number,
    width: number
): void {
    if (index < 0 || index >= store.columns.length) return;
    const col = store.columns[index];
    if (isInternalColumn(col)) return;

    const nextWidth = clampWidth(width);
    applyColumnWidth(store, bus, index, nextWidth);
    updateFrozenOffsets(store);
    syncContentWidth(store);
    bus.emit(EVENTS.COLUMN_RESIZE);
    bus.emit(EVENTS.CONFIG_SAVE);
}

/**
 * Sets the pixel width for all visible non-internal columns at once.
 */
export function setAllColumnsWidth(
    store: TableStore,
    bus: EventBus,
    width: number
): void {
    const nextWidth = clampWidth(width);
    let changed = false;
    store.columns.forEach((col, index) => {
        if (isInternalColumn(col) || isColumnHidden(col)) return;
        applyColumnWidth(store, bus, index, nextWidth);
        changed = true;
    });
    if (changed) {
        updateFrozenOffsets(store);
        syncContentWidth(store);
        bus.emit(EVENTS.COLUMN_RESIZE);
        bus.emit(EVENTS.CONFIG_SAVE);
    }
}

/**
 * Sets the pixel width for a 1-based range of visible non-internal columns (`fromNo`..`toNo`).
 */
export function setColumnsWidthRange(
    store: TableStore,
    bus: EventBus,
    fromNo: number,
    toNo: number,
    width: number
): void {
    const visibleIndices: number[] = [];
    store.columns.forEach((col, index) => {
        if (!isInternalColumn(col) && !isColumnHidden(col)) {
            visibleIndices.push(index);
        }
    });
    if (!visibleIndices.length) return;

    const total = visibleIndices.length;
    const rawFrom = Math.max(1, Math.min(total, Math.round(Number(fromNo) || 1)));
    const rawTo = Math.max(1, Math.min(total, Math.round(Number(toNo) || total)));
    const start = Math.min(rawFrom, rawTo);
    const end = Math.max(rawFrom, rawTo);
    const nextWidth = clampWidth(width);

    for (let pos = start - 1; pos <= end - 1; pos++) {
        applyColumnWidth(store, bus, visibleIndices[pos], nextWidth);
    }

    updateFrozenOffsets(store);
    syncContentWidth(store);
    bus.emit(EVENTS.COLUMN_RESIZE);
    bus.emit(EVENTS.CONFIG_SAVE);
}

/**
 * Freezes all non-internal columns in the table.
 */
export function freezeAllColumns(store: TableStore, bus: EventBus): void {
    if (store.disableFreeze) return;
    const freezeUpdates = new Map<number, boolean>();
    store.columns.forEach((col, index) => {
        if (!isInternalColumn(col)) {
            freezeUpdates.set(index, true);
        }
    });
    if (applyColumnFreezeStates(store, bus, freezeUpdates)) {
        bus.emit(EVENTS.CONFIG_SAVE);
    }
}

/**
 * Unfreezes all non-internal frozen columns in the table.
 */
export function unfreezeAllColumns(store: TableStore, bus: EventBus): void {
    if (store.disableFreeze) return;
    const firstFrozenIdx = store.columns.findIndex(
        (col) => !isInternalColumn(col) && Boolean(col.freeze)
    );
    if (firstFrozenIdx >= 0) {
        toggleColumnFreeze(store, bus, firstFrozenIdx);
    }
}

function applyColumnFreezeStates(
    store: TableStore,
    bus: EventBus,
    freezeByIndex: Map<number, boolean>
): boolean {
    if (store.disableFreeze || !store.table) return false;

    let anyChanged = false;
    for (const [idx, shouldFreeze] of freezeByIndex.entries()) {
        const col = store.columns[idx];
        if (!col || isInternalColumn(col)) continue;

        const prev = Boolean(col.freeze);
        if (prev !== shouldFreeze) {
            anyChanged = true;
        }
        col.freeze = shouldFreeze;

        const nth = idx + 1;
        const cells = store.table.querySelectorAll(
            `.my-child-table-row:not(.my-child-table-additional-header-row) > .my-child-table-cell:nth-child(${nth})`
        );
        for (const el of Array.from(cells)) {
            const cell = el as HTMLElement;
            if (shouldFreeze) {
                cell.classList.add("my-child-table-frozen");
            } else {
                cell.classList.remove("my-child-table-frozen");
                cell.style.left = "";
            }
            cell.dataset.frozen = shouldFreeze ? "1" : "0";
        }
    }

    if (anyChanged) {
        updateAdditionalHeaderFrozenState(store);
        updateFrozenOffsets(store);
        syncContentWidth(store);
        bus.emit(EVENTS.COLUMN_FREEZE, { fromDialog: true });
    }
    return anyChanged;
}

/**
 * Closes any active toolbar options dropdown menu and removes its listeners.
 */
export function closeColumnSettingsMenu(store: TableStore): void {
    if (store._columnSettingsCleanup) {
        store._columnSettingsCleanup();
        store._columnSettingsCleanup = null;
    }
    if (store._columnSettingsMenu) {
        store._columnSettingsMenu.remove();
        store._columnSettingsMenu = null;
    }
    if (store._columnSettingsBtn) {
        store._columnSettingsBtn.classList.remove("active");
    }
}

/**
 * Opens a Frappe Dialog allowing the user to configure column widths, visibility, and freeze/unfreeze state.
 */
export function openColumnSettingsDialog(store: TableStore, bus: EventBus): void {
    if (typeof frappe === "undefined" || !frappe.ui?.Dialog) {
        console.warn("[MyChildTable] frappe.ui.Dialog is not available.");
        return;
    }

    const editableCols: {
        col: TableColumn;
        index: number;
        width: number;
        frozen: boolean;
        hidden: boolean;
    }[] = [];
    store.columns.forEach((col, index) => {
        if (isInternalColumn(col)) return;
        editableCols.push({
            col,
            index,
            width: getColumnCurrentWidth(store, index, col),
            frozen: Boolean(col.freeze),
            hidden: isColumnHidden(col),
        });
    });

    const dialog = new frappe.ui.Dialog({
        title: translate("Column Settings"),
        fields: [
            {
                fieldname: "column_settings_html",
                fieldtype: "HTML",
            },
        ],
        size: 'large', // small, large, extra-large 
        primary_action_label: translate("Apply"),
        primary_action: () => {
            const bodyEl = dialog.fields_dict.column_settings_html.$wrapper[0] as HTMLElement;
            const rows = bodyEl.querySelectorAll("tr[data-col-index]");

            let widthChanged = false;
            const widthUpdates: { colIndex: number; width: number }[] = [];
            const freezeUpdates = new Map<number, boolean>();
            const hiddenUpdates = new Map<number, boolean>();

            rows.forEach((tr) => {
                const colIndex = Number((tr as HTMLElement).dataset.colIndex);
                const col = store.columns[colIndex];
                if (!col || isInternalColumn(col)) return;

                const widthInput = tr.querySelector(".my-child-table-dialog-width-input") as HTMLInputElement | null;
                if (widthInput) {
                    const currentWidth = getColumnCurrentWidth(store, colIndex, col);
                    const nextWidth = clampWidth(Number(widthInput.value));
                    if (nextWidth !== currentWidth || nextWidth !== Number(col.width)) {
                        widthUpdates.push({ colIndex, width: nextWidth });
                        widthChanged = true;
                    }
                }

                if (!store.disableFreeze) {
                    const freezeCheck = tr.querySelector(".my-child-table-dialog-freeze-check") as HTMLInputElement | null;
                    if (freezeCheck) {
                        freezeUpdates.set(colIndex, Boolean(freezeCheck.checked));
                    }
                }

                const hideCheck = tr.querySelector(".my-child-table-dialog-hide-check") as HTMLInputElement | null;
                if (hideCheck) {
                    hiddenUpdates.set(colIndex, Boolean(hideCheck.checked));
                }
            });

            if (editableCols.length > 0) {
                const hasVisibleColumn = editableCols.some(({ index, hidden }) => {
                    const nextHidden = hiddenUpdates.has(index) ? hiddenUpdates.get(index)! : hidden;
                    return !nextHidden;
                });
                if (!hasVisibleColumn) {
                    if (typeof frappe !== "undefined" && typeof frappe.msgprint === "function") {
                        frappe.msgprint(translate("At least one column must remain visible."));
                    }
                    return;
                }
            }

            for (const { colIndex, width } of widthUpdates) {
                applyColumnWidth(store, bus, colIndex, width);
            }

            const hiddenChanged = applyColumnHiddenStates(store, bus, hiddenUpdates);
            const freezeChanged = applyColumnFreezeStates(store, bus, freezeUpdates);
            if (widthChanged && !hiddenChanged) {
                updateFrozenOffsets(store);
                syncContentWidth(store);
                bus.emit(EVENTS.COLUMN_RESIZE);
            }
            if (widthChanged || hiddenChanged || freezeChanged) {
                bus.emit(EVENTS.CONFIG_SAVE);
            }

            dialog.hide();
        },
        secondary_action_label: translate("Cancel"),
        secondary_action: () => dialog.hide(),
    });

    const wrapper = dialog.fields_dict.column_settings_html.$wrapper[0] as HTMLElement;
    wrapper.innerHTML = "";

    const container = document.createElement("div");
    container.className = "my-child-table-dialog-settings";

    const totalCols = Math.max(1, editableCols.length);

    const bulkBar = document.createElement("div");
    bulkBar.className = "my-child-table-dialog-top-actions";

    const bulkWidthGroup = document.createElement("div");
    bulkWidthGroup.className = "my-child-table-dialog-bulk-width";

    const bulkWidthInputs = document.createElement("div");
    bulkWidthInputs.className = "my-child-table-dialog-width-inputs";

    const bulkWidthActions = document.createElement("div");
    bulkWidthActions.className = "my-child-table-dialog-width-actions";

    const fromLabel = document.createElement("label");
    fromLabel.className = "my-child-table-dialog-bulk-label";
    fromLabel.textContent = translate("From No");

    const fromInput = document.createElement("input");
    fromInput.type = "number";
    fromInput.className = "form-control input-xs my-child-table-dialog-range-input";
    fromInput.min = "1";
    fromInput.max = String(totalCols);
    fromInput.step = "1";
    fromInput.value = "1";

    const toLabel = document.createElement("label");
    toLabel.className = "my-child-table-dialog-bulk-label";
    toLabel.textContent = translate("To");

    const toInput = document.createElement("input");
    toInput.type = "number";
    toInput.className = "form-control input-xs my-child-table-dialog-range-input";
    toInput.min = "1";
    toInput.max = String(totalCols);
    toInput.step = "1";
    toInput.value = String(totalCols);

    const bulkWidthLabel = document.createElement("label");
    bulkWidthLabel.className = "my-child-table-dialog-bulk-label";
    bulkWidthLabel.textContent = translate("Width");

    const bulkWidthInput = document.createElement("input");
    bulkWidthInput.type = "number";
    bulkWidthInput.className = "form-control input-xs my-child-table-dialog-bulk-width-input";
    bulkWidthInput.min = String(MIN_COLUMN_WIDTH);
    bulkWidthInput.max = String(MAX_COLUMN_WIDTH);
    bulkWidthInput.step = "10";
    bulkWidthInput.value = String(editableCols[0]?.width || 150);

    const bulkWidthUnit = document.createElement("span");
    bulkWidthUnit.className = "text-muted small my-child-table-dialog-bulk-unit";
    bulkWidthUnit.textContent = "px";

    const setRangeWidthBtn = document.createElement("button");
    setRangeWidthBtn.type = "button";
    setRangeWidthBtn.className = "btn btn-xs btn-default my-child-table-dialog-bulk-btn";
    setRangeWidthBtn.textContent = translate("Set Range");

    const setAllWidthBtn = document.createElement("button");
    setAllWidthBtn.type = "button";
    setAllWidthBtn.className = "btn btn-xs btn-default my-child-table-dialog-bulk-btn";
    setAllWidthBtn.textContent = translate("Set All");

    const applyWidthToRowRange = (startNo: number, endNo: number) => {
        const clampedWidth = clampWidth(Number(bulkWidthInput.value));
        bulkWidthInput.value = String(clampedWidth);

        const clampedFrom = Math.max(1, Math.min(totalCols, Math.round(startNo) || 1));
        const clampedTo = Math.max(1, Math.min(totalCols, Math.round(endNo) || totalCols));
        const minNo = Math.min(clampedFrom, clampedTo);
        const maxNo = Math.max(clampedFrom, clampedTo);

        fromInput.value = String(minNo);
        toInput.value = String(maxNo);

        const rowInputs = container.querySelectorAll<HTMLInputElement>(
            ".my-child-table-dialog-width-input"
        );
        rowInputs.forEach((inp, idx) => {
            const rowNo = idx + 1;
            if (rowNo >= minNo && rowNo <= maxNo) {
                inp.value = String(clampedWidth);
                const tr = inp.closest("tr");
                if (tr) {
                    tr.classList.add("is-width-updated");
                    setTimeout(() => tr.classList.remove("is-width-updated"), 450);
                }
            }
        });
    };

    const applyRangeFromInputs = () => {
        applyWidthToRowRange(
            Number(fromInput.value || 1),
            Number(toInput.value || totalCols)
        );
    };

    setRangeWidthBtn.addEventListener("click", applyRangeFromInputs);
    setAllWidthBtn.addEventListener("click", () => {
        applyWidthToRowRange(1, totalCols);
    });

    [fromInput, toInput, bulkWidthInput].forEach((inp) => {
        inp.addEventListener("keydown", (e) => {
            if (e.key === "Enter") {
                e.preventDefault();
                e.stopPropagation();
                applyRangeFromInputs();
            }
        });
    });

    bulkWidthInputs.appendChild(fromLabel);
    bulkWidthInputs.appendChild(fromInput);
    bulkWidthInputs.appendChild(toLabel);
    bulkWidthInputs.appendChild(toInput);
    bulkWidthInputs.appendChild(bulkWidthLabel);
    bulkWidthInputs.appendChild(bulkWidthInput);
    bulkWidthInputs.appendChild(bulkWidthUnit);

    bulkWidthActions.appendChild(setRangeWidthBtn);
    bulkWidthActions.appendChild(setAllWidthBtn);

    bulkWidthGroup.appendChild(bulkWidthInputs);
    bulkWidthGroup.appendChild(bulkWidthActions);
    bulkBar.appendChild(bulkWidthGroup);

    const tableWrap = document.createElement("div");
    tableWrap.className = "my-child-table-dialog-table-wrap";

    const table = document.createElement("table");
    table.className = "table table-bordered table-condensed my-child-table-dialog-table";

    const thead = document.createElement("thead");
    thead.innerHTML = `
        <tr>
            <th class="my-child-table-dialog-col-no-header" style="width: 48px; text-align: center;">${translate("No")}</th>
            <th>${translate("Column")}</th>
            <th style="width: 130px; text-align: right;">${translate("Width (px)")}</th>
            ${!store.disableFreeze ? `<th style="width: 95px; text-align: center;"><label class="my-child-table-dialog-freeze-all-label"><input type="checkbox" class="my-child-table-dialog-freeze-master"> <span>${translate("Freeze")}</span></label></th>` : ""}
            <th style="width: 90px; text-align: center;"><label class="my-child-table-dialog-hide-all-label"><input type="checkbox" class="my-child-table-dialog-hide-master"> <span>${translate("Hide")}</span></label></th>
        </tr>
    `;
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    const masterFreezeCheck = thead.querySelector(
        ".my-child-table-dialog-freeze-master"
    ) as HTMLInputElement | null;
    const masterHideCheck = thead.querySelector(
        ".my-child-table-dialog-hide-master"
    ) as HTMLInputElement | null;

    const syncFreezeMasterState = () => {
        if (!masterFreezeCheck) return;
        const checks = Array.from(
            tbody.querySelectorAll<HTMLInputElement>(".my-child-table-dialog-freeze-check")
        );
        const checkedCount = checks.filter((c) => c.checked).length;
        masterFreezeCheck.checked = checks.length > 0 && checkedCount === checks.length;
        masterFreezeCheck.indeterminate = checkedCount > 0 && checkedCount < checks.length;
    };

    const syncHideMasterState = () => {
        if (!masterHideCheck) return;
        const checks = Array.from(
            tbody.querySelectorAll<HTMLInputElement>(".my-child-table-dialog-hide-check")
        );
        const checkedCount = checks.filter((c) => c.checked).length;
        masterHideCheck.checked = checks.length > 0 && checkedCount === checks.length;
        masterHideCheck.indeterminate = checkedCount > 0 && checkedCount < checks.length;
    };

    const setRowHiddenVisualState = (tr: HTMLElement | null, hidden: boolean) => {
        if (!tr) return;
        tr.classList.toggle("is-hidden-col", hidden);
        const badge = tr.querySelector(".my-child-table-dialog-hide-badge") as HTMLElement | null;
        if (badge) {
            badge.style.display = hidden ? "inline-block" : "none";
        }
    };

    const setAllRowsFrozen = (freeze: boolean) => {
        tbody.querySelectorAll<HTMLInputElement>(".my-child-table-dialog-freeze-check").forEach((cb) => {
            cb.checked = freeze;
            cb.closest("tr")?.classList.toggle("is-frozen", freeze);
        });
        syncFreezeMasterState();
    };

    const setAllRowsHidden = (hidden: boolean) => {
        tbody.querySelectorAll<HTMLInputElement>(".my-child-table-dialog-hide-check").forEach((cb) => {
            cb.checked = hidden;
            setRowHiddenVisualState(cb.closest("tr"), hidden);
        });
        syncHideMasterState();
    };

    if (!store.disableFreeze) {
        const bulkFreezeRow = document.createElement("div");
        bulkFreezeRow.className = "my-child-table-dialog-bulk-freeze-row";

        const bulkFreezeLabel = document.createElement("span");
        bulkFreezeLabel.className = "text-muted small";
        bulkFreezeLabel.textContent = translate("Quick Freeze:");

        const bulkFreezeGroup = document.createElement("div");
        bulkFreezeGroup.className = "my-child-table-dialog-bulk-freeze";

        const freezeAllBtn = document.createElement("button");
        freezeAllBtn.type = "button";
        freezeAllBtn.className = "btn btn-xs btn-default";
        freezeAllBtn.textContent = translate("Freeze All");
        freezeAllBtn.addEventListener("click", () => setAllRowsFrozen(true));

        const unfreezeAllBtn = document.createElement("button");
        unfreezeAllBtn.type = "button";
        unfreezeAllBtn.className = "btn btn-xs btn-default";
        unfreezeAllBtn.textContent = translate("Unfreeze All");
        unfreezeAllBtn.addEventListener("click", () => setAllRowsFrozen(false));

        bulkFreezeGroup.appendChild(freezeAllBtn);
        bulkFreezeGroup.appendChild(unfreezeAllBtn);
        bulkFreezeRow.appendChild(bulkFreezeLabel);
        bulkFreezeRow.appendChild(bulkFreezeGroup);
        bulkBar.appendChild(bulkFreezeRow);

        masterFreezeCheck?.addEventListener("change", () => {
            setAllRowsFrozen(Boolean(masterFreezeCheck.checked));
        });
    }

    const bulkVisibilityRow = document.createElement("div");
    bulkVisibilityRow.className = "my-child-table-dialog-bulk-visibility-row";

    const bulkVisibilityLabel = document.createElement("span");
    bulkVisibilityLabel.className = "text-muted small";
    bulkVisibilityLabel.textContent = translate("Column Visibility:");

    const bulkVisibilityGroup = document.createElement("div");
    bulkVisibilityGroup.className = "my-child-table-dialog-bulk-visibility";

    const showAllColsBtn = document.createElement("button");
    showAllColsBtn.type = "button";
    showAllColsBtn.className = "btn btn-xs btn-default";
    showAllColsBtn.textContent = translate("Show All");
    showAllColsBtn.addEventListener("click", () => setAllRowsHidden(false));

    const hideAllColsBtn = document.createElement("button");
    hideAllColsBtn.type = "button";
    hideAllColsBtn.className = "btn btn-xs btn-default";
    hideAllColsBtn.textContent = translate("Hide All");
    hideAllColsBtn.addEventListener("click", () => setAllRowsHidden(true));

    bulkVisibilityGroup.appendChild(showAllColsBtn);
    bulkVisibilityGroup.appendChild(hideAllColsBtn);
    bulkVisibilityRow.appendChild(bulkVisibilityLabel);
    bulkVisibilityRow.appendChild(bulkVisibilityGroup);
    bulkBar.appendChild(bulkVisibilityRow);

    masterHideCheck?.addEventListener("change", () => {
        setAllRowsHidden(Boolean(masterHideCheck.checked));
    });

    container.appendChild(bulkBar);

    editableCols.forEach(({ col, index, width, frozen, hidden }, listPos) => {
        const tr = document.createElement("tr");
        tr.dataset.colIndex = String(index);
        if (frozen) tr.classList.add("is-frozen");
        if (hidden) tr.classList.add("is-hidden-col");

        const tdNo = document.createElement("td");
        tdNo.className = "my-child-table-dialog-col-no";
        tdNo.textContent = String(listPos + 1);
        tr.appendChild(tdNo);

        const tdLabel = document.createElement("td");
        const labelSpan = document.createElement("span");
        labelSpan.className = "my-child-table-dialog-col-name";
        labelSpan.textContent = col.label || col.fieldname;
        tdLabel.appendChild(labelSpan);

        const hiddenBadge = document.createElement("span");
        hiddenBadge.className = "my-child-table-dialog-hide-badge";
        hiddenBadge.textContent = translate("Hidden");
        hiddenBadge.style.display = hidden ? "inline-block" : "none";
        tdLabel.appendChild(hiddenBadge);
        tr.appendChild(tdLabel);

        const tdWidth = document.createElement("td");
        const input = document.createElement("input");
        input.type = "number";
        input.className = "form-control input-xs my-child-table-dialog-width-input";
        input.min = String(MIN_COLUMN_WIDTH);
        input.max = String(MAX_COLUMN_WIDTH);
        input.step = "10";
        input.value = String(width);
        tdWidth.appendChild(input);
        tr.appendChild(tdWidth);

        if (!store.disableFreeze) {
            const tdFreeze = document.createElement("td");
            tdFreeze.style.textAlign = "center";

            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.className = "my-child-table-dialog-freeze-check";
            checkbox.checked = frozen;
            checkbox.addEventListener("change", () => {
                const allChecks = Array.from(
                    tbody.querySelectorAll<HTMLInputElement>(".my-child-table-dialog-freeze-check")
                );
                if (checkbox.checked) {
                    for (let i = 0; i <= listPos; i++) {
                        allChecks[i].checked = true;
                        allChecks[i].closest("tr")?.classList.add("is-frozen");
                    }
                } else {
                    for (let i = listPos; i < allChecks.length; i++) {
                        allChecks[i].checked = false;
                        allChecks[i].closest("tr")?.classList.remove("is-frozen");
                    }
                }
                syncFreezeMasterState();
            });

            tdFreeze.appendChild(checkbox);
            tr.appendChild(tdFreeze);
        }

        const tdHide = document.createElement("td");
        tdHide.style.textAlign = "center";

        const hideCheckbox = document.createElement("input");
        hideCheckbox.type = "checkbox";
        hideCheckbox.className = "my-child-table-dialog-hide-check";
        hideCheckbox.checked = hidden;
        hideCheckbox.addEventListener("change", () => {
            setRowHiddenVisualState(tr, hideCheckbox.checked);
            syncHideMasterState();
        });

        tdHide.appendChild(hideCheckbox);
        tr.appendChild(tdHide);

        tbody.appendChild(tr);
    });

    syncFreezeMasterState();
    syncHideMasterState();
    table.appendChild(tbody);
    tableWrap.appendChild(table);
    container.appendChild(tableWrap);

    if (!store.disableFreeze) {
        const hint = document.createElement("div");
        hint.className = "text-muted small my-child-table-dialog-hint";
        hint.textContent = translate("Freezing a column freezes columns to its left as well.");
        container.appendChild(hint);
    }

    wrapper.appendChild(container);
    dialog.show();
}

function positionMenu(menu: HTMLElement, anchorEl: HTMLElement): void {
    const rect = anchorEl.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = rect.right - menuRect.width;
    left = Math.max(8, Math.min(vw - menuRect.width - 8, left));

    let top = rect.bottom + 4;
    if (top + menuRect.height > vh - 8) {
        const aboveTop = rect.top - menuRect.height - 4;
        if (aboveTop >= 8) {
            top = aboveTop;
        } else {
            top = Math.max(8, vh - menuRect.height - 8);
        }
    }

    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
}

function createToolbarDropdownItem(
    entry: ResolvedMoreOption,
    onInvoke: (event: MouseEvent) => void
): HTMLElement {
    const item = document.createElement("div");
    const extraClasses = [
        entry.option.class,
        entry.option.classname,
        entry.option.className,
    ]
        .filter((v): v is string => typeof v === "string" && v.trim() !== "")
        .join(" ");
    item.className = [
        "my-child-table-header-menu-item",
        "my-child-table-toolbar-dropdown-item",
        entry.disabled ? "is-disabled" : "",
        extraClasses,
    ]
        .filter(Boolean)
        .join(" ");
    item.setAttribute("role", "menuitem");
    item.dataset.myChildTableOptionId = entry.id;
    if (entry.disabled) {
        item.setAttribute("aria-disabled", "true");
    }
    if (entry.option.tooltip || entry.option.title) {
        item.title = entry.option.tooltip || entry.option.title || "";
    }

    const rawIcon = entry.option.icon ? String(entry.option.icon).trim() : "";
    if (rawIcon) {
        const iEl = document.createElement("i");
        iEl.className = rawIcon.includes(" ") ? rawIcon : `fa ${rawIcon}`;
        iEl.setAttribute("aria-hidden", "true");
        item.appendChild(iEl);
    }

    const labelSpan = document.createElement("span");
    labelSpan.textContent = translate(entry.option.label || entry.id);
    item.appendChild(labelSpan);

    item.addEventListener("click", (e) => {
        e.stopPropagation();
        if (entry.disabled) return;
        onInvoke(e);
    });
    return item;
}

/**
 * Toggles the toolbar [...] dropdown containing Column Settings, Copy as JSON, and custom options.
 */
export function toggleColumnSettingsMenu(
    store: TableStore,
    bus: EventBus,
    anchorEl: HTMLElement
): void {
    if (store._columnSettingsMenu) {
        closeColumnSettingsMenu(store);
        return;
    }

    const visibleItems = getVisibleMoreOptions(store);
    if (!visibleItems.length) return;

    const menu = document.createElement("div");
    menu.className = "my-child-table-header-menu my-child-table-toolbar-dropdown";
    menu.setAttribute("role", "menu");

    for (const entry of visibleItems) {
        if (entry.option.divider && menu.children.length > 0) {
            const sep = document.createElement("div");
            sep.className = "my-child-table-header-menu-sep";
            menu.appendChild(sep);
        }

        menu.appendChild(
            createToolbarDropdownItem(entry, (event) => {
                closeColumnSettingsMenu(store);
                if (entry.isBuiltIn) {
                    if (entry.id === BUILTIN_MORE_OPTION_IDS.COLUMN_SETTINGS) {
                        openColumnSettingsDialog(store, bus);
                    } else if (entry.id === BUILTIN_MORE_OPTION_IDS.JUMP_TO_COLUMN) {
                        openJumpToColumnDialog(store, bus);
                    } else if (entry.id === BUILTIN_MORE_OPTION_IDS.COPY_JSON) {
                        void copyRowsAsJson(store);
                    }
                    return;
                }

                const handler = entry.option.action || entry.option.onclick || entry.option.onClick;
                if (typeof handler === "function") {
                    handler.call(store.tableInstance, entry.ctx, event);
                }
            })
        );
    }

    document.body.appendChild(menu);
    positionMenu(menu, anchorEl);

    if (store._columnSettingsBtn) {
        store._columnSettingsBtn.classList.add("active");
    }

    const onOutsidePointerDown = (ev: Event) => {
        const target = ev.target as Node | null;
        if (target && (menu.contains(target) || anchorEl.contains(target))) return;
        closeColumnSettingsMenu(store);
    };
    const onScroll = (ev: Event) => {
        const target = ev.target as Node | null;
        if (target && menu.contains(target)) return;
        closeColumnSettingsMenu(store);
    };
    const onResize = () => closeColumnSettingsMenu(store);
    const onDocKeyDown = (ev: KeyboardEvent) => {
        if (ev.key === "Escape") {
            closeColumnSettingsMenu(store);
        }
    };

    const timer = setTimeout(() => {
        document.addEventListener("pointerdown", onOutsidePointerDown, true);
    }, 0);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize, true);
    document.addEventListener("keydown", onDocKeyDown, true);

    store._columnSettingsMenu = menu;
    store._columnSettingsCleanup = () => {
        clearTimeout(timer);
        document.removeEventListener("pointerdown", onOutsidePointerDown, true);
        window.removeEventListener("scroll", onScroll, true);
        window.removeEventListener("resize", onResize, true);
        document.removeEventListener("keydown", onDocKeyDown, true);
    };
}

let jumpHighlightTimer: ReturnType<typeof setTimeout> | null = null;

function flashJumpColumnHighlight(store: TableStore, colIndex: number): void {
    if (!store.table) return;
    if (jumpHighlightTimer) {
        clearTimeout(jumpHighlightTimer);
        jumpHighlightTimer = null;
    }
    store.table
        .querySelectorAll(".my-child-table-col-jump-highlight")
        .forEach((el) => el.classList.remove("my-child-table-col-jump-highlight"));

    const th = store._headerRow?.children?.[colIndex] as HTMLElement | undefined;
    if (!th) return;
    th.classList.add("my-child-table-col-jump-highlight");
    jumpHighlightTimer = setTimeout(() => {
        th.classList.remove("my-child-table-col-jump-highlight");
        jumpHighlightTimer = null;
    }, 1500);
}

function resolveColumnIndexForJump(store: TableStore, colIndexOrFieldname: number | string): number {
    if (typeof colIndexOrFieldname === "number") {
        return Number.isInteger(colIndexOrFieldname) ? colIndexOrFieldname : -1;
    }

    const query = String(colIndexOrFieldname || "").trim();
    if (!query) return -1;

    const exactIdx = store.columns.findIndex(
        (col) => col && !isInternalColumn(col) && !isColumnHidden(col) && col.fieldname === query
    );
    if (exactIdx >= 0) return exactIdx;

    const lowerQuery = query.toLowerCase();
    return store.columns.findIndex((col) => {
        if (!col || isInternalColumn(col) || isColumnHidden(col)) return false;
        if (String(col.fieldname || "").toLowerCase() === lowerQuery) return true;
        const labelText = col.label ? translate(String(col.label)) : "";
        return labelText.toLowerCase() === lowerQuery;
    });
}

function resolveRowIndexForJump(store: TableStore, rowIndex?: number): number {
    const rows = Array.isArray(store.originalData) ? store.originalData : [];
    const isSelectableRow = (idx: number): boolean => {
        if (idx < 0 || idx >= rows.length) return false;
        const row = rows[idx];
        if (!row) return false;
        if (row === store.lastRow && containsTotal(row)) return false;
        const tr = row.__tr as HTMLElement | undefined;
        return !tr || tr.style.display !== "none";
    };

    if (typeof rowIndex === "number" && Number.isInteger(rowIndex) && isSelectableRow(rowIndex)) {
        return rowIndex;
    }

    const activeRow = store._selection?.focusRow;
    if (typeof activeRow === "number" && isSelectableRow(activeRow)) {
        return activeRow;
    }

    for (let i = 0; i < rows.length; i++) {
        if (isSelectableRow(i)) return i;
    }
    return -1;
}

/**
 * Scrolls the table horizontally to the target visible column, highlights its header, and selects a cell in it.
 */
export function jumpToColumn(
    store: TableStore,
    bus: EventBus,
    colIndexOrFieldname: number | string,
    rowIndex?: number
): boolean {
    const colIndex = resolveColumnIndexForJump(store, colIndexOrFieldname);
    if (colIndex < 0 || colIndex >= store.columns.length) return false;

    const col = store.columns[colIndex];
    if (!col || isColumnHidden(col)) return false;

    if (store.container && typeof store.container.scrollIntoView === "function") {
        store.container.scrollIntoView({ block: "nearest", inline: "nearest" });
    }

    const tbody = store.tbody;
    const headerRow =
        store._headerRow ||
        (store.table?.querySelector(
            ".my-child-table-header-row:not(.my-child-table-additional-header-row)"
        ) as HTMLElement | null);

    if (tbody && headerRow) {
        if (!col.freeze) {
            let colLeft = 0;
            let frozenWidth = 0;
            for (let i = 0; i < store.columns.length; i++) {
                const c = store.columns[i];
                if (!c || isColumnHidden(c)) continue;
                const cellEl = headerRow.children[i] as HTMLElement | undefined;
                const w = cellEl ? cellEl.getBoundingClientRect().width : Number(c.width) || 150;
                if (i < colIndex) {
                    colLeft += w;
                }
                if (c.freeze) {
                    frozenWidth += w;
                }
            }

            const maxScrollLeft = Math.max(0, tbody.scrollWidth - tbody.clientWidth);
            const targetScrollLeft = Math.max(
                0,
                Math.min(maxScrollLeft, Math.round(colLeft - frozenWidth))
            );
            tbody.scrollLeft = targetScrollLeft;
            syncHorizontalScroll(store);
        }
    }

    const targetRow = resolveRowIndexForJump(store, rowIndex);
    if (targetRow >= 0) {
        const tr = store.rowElAt(targetRow);
        if (tr && tbody) {
            const trTop = tr.offsetTop;
            const trBottom = trTop + tr.offsetHeight;
            const viewTop = tbody.scrollTop;
            const viewBottom = viewTop + tbody.clientHeight;
            if (trTop < viewTop) {
                tbody.scrollTop = trTop;
            } else if (trBottom > viewBottom) {
                tbody.scrollTop = trBottom - tbody.clientHeight;
            }
        }

        store._selection = {
            anchorRow: targetRow,
            anchorCol: colIndex,
            focusRow: targetRow,
            focusCol: colIndex,
        };
        bus.emit(EVENTS.SELECTION_CHANGE);
    }

    if (store.table && typeof store.table.focus === "function") {
        store.table.focus({ preventScroll: true });
    }

    flashJumpColumnHighlight(store, colIndex);
    return true;
}

/**
 * Opens a Frappe Dialog allowing the user to search and jump to any visible column (matching core Jump to field).
 */
export function openJumpToColumnDialog(store: TableStore, bus: EventBus): void {
    if (typeof frappe === "undefined" || !frappe.ui?.Dialog) {
        console.warn("[MyChildTable] frappe.ui.Dialog is not available.");
        return;
    }

    const columnOptions = store.columns
        .filter((col) => col && !isInternalColumn(col) && !isColumnHidden(col))
        .map((col) => {
            const rawLabel = col.label ? translate(String(col.label)) : col.fieldname;
            return {
                label: rawLabel || col.fieldname,
                value: col.fieldname,
                description: rawLabel && rawLabel !== col.fieldname ? col.fieldname : undefined,
            };
        });

    if (!columnOptions.length) {
        if (typeof frappe.show_alert === "function") {
            frappe.show_alert({
                message: translate("No visible columns to jump to."),
                indicator: "orange",
            });
        }
        return;
    }

    const dialog = new frappe.ui.Dialog({
        title: translate("Jump to Column"),
        fields: [
            {
                fieldtype: "Autocomplete",
                fieldname: "fieldname",
                label: translate("Select Column"),
                options: columnOptions,
                reqd: 1,
            },
        ],
        primary_action_label: translate("Go"),
        primary_action: (values: Record<string, any>) => {
            const fieldname = values?.fieldname;
            if (!fieldname) return;
            dialog.hide();
            jumpToColumn(store, bus, fieldname);
        },
        animate: false,
    });

    dialog.show();

    const fieldControl = dialog.fields_dict?.fieldname;
    const input = fieldControl?.$input?.[0] as HTMLInputElement | undefined;
    if (input) {
        setTimeout(() => {
            input.focus();
        }, 0);
    }
}
