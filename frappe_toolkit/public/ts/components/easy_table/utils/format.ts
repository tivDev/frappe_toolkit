import { TableColumn } from "../types";

declare const render_currency: ((value: any, currency?: string) => string) | undefined;
declare const format_number: ((value: any) => string) | undefined;
declare const format_currency: ((value: any, currency?: string, decimals?: number) => string) | undefined;

export function containsTotal(data: Record<string, any>): boolean {
    if (!data || typeof data !== "object") return false;
    return Object.values(data).includes("Total");
}

export function isChecked(value: any): boolean {
    return value === 1 || value === "1" || value === true;
}

export function normalizeCheck(value: any): "1" | "0" {
    return isChecked(value) ? "1" : "0";
}

export function getOnlyText(value: any): string {
    if (value == null) return "";
    if (typeof window !== "undefined" && typeof (window as any).getOnlyText === "function") {
        return (window as any).getOnlyText(value);
    }
    const str = String(value);
    if (!str.includes("<") && !str.includes("&")) {
        return str;
    }
    const temp = document.createElement("div");
    temp.innerHTML = str;
    return temp.textContent || (temp as any).innerText || "";
}

export function formatCurrency(value: number): string {
    return new Intl.NumberFormat(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(value);
}

let cachedCollator: Intl.Collator | null | undefined = undefined;

export function getCollator(): Intl.Collator | null {
    if (cachedCollator === undefined) {
        try {
            cachedCollator = new Intl.Collator(undefined, {
                numeric: true,
                sensitivity: "base",
            });
        } catch {
            cachedCollator = null;
        }
    }
    return cachedCollator;
}

export function compareValues(
    a: any,
    b: any,
    collator: Intl.Collator | null = getCollator()
): number {
    const aNull = a == null || a === "";
    const bNull = b == null || b === "";
    if (aNull && bNull) return 0;
    if (aNull) return 1;
    if (bNull) return -1;

    const na = typeof a === "number" ? a : parseFloat(a);
    const nb = typeof b === "number" ? b : parseFloat(b);

    const aNum = !isNaN(na) && String(a).trim() !== "";
    const bNum = !isNaN(nb) && String(b).trim() !== "";

    if (aNum && bNum) return na - nb;

    if (collator) return collator.compare(String(a), String(b));

    return String(a).localeCompare(String(b), undefined, {
        numeric: true,
        sensitivity: "base",
    });
}

export function applyCellTooltipText(value: any, column?: TableColumn): string {
    if (column && column.fieldtype === "Check") {
        return isChecked(value) ? "TRUE" : "FALSE";
    }

    if (column && column.fieldtype === "Text Editor") {
        return getOnlyText(value);
    }

    if (value == null) return "";

    if (
        typeof value === "string" ||
        typeof value === "number" ||
        typeof value === "boolean" ||
        typeof value === "bigint"
    ) {
        return String(value);
    }

    if (typeof value === "object") {
        try {
            return JSON.stringify(value);
        } catch {
            return String(value);
        }
    }

    return String(value);
}

export function applyCellTooltip(
    cell: HTMLElement | null,
    value: any,
    column?: TableColumn
): void {
    if (!cell) return;

    let tip = "";

    if (column && column.fieldtype === "Check") {
        tip = isChecked(value) ? "TRUE" : "FALSE";
    } else if (column && column.fieldtype === "Text Editor") {
        tip = getOnlyText(value);
    } else if (value == null) {
        tip = "";
    } else if (typeof value === "string") {
        tip = value;
    } else if (
        typeof value === "number" ||
        typeof value === "boolean" ||
        typeof value === "bigint"
    ) {
        tip = String(value);
    } else if (Array.isArray(value)) {
        tip = value
            .map((item) => applyCellTooltipText(item, column))
            .filter((item) => item !== "")
            .join(", ");
    } else if (typeof value === "object") {
        try {
            tip = JSON.stringify(value);
        } catch {
            tip = String(value);
        }
    } else {
        tip = String(value);
    }

    if (tip === "") {
        cell.removeAttribute("title");
    } else {
        cell.setAttribute("title", tip);
    }
}

export function formatCellValue(
    value: any,
    column?: TableColumn,
    row?: Record<string, any>
): string {
    if (value == null || value === "") {
        return "";
    }

    const fieldtype = column?.fieldtype;
    const options = column?.options;

    switch (fieldtype) {
        case "Currency": {
            const currency =
                (row && options && row[options]) ||
                (typeof cur_frm !== "undefined" && cur_frm?.doc && options && cur_frm.doc[options]) ||
                options;

            if (typeof format_currency === "function") {
                return format_currency(value, currency, column?.precision);
            }
            return `$${formatCurrency(Number(value) || 0)}`;
        }

        case "Percent":
            if (typeof frappe !== "undefined" && frappe.format) {
                return frappe.format(value || 0, {
                    fieldtype: "Percent",
                });
            }
            return `${Number(value) || 0}%`;

        case "Float":
        case "Int":
            if (typeof format_number === "function") {
                return format_number(value || 0);
            }
            return String(value);

        case "Link":
            if (typeof frappe !== "undefined" && frappe.format) {
                return frappe.format(value, {
                    fieldtype: "Link",
                    options: options,
                });
            }
            return String(value);

        case "Check": {
            const checked = isChecked(value);
            return `<input type="checkbox" ${
                checked ? "checked" : ""
            } class="report-check" tabindex="-1" aria-hidden="true">`;
        }

        case "Text Editor":
            return `
            <div class="easy-table-text-editor">
                ${value}
            </div>
        `;

        case "Attach Image":
            if (!value) return "";
            return `
                <a href="${value}" target="_blank" rel="noopener noreferrer" class="easy-table-attach-image">
                    ${value}
                </a>
            `;

        default:
            return String(value);
    }
}
