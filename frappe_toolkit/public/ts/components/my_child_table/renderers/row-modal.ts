import { EVENTS } from "../constants";
import { TableStore } from "../state/store";
import { EventBus } from "../bus";
import { TableColumn } from "../types";
import {
    containsTotal,
    parseSelectOptions,
    getColumnPlaceholder,
    isChecked,
    isColumnMandatoryForRow,
    resolveColumnGetQuery,
    getLiveGridFieldMeta,
} from "../utils/format";
import { renderBody } from "./body";
import { applyCommittedCellValue, readFrappeControlValue } from "./editor";
import { addRow, duplicateRow, deleteRows, commitCellEdit } from "../state/actions";

declare const frappe: any;
declare const __: ((str: string, args?: any[]) => string) | undefined;

const WIDE_MODAL_FIELDTYPES = new Set([
    "Text",
    "Small Text",
    "Long Text",
    "Text Editor",
    "Code",
    "JSON",
    "HTML Editor",
    "Markdown Editor",
    "Signature",
    "Geolocation",
    "Table",
    "Table MultiSelect",
    "Heading",
    "HTML",
]);
const DEBOUNCED_MODAL_FIELDTYPES = new Set([
    "Text Editor",
    "Code",
    "JSON",
    "HTML Editor",
    "Markdown Editor",
    "Signature",
    "Geolocation",
    "Duration",
]);

interface ModalFieldBinding {
    col: TableColumn;
    colIndex: number;
    control: any;
    inputEl: HTMLElement | null;
    wrapper: HTMLElement;
    labelEl?: HTMLElement | null;
    editable: boolean;
    mandatory: boolean;
    readValue: () => any;
    writeValue: (val: any) => void;
}

interface ActiveRowModal {
    close: (immediate?: boolean) => void;
}

let currentModal: ActiveRowModal | null = null;

function t(msg: string, args?: any[]): string {
    return typeof __ === "function" ? __(msg, args) : msg;
}

function getFrappeIcon(name: string, fallback: string): string {
    if (typeof frappe !== "undefined" && frappe.utils?.icon) {
        try {
            return frappe.utils.icon(name, "sm");
        } catch {
            return fallback;
        }
    }
    return fallback;
}

function getEditableRowCount(store: TableStore): number {
    const totalRow = store.lastRow && containsTotal(store.lastRow) ? store.lastRow : null;
    return totalRow ? Math.max(0, store.originalData.length - 1) : store.originalData.length;
}

function moveRowToPosition(
    store: TableStore,
    bus: EventBus,
    fromIndex: number,
    toIndex: number
): number {
    const maxCount = getEditableRowCount(store);
    if (maxCount <= 1 || fromIndex < 0 || fromIndex >= maxCount) return fromIndex;

    const clampedTarget = Math.max(0, Math.min(maxCount - 1, toIndex));
    if (clampedTarget === fromIndex) return fromIndex;

    const [moved] = store.originalData.splice(fromIndex, 1);
    store.originalData.splice(clampedTarget, 0, moved);

    const hasTotalRow = Boolean(store.lastRow && containsTotal(store.lastRow));
    if (!hasTotalRow) {
        store.lastRow = store.originalData[store.originalData.length - 1];
    }

    if (store.auto_sync_frm && store.frm && store.fieldname) {
        const frmList = store.frm.doc?.[store.fieldname];
        if (Array.isArray(frmList)) {
            const dataRows = hasTotalRow
                ? store.originalData.slice(0, store.originalData.length - 1)
                : store.originalData;
            frmList.length = 0;
            dataRows.forEach((r, idx) => {
                if (r && typeof r === "object") {
                    r.idx = idx + 1;
                    frmList.push(r);
                }
            });
        }
        store.frm.dirty?.();
    }

    store._originalOrder = store.originalData.slice();
    store._originalIndexMap = new Map();
    store._originalOrder.forEach((r, i) => store._originalIndexMap.set(r, i));

    renderBody(store, bus);
    bus.emit(EVENTS.CONFIG_SAVE);
    return clampedTarget;
}

/**
 * Opens a Frappe-core-style row editor modal (`Editing Row #N`) for the given row index,
 * supporting live sync with MyChildTable cells, computed/fetched fields, row actions,
 * and Ctrl+Up / Ctrl+Down / ESC keyboard shortcuts.
 */
