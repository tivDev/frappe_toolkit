import { TableInteractionTable } from "./base/TableInteractionTable";
import { MyChildTableOptions } from "./types";
import {
    CALCULATION_FIELD_TYPES,
    NON_EDITABLE_FIELD_TYPES,
    TOTAL_FIELD_TYPES,
    ARROW_STEPS,
    EVENTS,
} from "./constants";
import { isChecked, normalizeCheck, applyDefaultsToRows, resolveFormTableEditState } from "./utils/format";
import { validateAdditionalHeaderRows } from "./renderers/header";
import { computeHierarchy } from "./utils/hierarchy";
import { refreshToolbarOptions } from "./utils/toolbar-options";
import { updateRowSelectionUI } from "./state/actions";

const hookedMandatoryDoctypes = new Set<string>();

function normalizeDocfieldLabel(rawLabel: any, fallback: string, doctype?: string): string {
    if (rawLabel == null || rawLabel === "") return fallback;
    let text = String(rawLabel);
    if (text.includes("<") && typeof document !== "undefined") {
        const div = document.createElement("div");
        div.innerHTML = text;
        text = (div.textContent || "").trim() || text;
    }
    const translator = typeof window !== "undefined" ? (window as any).__ : undefined;
    if (typeof translator === "function" && text) {
        return translator(text, null, doctype);
    }
    return text || fallback;
}

function getFormFieldGrid(table: MyChildTable): any {
    const store = table.store;
    if (!store.auto_sync_frm || !store.frm || !store.fieldname) return null;
    return (
        store.frm.fields_dict?.[store.fieldname]?.grid ||
        store.frm.get_field?.(store.fieldname)?.grid ||
        null
    );
}

function registerGridDocfieldSync(table: MyChildTable): void {
    const grid = getFormFieldGrid(table);
    if (!grid) return;

    if (!(grid.__myChildTables instanceof Set)) {
        grid.__myChildTables = new Set<MyChildTable>();
    }
    grid.__myChildTables.add(table);

    if (
        typeof grid.update_docfield_property === "function" &&
        !grid.__myChildTableUpdateWrapped
    ) {
        const originalUpdateDocfieldProperty = grid.update_docfield_property;
        grid.__myChildTableOriginalUpdateDocfieldProperty = originalUpdateDocfieldProperty;
        grid.__myChildTableUpdateWrapped = true;
        grid.update_docfield_property = function (
            fieldname: string,
            property: string,
            value: any,
            ...rest: any[]
        ) {
            const result = originalUpdateDocfieldProperty.call(this, fieldname, property, value, ...rest);
            const tables: Set<MyChildTable> | undefined = this.__myChildTables;
            if (tables && tables.size > 0) {
                for (const tbl of tables) {
                    tbl.handleGridDocfieldPropertyChange(fieldname, property, value);
                }
            }
            return result;
        };
    }
}

function unregisterGridDocfieldSync(table: MyChildTable): void {
    const store = table.store;
    if (store.frm?.__myChildTables instanceof Set) {
        store.frm.__myChildTables.delete(table);
    }
    const grid = getFormFieldGrid(table);
    if (grid?.__myChildTables instanceof Set) {
        grid.__myChildTables.delete(table);
    }
}

function registerFormMandatoryValidation(table: MyChildTable): void {
    const store = table.store;
    const frm = store.frm;
    const frappeObj = typeof window !== "undefined" ? (window as any).frappe : undefined;
    if (!store.auto_sync_frm || !frm || !frm.doctype || !frappeObj?.ui?.form?.on) return;

    if (!(frm.__myChildTables instanceof Set)) {
        frm.__myChildTables = new Set<MyChildTable>();
    }
    frm.__myChildTables.add(table);

    if (hookedMandatoryDoctypes.has(frm.doctype)) return;
    hookedMandatoryDoctypes.add(frm.doctype);

    frappeObj.ui.form.on(frm.doctype, "validate", (activeFrm: any) => {
        const tables: Set<MyChildTable> | undefined = activeFrm?.__myChildTables;
        if (!tables || tables.size === 0) return;

        const allLines: string[] = [];
        for (const tbl of tables) {
            const res = tbl.validateMandatory({ showAlert: false, conditionalOnly: true });
            if (!res.valid) {
                for (const err of res.errors) {
                    const safeLabel = frappeObj?.utils?.escape_html
                        ? frappeObj.utils.escape_html(err.label)
                        : err.label;
                    allLines.push(`Row #${err.rowIndex + 1}: <strong>${safeLabel}</strong>`);
                }
            }
        }

        if (allLines.length > 0) {
            frappeObj.validated = false;
            const title =
                typeof frappeObj.__ === "function" ? frappeObj.__("Missing Fields") : "Missing Fields";
            const header =
                typeof frappeObj.__ === "function"
                    ? frappeObj.__("Please fill the following mandatory fields before saving:")
                    : "Please fill the following mandatory fields before saving:";
            frappeObj.msgprint({
                title,
                message: `${header}<br><br><ul><li>${allLines.join("</li><li>")}</li></ul>`,
                indicator: "red",
            });
        }
    });
}

