import { EVENTS } from "../constants";
import {
    isChecked,
    parseSelectOptions,
    getSelectPillColors,
    getColumnPlaceholder,
    hasDependsOnExpression,
    isColumnMandatoryForRow,
    resolveColumnGetQuery,
    getLiveGridFieldMeta,
    SelectOptionItem,
} from "../utils/format";
import { refreshCell, refreshRow, renderCellDisplay } from "./body";
import { openSelectOptionColorsPopover } from "./select-colors";
import { updateTotalRow } from "./total-row";
import { updateSelectionStats } from "../subscribers/selection.subscriber";
import { TableStore } from "../state/store";
import { EventBus } from "../bus";
import { TableColumn, ActiveEditState, CellChangeContext } from "../types";

const FRAPPE_OVERLAY_FIELDTYPES = new Set([
    "Link",
    "Dynamic Link",
    "Autocomplete",
    "Date",
    "Datetime",
    "Time",
    "Password",
    "Color",
    "Icon",
    "Duration",
    "Phone",
    "Barcode",
    "Attach",
    "Attach Image",
    "Rating",
]);
const FRAPPE_RICH_OVERLAY_FIELDTYPES = new Set([
    "Text Editor",
    "Text",
    "Small Text",
    "Long Text",
    "Code",
    "JSON",
    "Markdown Editor",
    "HTML Editor",
    "Signature",
    "Geolocation",
]);
const FRAPPE_INLINE_FIELDTYPES = new Set(["Int", "Float", "Currency", "Percent", "Data"]);
const NUMERIC_FIELDTYPES = new Set(["Int", "Float", "Currency", "Percent"]);
const MULTILINE_FIELDTYPES = new Set(["Text", "Small Text", "Long Text"]);

const TRUTHY_CHECK_STRINGS = new Set(["1", "true", "yes", "y", "on", "✓", "☑"]);

export function parseCellValueForColumn(
    rawValue: any,
    column: TableColumn,
    strictPaste: boolean = false
): { valid: boolean; value: any } {
    const ft = column.fieldtype || "Data";
    if (ft === "Check") {
        if (typeof rawValue === "string") {
            const norm = rawValue.trim().toLowerCase();
            return { valid: true, value: TRUTHY_CHECK_STRINGS.has(norm) ? 1 : 0 };
        }
        return { valid: true, value: isChecked(rawValue) ? 1 : 0 };
    }
    if (ft === "Int") {
        if (rawValue === "" || rawValue == null) return { valid: true, value: null };
        const cleaned = String(rawValue).replace(/,/g, "").trim();
        if (cleaned === "") return { valid: true, value: null };
        const parsed = parseInt(cleaned, 10);
        if (!Number.isFinite(parsed)) {
            return strictPaste ? { valid: false, value: rawValue } : { valid: true, value: 0 };
        }
        return { valid: true, value: parsed };
    }
    if (ft === "Float" || ft === "Currency" || ft === "Percent") {
        if (rawValue === "" || rawValue == null) return { valid: true, value: null };
        let cleaned = String(rawValue).replace(/,/g, "").trim();
        if (ft === "Percent" && cleaned.endsWith("%")) {
            cleaned = cleaned.slice(0, -1).trim();
        }
        if (cleaned === "") return { valid: true, value: null };
        const parsed = Number(cleaned);
        if (!Number.isFinite(parsed)) {
            return strictPaste ? { valid: false, value: rawValue } : { valid: true, value: 0 };
        }
        return { valid: true, value: parsed };
    }
    if (ft === "Table" || ft === "Table MultiSelect") {
        if (rawValue == null || rawValue === "") return { valid: true, value: [] };
        if (Array.isArray(rawValue)) return { valid: true, value: rawValue };
        return { valid: true, value: [] };
    }
    if (ft === "Duration") {
        if (rawValue === "" || rawValue == null) return { valid: true, value: null };
        const parsed = Number(rawValue);
        if (!Number.isFinite(parsed)) {
            return strictPaste ? { valid: false, value: rawValue } : { valid: true, value: 0 };
        }
        return { valid: true, value: Math.round(parsed) };
    }
    if (ft === "Rating") {
        if (rawValue === "" || rawValue == null) return { valid: true, value: null };
        const parsed = Number(rawValue);
        if (!Number.isFinite(parsed)) {
            return strictPaste ? { valid: false, value: rawValue } : { valid: true, value: 0 };
        }
        return { valid: true, value: parsed };
    }
    if (ft === "Select" && strictPaste && column.options) {
        const strVal = rawValue == null ? "" : String(rawValue).trim();
        if (strVal === "") return { valid: true, value: "" };
        const opts = parseSelectOptions(column.options);
        if (opts.length > 0) {
            const exact = opts.find((o) => o.value === strVal || o.label === strVal);
            if (exact) return { valid: true, value: exact.value };
            const lower = strVal.toLowerCase();
            const ci = opts.find(
                (o) => o.value.trim().toLowerCase() === lower || o.label.trim().toLowerCase() === lower
            );
            if (ci) return { valid: true, value: ci.value };
            return { valid: false, value: rawValue };
        }
    }
    return { valid: true, value: rawValue == null ? "" : String(rawValue) };
}

function parseCommittedValue(rawValue: any, column: TableColumn): any {
    return parseCellValueForColumn(rawValue, column, false).value;
}

const fetchTokens = new WeakMap<Record<string, any>, Record<string, number>>();

function nextFetchToken(row: Record<string, any>, fieldname: string): number {
    let map = fetchTokens.get(row);
    if (!map) {
        map = {};
        fetchTokens.set(row, map);
    }
    const next = (map[fieldname] || 0) + 1;
    map[fieldname] = next;
    return next;
}

function getCurrentFetchToken(row: Record<string, any>, fieldname: string): number {
    return fetchTokens.get(row)?.[fieldname] || 0;
}

function parseFetchFrom(spec: any): { sourceField: string; remoteField: string } | null {
    if (!spec || typeof spec !== "string") return null;
    const trimmed = spec.trim();
    const dotIdx = trimmed.indexOf(".");
    if (dotIdx <= 0 || dotIdx >= trimmed.length - 1) return null;
    const sourceField = trimmed.slice(0, dotIdx).trim();
    const remoteField = trimmed.slice(dotIdx + 1).trim();
    if (!sourceField || !remoteField) return null;
    return { sourceField, remoteField };
}

function isEmptyFieldValue(value: any): boolean {
    return value === null || value === undefined || value === "";
}

function resolveLinkDoctype(store: TableStore, row: Record<string, any>, sourceColumn: TableColumn): string {
    if (sourceColumn.fieldtype === "Dynamic Link" && typeof sourceColumn.options === "string" && sourceColumn.options) {
        return String(row[sourceColumn.options] || "").trim();
    }
    if (typeof sourceColumn.options === "string") {
        return sourceColumn.options.trim();
    }
    if (
        sourceColumn.fieldname &&
        store.child_doctype &&
        typeof frappe !== "undefined" &&
        frappe.meta?.get_docfield
    ) {
        const df = frappe.meta.get_docfield(store.child_doctype, sourceColumn.fieldname);
        if (df?.fieldtype === "Dynamic Link" && df.options) {
            return String(row[df.options] || "").trim();
        }
        if (typeof df?.options === "string") {
            return df.options.trim();
        }
    }
    return "";
}

export interface CommitCellOptions {
    skipSummaryRefresh?: boolean;
    silentValidation?: boolean;
    silentChange?: boolean;
    visitedFetchFields?: Set<string>;
    skipLinkValidation?: boolean;
    skipFetchFrom?: boolean;
    onLinkValidated?: (valid: boolean, resolvedValue: any) => void;
    onAsyncLinkValidation?: (promise: Promise<boolean>) => void;
}

interface FetchTarget {
    colIndex: number;
    column: TableColumn;
    remoteField: string;
}

function isLinkFieldtype(fieldtype?: string): boolean {
    return fieldtype === "Link" || fieldtype === "Dynamic Link";
}

function isIgnoreLinkValidation(store: TableStore, column: TableColumn): boolean {
    if (Boolean(column.ignore_link_validation)) return true;
    if (column.options === "[Select]") return true;
    if (
        column.fieldname &&
        store.child_doctype &&
        typeof frappe !== "undefined" &&
        frappe.meta?.get_docfield
    ) {
        const df = frappe.meta.get_docfield(store.child_doctype, column.fieldname, store.frm?.docname);
        if (df?.ignore_link_validation || df?.options === "[Select]") return true;
    }
    return false;
}

function formatInvalidLinkMessage(targetDoctype: string, docname: string): string {
    if (typeof window !== "undefined" && typeof window.__ === "function") {
        return window.__("{0} {1} does not exist", [targetDoctype, docname]);
    }
    return `${targetDoctype} "${docname}" does not exist`;
}

function formatMissingDynamicDoctypeMessage(column: TableColumn): string {
    const refField = column.options || "DocType";
    if (typeof window !== "undefined" && typeof window.__ === "function") {
        return window.__("Please select {0} first", [refField]);
    }
    return `Please select ${refField} first`;
}

function canCallValidateLinkRpc(): boolean {
    return (
        typeof frappe !== "undefined" &&
        (typeof frappe.xcall === "function" || typeof frappe.call === "function")
    );
}

function callValidateLinkRpc(
    targetDoctype: string,
    docname: string,
    fields: string[]
): Promise<Record<string, any> | null | undefined> | null {
    if (!canCallValidateLinkRpc()) return null;
    const args = { doctype: targetDoctype, docname, fields };
    if (typeof frappe.xcall === "function") {
        return Promise.resolve(frappe.xcall("frappe.client.validate_link", args));
    }
    return new Promise((resolve, reject) => {
        frappe.call({
            method: "frappe.client.validate_link",
            args,
            callback: (r: any) => resolve(r?.message),
            error: reject,
        });
    });
}

