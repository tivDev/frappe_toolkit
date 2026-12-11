import { EVENTS } from "../constants";
import { API_ENDPOINTS } from "../api";
import { normalizeAdditionalHeaderRows, normalizeFrozenColumns } from "../renderers/header";
import { computeHierarchy } from "../utils/hierarchy";
import { updateToggleIcons } from "./visibility.subscriber";
import { TableStore } from "../state/store";
import { EventBus } from "../bus";

export function saveColumnSettings(store: TableStore): void {
    const collapsibleRows = store.originalData.filter((row) => row && row.__hasChildren);

    store.report_table_config.columns = store.columns.map((column) => {
        const savedColumn = { ...column };
        delete (savedColumn as any).direction;
        delete savedColumn.cell_decorator;
        delete savedColumn.formatter;
        delete savedColumn.on_change;
        delete savedColumn.validate;
        delete savedColumn.get_query;
        if (typeof savedColumn.mandatory_depends_on === "function") delete savedColumn.mandatory_depends_on;
        if (typeof savedColumn.read_only_depends_on === "function") delete savedColumn.read_only_depends_on;

        const currentSortField = store.sortState?.fieldname || store.sortState?.column?.fieldname;
        if (store.sortState && column.fieldname === currentSortField) {
            (savedColumn as any).direction = store.sortState.direction;
        }

        return savedColumn;
    });

    const allCollapsed =
        collapsibleRows.length > 0 &&
        collapsibleRows.every((row) => store.collapsed.has(row));

    store.collapse_all = allCollapsed;
    store.collapseAll = allCollapsed;

    store.report_table_config.additional_settings = {
        ...store.report_table_config.additional_settings,
        collapse_all: allCollapsed,
    };

    delete store.report_table_config.additional_settings.sort;

    if (!store.getCacheTable || (!store.report_name && !store.doctype)) {
        return;
    }

    if (typeof frappe !== "undefined" && frappe.call) {
        frappe.call({
            method: API_ENDPOINTS.SAVE_TABLE_CONFIG,
            args: {
                doctype: store.doctype,
                report_name: store.report_name,
                columns: store.report_table_config.columns,
                additional_settings: store.report_table_config.additional_settings,
            },
            callback() {},
        });
    }
}

export function getCacheColumns(store: TableStore): Promise<void> {
    return new Promise((resolve, reject) => {
        if (!store.getCacheTable || (!store.report_name && !store.doctype)) {
            resolve();
            return;
        }

        if (typeof frappe === "undefined" || !frappe.call) {
            resolve();
            return;
        }

        frappe.call({
            method: API_ENDPOINTS.GET_TABLE_CONFIG,
            args: {
                doctype: store.doctype,
                report_name: store.report_name,
            },
            callback: (r: any) => {
                try {
                    applyCachedTableConfig(store, r?.message);
                    resolve();
                } catch (error) {
                    reject(error);
                }
            },
            error: reject,
        });
    });
}