export class MyChildTable extends TableInteractionTable {
    static CALCULATION_FIELD_TYPES = CALCULATION_FIELD_TYPES;
    static TOTAL_FIELD_TYPES = TOTAL_FIELD_TYPES;
    static ARROW_STEPS = ARROW_STEPS;

    static isChecked(value: any): boolean {
        return isChecked(value);
    }

    static normalizeCheck(value: any): "1" | "0" {
        return normalizeCheck(value);
    }

    static validateAdditionalHeaderRows(storeOrColumns: any, rows: any): void {
        return validateAdditionalHeaderRows(storeOrColumns, rows);
    }

    static fromFormField(
        frm: any,
        fieldname: string,
        parent: HTMLElement | any | string,
        options: Partial<MyChildTableOptions> = {}
    ): MyChildTable {
        return new MyChildTable({
            frm,
            fieldname,
            parent,
            ...options,
        });
    }

    constructor(options: Partial<MyChildTableOptions> = {}) {
        super(options);

        this.ensureRowSelectColumn();
        this.ensureSequenceColumn();

        this.store.additionalHeaderRows = this._normalizeAdditionalHeaderRows(
            this.store._additionalHeaderRowsInput
        );
        this._normalizeFrozenColumns();

        this.initSubscribers();
        registerFormMandatoryValidation(this);
        this.syncFromGridDocfields();
        registerGridDocfieldSync(this);

        if (this.store.container) {
            this.mount();
        }
    }

    beforeInitialRender(): void {
        this.syncFromGridDocfields();
    }

    syncFromGridDocfields(): void {
        const grid = getFormFieldGrid(this);
        if (!grid || !Array.isArray(grid.docfields)) return;

        const gridDocfields = new Map<string, any>();
        for (const df of grid.docfields) {
            if (df?.fieldname) {
                gridDocfields.set(df.fieldname, df);
            }
        }

        let needsBodyRender = false;
        const childDoctype = this.store.child_doctype || grid.doctype || undefined;

        for (let i = 0; i < this.store.columns.length; i++) {
            const col = this.store.columns[i];
            if (!col?.fieldname) continue;
            const gdf = gridDocfields.get(col.fieldname);
            if (!gdf) continue;

            if (gdf.label !== undefined && gdf.label !== null && gdf.label !== "") {
                const nextLabel = normalizeDocfieldLabel(gdf.label, col.fieldname, childDoctype);
                if (nextLabel && nextLabel !== col.label) {
                    this.setColumnLabel(i, nextLabel);
                }
            }

            if (gdf.options !== undefined && gdf.options !== col.options) {
                col.options = gdf.options;
                const reportCol = this.store.report_columns?.find((c) => c?.fieldname === col.fieldname);
                if (reportCol) reportCol.options = gdf.options;
                if (col.fieldtype === "Currency") needsBodyRender = true;
            }

            const nextReqd = Boolean(gdf.reqd);
            if (Boolean(col.reqd) !== nextReqd) {
                col.reqd = nextReqd;
                const th = this.store._headerRow?.children?.[i] as HTMLElement | undefined;
                if (th) th.setAttribute("data-reqd", nextReqd ? "1" : "0");
            }

            const nextReadOnly = Boolean(gdf.read_only);
            if (Boolean(col.read_only) !== nextReadOnly) {
                col.read_only = nextReadOnly;
                col.editable =
                    (!nextReadOnly || Boolean(col.read_only_depends_on)) &&
                    !NON_EDITABLE_FIELD_TYPES.has(col.fieldtype || "Data");
                needsBodyRender = true;
            }

            if (gdf.allow_on_submit !== undefined) {
                const nextAllowOnSubmit = isChecked(gdf.allow_on_submit);
                if (isChecked(col.allow_on_submit) !== nextAllowOnSubmit) {
                    col.allow_on_submit = nextAllowOnSubmit;
                    needsBodyRender = true;
                }
            }

            if (gdf.permlevel !== undefined) {
                const nextPermlevel = Number(gdf.permlevel) || 0;
                if ((Number(col.permlevel) || 0) !== nextPermlevel) {
                    col.permlevel = nextPermlevel;
                    needsBodyRender = true;
                }
            }
        }

        if (!this.store._hasExplicitEditable && this.store.frm && this.store.fieldname) {
            const editState = resolveFormTableEditState(this.store.frm, this.store.fieldname, this.store.columns);
            if (editState.canEditCells !== this.store.editable) {
                this.store.editable = editState.canEditCells;
                needsBodyRender = true;
            }
        }

        if (needsBodyRender && this.store.table) {
            this.render();
        }
    }