function collectFetchTargets(
    store: TableStore,
    sourceColumn: TableColumn,
    row: Record<string, any>,
    visited: Set<string>
): FetchTarget[] {
    const targets: FetchTarget[] = [];
    for (let i = 0; i < store.columns.length; i++) {
        const col = store.columns[i];
        if (!col || !col.fieldname || visited.has(col.fieldname)) continue;
        const parsed = parseFetchFrom((col as any).fetch_from);
        if (!parsed || parsed.sourceField !== sourceColumn.fieldname) continue;
        if (col.fetch_if_empty && !isEmptyFieldValue(row[col.fieldname])) continue;
        targets.push({ colIndex: i, column: col, remoteField: parsed.remoteField });
    }
    return targets;
}

function clearDependentFetchTargets(
    store: TableStore,
    bus: EventBus,
    row: Record<string, any>,
    targets: FetchTarget[],
    visited: Set<string>,
    options?: CommitCellOptions
): void {
    const liveRowIndex = store.originalData.indexOf(row);
    if (liveRowIndex < 0) return;

    for (const target of targets) {
        if (target.column.fetch_if_empty) continue;
        const liveColIdx = store.columns.indexOf(target.column);
        const resolvedColIdx = liveColIdx >= 0 ? liveColIdx : target.colIndex;
        const targetCol = store.columns[resolvedColIdx];
        if (!targetCol || targetCol.fieldname !== target.column.fieldname) continue;
        if (isEmptyFieldValue(row[targetCol.fieldname])) continue;

        applyCommittedCellValue(store, bus, liveRowIndex, resolvedColIdx, null, {
            skipSummaryRefresh: options?.skipSummaryRefresh,
            silentValidation: true,
            silentChange: options?.silentChange,
            visitedFetchFields: visited,
        });
    }
}

function applyFetchedTargetsFromRecord(
    store: TableStore,
    bus: EventBus,
    row: Record<string, any>,
    liveRowIndex: number,
    targets: FetchTarget[],
    record: Record<string, any> | null | undefined,
    visited: Set<string>,
    options?: CommitCellOptions
): void {
    if (!record || typeof record !== "object" || !record.name) return;

    for (const target of targets) {
        const liveColIdx = store.columns.indexOf(target.column);
        const resolvedColIdx = liveColIdx >= 0 ? liveColIdx : target.colIndex;
        const targetCol = store.columns[resolvedColIdx];
        if (!targetCol || targetCol.fieldname !== target.column.fieldname) continue;
        if (targetCol.fetch_if_empty && !isEmptyFieldValue(row[targetCol.fieldname])) continue;
        if (!Object.prototype.hasOwnProperty.call(record, target.remoteField)) continue;

        applyCommittedCellValue(
            store,
            bus,
            liveRowIndex,
            resolvedColIdx,
            record[target.remoteField],
            {
                skipSummaryRefresh: options?.skipSummaryRefresh,
                silentValidation: true,
                silentChange: options?.silentChange,
                visitedFetchFields: visited,
            }
        );
    }
}

/**
 * Resolves and applies `fetch_from` dependent columns when a link/source cell changes.
 */
export function applyFetchFromForRow(
    store: TableStore,
    bus: EventBus,
    row: Record<string, any>,
    sourceColumn: TableColumn,
    linkValue: any,
    rowIndex: number,
    options?: { skipSummaryRefresh?: boolean; silentChange?: boolean; visitedFetchFields?: Set<string> }
): void {
    if (!row || !sourceColumn?.fieldname) return;

    const visited = new Set(options?.visitedFetchFields || []);
    if (visited.has(sourceColumn.fieldname)) return;
    visited.add(sourceColumn.fieldname);

    const targets = collectFetchTargets(store, sourceColumn, row, visited);
    if (targets.length === 0) return;

    const token = nextFetchToken(row, sourceColumn.fieldname);

    if (isEmptyFieldValue(linkValue)) {
        clearDependentFetchTargets(store, bus, row, targets, visited, options);
        return;
    }

    const targetDoctype = resolveLinkDoctype(store, row, sourceColumn);
    if (!targetDoctype) return;

    const remoteFields = Array.from(new Set(targets.map((t) => t.remoteField)));
    const requestPromise = callValidateLinkRpc(targetDoctype, String(linkValue), remoteFields);
    if (!requestPromise) return;

    requestPromise
        .then((res: any) => {
            if (getCurrentFetchToken(row, sourceColumn.fieldname) !== token) return;
            const liveRowIndex = store.originalData.indexOf(row);
            if (liveRowIndex < 0) return;
            applyFetchedTargetsFromRecord(store, bus, row, liveRowIndex, targets, res, visited, options);
        })
        .catch((err) => console.error("[MyChildTable] fetch_from error:", err));
}

function refreshDependentCellsForRow(
    store: TableStore,
    rowIndex: number,
    changedColIndex: number
): void {
    const row = store.originalData[rowIndex];
    if (!row || !row.__tr) return;

    const rowHasDynamicReadOnly = store.hasDynamicReadOnlyForRow(row);

    for (let i = 0; i < store.columns.length; i++) {
        if (i === changedColIndex) continue;
        const col = store.columns[i];
        if (!col) continue;
        const hasDependency =
            rowHasDynamicReadOnly ||
            hasDependsOnExpression(col.read_only_depends_on) ||
            hasDependsOnExpression(col.mandatory_depends_on) ||
            typeof col.editable === "function";
        if (!hasDependency) continue;

        const td = row.__tr.children[i] as HTMLElement | undefined;
        if (td && store._activeEdit && store._activeEdit.td === td) continue;
        refreshCell(store, rowIndex, i);
    }
}

function finalizeCommittedCellValue(
    store: TableStore,
    bus: EventBus,
    rowIndex: number,
    colIndex: number,
    row: Record<string, any>,
    column: TableColumn,
    oldValue: any,
    newValue: any,
    options?: CommitCellOptions
): void {
    const changed = newValue !== oldValue && !(newValue == null && (oldValue == null || oldValue === ""));
    row[column.fieldname] = newValue;

    const td = row.__tr?.children[colIndex] as HTMLElement | undefined;
    if (changed) {
        row.__dirty = true;
        if (td) td.classList.add("my-child-table-cell-dirty");
    }

    if (!(store._activeEdit && td && store._activeEdit.td === td)) {
        refreshCell(store, rowIndex, colIndex);
    }
    if (changed) {
        refreshDependentCellsForRow(store, rowIndex, colIndex);
    }
    if (!options?.skipSummaryRefresh) {
        updateTotalRow(store);
        updateSelectionStats(store);
    }

    if (!changed) return;

    const ctx: CellChangeContext = {
        row,
        fieldname: column.fieldname,
        value: newValue,
        oldValue,
        rowIndex,
        colIndex,
        column,
        table: store.tableInstance,
    };

    if (
        store.auto_sync_frm &&
        store.frm &&
        row.doctype &&
        row.name &&
        typeof frappe !== "undefined" &&
        frappe.model?.set_value
    ) {
        Promise.resolve(frappe.model.set_value(row.doctype, row.name, column.fieldname, newValue))
            .then(() => {
                refreshRow(store, rowIndex);
                updateTotalRow(store);
                updateSelectionStats(store);
            })
            .catch((err) => console.error("[MyChildTable] frappe.model.set_value error:", err));
    }

    if (!options?.silentChange) {
        if (typeof column.on_change === "function") {
            try {
                column.on_change(ctx);
            } catch (err) {
                console.error("[MyChildTable] column.on_change error:", err);
            }
        }

        if (typeof store.on_cell_change === "function") {
            try {
                store.on_cell_change(ctx);
            } catch (err) {
                console.error("[MyChildTable] on_cell_change error:", err);
            }
        }

        bus.emit(EVENTS.CELL_VALUE_CHANGE, ctx);
    }

    if (!options?.skipFetchFrom) {
        applyFetchFromForRow(store, bus, row, column, newValue, rowIndex, {
            skipSummaryRefresh: options?.skipSummaryRefresh,
            silentChange: options?.silentChange,
            visitedFetchFields: options?.visitedFetchFields,
        });
    }
}

