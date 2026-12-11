import type { CanvasChildTable, CanvasChildTableColumn } from "./index";
import { parseSelectOptions, isChecked } from "../my_child_table/utils/format";
import { readFrappeControlValue } from "../my_child_table/renderers/editor";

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
    col: CanvasChildTableColumn;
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
    return typeof (window as any).__ === "function" ? (window as any).__(msg, args) : msg;
}

function getFrappeIcon(name: string, fallback: string): string {
    if (typeof (window as any).frappe !== "undefined" && (window as any).frappe.utils?.icon) {
        try {
            return (window as any).frappe.utils.icon(name, "sm");
        } catch {
            return fallback;
        }
    }
    return fallback;
}

export function openRowEditModal(
    table: CanvasChildTable,
    initialRowIndex: number
): void {
    const totalRows = table.filteredData.length;
    if (initialRowIndex < 0 || initialRowIndex >= totalRows) return;

    if (table.isEditing) {
        table.commitEdit();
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
            } catch {}
        }
        if (b.control?.$wrapper?.popover) {
            try {
                b.control.$wrapper.popover("hide");
                b.control.$wrapper.popover("dispose");
            } catch {}
        }
        try {
            b.control?.destroy?.();
        } catch {}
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

    const syncControlsFromRow = (skipFieldname?: string) => {
        const row = table.filteredData[currentRowIndex];
        if (!row) return;
        const activeEl = document.activeElement;
        isSyncing = true;
        try {
            for (let i = 0; i < bindings.length; i++) {
                const b = bindings[i];
                if (skipFieldname && b.col.fieldname === skipFieldname) continue;
                if (activeEl && b.wrapper.contains(activeEl) && b.editable) {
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
        const row = table.filteredData[currentRowIndex];
        if (!row) return;
        const isEditable = typeof (table as any).isCellEditable === "function"
            ? (table as any).isCellEditable(currentRowIndex, binding.col)
            : !binding.col.read_only;
        if (!isEditable) return;

        let nextVal = rawOverride !== undefined ? rawOverride : binding.readValue();
        if (typeof nextVal === "string") {
            nextVal = nextVal.trim();
        }
        if (binding.col.fieldtype === "Check") {
            nextVal = isChecked(nextVal) ? 1 : 0;
        } else if (binding.col.fieldtype === "Float" || binding.col.fieldtype === "Currency") {
            const fltFn = (window as any).flt;
            nextVal = typeof fltFn === "function" ? fltFn(nextVal, binding.col.precision) : (parseFloat(String(nextVal)) || 0);
        } else if (binding.col.fieldtype === "Int") {
            const cintFn = (window as any).cint;
            nextVal = typeof cintFn === "function" ? cintFn(nextVal) : (parseInt(String(nextVal), 10) || 0);
        }

        const prevVal = row[binding.col.fieldname];
        const unchanged =
            nextVal === prevVal ||
            ((nextVal === "" || nextVal == null) && (prevVal === "" || prevVal == null));
        if (unchanged) return;

        row[binding.col.fieldname] = nextVal;
        if (row.doctype && row.name && (window as any).locals?.[row.doctype]?.[row.name]) {
            (window as any).locals[row.doctype][row.name][binding.col.fieldname] = nextVal;
        }
        if (table.frm && typeof table.frm.dirty === "function") table.frm.dirty();

        table.onRowChange(row, currentRowIndex, binding.col.fieldname);
        table.applyFetchFromForRow(row, binding.col, nextVal, currentRowIndex);
        table.updateStats();
        table.requestRender();

        window.setTimeout(() => {
            if (!isClosed) syncControlsFromRow(binding.col.fieldname);
        }, 80);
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
        col: CanvasChildTableColumn,
        colIndex: number,
        fieldContainer: HTMLElement
    ): ModalFieldBinding => {
        const ft = col.fieldtype || "Data";
        const editable = typeof table.isCellEditable === "function"
            ? table.isCellEditable(currentRowIndex, col)
            : !col.read_only;
        const mandatory = Boolean(col.reqd);
        const placeholder = col.placeholder || col.label || col.fieldname;

        let selectOptions: any = col.options;
        if (ft === "Select") {
            const opts = parseSelectOptions(col.options);
            const hasEmpty = opts.some((o) => o.value === "");
            const optStrings = opts.map((o) => o.value);
            if (!hasEmpty) optStrings.unshift("");
            selectOptions = optStrings.join("\n");
        }

        const df: Record<string, any> = {
            fieldname: col.fieldname,
            label: col.label || col.fieldname,
            fieldtype: ft,
            options: selectOptions,
            read_only: editable ? 0 : 1,
            reqd: mandatory ? 1 : 0,
            precision: col.precision,
            parent: table.child_doctype || row?.doctype || undefined,
            placeholder: placeholder || undefined,
        };

        if (col.get_query) {
            df.get_query = col.get_query;
        }
        if (ft === "Dynamic Link" && col.options) {
            df.get_options = () => row[col.options];
        }

        let binding!: ModalFieldBinding;
        df.onchange = () => {
            if (binding) commitFieldBinding(binding);
        };

        const frappe = (window as any).frappe;
        const control = frappe.ui.form.make_control({
            df,
            parent: fieldContainer,
            render_input: true,
            doc: row,
            frm: ft === "Table" || ft === "Table MultiSelect" ? undefined : table.frm || undefined,
        });

        if (control) {
            if (!control.doctype && (row?.doctype || table.child_doctype)) {
                control.doctype = row?.doctype || table.child_doctype;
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
        }

        const inputEl = (control?.input ||
            control?.$input?.get(0) ||
            control?.quill?.root ||
            fieldContainer.querySelector(".ql-editor, input, select, textarea")) as HTMLElement | null;

        if (inputEl && inputEl.tagName !== "BUTTON" && "placeholder" in inputEl && placeholder && !(inputEl as HTMLInputElement).placeholder) {
            (inputEl as HTMLInputElement).placeholder = placeholder;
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
        col: CanvasChildTableColumn,
        colIndex: number,
        fieldContainer: HTMLElement
    ): ModalFieldBinding => {
        const ft = col.fieldtype || "Data";
        const editable = typeof table.isCellEditable === "function"
            ? table.isCellEditable(currentRowIndex, col)
            : !col.read_only;
        const mandatory = Boolean(col.reqd);
        const placeholder = col.placeholder || col.label || col.fieldname;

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
        col: CanvasChildTableColumn,
        colIndex: number,
        colWrapper: HTMLElement
    ): ModalFieldBinding => {
        const useFrappeControl =
            typeof (window as any).frappe !== "undefined" && typeof (window as any).frappe?.ui?.form?.make_control === "function";
        if (useFrappeControl) {
            try {
                return createFrappeFieldBinding(row, col, colIndex, colWrapper);
            } catch (err) {
                console.warn("[CanvasChildTable] Row modal control fallback for", col.fieldname, err);
                colWrapper.innerHTML = "";
                return createNativeFieldBinding(row, col, colIndex, colWrapper);
            }
        }
        return createNativeFieldBinding(row, col, colIndex, colWrapper);
    };

    const renderModalRow = (focusFirst: boolean = true) => {
        const count = table.filteredData.length;
        if (count === 0) {
            closeModal();
            return;
        }
        currentRowIndex = Math.max(0, Math.min(count - 1, currentRowIndex));
        const row = table.filteredData[currentRowIndex];
        if (!row) {
            closeModal();
            return;
        }

        rowIndexSpan.textContent = String(currentRowIndex + 1);

        const canMutateRows = typeof (table as any).isTableEditable === "function"
            ? (table as any).isTableEditable()
            : Boolean(table.options.editable);
        deleteBtn.style.display = canMutateRows ? "" : "none";
        insertAboveBtn.style.display = canMutateRows ? "" : "none";
        insertBelowBtn.style.display = canMutateRows ? "" : "none";
        duplicateBtn.style.display = canMutateRows ? "" : "none";
        footerInsertBelowBtn.style.display = canMutateRows ? "" : "none";
        moveBtn.style.display = canMutateRows && count > 1 ? "" : "none";

        table.activeRow = currentRowIndex;
        table.activeCol = 0;
        table.selection = {
            r1: currentRowIndex,
            c1: 0,
            r2: currentRowIndex,
            c2: Math.max(0, table.columns.length - 1),
        };
        table.ensureVisible(currentRowIndex, 0);
        table.updateStats();
        table.requestRender();

        cleanupFieldControls();

        const gridRow = document.createElement("div");
        gridRow.className = "row my-child-table-row-modal-fields";
        formArea.appendChild(gridRow);

        for (let colIndex = 0; colIndex < table.columns.length; colIndex++) {
            const col = table.columns[colIndex];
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
                        (typeof table.isCellEditable === "function" ? table.isCellEditable(currentRowIndex, b.col) : !b.col.read_only) &&
                        !["Date", "Datetime", "Time", "Text Editor"].includes(b.col.fieldtype || "")
                );
                firstEditable?.inputEl?.focus();
            }, 40);
        }
    };

    let closeTimeout: any = null;
    const closeModal = (immediate = false) => {
        if (isClosed) return;
        flushPendingBindings();
        isClosed = true;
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
        table.viewportEl?.focus();
    };

    const onKeyDown = (e: KeyboardEvent) => {
        if (isClosed) return;
        const target = e.target as HTMLElement | null;
        if (target?.closest?.(".modal") && !modal.contains(target)) return;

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
            const count = table.filteredData.length;
            if (currentRowIndex < count - 1) {
                flushPendingBindings();
                currentRowIndex += 1;
                renderModalRow(false);
            }
        }
    };

    deleteBtn.addEventListener("click", () => {
        table.deleteActiveRow(currentRowIndex);
        const remaining = table.filteredData.length;
        if (remaining <= 0) {
            closeModal();
            return;
        }
        currentRowIndex = Math.min(currentRowIndex, remaining - 1);
        renderModalRow(false);
    });

    insertAboveBtn.addEventListener("click", () => {
        flushPendingBindings();
        table.insertRowAbove(currentRowIndex);
        renderModalRow(true);
    });

    const handleInsertBelow = () => {
        flushPendingBindings();
        table.insertRowBelow(currentRowIndex);
        currentRowIndex = Math.min(currentRowIndex + 1, table.filteredData.length - 1);
        renderModalRow(true);
    };
    insertBelowBtn.addEventListener("click", handleInsertBelow);
    footerInsertBelowBtn.addEventListener("click", handleInsertBelow);

    duplicateBtn.addEventListener("click", () => {
        flushPendingBindings();
        table.duplicateRow(currentRowIndex);
        currentRowIndex = Math.min(currentRowIndex + 1, table.filteredData.length - 1);
        renderModalRow(false);
    });

    moveBtn.addEventListener("click", () => {
        const total = table.filteredData.length;
        if (total <= 1) return;
        flushPendingBindings();

        const applyMove = (targetRowNum: number) => {
            if (!Number.isFinite(targetRowNum)) return;
            const targetIdx = Math.max(0, Math.min(total - 1, Math.floor(targetRowNum) - 1));
            currentRowIndex = table.moveRow(currentRowIndex, targetIdx);
            renderModalRow(false);
        };

        const frappe = (window as any).frappe;
        if (frappe && typeof frappe.prompt === "function") {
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

    void backdrop.offsetHeight;
    requestAnimationFrame(() => {
        backdrop.classList.add("is-visible");
    });
}