    handleGridDocfieldPropertyChange(fieldname: string, property: string, value: any): void {
        const index = this.store.columns.findIndex((c) => c.fieldname === fieldname);
        if (index === -1) return;

        const col = this.store.columns[index];
        const childDoctype = this.store.child_doctype || undefined;

        switch (property) {
            case "label": {
                const nextLabel = normalizeDocfieldLabel(value, col.fieldname, childDoctype);
                this.setColumnLabel(index, nextLabel);
                break;
            }
            case "hidden":
                this.setColumnHidden(index, Boolean(value));
                break;
            case "reqd": {
                const nextReqd = Boolean(value);
                col.reqd = nextReqd;
                const th = this.store._headerRow?.children?.[index] as HTMLElement | undefined;
                if (th) th.setAttribute("data-reqd", nextReqd ? "1" : "0");
                if (this.store.table) {
                    this.render();
                }
                break;
            }
            case "read_only": {
                col.read_only = Boolean(value);
                col.editable =
                    (!col.read_only || Boolean(col.read_only_depends_on)) &&
                    !NON_EDITABLE_FIELD_TYPES.has(col.fieldtype || "Data");
                if (this.store.table) {
                    this.render();
                }
                break;
            }
            case "options": {
                col.options = value;
                const reportCol = this.store.report_columns?.find((c) => c?.fieldname === col.fieldname);
                if (reportCol) reportCol.options = value;
                if (this.store.table && col.fieldtype === "Currency") {
                    this.render();
                }
                break;
            }
            case "allow_on_submit": {
                col.allow_on_submit = isChecked(value);
                if (!this.store._hasExplicitEditable && this.store.frm && this.store.fieldname) {
                    const editState = resolveFormTableEditState(
                        this.store.frm,
                        this.store.fieldname,
                        this.store.columns
                    );
                    this.store.editable = editState.canEditCells;
                }
                if (this.store.table) {
                    this.render();
                }
                break;
            }
            case "permlevel": {
                col.permlevel = Number(value) || 0;
                if (!this.store._hasExplicitEditable && this.store.frm && this.store.fieldname) {
                    const editState = resolveFormTableEditState(
                        this.store.frm,
                        this.store.fieldname,
                        this.store.columns
                    );
                    this.store.editable = editState.canEditCells;
                }
                if (this.store.table) {
                    this.render();
                }
                break;
            }
        }
    }

    destroy(): void {
        unregisterGridDocfieldSync(this);
        super.destroy();
    }

    render(): void {
        this.bus.emit(EVENTS.RENDER);
        updateRowSelectionUI(this.store);
    }

    setData(newData: Record<string, any>[] = []): void {
        this.cancelEdit();
        this.store._selectedRows.clear();
        this.store.currentPage = 1;
        this.store.originalData = Array.isArray(newData) ? newData : [];
        this.store.lastRow = this.store.originalData[this.store.originalData.length - 1];
        applyDefaultsToRows(this.store.originalData, this.store.columns, this.store, this.store.lastRow);

        if (!this.store._hasExplicitIndentReport) {
            const hasIndentData = this.store.originalData.some(
                (row) =>
                    row &&
                    Object.prototype.hasOwnProperty.call(row, "indent") &&
                    row.indent !== null &&
                    row.indent !== undefined &&
                    row.indent !== ""
            );
            this.store.indent_report = Boolean(
                hasIndentData || this.store._columnByFieldname.has("indent")
            );
            refreshToolbarOptions(this.store);
        }

        if (this.store.indent_report) {
            computeHierarchy(this.store.originalData);
            if (this.store.collapse_all) {
                this.store.collapsed = new WeakSet();
                for (const row of this.store.originalData) {
                    if (row && row.__hasChildren) {
                        this.store.collapsed.add(row);
                    }
                }
            }
        }

        this.store._originalOrder = this.store.originalData.slice();
        this.store._originalIndexMap = new Map();
        this.store._originalOrder.forEach((row, i) => this.store._originalIndexMap.set(row, i));

        this.render();
    }
}

export default MyChildTable;