function validateAndCommitLinkCell(
    store: TableStore,
    bus: EventBus,
    rowIndex: number,
    colIndex: number,
    row: Record<string, any>,
    column: TableColumn,
    oldValue: any,
    newValue: any,
    targetDoctype: string,
    options?: CommitCellOptions
): void {
    const visited = new Set(options?.visitedFetchFields || []);
    if (column.fieldname) {
        visited.add(column.fieldname);
    }
    const fetchTargets = collectFetchTargets(store, column, row, visited);
    const remoteFields = Array.from(new Set(fetchTargets.map((t) => t.remoteField)));
    const docname = String(newValue);
    const token = nextFetchToken(row, column.fieldname);

    const requestPromise = callValidateLinkRpc(targetDoctype, docname, remoteFields);
    if (!requestPromise) {
        finalizeCommittedCellValue(store, bus, rowIndex, colIndex, row, column, oldValue, newValue, options);
        options?.onLinkValidated?.(true, newValue);
        return;
    }

    // Show pending value in DOM without mutating row data until server confirms existence
    const pendingTd = row.__tr?.children[colIndex] as HTMLElement | undefined;
    if (pendingTd && !(store._activeEdit && store._activeEdit.td === pendingTd)) {
        renderCellDisplay(store, pendingTd, { ...row, [column.fieldname]: docname }, column, rowIndex);
    }

    const validationPromise: Promise<boolean> = requestPromise
        .then((record: any) => {
            if (getCurrentFetchToken(row, column.fieldname) !== token) return false;
            const liveRowIndex = store.originalData.indexOf(row);
            if (liveRowIndex < 0) return false;
            const liveColIdx = store.columns.indexOf(column);
            const resolvedColIdx = liveColIdx >= 0 ? liveColIdx : colIndex;

            if (record && typeof record === "object" && record.name) {
                const canonicalValue = String(record.name);
                finalizeCommittedCellValue(
                    store,
                    bus,
                    liveRowIndex,
                    resolvedColIdx,
                    row,
                    column,
                    oldValue,
                    canonicalValue,
                    { ...options, skipFetchFrom: true }
                );
                applyFetchedTargetsFromRecord(
                    store,
                    bus,
                    row,
                    liveRowIndex,
                    fetchTargets,
                    record,
                    visited,
                    options
                );
                options?.onLinkValidated?.(true, canonicalValue);
                return true;
            }

            if (!options?.silentValidation) {
                store.tableInstance?.showAlert(
                    formatInvalidLinkMessage(targetDoctype, docname),
                    "red",
                    4
                );
            }

            if (!isEmptyFieldValue(oldValue)) {
                finalizeCommittedCellValue(
                    store,
                    bus,
                    liveRowIndex,
                    resolvedColIdx,
                    row,
                    column,
                    oldValue,
                    "",
                    { ...options, skipFetchFrom: true }
                );
            } else {
                const liveTd = row.__tr?.children[resolvedColIdx] as HTMLElement | undefined;
                if (!(store._activeEdit && liveTd && store._activeEdit.td === liveTd)) {
                    refreshCell(store, liveRowIndex, resolvedColIdx);
                }
            }
            clearDependentFetchTargets(store, bus, row, fetchTargets, visited, options);
            options?.onLinkValidated?.(false, row[column.fieldname] ?? "");
            return false;
        })
        .catch((err) => {
            console.error("[MyChildTable] link validation error:", err);
            if (getCurrentFetchToken(row, column.fieldname) !== token) return false;
            const liveRowIndex = store.originalData.indexOf(row);
            if (liveRowIndex >= 0) {
                const liveColIdx = store.columns.indexOf(column);
                const resolvedColIdx = liveColIdx >= 0 ? liveColIdx : colIndex;
                const liveTd = row.__tr?.children[resolvedColIdx] as HTMLElement | undefined;
                if (!(store._activeEdit && liveTd && store._activeEdit.td === liveTd)) {
                    refreshCell(store, liveRowIndex, resolvedColIdx);
                }
            }
            options?.onLinkValidated?.(false, row[column.fieldname] ?? "");
            return false;
        });

    options?.onAsyncLinkValidation?.(validationPromise);
}

export function applyCommittedCellValue(
    store: TableStore,
    bus: EventBus,
    rowIndex: number,
    colIndex: number,
    rawValue: any,
    options?: CommitCellOptions
): boolean {
    const row = store.originalData[rowIndex];
    const column = store.columns[colIndex];
    if (!row || !column) return false;

    const oldValue = row[column.fieldname];
    const newValue = parseCommittedValue(rawValue, column);

    if (typeof column.validate === "function") {
        const valid = column.validate(newValue, row, column);
        if (valid === false || typeof valid === "string") {
            if (!options?.silentValidation) {
                const msg =
                    typeof valid === "string" && valid
                        ? valid
                        : `Invalid value for ${column.label || column.fieldname}`;
                store.tableInstance?.showAlert(msg, "red", 4);
            }
            return false;
        }
    }

    const changed = newValue !== oldValue && !(newValue == null && (oldValue == null || oldValue === ""));

    if (
        !options?.skipLinkValidation &&
        isLinkFieldtype(column.fieldtype) &&
        !isIgnoreLinkValidation(store, column)
    ) {
        if (isEmptyFieldValue(newValue)) {
            if (column.fieldname) {
                nextFetchToken(row, column.fieldname);
            }
            finalizeCommittedCellValue(store, bus, rowIndex, colIndex, row, column, oldValue, newValue, options);
            return true;
        }

        if (!changed) {
            return true;
        }

        const targetDoctype = resolveLinkDoctype(store, row, column);
        if (!targetDoctype && column.fieldtype === "Dynamic Link") {
            if (!options?.silentValidation) {
                store.tableInstance?.showAlert(formatMissingDynamicDoctypeMessage(column), "red", 4);
            }
            return false;
        }

        if (targetDoctype && canCallValidateLinkRpc()) {
            validateAndCommitLinkCell(
                store,
                bus,
                rowIndex,
                colIndex,
                row,
                column,
                oldValue,
                newValue,
                targetDoctype,
                options
            );
            return true;
        }
    }

    finalizeCommittedCellValue(store, bus, rowIndex, colIndex, row, column, oldValue, newValue, options);
    return true;
}

const OVERLAY_VIEWPORT_PAD = 12;

function getViewportBounds(): { vw: number; vh: number } {
    const docEl = typeof document !== "undefined" ? document.documentElement : null;
    const vw = Math.min(
        window.innerWidth || Infinity,
        docEl?.clientWidth || Infinity
    );
    const vh = Math.min(
        window.innerHeight || Infinity,
        docEl?.clientHeight || Infinity
    );
    return {
        vw: Number.isFinite(vw) ? vw : 1024,
        vh: Number.isFinite(vh) ? vh : 768,
    };
}

function positionOverlayOverCell(overlay: HTMLElement, td: HTMLElement, minWidth = 160): void {
    const rect = td.getBoundingClientRect();
    const { vw, vh } = getViewportBounds();
    const pad = OVERLAY_VIEWPORT_PAD;
    const maxAvailWidth = Math.max(120, vw - pad * 2);
    let width = Math.min(Math.max(rect.width, minWidth), maxAvailWidth);

    let left: number;
    if (rect.left >= pad && rect.left + width <= vw - pad) {
        left = rect.left;
    } else if (rect.right <= vw - pad && rect.right - width >= pad) {
        left = rect.right - width;
    } else {
        left = Math.max(pad, Math.min(rect.left, vw - width - pad));
        width = Math.min(width, Math.max(120, vw - pad - left));
    }

    const maxAvailHeight = Math.max(80, vh - pad * 2);
    const measuredHeight = overlay.offsetHeight || rect.height;
    let top = rect.top;
    if (top + measuredHeight > vh - pad) {
        const flippedTop = rect.bottom - measuredHeight;
        top = flippedTop >= pad ? flippedTop : Math.max(pad, vh - measuredHeight - pad);
    }
    top = Math.max(pad, top);

    overlay.style.left = `${Math.round(left)}px`;
    overlay.style.top = `${Math.round(top)}px`;
    overlay.style.width = `${Math.round(width)}px`;
    overlay.style.maxWidth = `${Math.round(maxAvailWidth)}px`;
    overlay.style.maxHeight = `${Math.round(maxAvailHeight)}px`;
    overlay.style.minHeight = `${rect.height}px`;
}

function isCellVisibleForOverlay(store: TableStore, td: HTMLElement): boolean {
    if (!td.isConnected) return false;
    const rect = td.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return false;
    if (rect.bottom <= 0 || rect.top >= window.innerHeight || rect.right <= 0 || rect.left >= window.innerWidth) {
        return false;
    }
    const tbodyRect = store.tbody?.getBoundingClientRect();
    if (tbodyRect && tbodyRect.width > 0 && tbodyRect.height > 0) {
        if (
            rect.bottom <= tbodyRect.top ||
            rect.top >= tbodyRect.bottom ||
            rect.right <= tbodyRect.left ||
            rect.left >= tbodyRect.right
        ) {
            return false;
        }
    }
    return true;
}

function attachEditScrollTracker(
    store: TableStore,
    td: HTMLElement,
    overlay: HTMLElement,
    reposition: () => void,
    isFinished: () => boolean
): () => void {
    const update = (e?: Event) => {
        if (isFinished()) return;
        const target = e?.target as HTMLElement | null;
        if (
            target &&
            target instanceof Node &&
            (overlay.contains(target) ||
                (target instanceof Element &&
                    (target.closest(".datepicker") ||
                        target.closest(".datepickers-container") ||
                        target.closest(".awesomplete") ||
                        target.closest(".popover") ||
                        target.closest(".ql-mention-list-container"))))
        ) {
            return;
        }
        if (!isCellVisibleForOverlay(store, td)) {
            overlay.style.visibility = "hidden";
            overlay.style.pointerEvents = "none";
            return;
        }
        overlay.style.visibility = "";
        overlay.style.pointerEvents = "";
        reposition();
    };

    window.addEventListener("scroll", update, { capture: true, passive: true });
    window.addEventListener("resize", update, { passive: true });

    return () => {
        window.removeEventListener("scroll", update, true);
        window.removeEventListener("resize", update);
    };
}

