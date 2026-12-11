import { MyChildTable } from "./MyChildTable";
import { BaseTable } from "./base/BaseTable";
import { TableHeaderTable } from "./base/TableHeaderTable";
import { TableDataTable } from "./base/TableDataTable";
import { TableInteractionTable } from "./base/TableInteractionTable";
import { EventBus } from "./bus";
import { TableStore } from "./state/store";
import * as actions from "./state/actions";
import * as constants from "./constants";
import * as formatUtils from "./utils/format";
import * as hierarchyUtils from "./utils/hierarchy";
import * as clipboardUtils from "./utils/clipboard";
import * as headerRenderers from "./renderers/header";
import * as bodyRenderers from "./renderers/body";
import * as editorRenderers from "./renderers/editor";
import * as filterRenderers from "./renderers/filters";
import * as rowModalRenderers from "./renderers/row-modal";
import * as totalRowRenderers from "./renderers/total-row";
import * as renderSubscribers from "./subscribers/render.subscriber";
import * as visibilitySubscribers from "./subscribers/visibility.subscriber";
import * as paginationSubscribers from "./subscribers/pagination.subscriber";
import * as selectionSubscribers from "./subscribers/selection.subscriber";
import * as persistenceSubscribers from "./subscribers/persistence.subscriber";
import * as api from "./api";
import * as types from "./types";

declare const frappe: any;

if (typeof frappe !== "undefined" && frappe.provide) {
    frappe.provide("ditech.ui");
}

if (typeof (window as any) !== "undefined") {
    (window as any).ditech = (window as any).ditech || {};
    (window as any).ditech.ui = (window as any).ditech.ui || {};
    (window as any).ditech.ui.MyChildTable = MyChildTable;
}

export {
    MyChildTable,
    BaseTable,
    TableHeaderTable,
    TableDataTable,
    TableInteractionTable,
    EventBus,
    TableStore,
    actions,
    constants,
    formatUtils,
    hierarchyUtils,
    clipboardUtils,
    headerRenderers,
    bodyRenderers,
    editorRenderers,
    filterRenderers,
    rowModalRenderers,
    totalRowRenderers,
    renderSubscribers,
    visibilitySubscribers,
    paginationSubscribers,
    selectionSubscribers,
    persistenceSubscribers,
    api,
    types,
};

export * from "./api";
export * from "./types";

export default MyChildTable;