export function applyCachedTableConfig(
    store: TableStore,
    response: any,
    bus: EventBus | null = null
): void {
    if (!response || typeof response !== "object") {
        throw new Error("Invalid table settings response");
    }

    if (!response.exists) return;

    const savedColumns = response.data?.columns;
    if (!Array.isArray(savedColumns)) {
        throw new Error("Saved table settings have no columns");
    }

    const currentColumns = new Map(store.columns.map((column) => [column.fieldname, column]));
    const reportColumnsMap = new Map();
    if (Array.isArray(store.report_columns)) {
        for (const col of store.report_columns) {
            if (col && col.fieldname) reportColumnsMap.set(col.fieldname, col);
        }
    }
    for (const [fieldname, col] of currentColumns) {
        if (!reportColumnsMap.has(fieldname)) {
            reportColumnsMap.set(fieldname, col);
        }
    }

    let restoredColumns = savedColumns
        .filter(
            (column) =>
                column &&
                typeof column.fieldname === "string" &&
                (reportColumnsMap.has(column.fieldname) ||
                    column.fieldname === "sequence_number" ||
                    column.fieldname === "__row_select")
        )
        .map((savedCol) => {
            const codeCol = reportColumnsMap.get(savedCol.fieldname) || currentColumns.get(savedCol.fieldname) || {};
            const cleanSavedCol = { ...savedCol };
            delete cleanSavedCol.cell_decorator;
            delete cleanSavedCol.formatter;
            delete cleanSavedCol.on_change;
            delete cleanSavedCol.validate;
            delete cleanSavedCol.get_query;

            const merged = {
                ...codeCol,
                ...cleanSavedCol,
            };

            if (codeCol.cell_decorator) merged.cell_decorator = codeCol.cell_decorator;
            if (codeCol.formatter) merged.formatter = codeCol.formatter;
            if (codeCol.on_change) merged.on_change = codeCol.on_change;
            if (codeCol.validate) merged.validate = codeCol.validate;
            if (codeCol.get_query) merged.get_query = codeCol.get_query;
            if (codeCol.mandatory_depends_on !== undefined) merged.mandatory_depends_on = codeCol.mandatory_depends_on;
            if (codeCol.read_only_depends_on !== undefined) merged.read_only_depends_on = codeCol.read_only_depends_on;

            return merged;
        });

    const restoredFieldnames = new Set(restoredColumns.map((c: any) => c.fieldname));
    for (const [fieldname, codeCol] of reportColumnsMap) {
        if (!restoredFieldnames.has(fieldname) && fieldname !== "sequence_number" && fieldname !== "__row_select") {
            restoredColumns.push({ ...codeCol });
            restoredFieldnames.add(fieldname);
        }
    }

    const sequenceColumn = currentColumns.get("sequence_number") || reportColumnsMap.get("sequence_number");
    if (
        sequenceColumn &&
        !restoredColumns.some((column: any) => column.fieldname === "sequence_number")
    ) {
        restoredColumns.unshift(sequenceColumn);
    }

    const selectColumn = currentColumns.get("__row_select") || reportColumnsMap.get("__row_select");
    if (
        selectColumn &&
        !restoredColumns.some((column: any) => column.fieldname === "__row_select")
    ) {
        restoredColumns.unshift(selectColumn);
    }

    const seqCol = restoredColumns.find((c: any) => c.fieldname === "sequence_number");
    if (seqCol && store.sequence_cell_decorator && !seqCol.cell_decorator) {
        seqCol.cell_decorator = store.sequence_cell_decorator;
    }

    const hasAdditionalHeaderRows =
        (Array.isArray(store.additionalHeaderRows) && store.additionalHeaderRows.length > 0) ||
        (Array.isArray(store._additionalHeaderRowsInput) && store._additionalHeaderRowsInput.length > 0);

    if (hasAdditionalHeaderRows) {
        const restoredMap = new Map(restoredColumns.map((c: any) => [c.fieldname, c]));
        const ordered: any[] = [];
        const sel = restoredMap.get("__row_select");
        if (sel) ordered.push(sel);
        const seq = restoredMap.get("sequence_number");
        if (seq) ordered.push(seq);
        if (Array.isArray(store.report_columns)) {
            for (const rCol of store.report_columns) {
                if (
                    rCol &&
                    rCol.fieldname &&
                    rCol.fieldname !== "sequence_number" &&
                    rCol.fieldname !== "__row_select"
                ) {
                    const col = restoredMap.get(rCol.fieldname);
                    if (col) ordered.push(col);
                }
            }
        }
        restoredColumns = ordered;
    }

    response.data.columns = restoredColumns.map((column: any) => {
        const savedColumn = { ...column };
        delete savedColumn.direction;
        delete savedColumn.cell_decorator;
        delete savedColumn.formatter;
        delete savedColumn.on_change;
        delete savedColumn.validate;
        delete savedColumn.get_query;
        if (typeof savedColumn.mandatory_depends_on === "function") delete savedColumn.mandatory_depends_on;
        if (typeof savedColumn.read_only_depends_on === "function") delete savedColumn.read_only_depends_on;

        const currentSortField = store.sortState?.fieldname || store.sortState?.column?.fieldname;
        if (store.sortState && column.fieldname === currentSortField) {
            savedColumn.direction = store.sortState.direction;
        }

        return savedColumn;
    });

    const hadMissingOrObsolete =
        savedColumns.length !== response.data.columns.length ||
        savedColumns.some((col: any, idx: number) => {
            const rc = response.data.columns[idx];
            return !rc || col.fieldname !== rc.fieldname;
        });

    store.columns = restoredColumns;
    store.rebuildColumnMap();

    const sortedCol = savedColumns.find(
        (c: any) => c && (c.direction === "asc" || c.direction === "desc")
    );
    if (sortedCol && !store.sortState) {
        const targetCol =
            restoredColumns.find((c: any) => c.fieldname === sortedCol.fieldname) ||
            sortedCol;
        store.sortState = {
            column: targetCol,
            fieldname: sortedCol.fieldname,
            direction: sortedCol.direction,
        };
    }

    if (hadMissingOrObsolete) {
        saveColumnSettings(store);
    }

    store.additionalHeaderRows = normalizeAdditionalHeaderRows(
        store,
        store._additionalHeaderRowsInput
    );
    normalizeFrozenColumns(store);

    const savedAdditionalSettings = response.data?.additional_settings;
    const savedCollapseAll =
        savedAdditionalSettings && savedAdditionalSettings.collapse_all !== undefined
            ? Boolean(savedAdditionalSettings.collapse_all)
            : store.collapse_all ?? false;

    store.collapse_all = savedCollapseAll;
    store.collapseAll = savedCollapseAll;

    store.report_table_config = {
        columns: store.columns,
        additional_settings: {
            ...(savedAdditionalSettings || {}),
            collapse_all: savedCollapseAll,
        },
    };

    if (store.indent_report) {
        store.collapsed = new WeakSet();
        if (store.collapse_all) {
            computeHierarchy(store.originalData);
            for (const row of store.originalData) {
                if (row && row.__hasChildren) {
                    store.collapsed.add(row);
                }
            }
        }
        updateToggleIcons(store);
        const eventBus = bus || store.tableInstance?.bus;
        if (eventBus) {
            eventBus.emit(EVENTS.VISIBILITY_UPDATE);
        }
    }
}

export function initPersistenceSubscriber(store: TableStore, bus: EventBus): void {
    bus.on(EVENTS.CONFIG_SAVE, () => {
        saveColumnSettings(store);
    });
}