function moveToNextEditableCell(
    store: TableStore,
    bus: EventBus,
    fromRow: number,
    fromCol: number,
    rowDelta: number,
    colDelta: number
): void {
    const rows = store.originalData;
    const cols = store.columns;
    if (!rows.length || !cols.length) return;

    if (colDelta !== 0) {
        let r = fromRow;
        let c = fromCol + colDelta;
        const totalSteps = rows.length * cols.length;
        for (let step = 0; step < totalSteps; step++) {
            if (c >= cols.length) {
                c = 0;
                r++;
            } else if (c < 0) {
                c = cols.length - 1;
                r--;
            }
            if (r < 0 || r >= rows.length) break;

            const row = rows[r];
            const tr = row?.__tr as HTMLElement | undefined;
            if (tr && tr.style.display !== "none" && store.isCellEditable(row, cols[c], r)) {
                store._selection = { anchorRow: r, anchorCol: c, focusRow: r, focusCol: c };
                bus.emit(EVENTS.SELECTION_CHANGE);
                startCellEdit(store, bus, r, c);
                return;
            }
            c += colDelta;
        }
        return;
    }

    if (rowDelta !== 0) {
        let r = fromRow + rowDelta;
        while (r >= 0 && r < rows.length) {
            const row = rows[r];
            const tr = row?.__tr as HTMLElement | undefined;
            if (tr && tr.style.display !== "none") {
                store._selection = { anchorRow: r, anchorCol: fromCol, focusRow: r, focusCol: fromCol };
                bus.emit(EVENTS.SELECTION_CHANGE);
                store.table?.focus({ preventScroll: true });
                return;
            }
            r += rowDelta;
        }
    }
}

export function startCellEdit(
    store: TableStore,
    bus: EventBus,
    rowIndex: number,
    colIndex: number,
    initialKey?: string
): void {
    store._contextMenu?.hide_menu();
    if (store._activeEdit) {
        if (store._activeEdit.rowIndex === rowIndex && store._activeEdit.colIndex === colIndex) {
            store._activeEdit.inputEl?.focus();
            return;
        }
        const ok = commitCellEdit(store, bus);
        if (!ok) return;
    }

    const row = store.originalData[rowIndex];
    const column = store.columns[colIndex];
    const tr = row?.__tr as HTMLElement | undefined;
    const td = tr?.children[colIndex] as HTMLElement | undefined;
    if (!row || !column || !td) return;

    if (!store.isCellEditable(row, column, rowIndex)) return;

    if (column.fieldtype === "Check") {
        const nextVal = isChecked(row[column.fieldname]) ? 0 : 1;
        applyCommittedCellValue(store, bus, rowIndex, colIndex, nextVal);
        return;
    }

    const oldValue = row[column.fieldname];
    const fieldtype = column.fieldtype || "Data";

    const editState: ActiveEditState = {
        rowIndex,
        colIndex,
        row,
        column,
        td,
        oldValue,
    };
    store._activeEdit = editState;
    td.classList.add("my-child-table-cell-editing");

    bus.emit(EVENTS.CELL_EDIT_START, { rowIndex, colIndex, row, column });

    const hasFrappeMakeControl =
        typeof frappe !== "undefined" &&
        typeof frappe?.ui?.form?.make_control === "function";

    if (hasFrappeMakeControl && FRAPPE_RICH_OVERLAY_FIELDTYPES.has(fieldtype)) {
        mountFrappeRichOverlayEditor(store, bus, editState, initialKey);
        return;
    }

    if (hasFrappeMakeControl && FRAPPE_OVERLAY_FIELDTYPES.has(fieldtype)) {
        mountFrappeOverlayEditor(store, bus, editState, initialKey);
        return;
    }

    if (hasFrappeMakeControl && FRAPPE_INLINE_FIELDTYPES.has(fieldtype)) {
        mountFrappeInlineEditor(store, bus, editState, initialKey);
        return;
    }

    if (MULTILINE_FIELDTYPES.has(fieldtype)) {
        mountTextareaOverlayEditor(store, bus, editState, initialKey);
        return;
    }

    if (fieldtype === "Select") {
        mountInlineSelectEditor(store, bus, editState);
        return;
    }

    mountInlineInputEditor(store, bus, editState, initialKey);
}

function cleanupActiveEdit(store: TableStore): ActiveEditState | null {
    const edit = store._activeEdit;
    if (!edit) return null;
    store._activeEdit = null;
    edit.td.classList.remove("my-child-table-cell-editing");
    if (typeof edit.cleanup === "function") {
        try {
            edit.cleanup();
        } catch {
            // ignore cleanup errors
        }
    }
    if (edit.overlayEl) {
        edit.overlayEl.remove();
        edit.overlayEl = null;
    }
    return edit;
}

export function readFrappeControlValue(
    control: any,
    inputEl: HTMLElement | null | undefined,
    fieldtype: string
): any {
    if (fieldtype === "Text Editor") {
        if (control?.quill) {
            const hasText = Boolean(control.quill.getText().trim());
            const hasRichNode = Boolean(
                control.quill.root.querySelector("img, table, pre, blockquote, hr, ul, ol, iframe, video")
            );
            if (!hasText && !hasRichNode) {
                return "";
            }
        }
        if (typeof control?.get_value === "function") {
            return control.get_value();
        }
        if (typeof control?.get_input_value === "function") {
            return control.get_input_value();
        }
    }

    if (["Code", "JSON", "Markdown Editor", "HTML Editor"].includes(fieldtype)) {
        if (control?.editor) {
            return typeof control.get_value === "function"
                ? control.get_value()
                : control.get_input_value?.();
        }
        return control?.value ?? "";
    }

    if (fieldtype === "Barcode") {
        const val = typeof control?.get_value === "function" ? control.get_value() : control?.value;
        if (val != null && val !== "") {
            return val;
        }
        const rawInput =
            typeof control?.get_input_value === "function"
                ? control.get_input_value()
                : inputEl && "value" in inputEl
                ? (inputEl as HTMLInputElement).value
                : "";
        return rawInput ?? "";
    }

    if (["Check", "Rating", "Attach", "Attach Image", "Signature", "Geolocation"].includes(fieldtype)) {
        if (typeof control?.get_value === "function") {
            const val = control.get_value();
            return val == null ? "" : val;
        }
        return control?.value ?? "";
    }

    if (fieldtype === "Duration") {
        const inputText = inputEl && "value" in inputEl ? (inputEl as HTMLInputElement).value.trim() : "";
        if (inputText === "" && (control?.value === "" || control?.value == null)) {
            return null;
        }
        if (typeof control?.get_value === "function") {
            return control.get_value();
        }
        return control?.value ?? null;
    }

    if (fieldtype === "Phone") {
        const raw = inputEl && "value" in inputEl ? (inputEl as HTMLInputElement).value.trim() : "";
        if (!raw) return "";
        const isd = control?.$isd?.text?.()?.trim?.();
        if (isd && !raw.includes("-")) {
            return `${isd}-${raw}`;
        }
        if (typeof control?.get_value === "function") {
            return control.get_value() || raw;
        }
        return raw;
    }

    if (fieldtype === "Autocomplete") {
        if (typeof control?.get_input_value === "function") {
            return control.get_input_value();
        }
        if (inputEl && "value" in inputEl) return (inputEl as HTMLInputElement).value;
    }

    if (fieldtype === "Table" || fieldtype === "Table MultiSelect") {
        if (Array.isArray(control?.rows)) return control.rows;
        if (typeof control?.grid?.get_data === "function") return control.grid.get_data();
        if (typeof control?.get_value === "function") return control.get_value();
        return [];
    }

    if (fieldtype === "Color" || fieldtype === "Icon") {
        if (inputEl && "value" in inputEl) return (inputEl as HTMLInputElement).value;
        return typeof control?.get_value === "function" ? control.get_value() : undefined;
    }

    if (["Date", "Datetime", "Time"].includes(fieldtype)) {
        const raw =
            typeof control?.get_input_value === "function"
                ? control.get_input_value()
                : inputEl && "value" in inputEl
                ? (inputEl as HTMLInputElement).value
                : "";
        if (!raw || raw === "Invalid date") return "";
        if (typeof control?.parse === "function") {
            const parsed = control.parse(raw);
            if (!parsed || parsed === "Invalid date") return "";
            return parsed;
        }
        return raw;
    }

    if (fieldtype === "Link" || fieldtype === "Dynamic Link") {
        if (typeof control?.get_input_value === "function") {
            return control.get_input_value();
        }
        if (inputEl && "value" in inputEl) return (inputEl as HTMLInputElement).value;
        return undefined;
    }

    const rawInput =
        typeof control?.get_input_value === "function"
            ? control.get_input_value()
            : typeof control?.get_value === "function"
            ? control.get_value()
            : inputEl && "value" in inputEl
            ? (inputEl as HTMLInputElement).value
            : undefined;

    if (NUMERIC_FIELDTYPES.has(fieldtype)) {
        if (rawInput == null || String(rawInput).trim() === "") return null;
        if (typeof control?.parse === "function") {
            const parsed = control.parse(rawInput);
            if (parsed != null && !Number.isNaN(parsed)) {
                return parsed;
            }
        }
    }

    return rawInput;
}

export function commitCellEdit(store: TableStore, bus: EventBus, nextRawValue?: any): boolean {
    const edit = store._activeEdit;
    if (!edit || edit.committing) return true;
    edit.committing = true;

    let rawValue = nextRawValue;
    if (rawValue === undefined) {
        if (edit.control) {
            rawValue = readFrappeControlValue(edit.control, edit.inputEl, edit.column.fieldtype || "Data");
        } else if (edit.inputEl && "value" in edit.inputEl) {
            rawValue = (edit.inputEl as HTMLInputElement).value;
        }
    }

    const { rowIndex, colIndex, row, column } = edit;
    cleanupActiveEdit(store);

    let deferredAsyncValidation = false;
    const applied = applyCommittedCellValue(store, bus, rowIndex, colIndex, rawValue, {
        onAsyncLinkValidation: () => {
            deferredAsyncValidation = true;
        },
        onLinkValidated: (valid, resolvedValue) => {
            if (!valid) return;
            const liveRowIndex = store.originalData.indexOf(row);
            const liveColIndex = store.columns.indexOf(column);
            bus.emit(EVENTS.CELL_EDIT_COMMIT, {
                rowIndex: liveRowIndex >= 0 ? liveRowIndex : rowIndex,
                colIndex: liveColIndex >= 0 ? liveColIndex : colIndex,
                row,
                column,
                value: resolvedValue,
            });
        },
    });
    if (!applied) {
        refreshCell(store, rowIndex, colIndex);
        return false;
    }

    if (!deferredAsyncValidation) {
        bus.emit(EVENTS.CELL_EDIT_COMMIT, { rowIndex, colIndex, row, column, value: row[column.fieldname] });
    }
    return true;
}

