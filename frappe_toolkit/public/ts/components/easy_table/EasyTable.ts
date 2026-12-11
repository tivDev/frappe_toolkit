import { TableInteractionTable } from "./base/TableInteractionTable";
import { EasyTableOptions } from "./types";
import {
    CALCULATION_FIELD_TYPES,
    TOTAL_FIELD_TYPES,
    ARROW_STEPS,
    EVENTS,
} from "./constants";
import { isChecked, normalizeCheck } from "./utils/format";
import { validateAdditionalHeaderRows } from "./renderers/header";
import { computeHierarchy } from "./utils/hierarchy";
import { API_ENDPOINTS } from "./api";

export class EasyTable extends TableInteractionTable {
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

    static configureReport(report: any, additionOptions: any = {}): void {
        const originalPrepareReportData = report.prepare_report_data;
        report.prepare_report_data = function (data: any) {
            originalPrepareReportData.call(this, data);
        };

        const addCustomColumn = report.add_custom_column;
        report.add_custom_column = function (...args: any[]) {
            if (typeof frappe !== "undefined" && frappe.dom?.freeze) {
                frappe.dom.freeze(typeof __ === "function" ? __("Adding column...") : "Adding column...");
            }
            requestAnimationFrame(() => {
                setTimeout(() => {
                    try {
                        addCustomColumn.apply(this, args);
                    } finally {
                        if (typeof frappe !== "undefined" && frappe.dom?.unfreeze) {
                            frappe.dom.unfreeze();
                        }
                    }
                }, 0);
            });
        };

        report.get_visible_columns = function () {
            const visibleFieldnames = new Set(
                this.easy_table?.columns.map((column: any) => column.fieldname) ||
                    this.columns.filter((column: any) => !column.hidden).map((column: any) => column.fieldname)
            );
            return this.columns.filter((column: any) => !column.hidden && visibleFieldnames.has(column.fieldname));
        };

        const EasyTableClass = this;
        report.render_datatable = function () {
            const registeredEasyTable = (window as any).ditech?.ui?.EasyTable;
            if (typeof registeredEasyTable !== "function") {
                if (typeof frappe !== "undefined" && frappe.require) {
                    frappe.require(API_ENDPOINTS.TESTING_BUNDLE, () => {
                        if (typeof (window as any).ditech?.ui?.EasyTable !== "function") {
                            if (frappe.throw) {
                                frappe.throw(
                                    typeof __ === "function"
                                        ? __(`EasyTable failed to load from ${API_ENDPOINTS.TESTING_BUNDLE}.`)
                                        : `EasyTable failed to load from ${API_ENDPOINTS.TESTING_BUNDLE}.`
                                );
                            }
                            return;
                        }
                        this.render_datatable();
                    });
                    return;
                }
            }

            if (typeof additionOptions.before_render === "function") {
                additionOptions.before_render.call(this, this);
            }

            const rows = this.data;
            this.toggle_nothing_to_show(false);
            this.tree_report = false;

            const wrapper = document.createElement("div");
            wrapper.style.overflowX = "auto";
            this.$report.empty().append(wrapper).show();

            const reportColumns = additionOptions.columns || (this.columns ? this.columns.filter((column: any) => !column.hidden) : []);
            const allReportColumns = (this.columns && this.columns.length) ? this.columns : reportColumns;
            const tableConfig = this.raw_data?.table_config;
            const hasAdditionalHeaderRows =
                Array.isArray(additionOptions.additional_header_rows) &&
                additionOptions.additional_header_rows.length > 0;

            if (hasAdditionalHeaderRows) {
                EasyTableClass.validateAdditionalHeaderRows(
                    allReportColumns,
                    additionOptions.additional_header_rows
                );
            }

            if (tableConfig?.exists && Array.isArray(tableConfig?.data?.columns)) {
                const dbCols = tableConfig.data.columns;
                const reportColMap = new Map(reportColumns.map((c: any) => [c.fieldname, c]));
                const validDbCols = dbCols.filter(
                    (c: any) => c && (reportColMap.has(c.fieldname) || c.fieldname === "sequence_number")
                );
                const dbFieldnames = new Set(validDbCols.map((c: any) => c.fieldname));
                for (const col of reportColumns) {
                    if (col && col.fieldname && !dbFieldnames.has(col.fieldname)) {
                        validDbCols.push({ ...col });
                        dbFieldnames.add(col.fieldname);
                    }
                }

                if (hasAdditionalHeaderRows) {
                    const savedColMap = new Map(validDbCols.map((c: any) => [c.fieldname, c]));
                    const orderedCols = [];
                    const seqCol = savedColMap.get("sequence_number");
                    if (seqCol) {
                        orderedCols.push(seqCol);
                    }
                    for (const col of reportColumns) {
                        if (col.fieldname === "sequence_number") continue;
                        const savedCol = savedColMap.get(col.fieldname);
                        if (savedCol) {
                            orderedCols.push({ ...col, ...(savedCol as any) });
                        } else {
                            orderedCols.push({ ...col });
                        }
                    }
                    tableConfig.data.columns = orderedCols;
                } else {
                    tableConfig.data.columns = validDbCols;
                }
            }

            this.easy_table = new EasyTableClass({
                report_name: this.report_name,
                doctype: this.report_doc?.ref_doctype,
                table_config: tableConfig,
                get_cache_table: !tableConfig,
                parent: wrapper,
                toolbar_right: true,
                disableColumnMove:
                    additionOptions.disableColumnMove !== undefined
                        ? additionOptions.disableColumnMove
                        : hasAdditionalHeaderRows,
                columns: reportColumns,
                report_columns: allReportColumns,
                data: rows,
                pagination: {
                    enabled: true,
                    pageSize: 25,
                },
                additional_header_start_index: 1,
                ...additionOptions,
            });
        };

        if (report.data && report.$report) {
            report.render_datatable();
        }
    }

    constructor(options: Partial<EasyTableOptions> = {}) {
        super(options);

        this.ensureSequenceColumn();

        this.store.additionalHeaderRows = this._normalizeAdditionalHeaderRows(
            this.store._additionalHeaderRowsInput
        );
        this._normalizeFrozenColumns();

        this.initSubscribers();

        if (this.store.container) {
            this.mount();
        }
    }

    render(): void {
        this.bus.emit(EVENTS.RENDER);
    }

    setData(newData: Record<string, any>[] = []): void {
        this.store.originalData = Array.isArray(newData) ? newData : [];
        this.store.lastRow = this.store.originalData[this.store.originalData.length - 1];

        this.store.indent_report = this.store.originalData.some(
            (row) =>
                row &&
                Object.prototype.hasOwnProperty.call(row, "indent") &&
                row.indent !== null &&
                row.indent !== undefined &&
                row.indent !== ""
        );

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

export default EasyTable;