export function openRowEditModal(
    store: TableStore,
    bus: EventBus,
    initialRowIndex: number
): void {
    const maxCount = getEditableRowCount(store);
    if (initialRowIndex < 0 || initialRowIndex >= maxCount) return;

    if (store._activeEdit) {
        commitCellEdit(store, bus);
    }

    if (currentModal) {
        currentModal.close(true);
        currentModal = null;
    }

    let currentRowIndex = initialRowIndex;
    let isClosed = false;
    let isSyncing = false;
    let bindings: ModalFieldBinding[] = [];

    const backdrop = document.createElement("div");
    backdrop.className = "my-child-table-row-modal-backdrop";

    const modal = document.createElement("div");
    modal.className = "my-child-table-row-modal form-in-grid";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");

    modal.innerHTML = `
        <div class="grid-form-heading">
            <div class="toolbar grid-header-toolbar">
                <span class="panel-title">
                    ${t("Editing Row")} #<span class="grid-form-row-index"></span>
                </span>
                <span class="row-actions">
                    <button type="button" class="btn btn-danger btn-sm grid-delete-row" title="${t("Delete")}">
                        ${getFrappeIcon("delete", '<i class="fa fa-trash"></i>')}
                    </button>
                    <button type="button" class="btn btn-secondary btn-sm grid-insert-row-below">
                        ${t("Insert Below")}
                    </button>
                    <button type="button" class="btn btn-secondary btn-sm grid-insert-row">
                        ${t("Insert Above")}
                    </button>
                    <button type="button" class="btn btn-secondary btn-sm grid-duplicate-row">
                        ${getFrappeIcon("duplicate", '<i class="fa fa-copy"></i>')}
                        <span>${t("Duplicate")}</span>
                    </button>
                    <button type="button" class="btn btn-secondary btn-sm grid-move-row">
                        ${t("Move")}
                    </button>
                    <button type="button" class="btn btn-secondary btn-sm grid-collapse-row" title="${t("Close")}">
                        ${getFrappeIcon("down", '<i class="fa fa-chevron-down"></i>')}
                    </button>
                </span>
            </div>
        </div>
        <div class="grid-form-body">
            <div class="form-area scrollable"></div>
            <div class="grid-footer-toolbar flex justify-between">
                <div class="grid-shortcuts">
                    <span>${getFrappeIcon("keyboard", '<i class="fa fa-keyboard-o"></i>')}</span>
                    <span class="text-medium">${t("Shortcuts")}:</span>
                    <kbd>${t("Ctrl + Up")}</kbd> · <kbd>${t("Ctrl + Down")}</kbd> · <kbd>${t("ESC")}</kbd>
                </div>
                <span class="row-actions">
                    <button type="button" class="btn btn-secondary btn-sm grid-append-row">
                        ${t("Insert Below")}
                    </button>
                </span>
            </div>
        </div>
    `;

    backdrop.appendChild(modal);
    document.body.appendChild(backdrop);

    const rowIndexSpan = modal.querySelector(".grid-form-row-index") as HTMLElement;
    const formArea = modal.querySelector(".form-area") as HTMLElement;
    const deleteBtn = modal.querySelector(".grid-delete-row") as HTMLButtonElement;
    const insertAboveBtn = modal.querySelector(".grid-insert-row") as HTMLButtonElement;
    const insertBelowBtn = modal.querySelector(".grid-insert-row-below") as HTMLButtonElement;
    const duplicateBtn = modal.querySelector(".grid-duplicate-row") as HTMLButtonElement;
    const moveBtn = modal.querySelector(".grid-move-row") as HTMLButtonElement;
    const collapseBtn = modal.querySelector(".grid-collapse-row") as HTMLButtonElement;
    const footerInsertBelowBtn = modal.querySelector(".grid-append-row") as HTMLButtonElement;

    const cleanupBindingControl = (b: ModalFieldBinding) => {
        if (b.control?.datepicker?.destroy) {
            try {
                b.control.datepicker.destroy();
            } catch {
                // ignore datepicker cleanup error
            }
        }
        if (b.control?.$wrapper?.popover) {
            try {
                b.control.$wrapper.popover("hide");
                b.control.$wrapper.popover("dispose");
            } catch {
                // ignore popover cleanup error
            }
        }
    };

    const cleanupFieldControls = () => {
        for (const b of bindings) {
            cleanupBindingControl(b);
        }
        if (typeof (window as any).$ === "function") {
            (window as any).$("body").off("click.color-popover click.icon-popover click.phone-popover");
            (window as any).$(window).off("hashchange.color-popover hashchange.icon-popover hashchange.phone-popover");
        }
        bindings = [];
        formArea.innerHTML = "";
    };

    const applyModalMandatoryState = (b: ModalFieldBinding, mandatory: boolean, value: any) => {
        b.mandatory = mandatory;
        if (b.control?.df) {
            b.control.df.reqd = mandatory ? 1 : 0;
            if (typeof b.control.set_mandatory === "function") {
                b.control.set_mandatory(value);
            }
            b.control.$wrapper?.find?.(".control-label")?.toggleClass("reqd", mandatory);
        } else if (b.labelEl) {
            b.labelEl.classList.toggle("reqd", mandatory);
        }
    };

    const syncControlsFromRow = (skipFieldname?: string) => {
        const row = store.originalData[currentRowIndex];
        if (!row) return;
        const activeEl = document.activeElement;
        isSyncing = true;
        try {
            for (let i = 0; i < bindings.length; i++) {
                const b = bindings[i];
                if (skipFieldname && b.col.fieldname === skipFieldname) continue;

                const nextEditable = store.isCellEditable(row, b.col, currentRowIndex);
                const nextMandatory = isColumnMandatoryForRow(b.col, row, store.frm);

                if (nextEditable !== b.editable) {
                    cleanupBindingControl(b);
                    b.wrapper.innerHTML = "";
                    bindings[i] = createFieldBindingForColumn(row, b.col, b.colIndex, b.wrapper);
                    continue;
                }

                if (nextMandatory !== b.mandatory) {
                    applyModalMandatoryState(b, nextMandatory, row[b.col.fieldname]);
                }

                if (activeEl && b.wrapper.contains(activeEl) && nextEditable) {
                    continue;
                }
                b.writeValue(row[b.col.fieldname]);
            }
        } finally {
            isSyncing = false;
        }
    };

    const commitFieldBinding = (binding: ModalFieldBinding, rawOverride?: any) => {
        if (isClosed || isSyncing) return;
        const row = store.originalData[currentRowIndex];
        if (!row) return;
        if (!store.isCellEditable(row, binding.col, currentRowIndex)) return;

        const nextVal = rawOverride !== undefined ? rawOverride : binding.readValue();
        const prevVal = row[binding.col.fieldname];
        const unchanged =
            nextVal === prevVal ||
            ((nextVal === "" || nextVal == null) && (prevVal === "" || prevVal == null));
        if (unchanged) return;

        let deferredAsyncValidation = false;
        const applied = applyCommittedCellValue(
            store,
            bus,
            currentRowIndex,
            binding.colIndex,
            nextVal,
            {
                onAsyncLinkValidation: () => {
                    deferredAsyncValidation = true;
                },
                onLinkValidated: (_valid, resolvedValue) => {
                    if (isClosed || store.originalData[currentRowIndex] !== row) return;
                    isSyncing = true;
                    try {
                        binding.writeValue(resolvedValue ?? row[binding.col.fieldname]);
                    } finally {
                        isSyncing = false;
                    }
                    syncControlsFromRow(binding.col.fieldname);
                },
            }
        );
        if (!applied) {
            isSyncing = true;
            try {
                binding.writeValue(row[binding.col.fieldname]);
            } finally {
                isSyncing = false;
            }
            return;
        }

        if (!deferredAsyncValidation) {
            syncControlsFromRow(binding.col.fieldname);
            if (store.auto_sync_frm && row.doctype && row.name) {
                window.setTimeout(() => {
                    if (!isClosed) syncControlsFromRow();
                }, 150);
            }
        }
    };

    const flushPendingBindings = () => {
        const activeEl = document.activeElement;
        for (const b of bindings) {
            if (
                DEBOUNCED_MODAL_FIELDTYPES.has(b.col.fieldtype || "") ||
                (activeEl && b.wrapper.contains(activeEl))
            ) {
                commitFieldBinding(b);
            }
        }
    };

    const createFrappeFieldBinding = (
        row: Record<string, any>,
        col: TableColumn,
        colIndex: number,
        fieldContainer: HTMLElement
    ): ModalFieldBinding => {
        const ft = col.fieldtype || "Data";
        const editable = store.isCellEditable(row, col, currentRowIndex);
        const mandatory = isColumnMandatoryForRow(col, row, store.frm);
        const placeholder = getColumnPlaceholder(col);

        let selectOptions: any = col.options;
        if (ft === "Select") {
            const opts = parseSelectOptions(col.options);
            const hasEmpty = opts.some((o) => o.value === "");
            const optStrings = opts.map((o) => o.value);
            if (!hasEmpty) optStrings.unshift("");
            selectOptions = optStrings.join("\n");
        }

        const liveAllowOnSubmit = isChecked(
            getLiveGridFieldMeta(store.frm, store.fieldname, col.fieldname)?.allow_on_submit
        );
        const df: Record<string, any> = {
            fieldname: col.fieldname,
            label: col.label || col.fieldname,
            fieldtype: ft,
            options: selectOptions,
            read_only: editable ? 0 : 1,
            reqd: mandatory ? 1 : 0,
            allow_on_submit: isChecked(col.allow_on_submit) || liveAllowOnSubmit ? 1 : 0,
            permlevel: Number(col.permlevel) || 0,
            precision: col.precision,
            parent: store.child_doctype || row?.doctype || undefined,
            placeholder: placeholder || undefined,
        };

        const resolvedQuery = resolveColumnGetQuery(store, col);
        if (resolvedQuery !== undefined && resolvedQuery !== null) {
            df.get_query = resolvedQuery;
        }
        if (ft === "Dynamic Link" && col.options) {
            df.get_options = () => row[col.options];
        }

        let binding!: ModalFieldBinding;
        df.onchange = () => {
            if (binding) commitFieldBinding(binding);
        };

        const control = frappe.ui.form.make_control({
            df,
            parent: fieldContainer,
            render_input: true,
            doc: row,
            frm: ft === "Table" || ft === "Table MultiSelect" ? undefined : store.frm || undefined,
        });

        if (control) {
            if (!control.doctype && (row?.doctype || store.child_doctype)) {
                control.doctype = row?.doctype || store.child_doctype;
            }
            if (!control.docname && row?.name) {
                control.docname = row.name;
            }
            const isLinkControl = ft === "Link" || ft === "Dynamic Link";
            control.validate_and_set_in_model = (val: any) => {
                if (isLinkControl) {
                    control.value = val;
                    if (binding) commitFieldBinding(binding, val);
                    return Promise.resolve(val);
                }
                const validated = typeof control.validate === "function" ? control.validate(val) : val;
                control.value = validated;
                if (binding) commitFieldBinding(binding);
                return Promise.resolve(validated);
            };
            control.parse_validate_and_set_in_model = (val: any) => {
                const parsed = typeof control.parse === "function" ? control.parse(val) : val;
                return control.validate_and_set_in_model(parsed);
            };
            if (resolvedQuery !== undefined && resolvedQuery !== null && !control.get_query) {
                control.get_query = resolvedQuery;
            }
        }

        const inputEl = (control?.input ||
            control?.$input?.get(0) ||
            control?.quill?.root ||
            fieldContainer.querySelector(".ql-editor, input, select, textarea")) as HTMLElement | null;

        if (inputEl && inputEl.tagName !== "BUTTON" && "placeholder" in inputEl && placeholder && !(inputEl as HTMLInputElement).placeholder) {
            (inputEl as HTMLInputElement).placeholder = placeholder;
        }

        if (editable && ft === "Geolocation" && control?.disp_area) {
            control.disp_area.style.display = "block";
            control.set_disp_area?.(row[col.fieldname] ?? "");
            if (!control.map && typeof control.make_map === "function") {
                try {
                    control.make_map(row[col.fieldname] ?? "");
                } catch {
                    // ignore if Leaflet isn't loaded
                }
            }
        }

        const writeValue = (val: any) => {
            const safeVal = val == null ? (ft === "Check" ? 0 : "") : val;
            if (control) {
                control.value = safeVal;
            }
            if (ft === "Signature" && typeof control?.load_pad === "function") {
                control.load_pad();
            } else if (typeof control?.set_input === "function") {
                control.set_input(safeVal);
            } else if (inputEl && inputEl.tagName !== "BUTTON" && "value" in inputEl) {
                (inputEl as HTMLInputElement).value = String(safeVal);
            }
            if (!editable && control?.$wrapper) {
                const disp = control.$wrapper.find(".control-value");
                if (disp.length) {
                    if (ft === "Check") {
                        disp.text(isChecked(val) ? "1" : "0");
                    } else if (val == null || val === "") {
                        disp.html(
                            placeholder
                                ? `<span class="text-muted" style="font-style: italic;">${placeholder}</span>`
                                : ""
                        );
                    } else {
                        const formatted =
                            typeof frappe?.format === "function"
                                ? frappe.format(val, df, undefined, row)
                                : String(val);
                        disp.html(formatted);
                    }
                }
            }
        };

        const readValue = () => readFrappeControlValue(control, inputEl, ft);

        binding = {
            col,
            colIndex,
            control,
            inputEl,
            wrapper: fieldContainer,
            editable,
            mandatory,
            readValue,
            writeValue,
        };

        isSyncing = true;
        try {
            writeValue(row[col.fieldname]);
        } finally {
            isSyncing = false;
        }

        if (inputEl && (ft === "Link" || ft === "Dynamic Link")) {
            inputEl.addEventListener("awesomplete-selectcomplete", () => {
                window.setTimeout(() => commitFieldBinding(binding), 0);
            });
        }
        if (inputEl && ft === "Select") {
            inputEl.addEventListener("change", () => commitFieldBinding(binding));
        }

        return binding;
    };

    const createNativeFieldBinding = (
        row: Record<string, any>,
        col: TableColumn,
        colIndex: number,
        fieldContainer: HTMLElement
    ): ModalFieldBinding => {
        const ft = col.fieldtype || "Data";
        const editable = store.isCellEditable(row, col, currentRowIndex);
        const mandatory = isColumnMandatoryForRow(col, row, store.frm);
        const placeholder = getColumnPlaceholder(col);

        const group = document.createElement("div");
        group.className = "form-group";

        const labelEl = document.createElement("label");
        labelEl.className = mandatory ? "control-label reqd" : "control-label";
        labelEl.textContent = col.label || col.fieldname;
        group.appendChild(labelEl);

        let controlEl: HTMLElement;
        if (ft === "Select") {
            const sel = document.createElement("select");
            sel.className = "form-control input-sm";
            const opts = parseSelectOptions(col.options);
            if (!opts.some((o) => o.value === "")) {
                const blank = document.createElement("option");
                blank.value = "";
                blank.textContent = "";
                sel.appendChild(blank);
            }
            for (const o of opts) {
                const op = document.createElement("option");
                op.value = o.value;
                op.textContent = o.label;
                sel.appendChild(op);
            }
            sel.disabled = !editable;
            controlEl = sel;
        } else if (WIDE_MODAL_FIELDTYPES.has(ft)) {
            const ta = document.createElement("textarea");
            ta.className = "form-control input-sm";
            ta.rows = 3;
            ta.readOnly = !editable;
            if (placeholder) ta.placeholder = placeholder;
            controlEl = ta;
        } else if (ft === "Check") {
            const cb = document.createElement("input");
            cb.type = "checkbox";
            cb.disabled = !editable;
            controlEl = cb;
        } else {
            const inp = document.createElement("input");
            inp.type = "text";
            inp.className = "form-control input-sm";
            inp.readOnly = !editable;
            if (placeholder) inp.placeholder = placeholder;
            controlEl = inp;
        }

        group.appendChild(controlEl);
        fieldContainer.appendChild(group);

        const readValue = () => {
            if (ft === "Check") return (controlEl as HTMLInputElement).checked ? 1 : 0;
            return (controlEl as HTMLInputElement).value;
        };
        const writeValue = (val: any) => {
            if (ft === "Check") {
                (controlEl as HTMLInputElement).checked = isChecked(val);
            } else {
                (controlEl as HTMLInputElement).value = val == null ? "" : String(val);
            }
        };

        const binding: ModalFieldBinding = {
            col,
            colIndex,
            control: null,
            inputEl: controlEl,
            wrapper: fieldContainer,
            labelEl,
            editable,
            mandatory,
            readValue,
            writeValue,
        };

        writeValue(row[col.fieldname]);
        controlEl.addEventListener("change", () => commitFieldBinding(binding));

        return binding;
    };

    const createFieldBindingForColumn = (
        row: Record<string, any>,
        col: TableColumn,
        colIndex: number,
        colWrapper: HTMLElement
    ): ModalFieldBinding => {
        const useFrappeControl =
            typeof frappe !== "undefined" && typeof frappe?.ui?.form?.make_control === "function";
        if (useFrappeControl) {
            try {
                return createFrappeFieldBinding(row, col, colIndex, colWrapper);
            } catch (err) {
                console.warn("[MyChildTable] Row modal control fallback for", col.fieldname, err);
                colWrapper.innerHTML = "";
                return createNativeFieldBinding(row, col, colIndex, colWrapper);
            }
        }
        return createNativeFieldBinding(row, col, colIndex, colWrapper);
    };

    const renderModalRow = (focusFirst: boolean = true) => {
        const count = getEditableRowCount(store);
        if (count === 0) {
            closeModal();
            return;
        }
        currentRowIndex = Math.max(0, Math.min(count - 1, currentRowIndex));
        const row = store.originalData[currentRowIndex];
        if (!row) {
            closeModal();
            return;
        }

        rowIndexSpan.textContent = String(currentRowIndex + 1);

        const canAdd = Boolean(store.allow_add_row);
        const canDelete = Boolean(store.allow_delete_row);
        deleteBtn.style.display = canDelete ? "" : "none";
        insertAboveBtn.style.display = canAdd ? "" : "none";
        insertBelowBtn.style.display = canAdd ? "" : "none";
        duplicateBtn.style.display = canAdd ? "" : "none";
        footerInsertBelowBtn.style.display = canAdd ? "" : "none";
        moveBtn.style.display = store.editable && count > 1 ? "" : "none";

        store._selection = {
            anchorRow: currentRowIndex,
            anchorCol: 0,
            focusRow: currentRowIndex,
            focusCol: Math.max(0, store.columns.length - 1),
        };
        bus.emit(EVENTS.SELECTION_CHANGE);

        cleanupFieldControls();

        const gridRow = document.createElement("div");
        gridRow.className = "row my-child-table-row-modal-fields";
        formArea.appendChild(gridRow);

        for (let colIndex = 0; colIndex < store.columns.length; colIndex++) {
            const col = store.columns[colIndex];
            if (!col || col.hidden) continue;
            if (col.fieldname === "sequence_number" || col.fieldname === "__row_select") continue;

            const isWide = WIDE_MODAL_FIELDTYPES.has(col.fieldtype || "");
            const colWrapper = document.createElement("div");
            colWrapper.className = isWide
                ? "col-sm-12 my-child-table-row-modal-field"
                : "col-sm-6 my-child-table-row-modal-field";
            gridRow.appendChild(colWrapper);

            bindings.push(createFieldBindingForColumn(row, col, colIndex, colWrapper));
        }

        if (focusFirst) {
            window.setTimeout(() => {
                if (isClosed) return;
                const firstEditable = bindings.find(
                    (b) =>
                        store.isCellEditable(row, b.col, currentRowIndex) &&
                        !["Date", "Datetime", "Time", "Text Editor"].includes(b.col.fieldtype || "")
                );
                firstEditable?.inputEl?.focus();
            }, 40);
        }
    };

    const unsubCellValueChange = bus.on(EVENTS.CELL_VALUE_CHANGE, (ctx: any) => {
        if (isClosed || isSyncing) return;
        if (ctx?.row === store.originalData[currentRowIndex]) {
            syncControlsFromRow();
        }
    });

    let closeTimeout: any = null;
    const closeModal = (immediate = false) => {
        if (isClosed) return;
        flushPendingBindings();
        isClosed = true;
        unsubCellValueChange();
        document.removeEventListener("keydown", onKeyDown, true);
        cleanupFieldControls();
        clearTimeout(closeTimeout);

        if (immediate) {
            backdrop.remove();
        } else {
            backdrop.classList.remove("is-visible");
            backdrop.classList.add("is-closing");
            closeTimeout = setTimeout(() => {
                backdrop.remove();
            }, 260);
        }

        if (currentModal?.close === closeModal) {
            currentModal = null;
        }
        store.table?.focus({ preventScroll: true });
    };

    const onKeyDown = (e: KeyboardEvent) => {
        if (isClosed) return;
        const target = e.target as HTMLElement | null;
        if (target?.closest?.(".modal")) return;

        if (e.key === "Escape") {
            const openAwesomplete = modal.querySelector('.awesomplete > [role="listbox"]:not([hidden])');
            const openQuillOverlay = modal.querySelector(
                ".ql-picker.ql-expanded, .ql-tooltip:not(.ql-hidden)"
            );
            if (openAwesomplete || openQuillOverlay) return;
            e.preventDefault();
            e.stopPropagation();
            closeModal();
            return;
        }

        if ((e.ctrlKey || e.metaKey) && e.key === "ArrowUp") {
            e.preventDefault();
            e.stopPropagation();
            if (currentRowIndex > 0) {
                flushPendingBindings();
                currentRowIndex -= 1;
                renderModalRow(false);
            }
            return;
        }

        if ((e.ctrlKey || e.metaKey) && e.key === "ArrowDown") {
            e.preventDefault();
            e.stopPropagation();
            const count = getEditableRowCount(store);
            if (currentRowIndex < count - 1) {
                flushPendingBindings();
                currentRowIndex += 1;
                renderModalRow(false);
            }
        }
    };

    deleteBtn.addEventListener("click", () => {
        deleteRows(store, bus, [currentRowIndex]);
        const remaining = getEditableRowCount(store);
        if (remaining <= 0) {
            closeModal();
            return;
        }
        currentRowIndex = Math.min(currentRowIndex, remaining - 1);
        renderModalRow(false);
    });

    insertAboveBtn.addEventListener("click", () => {
        flushPendingBindings();
        addRow(store, bus, {}, currentRowIndex, false);
        renderModalRow(true);
    });

    const handleInsertBelow = () => {
        flushPendingBindings();
        const insertAt = currentRowIndex + 1;
        addRow(store, bus, {}, insertAt, false);
        currentRowIndex = insertAt;
        renderModalRow(true);
    };
    insertBelowBtn.addEventListener("click", handleInsertBelow);
    footerInsertBelowBtn.addEventListener("click", handleInsertBelow);

    duplicateBtn.addEventListener("click", () => {
        flushPendingBindings();
        const duplicated = duplicateRow(store, bus, currentRowIndex);
        if (duplicated) {
            const newIdx = store.originalData.indexOf(duplicated);
            if (newIdx >= 0) currentRowIndex = newIdx;
            renderModalRow(false);
        }
    });

    moveBtn.addEventListener("click", () => {
        const total = getEditableRowCount(store);
        if (total <= 1) return;
        flushPendingBindings();

        const applyMove = (targetRowNum: number) => {
            if (!Number.isFinite(targetRowNum)) return;
            const targetIdx = Math.max(0, Math.min(total - 1, Math.floor(targetRowNum) - 1));
            currentRowIndex = moveRowToPosition(store, bus, currentRowIndex, targetIdx);
            renderModalRow(false);
        };

        if (typeof frappe !== "undefined" && typeof frappe.prompt === "function") {
            frappe.prompt(
                [
                    {
                        fieldname: "row_number",
                        label: t("Row Number"),
                        fieldtype: "Int",
                        reqd: 1,
                        default: currentRowIndex + 1,
                        description: `${t("Enter a row number between 1 and")} ${total}`,
                    },
                ],
                (values: any) => applyMove(Number(values?.row_number)),
                t("Move Row"),
                t("Move")
            );
        } else {
            const raw = window.prompt(`${t("Row Number")} (1 - ${total})`, String(currentRowIndex + 1));
            if (raw != null) applyMove(Number(raw));
        }
    });

    collapseBtn.addEventListener("click", () => closeModal());
    backdrop.addEventListener("mousedown", (e) => {
        if (e.target === backdrop) {
            closeModal();
        }
    });
    document.addEventListener("keydown", onKeyDown, true);

    currentModal = { close: closeModal };
    renderModalRow(true);

    // Force synchronous layout reflow so initial hidden state is committed to DOM
    void backdrop.offsetHeight;
    requestAnimationFrame(() => {
        backdrop.classList.add("is-visible");
    });
}