export function cancelCellEdit(store: TableStore, bus: EventBus): void {
    const edit = cleanupActiveEdit(store);
    if (!edit) return;
    refreshCell(store, edit.rowIndex, edit.colIndex);
    bus.emit(EVENTS.CELL_EDIT_CANCEL, {
        rowIndex: edit.rowIndex,
        colIndex: edit.colIndex,
        row: edit.row,
        column: edit.column,
    });
    store.table?.focus({ preventScroll: true });
}

function mountInlineInputEditor(
    store: TableStore,
    bus: EventBus,
    edit: ActiveEditState,
    initialKey?: string
): void {
    const { td, column, oldValue, rowIndex, colIndex } = edit;
    const ft = column.fieldtype || "Data";

    const input = document.createElement("input");
    input.className = "my-child-table-cell-input";

    if (NUMERIC_FIELDTYPES.has(ft)) {
        input.type = "text";
        input.inputMode = ft === "Int" ? "numeric" : "decimal";
    } else if (ft === "Date") {
        input.type = "date";
    } else if (ft === "Datetime") {
        input.type = "datetime-local";
    } else if (ft === "Time") {
        input.type = "time";
    } else {
        input.type = "text";
    }

    const placeholder = getColumnPlaceholder(column);
    if (placeholder) input.placeholder = placeholder;

    const startText = initialKey != null ? initialKey : oldValue == null ? "" : String(oldValue);
    input.value = startText;

    td.replaceChildren(input);
    edit.inputEl = input;

    let finished = false;
    const onBlur = () => {
        if (finished) return;
        finished = true;
        commitCellEdit(store, bus, input.value);
    };
    const onKeyDown = (e: KeyboardEvent) => {
        e.stopPropagation();
        if (e.key === "Escape") {
            e.preventDefault();
            finished = true;
            cancelCellEdit(store, bus);
        } else if (e.key === "Enter") {
            e.preventDefault();
            finished = true;
            if (commitCellEdit(store, bus, input.value)) {
                moveToNextEditableCell(store, bus, rowIndex, colIndex, e.shiftKey ? -1 : 1, 0);
            }
        } else if (e.key === "Tab") {
            e.preventDefault();
            finished = true;
            if (commitCellEdit(store, bus, input.value)) {
                moveToNextEditableCell(store, bus, rowIndex, colIndex, 0, e.shiftKey ? -1 : 1);
            }
        }
    };

    input.addEventListener("blur", onBlur);
    input.addEventListener("keydown", onKeyDown);
    input.addEventListener("mousedown", (e) => e.stopPropagation());

    edit.cleanup = () => {
        input.removeEventListener("blur", onBlur);
        input.removeEventListener("keydown", onKeyDown);
        input.remove();
    };

    input.focus();
    if (initialKey == null && input.type === "text") {
        input.select();
    } else if (initialKey != null && input.type === "text") {
        const len = input.value.length;
        input.setSelectionRange(len, len);
    }
}

function positionSelectMenu(menu: HTMLElement, td: HTMLElement): void {
    const rect = td.getBoundingClientRect();
    const minWidth = Math.max(Math.round(rect.width), 168);
    menu.style.minWidth = `${minWidth}px`;
    menu.style.maxWidth = `${Math.min(Math.max(minWidth + 80, 260), window.innerWidth - 16)}px`;

    const menuRect = menu.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let top = rect.bottom + 3;
    let left = rect.left;

    if (top + menuRect.height > vh - 8 && rect.top - menuRect.height - 3 >= 8) {
        top = rect.top - menuRect.height - 3;
    } else if (top + menuRect.height > vh - 8) {
        top = Math.max(8, vh - menuRect.height - 8);
    }

    if (left + menuRect.width > vw - 8) {
        left = Math.max(8, vw - menuRect.width - 8);
    }

    menu.style.top = `${Math.round(top)}px`;
    menu.style.left = `${Math.round(left)}px`;
}

function mountInlineSelectEditor(store: TableStore, bus: EventBus, edit: ActiveEditState): void {
    const { td, column, oldValue, rowIndex, colIndex } = edit;

    const rawOpts = parseSelectOptions(column.options);
    const currentStr = oldValue == null ? "" : String(oldValue);
    const hasBlankOption = rawOpts.some((o) => o.value === "");
    const opts: SelectOptionItem[] = rawOpts.filter((o) => o.value !== "");

    if (currentStr !== "" && !opts.some((o) => o.value === currentStr)) {
        opts.unshift({ value: currentStr, label: currentStr });
    }

    const cellPill = td.querySelector(".my-child-table-select-pill") as HTMLElement | null;
    if (cellPill) {
        cellPill.classList.add("is-open");
    }

    const menu = document.createElement("div");
    menu.className = "my-child-table-select-menu";
    menu.setAttribute("role", "listbox");
    menu.tabIndex = -1;

    let searchInput: HTMLInputElement | null = null;
    if (opts.length > 8) {
        const searchWrap = document.createElement("div");
        searchWrap.className = "my-child-table-select-search-wrap";
        searchInput = document.createElement("input");
        searchInput.type = "text";
        searchInput.className = "my-child-table-select-search";
        searchInput.placeholder = typeof __ === "function" ? __("Search...") : "Search...";
        searchWrap.appendChild(searchInput);
        menu.appendChild(searchWrap);
    }

    const listEl = document.createElement("div");
    listEl.className = "my-child-table-select-menu-list";
    menu.appendChild(listEl);

    const showClear = hasBlankOption || currentStr !== "";
    const showColorsBtn = opts.length > 0;
    let footerEl: HTMLElement | null = null;
    if (showClear || showColorsBtn) {
        footerEl = document.createElement("div");
        footerEl.className = "my-child-table-select-menu-footer";

        if (showClear) {
            const clearBtn = document.createElement("div");
            clearBtn.className = "my-child-table-select-option my-child-table-select-option-clear";
            clearBtn.dataset.value = "";
            clearBtn.textContent = typeof __ === "function" ? __("Clear") : "Clear";
            clearBtn.addEventListener("mousedown", (e) => {
                e.preventDefault();
                e.stopPropagation();
            });
            clearBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                selectAndCommit("", false);
            });
            footerEl.appendChild(clearBtn);
        }

        if (showColorsBtn) {
            const colorsBtn = document.createElement("div");
            colorsBtn.className = "my-child-table-select-option my-child-table-select-option-colors";
            colorsBtn.textContent = typeof __ === "function" ? __("Option colors") : "Option colors";
            colorsBtn.addEventListener("mousedown", (e) => {
                e.preventDefault();
                e.stopPropagation();
            });
            colorsBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                if (finished) return;
                finished = true;
                cancelCellEdit(store, bus);
                openSelectOptionColorsPopover(store, bus, column, td);
            });
            footerEl.appendChild(colorsBtn);
        }

        menu.appendChild(footerEl);
    }

    let visibleEntries: { opt: SelectOptionItem; el: HTMLElement }[] = [];
    let focusedIdx = -1;
    let finished = false;
    let outsideTimer: number | null = null;

    const focusOptionAt = (idx: number) => {
        if (visibleEntries.length === 0) {
            focusedIdx = -1;
            return;
        }
        const bounded = ((idx % visibleEntries.length) + visibleEntries.length) % visibleEntries.length;
        visibleEntries.forEach((entry, i) => {
            entry.el.classList.toggle("is-focused", i === bounded);
        });
        focusedIdx = bounded;
        visibleEntries[bounded].el.scrollIntoView({ block: "nearest" });
    };

    const selectAndCommit = (val: string, moveDirection?: "down" | "right" | "left" | false) => {
        if (finished) return;
        finished = true;
        if (commitCellEdit(store, bus, val)) {
            if (moveDirection === "down") {
                moveToNextEditableCell(store, bus, rowIndex, colIndex, 1, 0);
            } else if (moveDirection === "right") {
                moveToNextEditableCell(store, bus, rowIndex, colIndex, 0, 1);
            } else if (moveDirection === "left") {
                moveToNextEditableCell(store, bus, rowIndex, colIndex, 0, -1);
            } else {
                store.table?.focus({ preventScroll: true });
            }
        }
    };

    const renderOptions = (filterText: string = "") => {
        listEl.innerHTML = "";
        visibleEntries = [];
        const needle = filterText.trim().toLowerCase();
        const filtered = needle
            ? opts.filter(
                  (o) =>
                      o.label.toLowerCase().includes(needle) ||
                      o.value.toLowerCase().includes(needle)
              )
            : opts;

        if (filtered.length === 0) {
            const emptyMsg = document.createElement("div");
            emptyMsg.className = "my-child-table-select-empty-msg";
            emptyMsg.textContent = typeof __ === "function" ? __("No matching options") : "No matching options";
            listEl.appendChild(emptyMsg);
            focusedIdx = -1;
            return;
        }

        let initialFocus = 0;
        filtered.forEach((opt, i) => {
            const rowEl = document.createElement("div");
            rowEl.className = "my-child-table-select-option";
            rowEl.setAttribute("role", "option");
            const isSelected = opt.value === currentStr;
            rowEl.setAttribute("aria-selected", isSelected ? "true" : "false");
            if (isSelected) {
                rowEl.classList.add("is-selected");
                initialFocus = i;
            }

            const pill = document.createElement("span");
            pill.className = "my-child-table-select-menu-pill";
            const colors = getSelectPillColors(column, opt.value, rawOpts);
            pill.style.backgroundColor = colors.bg;
            pill.style.color = colors.color;
            pill.textContent = opt.label;
            rowEl.appendChild(pill);

            if (isSelected) {
                const check = document.createElement("span");
                check.className = "my-child-table-select-option-check";
                check.setAttribute("aria-hidden", "true");
                check.textContent = "✓";
                rowEl.appendChild(check);
            }

            rowEl.addEventListener("mouseenter", () => {
                focusOptionAt(i);
            });
            rowEl.addEventListener("mousedown", (e) => {
                e.preventDefault();
                e.stopPropagation();
            });
            rowEl.addEventListener("click", (e) => {
                e.stopPropagation();
                selectAndCommit(opt.value, false);
            });

            listEl.appendChild(rowEl);
            visibleEntries.push({ opt, el: rowEl });
        });

        focusOptionAt(initialFocus);
    };

    renderOptions("");
    document.body.appendChild(menu);
    positionSelectMenu(menu, td);
    edit.overlayEl = menu;
    edit.inputEl = searchInput || menu;

    if (searchInput) {
        searchInput.addEventListener("input", () => {
            renderOptions(searchInput?.value || "");
        });
    }

    const onKeyDown = (e: KeyboardEvent) => {
        e.stopPropagation();
        if (e.key === "Escape") {
            e.preventDefault();
            finished = true;
            cancelCellEdit(store, bus);
            store.table?.focus({ preventScroll: true });
            return;
        }
        if (e.key === "ArrowDown") {
            e.preventDefault();
            focusOptionAt(focusedIdx + 1);
            return;
        }
        if (e.key === "ArrowUp") {
            e.preventDefault();
            focusOptionAt(focusedIdx - 1);
            return;
        }
        if (e.key === "Home") {
            e.preventDefault();
            focusOptionAt(0);
            return;
        }
        if (e.key === "End") {
            e.preventDefault();
            focusOptionAt(visibleEntries.length - 1);
            return;
        }
        if (e.key === "Enter") {
            e.preventDefault();
            const picked = focusedIdx >= 0 ? visibleEntries[focusedIdx]?.opt.value : currentStr;
            selectAndCommit(picked ?? currentStr, "down");
            return;
        }
        if (e.key === "Tab") {
            e.preventDefault();
            const picked = focusedIdx >= 0 ? visibleEntries[focusedIdx]?.opt.value : currentStr;
            selectAndCommit(picked ?? currentStr, e.shiftKey ? "left" : "right");
            return;
        }
        if ((e.key === "Delete" || e.key === "Backspace") && !searchInput) {
            e.preventDefault();
            selectAndCommit("", false);
            return;
        }
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && !searchInput) {
            const ch = e.key.toLowerCase();
            const start = focusedIdx >= 0 ? focusedIdx + 1 : 0;
            for (let offset = 0; offset < visibleEntries.length; offset++) {
                const idx = (start + offset) % visibleEntries.length;
                if (visibleEntries[idx].opt.label.toLowerCase().startsWith(ch)) {
                    focusOptionAt(idx);
                    break;
                }
            }
        }
    };

    const onOutsideMouseDown = (e: MouseEvent) => {
        if (finished) return;
        const target = e.target as Node | null;
        if (target && (menu.contains(target) || td.contains(target))) return;
        finished = true;
        cancelCellEdit(store, bus);
    };

    const detachScrollTracker = attachEditScrollTracker(
        store,
        td,
        menu,
        () => positionSelectMenu(menu, td),
        () => finished
    );

    menu.addEventListener("keydown", onKeyDown);
    outsideTimer = window.setTimeout(() => {
        if (!finished) {
            document.addEventListener("mousedown", onOutsideMouseDown, true);
        }
    }, 0);

    edit.cleanup = () => {
        finished = true;
        if (outsideTimer != null) {
            window.clearTimeout(outsideTimer);
            outsideTimer = null;
        }
        if (cellPill) {
            cellPill.classList.remove("is-open");
        }
        menu.removeEventListener("keydown", onKeyDown);
        document.removeEventListener("mousedown", onOutsideMouseDown, true);
        detachScrollTracker();
        menu.remove();
    };

    if (searchInput) {
        searchInput.focus({ preventScroll: true });
    } else {
        menu.focus({ preventScroll: true });
    }
}

