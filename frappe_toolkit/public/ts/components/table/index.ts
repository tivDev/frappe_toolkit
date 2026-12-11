import { EasyTable } from "../easy_table/index";

declare const frappe: any;

if (typeof frappe !== "undefined" && frappe.provide) {
    frappe.provide("ditech.ui");
}

if (typeof (window as any).ditech !== "undefined") {
    (window as any).ditech.ui = (window as any).ditech.ui || {};
    (window as any).ditech.ui.EasyTable = EasyTable;
}

export { EasyTable };
export default EasyTable;