function mountTextareaOverlayEditor(
    store: TableStore,
    bus: EventBus,
    edit: ActiveEditState,
    initialKey?: string
): void {
    const { td, oldValue, rowIndex, colIndex } = edit;

    const overlay = document.createElement("div");
    overlay.className = "my-child-table-editor-overlay my-child-table-editor-overlay-textarea";
    positionOverlayOverCell(overlay, td, 220);

    const textarea = document.createElement("textarea");
    textarea.className = "my-child-table-cell-textarea";
    textarea.value = initialKey != null ? initialKey : oldValue == null ? "" : String(oldValue);

    overlay.appendChild(textarea);
    document.body.appendChild(overlay);
    edit.overlayEl = overlay;
    edit.inputEl = textarea;

    let finished = false;
    const onOutsidePointerDown = (e: PointerEvent) => {
        if (finished) return;
        const target = e.target as Node | null;
        if (target && overlay.contains(target)) return;
        finished = true;
        commitCellEdit(store, bus, textarea.value);
    };
    const detachScrollTracker = attachEditScrollTracker(
        store,
        td,
        overlay,
        () => positionOverlayOverCell(overlay, td, 220),
        () => finished
    );
    const onKeyDown = (e: KeyboardEvent) => {
        e.stopPropagation();
        if (e.key === "Escape") {
            e.preventDefault();
            finished = true;
            cancelCellEdit(store, bus);
        } else if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            finished = true;
            if (commitCellEdit(store, bus, textarea.value)) {
                moveToNextEditableCell(store, bus, rowIndex, colIndex, 1, 0);
            }
        } else if (e.key === "Tab") {
            e.preventDefault();
            finished = true;
            if (commitCellEdit(store, bus, textarea.value)) {
                moveToNextEditableCell(store, bus, rowIndex, colIndex, 0, e.shiftKey ? -1 : 1);
            }
        }
    };

    textarea.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onOutsidePointerDown, true);

    edit.cleanup = () => {
        finished = true;
        textarea.removeEventListener("keydown", onKeyDown);
        document.removeEventListener("pointerdown", onOutsidePointerDown, true);
        detachScrollTracker();
    };

    textarea.focus();
    if (initialKey == null) textarea.select();
}

function positionRichOverlayOverCell(overlay: HTMLElement, td: HTMLElement, minWidth: number): void {
    const rect = td.getBoundingClientRect();
    const { vw, vh } = getViewportBounds();
    const pad = OVERLAY_VIEWPORT_PAD;
    const maxAvailWidth = Math.max(200, vw - pad * 2);
    let width = Math.min(Math.max(rect.width, minWidth), maxAvailWidth);

    let left: number;
    if (rect.left >= pad && rect.left + width <= vw - pad) {
        left = rect.left;
    } else if (rect.right <= vw - pad && rect.right - width >= pad) {
        left = rect.right - width;
    } else {
        left = Math.max(pad, Math.min(rect.left, vw - width - pad));
        width = Math.min(width, Math.max(200, vw - pad - left));
    }

    overlay.style.width = `${Math.round(width)}px`;
    overlay.style.maxWidth = `${Math.round(maxAvailWidth)}px`;

    const maxAvailHeight = Math.max(140, vh - pad * 2);
    overlay.style.maxHeight = `${Math.round(maxAvailHeight)}px`;

    const measuredHeight = Math.min(overlay.offsetHeight || 220, maxAvailHeight);
    let top = rect.top;
    if (top + measuredHeight > vh - pad) {
        const flippedTop = rect.bottom - measuredHeight;
        top = flippedTop >= pad ? flippedTop : Math.max(pad, vh - measuredHeight - pad);
    }
    top = Math.max(pad, top);

    overlay.style.left = `${Math.round(left)}px`;
    overlay.style.top = `${Math.round(top)}px`;
}

function mountFrappeRichOverlayEditor(
    store: TableStore,
    bus: EventBus,
    edit: ActiveEditState,
    initialKey?: string
): void {
    const { td, row, column, oldValue, rowIndex, colIndex } = edit;
    const ft = column.fieldtype || "Text";
    const isPlainTextarea = MULTILINE_FIELDTYPES.has(ft);
    const minWidth = isPlainTextarea || ft === "Signature" ? 420 : 560;

    const overlay = document.createElement("div");
    overlay.className = "my-child-table-editor-overlay my-child-table-editor-overlay-rich my-child-table-editor-overlay-text-editor";
    overlay.dataset.fieldtype = ft;
    positionRichOverlayOverCell(overlay, td, minWidth);
    document.body.appendChild(overlay);
    edit.overlayEl = overlay;

    const placeholder = getColumnPlaceholder(column);
    const df: Record<string, any> = {
        fieldname: column.fieldname,
        fieldtype: ft,
        options: column.options,
        label: "",
        hidden: 0,
        read_only: 0,
        reqd: isColumnMandatoryForRow(column, row, store.frm) ? 1 : 0,
        max_height: "240px",
        placeholder: placeholder || undefined,
    };

    const control = frappe.ui.form.make_control({
        df,
        parent: overlay,
        render_input: true,
        only_input: false,
        doc: row,
        frm: store.frm || undefined,
    });

    if (control) {
        const isLinkControl = isLinkFieldtype(ft);
        control.validate_and_set_in_model = (val: any) => {
            if (isLinkControl) {
                control.value = val;
                return Promise.resolve(val);
            }
            const validated = typeof control.validate === "function" ? control.validate(val) : val;
            control.value = validated;
            return Promise.resolve(validated);
        };
        control.parse_validate_and_set_in_model = (val: any) => {
            const parsed = typeof control.parse === "function" ? control.parse(val) : val;
            return control.validate_and_set_in_model(parsed);
        };
    }

    if (ft === "Text Editor") {
        if (initialKey != null) {
            if (typeof control?.set_input === "function") control.set_input("");
            if (control?.quill) {
                control.quill.setText(initialKey, "silent");
                control.quill.setSelection(initialKey.length, 0, "silent");
            }
        } else if (typeof control?.set_input === "function") {
            control.set_input(oldValue ?? "");
        }
    } else if (isPlainTextarea) {
        const ta = (control?.input || control?.$input?.get(0) || overlay.querySelector("textarea")) as HTMLTextAreaElement | null;
        if (initialKey != null && ta) {
            ta.value = initialKey;
        } else if (typeof control?.set_input === "function") {
            control.set_input(oldValue ?? "");
        } else if (ta) {
            ta.value = oldValue == null ? "" : String(oldValue);
        }
    } else if (ft === "Geolocation") {
        if (typeof control?.set_input === "function") {
            control.set_input(oldValue ?? "");
        }
        if (control?.disp_area) {
            control.disp_area.style.display = "block";
            control.set_disp_area?.(oldValue ?? "");
            if (!control.map && typeof control.make_map === "function") {
                try {
                    control.make_map(oldValue ?? "");
                } catch {
                    // ignore if Leaflet isn't loaded
                }
            }
        }
    } else if (typeof control?.set_input === "function") {
        const initVal = initialKey != null ? initialKey : oldValue ?? "";
        control.set_input(initVal);
    }

    if (control) {
        control.value = oldValue ?? "";
    }

    const focusTarget = (control?.quill?.root ||
        control?.input ||
        control?.$input?.get(0) ||
        overlay.querySelector(".ql-editor, textarea, input")) as HTMLElement | null;
    edit.control = control;
    edit.inputEl = focusTarget || overlay;

    positionRichOverlayOverCell(overlay, td, minWidth);

    let finished = false;
    const readControlValue = () => readFrappeControlValue(control, focusTarget, ft);

    const onOutsidePointerDown = (e: PointerEvent) => {
        if (finished) return;
        const target = e.target as HTMLElement | null;
        if (!target) return;
        if (overlay.contains(target)) return;
        if (
            target.closest(".ql-tooltip") ||
            target.closest(".ql-mention-list-container") ||
            target.closest(".popover") ||
            target.closest(".modal") ||
            target.closest(".modal-backdrop")
        ) {
            return;
        }
        finished = true;
        commitCellEdit(store, bus, readControlValue());
    };

    const detachScrollTracker = attachEditScrollTracker(
        store,
        td,
        overlay,
        () => positionRichOverlayOverCell(overlay, td, minWidth),
        () => finished
    );

    const onKeyDown = (e: KeyboardEvent) => {
        e.stopPropagation();
        if (e.key === "Escape") {
            e.preventDefault();
            finished = true;
            cancelCellEdit(store, bus);
            store.table?.focus({ preventScroll: true });
        } else if (e.key === "Tab" && (ft === "Text Editor" || isPlainTextarea)) {
            e.preventDefault();
            finished = true;
            if (commitCellEdit(store, bus, readControlValue())) {
                moveToNextEditableCell(store, bus, rowIndex, colIndex, 0, e.shiftKey ? -1 : 1);
            }
        } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            finished = true;
            if (commitCellEdit(store, bus, readControlValue())) {
                moveToNextEditableCell(store, bus, rowIndex, colIndex, 1, 0);
            }
        }
    };

    overlay.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onOutsidePointerDown, true);

    let richResizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver === "function") {
        richResizeObserver = new ResizeObserver(() => {
            if (!finished) {
                positionRichOverlayOverCell(overlay, td, minWidth);
            }
        });
        richResizeObserver.observe(overlay);
    }

    edit.cleanup = () => {
        finished = true;
        richResizeObserver?.disconnect();
        richResizeObserver = null;
        overlay.removeEventListener("keydown", onKeyDown);
        document.removeEventListener("pointerdown", onOutsidePointerDown, true);
        detachScrollTracker();
        control?.$wrapper?.remove?.();
    };

    if (typeof control?.set_focus === "function") {
        try {
            control.set_focus();
        } catch {
            focusTarget?.focus();
        }
    } else {
        focusTarget?.focus();
    }
    if (isPlainTextarea && focusTarget && "selectionStart" in focusTarget && initialKey != null) {
        const len = (focusTarget as HTMLTextAreaElement).value.length;
        (focusTarget as HTMLTextAreaElement).setSelectionRange(len, len);
    }
}

function mountFrappeOverlayEditor(
    store: TableStore,
    bus: EventBus,
    edit: ActiveEditState,
    initialKey?: string
): void {
    const { td, row, column, oldValue, rowIndex, colIndex } = edit;
    const ft = column.fieldtype || "Data";
    const overlayMinWidth = ["Attach", "Attach Image", "Duration", "Barcode", "Rating"].includes(ft)
        ? 260
        : 210;

    const overlay = document.createElement("div");
    overlay.className = "my-child-table-editor-overlay";
    overlay.dataset.fieldtype = ft;
    positionOverlayOverCell(overlay, td, overlayMinWidth);
    document.body.appendChild(overlay);
    edit.overlayEl = overlay;

    const placeholder = getColumnPlaceholder(column);
    const liveAllowOnSubmit = isChecked(
        getLiveGridFieldMeta(store.frm, store.fieldname, column.fieldname)?.allow_on_submit
    );
    const df: Record<string, any> = {
        fieldname: column.fieldname,
        fieldtype: ft,
        options: column.options,
        parent: store.child_doctype || row?.doctype || undefined,
        label: "",
        hidden: 0,
        read_only: 0,
        reqd: isColumnMandatoryForRow(column, row, store.frm) ? 1 : 0,
        allow_on_submit: isChecked(column.allow_on_submit) || liveAllowOnSubmit ? 1 : 0,
        permlevel: Number(column.permlevel) || 0,
        placeholder: placeholder || undefined,
    };

    const resolvedQuery = resolveColumnGetQuery(store, column);
    if (resolvedQuery !== undefined && resolvedQuery !== null) {
        df.get_query = resolvedQuery;
    }

    if (ft === "Dynamic Link" && column.options) {
        df.get_options = () => row[column.options];
    }

    const control = frappe.ui.form.make_control({
        df,
        parent: overlay,
        render_input: true,
        only_input: false,
        doc: row,
        frm: store.frm || undefined,
    });

    if (control) {
        if (!control.doctype && (row?.doctype || store.child_doctype)) {
            control.doctype = row?.doctype || store.child_doctype;
        }
        if (!control.docname && row?.name) {
            control.docname = row.name;
        }
        const isLinkControl = isLinkFieldtype(ft);
        control.validate_and_set_in_model = (val: any) => {
            if (isLinkControl) {
                control.value = val;
                return Promise.resolve(val);
            }
            const validated = typeof control.validate === "function" ? control.validate(val) : val;
            control.value = validated;
            return Promise.resolve(validated);
        };
        control.parse_validate_and_set_in_model = (val: any) => {
            const parsed = typeof control.parse === "function" ? control.parse(val) : val;
            return control.validate_and_set_in_model(parsed);
        };
        if (resolvedQuery !== undefined && resolvedQuery !== null && !control.get_query) {
            control.get_query = resolvedQuery;
        }
        if (control.datepicker && typeof control.update_datepicker_position === "function") {
            const origUpdatePos = control.update_datepicker_position.bind(control);
            let adjustingDatepickerPos = false;
            control.update_datepicker_position = () => {
                if (adjustingDatepickerPos) return;
                adjustingDatepickerPos = true;
                try {
                    origUpdatePos();
                    const dp = control.datepicker;
                    const dpEl = dp?.$datepicker?.[0] as HTMLElement | undefined;
                    if (!dpEl) return;
                    const inputRect = (control.input || overlay).getBoundingClientRect();
                    const dpWidth = dpEl.offsetWidth || 260;
                    if (inputRect.left + dpWidth > window.innerWidth - 8) {
                        const currentPos = String(dp.opts?.position || "bottom left");
                        const vertical = currentPos.startsWith("top") ? "top" : "bottom";
                        dp.update("position", `${vertical} right`);
                    }
                } finally {
                    adjustingDatepickerPos = false;
                }
            };
        }
    }

    edit.control = control;

    let finished = false;
    let boundInputEl: HTMLInputElement | null = null;
    let phoneObserver: MutationObserver | null = null;

    const flushActiveDurationBox = () => {
        if (ft !== "Duration") return;
        const active = document.activeElement as HTMLElement | null;
        if (active && active.classList?.contains("duration-input") && overlay.contains(active)) {
            active.dispatchEvent(new Event("change", { bubbles: true }));
        }
    };

    const readControlValue = () => {
        flushActiveDurationBox();
        const activeInput = (boundInputEl || control?.input || control?.$input?.get(0) || overlay.querySelector("input")) as HTMLInputElement | null;
        return readFrappeControlValue(control, activeInput, ft);
    };

    const onSelectComplete = () => {
        if (finished) return;
        setTimeout(() => {
            if (finished) return;
            finished = true;
            commitCellEdit(store, bus, readControlValue());
            store.table?.focus({ preventScroll: true });
        }, 0);
    };

    const onOutsidePointerDown = (e: PointerEvent) => {
        if (finished) return;
        const target = e.target as HTMLElement | null;
        if (!target) return;
        if (overlay.contains(target)) return;
        if (
            target.closest(".datepicker") ||
            target.closest(".datepickers-container") ||
            target.closest(".awesomplete") ||
            target.closest(".popover") ||
            target.closest(".modal") ||
            target.closest(".modal-backdrop")
        ) {
            return;
        }
        finished = true;
        commitCellEdit(store, bus, readControlValue());
    };

    const detachScrollTracker = attachEditScrollTracker(
        store,
        td,
        overlay,
        () => {
            positionOverlayOverCell(overlay, td, overlayMinWidth);
            if (control?.datepicker?.visible) {
                control.update_datepicker_position?.();
            }
        },
        () => finished
    );

    const onKeyDown = (e: KeyboardEvent) => {
        e.stopPropagation();
        if (e.key === "Escape") {
            e.preventDefault();
            finished = true;
            cancelCellEdit(store, bus);
        } else if (e.key === "Tab") {
            e.preventDefault();
            finished = true;
            if (commitCellEdit(store, bus, readControlValue())) {
                moveToNextEditableCell(store, bus, rowIndex, colIndex, 0, e.shiftKey ? -1 : 1);
            }
        } else if (e.key === "Enter") {
            const list = overlay.querySelector('.awesomplete > [role="listbox"]');
            const isMenuOpen = list && !list.hasAttribute("hidden");
            if (isMenuOpen) return;
            if ((e.target as HTMLElement)?.tagName === "BUTTON") return;
            e.preventDefault();
            finished = true;
            if (commitCellEdit(store, bus, readControlValue())) {
                moveToNextEditableCell(store, bus, rowIndex, colIndex, 1, 0);
            }
        }
    };

    const setupInputElement = (el: HTMLInputElement | null, isAsyncPhone: boolean = false) => {
        if (!el || boundInputEl === el) return;
        boundInputEl = el;
        edit.inputEl = el;

        const isButton = el.tagName === "BUTTON";
        if (!isButton) {
            if (placeholder && !el.placeholder) {
                el.placeholder = placeholder;
            }
            if (initialKey != null) {
                el.value = initialKey;
                el.dispatchEvent(new Event("input", { bubbles: true }));
            } else if (!isAsyncPhone) {
                if (typeof control?.set_input === "function") {
                    control.set_input(oldValue ?? "");
                } else {
                    el.value = oldValue == null ? "" : String(oldValue);
                }
            } else if (typeof control?.set_input === "function" && oldValue != null && oldValue !== "") {
                control.set_input(oldValue);
            }
        } else if (typeof control?.set_input === "function") {
            control.set_input(oldValue ?? "");
        }

        el.addEventListener("awesomplete-selectcomplete", onSelectComplete);
        el.addEventListener("keydown", onKeyDown);

        if (!finished) {
            el.focus();
            if (!isButton && initialKey == null && typeof el.select === "function") {
                el.select();
            }
        }
    };

    if (control) {
        control.value = oldValue ?? "";
    }

    const initialInput = (control?.input ||
        control?.$input?.get(0) ||
        overlay.querySelector("input, button")) as HTMLInputElement | null;

    if (initialInput) {
        setupInputElement(initialInput, false);
    } else {
        if (typeof control?.set_input === "function") {
            control.set_input(oldValue ?? "");
        }
        if (ft !== "Phone") {
            overlay.tabIndex = -1;
            overlay.focus({ preventScroll: true });
        }
    }

    positionOverlayOverCell(overlay, td, overlayMinWidth);

    if (ft === "Phone" && !initialInput) {
        phoneObserver = new MutationObserver(() => {
            if (finished) return;
            const asyncInput = (control?.input || overlay.querySelector("input")) as HTMLInputElement | null;
            if (asyncInput) {
                phoneObserver?.disconnect();
                phoneObserver = null;
                setupInputElement(asyncInput, true);
            }
        });
        phoneObserver.observe(overlay, { childList: true, subtree: true });
    }

    overlay.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onOutsidePointerDown, true);

    edit.cleanup = () => {
        finished = true;
        phoneObserver?.disconnect();
        phoneObserver = null;
        if (boundInputEl) {
            boundInputEl.removeEventListener("awesomplete-selectcomplete", onSelectComplete);
            boundInputEl.removeEventListener("keydown", onKeyDown);
        }
        overlay.removeEventListener("keydown", onKeyDown);
        document.removeEventListener("pointerdown", onOutsidePointerDown, true);
        detachScrollTracker();
        if (control?.$wrapper?.popover) {
            try {
                control.$wrapper.popover("hide");
                control.$wrapper.popover("dispose");
            } catch {
                // ignore popover cleanup error
            }
        }
        if (typeof (window as any).$ === "function") {
            (window as any).$("body").off("click.color-popover click.icon-popover click.phone-popover");
            (window as any).$(window).off("hashchange.color-popover hashchange.icon-popover hashchange.phone-popover");
        }
        if (control?.datepicker?.destroy) {
            try {
                control.datepicker.destroy();
            } catch {
                // ignore datepicker cleanup error
            }
        }
        control?.$wrapper?.remove?.();
    };
}

function mountFrappeInlineEditor(
    store: TableStore,
    bus: EventBus,
    edit: ActiveEditState,
    initialKey?: string
): void {
    const { td, row, column, oldValue, rowIndex, colIndex } = edit;
    const ft = column.fieldtype || "Data";

    td.replaceChildren();

    const df: Record<string, any> = {
        fieldname: column.fieldname,
        fieldtype: ft,
        options: column.options,
        label: "",
        hidden: 0,
        read_only: 0,
        reqd: isColumnMandatoryForRow(column, row, store.frm) ? 1 : 0,
        precision: column.precision,
        placeholder: column.placeholder,
        input_class: "input-xs",
    };

    const control = frappe.ui.form.make_control({
        df,
        parent: td,
        render_input: true,
        only_input: true,
        doc: row,
        frm: store.frm || undefined,
    });

    // Prevent Frappe control from mutating row[fieldname] before commitCellEdit compares oldValue
    if (control) {
        control.parse_validate_and_set_in_model = (val: any) => Promise.resolve(val);
    }

    edit.control = control;
    const inputEl = (control.input || control.$input?.get(0) || td.querySelector("input")) as HTMLInputElement | null;
    edit.inputEl = inputEl;

    if (inputEl) {
        if (initialKey != null) {
            inputEl.value = initialKey;
            inputEl.dispatchEvent(new Event("input", { bubbles: true }));
        } else if (typeof control.set_input === "function") {
            control.set_input(oldValue ?? "");
        } else {
            inputEl.value = oldValue == null ? "" : String(oldValue);
        }
    }

    const readControlValue = () => readFrappeControlValue(control, inputEl, ft);

    let finished = false;
    const onBlur = () => {
        if (finished) return;
        finished = true;
        commitCellEdit(store, bus, readControlValue());
    };

    const onKeyDown = (e: KeyboardEvent) => {
        e.stopPropagation();
        if (e.key === "Escape") {
            e.preventDefault();
            finished = true;
            cancelCellEdit(store, bus);
        } else if (e.key === "Enter") {
            e.preventDefault();
            finished = true;
            if (commitCellEdit(store, bus, readControlValue())) {
                moveToNextEditableCell(store, bus, rowIndex, colIndex, e.shiftKey ? -1 : 1, 0);
            }
        } else if (e.key === "Tab") {
            e.preventDefault();
            finished = true;
            if (commitCellEdit(store, bus, readControlValue())) {
                moveToNextEditableCell(store, bus, rowIndex, colIndex, 0, e.shiftKey ? -1 : 1);
            }
        }
    };

    const onMouseDown = (e: MouseEvent) => {
        e.stopPropagation();
    };

    if (inputEl) {
        // Capture phase ensures readControlValue() reads unformatted expressions before ControlData's blur reformatter runs
        inputEl.addEventListener("blur", onBlur, true);
        inputEl.addEventListener("keydown", onKeyDown);
        inputEl.addEventListener("mousedown", onMouseDown);
    }

    edit.cleanup = () => {
        if (inputEl) {
            inputEl.removeEventListener("blur", onBlur, true);
            inputEl.removeEventListener("keydown", onKeyDown);
            inputEl.removeEventListener("mousedown", onMouseDown);
        }
        control?.$wrapper?.remove?.();
        td.querySelectorAll(".frappe-control").forEach((el) => el.remove());
    };

    if (inputEl) {
        inputEl.focus();
        if (initialKey == null) {
            inputEl.select();
        } else {
            const len = inputEl.value.length;
            try {
                inputEl.setSelectionRange(len, len);
                // Defeat ControlInt's focus handler which calls select()
                setTimeout(() => {
                    if (!finished && document.activeElement === inputEl) {
                        inputEl.setSelectionRange(len, len);
                    }
                }, 0);
            } catch {
                // ignore selection errors
            }
        }
    }
}
