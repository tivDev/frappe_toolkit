import { TableColumn } from "../types";

declare const frappe: any;
declare const format_number: ((value: any, format?: any, decimals?: any) => string) | undefined;
declare const format_currency: ((value: any, currency?: string, decimals?: number) => string) | undefined;
declare const cur_frm: any;

export function containsTotal(data: Record<string, any>): boolean {
    if (!data || typeof data !== "object") return false;
    return Object.values(data).includes("Total");
}

export function isColumnHidden(col?: Pick<TableColumn, "hidden"> | null): boolean {
    return isChecked(col?.hidden);
}

export function getFirstVisibleColumnIndex(columns: TableColumn[]): number {
    for (let i = 0; i < columns.length; i++) {
        if (!isColumnHidden(columns[i])) return i;
    }
    return columns.length > 0 ? 0 : -1;
}

export function getLastVisibleColumnIndex(columns: TableColumn[]): number {
    for (let i = columns.length - 1; i >= 0; i--) {
        if (!isColumnHidden(columns[i])) return i;
    }
    return columns.length - 1;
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

export function resolveFieldCurrency(
    column?: Partial<TableColumn> | null,
    row?: Record<string, any> | null
): string | undefined {
    const options = typeof column?.options === "string" ? column.options.trim() : "";
    const activeCurFrm = typeof cur_frm !== "undefined" ? cur_frm : undefined;

    if (typeof frappe !== "undefined" && frappe.meta?.get_field_currency) {
        if (
            !options ||
            options.includes(":") ||
            (row && options in row) ||
            (activeCurFrm?.doc && options in activeCurFrm.doc)
        ) {
            return frappe.meta.get_field_currency(column, row || activeCurFrm?.doc);
        }
    }

    const fromRow = row && options ? row[options] : undefined;
    if (fromRow) return String(fromRow);

    const fromFrm = activeCurFrm?.doc && options ? activeCurFrm.doc[options] : undefined;
    if (fromFrm) return String(fromFrm);

    if (options && !options.includes(":")) {
        return options;
    }

    return typeof frappe !== "undefined" ? frappe.boot?.sysdefaults?.currency : undefined;
}

export function resolveColumnGetQuery(store: any, column?: Partial<TableColumn> | null): any {
    if (!column) return undefined;
    if (column.get_query !== undefined && column.get_query !== null) {
        return column.get_query;
    }

    const frm = store?.frm;
    const fieldname = store?.fieldname;
    if (!frm || !column.fieldname) return undefined;

    const grid = fieldname
        ? frm.fields_dict?.[fieldname]?.grid || frm.get_field?.(fieldname)?.grid
        : null;
    const gridField = grid?.get_field?.(column.fieldname);
    if (gridField?.get_query !== undefined && gridField.get_query !== null) {
        return gridField.get_query;
    }

    if (Array.isArray(grid?.docfields)) {
        const gdf = grid.docfields.find((d: any) => d?.fieldname === column.fieldname);
        if (gdf?.get_query !== undefined && gdf.get_query !== null) {
            return gdf.get_query;
        }
    }

    return undefined;
}

export function getLiveGridFieldMeta(
    frm: any,
    tableFieldname: string | undefined,
    colFieldname: string | undefined
): any {
    if (!frm || !tableFieldname || !colFieldname) return null;
    const grid = frm.fields_dict?.[tableFieldname]?.grid || frm.get_field?.(tableFieldname)?.grid;
    if (!grid) return null;
    if (Array.isArray(grid.docfields)) {
        const found = grid.docfields.find((d: any) => d?.fieldname === colFieldname);
        if (found) return found;
    }
    const gridField = grid.get_field?.(colFieldname);
    return gridField?.df || gridField || null;
}

export function resolveFormTableEditState(
    frm: any,
    tableFieldname: string | undefined,
    columns: TableColumn[]
): {
    isHardReadOnly: boolean;
    isSubmitted: boolean;
    tableAllowOnSubmit: boolean;
    canManageRows: boolean;
    canEditCells: boolean;
} {
    if (!frm) {
        return {
            isHardReadOnly: false,
            isSubmitted: false,
            tableAllowOnSubmit: false,
            canManageRows: true,
            canEditCells: true,
        };
    }

    const tableDf = tableFieldname
        ? frm.fields_dict?.[tableFieldname]?.df || frm.get_field?.(tableFieldname)?.df
        : null;
    const docstatus = Number(frm.doc?.docstatus ?? 0);
    const permLevel = Number(tableDf?.permlevel) || 0;
    const permEntry = frm.perm?.[permLevel] || frm.perm?.[0];
    const hasWritePerm = !frm.perm || !permEntry || Boolean(permEntry.write);
    const isHardReadOnly = Boolean(
        frm.read_only || !hasWritePerm || Boolean(tableDf?.read_only) || docstatus >= 2
    );
    const isSubmitted = docstatus === 1;
    const tableAllowOnSubmit = isChecked(tableDf?.allow_on_submit);
    const hasAllowOnSubmitColumn =
        Array.isArray(columns) &&
        columns.some((col) => {
            if (!col?.fieldname) return false;
            const liveMeta = getLiveGridFieldMeta(frm, tableFieldname, col.fieldname);
            return isChecked(col.allow_on_submit) || isChecked(liveMeta?.allow_on_submit);
        });

    return {
        isHardReadOnly,
        isSubmitted,
        tableAllowOnSubmit,
        canManageRows: !isHardReadOnly && (!isSubmitted || tableAllowOnSubmit),
        canEditCells: !isHardReadOnly && (!isSubmitted || tableAllowOnSubmit || hasAllowOnSubmitColumn),
    };
}

export function canColumnEditWithFormPermissions(
    frm: any,
    tableFieldname: string | undefined,
    column: TableColumn | undefined,
    row: Record<string, any> | null | undefined
): boolean {
    if (!frm || !column) return true;
    if (frm.read_only) return false;

    const liveMeta = getLiveGridFieldMeta(frm, tableFieldname, column.fieldname);
    const permlevel = Number(liveMeta?.permlevel ?? column.permlevel ?? 0);
    const permEntry = frm.perm?.[permlevel];
    if (permEntry && !permEntry.write) return false;

    const docstatus =
        frm.doc?.docstatus !== undefined
            ? Number(frm.doc.docstatus)
            : row?.docstatus !== undefined
            ? Number(row.docstatus)
            : 0;

    if (docstatus >= 2) return false;
    if (docstatus === 1) {
        return isChecked(column.allow_on_submit) || isChecked(liveMeta?.allow_on_submit);
    }

    return true;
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

export function extractBarcodeText(value: any): string {
    if (value == null) return "";
    const raw = String(value).trim();
    if (!raw) return "";
    if (/^<svg\b/i.test(raw)) {
        const match = raw.match(/data-barcode-value\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
        const attrVal = match?.[1] ?? match?.[2] ?? "";
        if (!attrVal) return "";
        return attrVal
            .replace(/&quot;/g, '"')
            .replace(/&#39;/g, "'")
            .replace(/&lt;/g, "<")
            .replace(/&gt;/g, ">")
            .replace(/&amp;/g, "&");
    }
    return raw;
}

const barcodeSvgCache = new Map<string, string>();
const BARCODE_SVG_CACHE_LIMIT = 400;
let barcodeAreaSingleton: any = null;

function renderBarcodeSvg(rawValue: string, column?: TableColumn): string | null {
    const trimmed = rawValue.trim();
    if (!trimmed) return null;

    const optionsKey = column?.options != null ? String(column.options) : "";
    const cacheKey = `${optionsKey}:::${trimmed}`;
    const cached = barcodeSvgCache.get(cacheKey);
    if (cached !== undefined) {
        return cached || null;
    }

    const proto =
        typeof frappe !== "undefined"
            ? frappe.ui?.form?.ControlBarcode?.prototype
            : undefined;
    const jq = typeof window !== "undefined" ? (window as any).$ : undefined;
    if (!proto || typeof proto.get_barcode_html !== "function" || typeof jq !== "function") {
        return null;
    }

    if (!barcodeAreaSingleton) {
        barcodeAreaSingleton = jq('<div class="barcode-wrapper"><svg height="80"></svg></div>');
    } else {
        barcodeAreaSingleton.html('<svg height="80"></svg>');
    }

    const svgHtml = proto.get_barcode_html.call(
        {
            barcode_area: barcodeAreaSingleton,
            df: { options: column?.options },
            get_options: proto.get_options,
            set_description: () => {},
        },
        trimmed
    );

    const validSvg =
        typeof svgHtml === "string" &&
        /^<svg\b/i.test(svgHtml.trim()) &&
        /<(rect|path|g|polygon|line)\b/i.test(svgHtml)
            ? svgHtml
            : "";

    if (barcodeSvgCache.size >= BARCODE_SVG_CACHE_LIMIT) {
        barcodeSvgCache.clear();
    }
    barcodeSvgCache.set(cacheKey, validSvg);
    return validSvg || null;
}

export function applyCellTooltipText(value: any, column?: TableColumn): string {
    if (column && column.fieldtype === "Check") {
        return isChecked(value) ? "TRUE" : "FALSE";
    }

    if (column && column.fieldtype === "Text Editor") {
        return getOnlyText(value);
    }

    if (column && column.fieldtype === "Barcode") {
        return extractBarcodeText(value);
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
    } else if (column && column.fieldtype === "Barcode") {
        tip = extractBarcodeText(value);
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

function escapeHtmlAttr(str: string): string {
    return str
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}

export const ISD_TO_COUNTRY_CODE: Record<string, string> = {
    "+0": "hm", "+1": "us", "+1242": "bs", "+1246": "bb", "+1264": "ai", "+1268": "ag",
    "+1284": "vg", "+1340": "vi", "+1441": "bm", "+1473": "gd", "+1649": "tc", "+1664": "ms",
    "+1670": "mp", "+1671": "gu", "+1684": "as", "+1758": "lc", "+1767": "dm", "+1784": "vc",
    "+1849": "do", "+1868": "tt", "+1869": "kn", "+1876": "jm", "+1939": "pr", "+20": "eg",
    "+211": "ss", "+212": "ma", "+213": "dz", "+216": "tn", "+218": "ly", "+220": "gm",
    "+221": "sn", "+222": "mr", "+223": "ml", "+224": "gn", "+225": "ci", "+226": "bf",
    "+227": "ne", "+228": "tg", "+229": "bj", "+230": "mu", "+231": "lr", "+232": "sl",
    "+233": "gh", "+234": "ng", "+235": "td", "+236": "cf", "+237": "cm", "+238": "cv",
    "+239": "st", "+240": "gq", "+241": "ga", "+242": "cg", "+243": "cd", "+244": "ao",
    "+245": "gw", "+246": "io", "+248": "sc", "+249": "sd", "+250": "rw", "+251": "et",
    "+252": "so", "+253": "dj", "+254": "ke", "+255": "tz", "+256": "ug", "+257": "bi",
    "+258": "mz", "+260": "zm", "+261": "mg", "+262": "re", "+263": "zw", "+264": "na",
    "+265": "mw", "+266": "ls", "+267": "bw", "+268": "sz", "+269": "km", "+27": "za",
    "+290": "sh", "+291": "er", "+297": "aw", "+298": "fo", "+299": "gl", "+30": "gr",
    "+31": "nl", "+32": "be", "+33": "fr", "+34": "es", "+345": "ky", "+350": "gi",
    "+351": "pt", "+352": "lu", "+353": "ie", "+354": "is", "+355": "al", "+356": "mt",
    "+357": "cy", "+358": "fi", "+359": "bg", "+36": "hu", "+370": "lt", "+371": "lv",
    "+372": "ee", "+373": "md", "+374": "am", "+375": "by", "+376": "ad", "+377": "mc",
    "+378": "sm", "+379": "va", "+380": "ua", "+381": "rs", "+382": "me", "+383": "xk",
    "+385": "hr", "+386": "si", "+387": "ba", "+389": "mk", "+39": "it", "+40": "ro",
    "+41": "ch", "+420": "cz", "+421": "sk", "+423": "li", "+43": "at", "+44": "gb",
    "+45": "dk", "+46": "se", "+47": "no", "+48": "pl", "+49": "de", "+500": "fk",
    "+501": "bz", "+502": "gt", "+503": "sv", "+504": "hn", "+505": "ni", "+506": "cr",
    "+507": "pa", "+508": "pm", "+509": "ht", "+51": "pe", "+52": "mx", "+53": "cu",
    "+54": "ar", "+55": "br", "+56": "cl", "+57": "co", "+58": "ve", "+590": "gp",
    "+591": "bo", "+592": "gy", "+593": "ec", "+594": "gf", "+595": "py", "+596": "mq",
    "+597": "sr", "+598": "uy", "+60": "my", "+61": "au", "+62": "id", "+63": "ph",
    "+64": "nz", "+65": "sg", "+66": "th", "+670": "tl", "+672": "nf", "+673": "bn",
    "+674": "nr", "+675": "pg", "+676": "to", "+677": "sb", "+678": "vu", "+679": "fj",
    "+680": "pw", "+681": "wf", "+682": "ck", "+683": "nu", "+685": "ws", "+686": "ki",
    "+687": "nc", "+688": "tv", "+689": "pf", "+690": "tk", "+691": "fm", "+692": "mh",
    "+7": "ru", "+81": "jp", "+82": "kr", "+84": "vn", "+850": "kp", "+852": "hk",
    "+853": "mo", "+855": "kh", "+856": "la", "+86": "cn", "+880": "bd", "+886": "tw",
    "+90": "tr", "+91": "in", "+92": "pk", "+93": "af", "+94": "lk", "+95": "mm",
    "+960": "mv", "+961": "lb", "+962": "jo", "+963": "sy", "+964": "iq", "+965": "kw",
    "+966": "sa", "+967": "ye", "+968": "om", "+970": "ps", "+971": "ae", "+972": "il",
    "+973": "bh", "+974": "qa", "+975": "bt", "+976": "mn", "+977": "np", "+98": "ir",
    "+992": "tj", "+993": "tm", "+994": "az", "+995": "ge", "+996": "kg", "+998": "uz",
};

export function parsePhoneDisplay(rawValue: string): { isd: string; number: string; countryCode: string } {
    let raw = String(rawValue || "").trim();
    if (!raw) return { isd: "", number: "", countryCode: "" };

    raw = raw.replace(/\s+/g, " ");

    const dashIdx = raw.indexOf("-");
    if (dashIdx > 0) {
        const maybeIsd = raw.slice(0, dashIdx).replace(/\s+/g, "");
        const rest = raw.slice(dashIdx + 1).trim();
        if (maybeIsd.startsWith("+")) {
            return {
                isd: maybeIsd,
                number: rest,
                countryCode: ISD_TO_COUNTRY_CODE[maybeIsd] || "kh",
            };
        }
    }

    if (raw.startsWith("+")) {
        const compact = raw.replace(/\s+/g, "");
        for (let len = Math.min(5, compact.length); len >= 2; len--) {
            const prefix = compact.slice(0, len);
            const code = ISD_TO_COUNTRY_CODE[prefix];
            if (code) {
                const rest = raw.slice(raw.indexOf(prefix) + prefix.length).replace(/^[\s-]+/, "");
                return { isd: prefix, number: rest, countryCode: code };
            }
        }
    }

    // Check if starts with dial code without leading '+' e.g. "855 098..." or "855-098..."
    for (const [isd, code] of Object.entries(ISD_TO_COUNTRY_CODE)) {
        const isdWithoutPlus = isd.replace(/^\+/, "");
        if (raw.startsWith(isdWithoutPlus + " ") || raw.startsWith(isdWithoutPlus + "-")) {
            const rest = raw.slice(isdWithoutPlus.length + 1).trim();
            return { isd: isd, number: rest, countryCode: code };
        }
    }

    // Fallback for local numbers: default to system country (Cambodia +855 / kh)
    const defaultIsd = "+855";
    const defaultCode = "kh";
    return { isd: defaultIsd, number: raw, countryCode: defaultCode };
}

export function formatCellValue(
    value: any,
    column?: TableColumn,
    row?: Record<string, any>,
    isEditable: boolean = false
): string {
    const fieldtype = column?.fieldtype;

    if (fieldtype === "Check") {
        const checked = isChecked(value);
        return `<input type="checkbox" ${checked ? "checked" : ""} ${
            isEditable ? "" : "disabled"
        } class="my-child-table-check ${isEditable ? "is-editable" : ""}" tabindex="-1">`;
    }

    if (fieldtype === "Button") {
        const btnLabel = escapeHtmlAttr(String(column?.label || column?.fieldname || "Button"));
        return `<button type="button" class="btn btn-xs btn-default my-child-table-cell-btn" tabindex="-1">${btnLabel}</button>`;
    }

    if (fieldtype === "HTML" && (value == null || value === "") && column?.options) {
        return `<div class="my-child-table-html-cell">${String(column.options)}</div>`;
    }

    if (fieldtype === "Image" && (value == null || value === "") && column?.options && row?.[column.options]) {
        value = row[column.options];
    }

    if (value == null || value === "") {
        return "";
    }

    if (typeof column?.formatter === "function") {
        try {
            const custom = column.formatter(value, row || {}, column);
            if (custom != null) return String(custom);
        } catch {
            // fallback to default formatting
        }
    }

    const options = column?.options;

    switch (fieldtype) {
        case "Currency": {
            const currency = resolveFieldCurrency(column, row);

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

        case "Float": {
            let precision = column?.precision;
            if (precision == null && typeof frappe !== "undefined" && frappe.meta?.get_field_precision) {
                precision = frappe.meta.get_field_precision(column, row);
            }
            if (precision == null) {
                const sysFloatPrec = typeof frappe !== "undefined"
                    ? (frappe.boot?.sysdefaults?.float_precision ?? frappe.defaults?.get_default?.("float_precision"))
                    : undefined;
                precision = sysFloatPrec != null && sysFloatPrec !== "" ? Number(sysFloatPrec) : 2;
            }

            if (typeof frappe !== "undefined" && frappe.format) {
                return frappe.format(value || 0, {
                    ...column,
                    fieldtype: "Float",
                    precision: precision,
                }, { always_show_decimals: true, only_value: true }, row);
            }
            if (typeof format_number === "function") {
                return format_number(value || 0, null, precision);
            }
            return String(value);
        }

        case "Int":
            if (typeof (window as any).cint === "function") {
                return String((window as any).cint(value));
            }
            return String(parseInt(value, 10) || 0);

        case "Link":
            if (options && String(options).trim() && typeof frappe !== "undefined" && frappe.format) {
                return frappe.format(value, {
                    fieldtype: "Link",
                    options: options,
                });
            }
            return `<a style="color: inherit; text-decoration: none;">${value}</a>`;

        case "Date": {
            if (typeof frappe !== "undefined" && frappe.datetime?.str_to_user) {
                const formatted = frappe.datetime.str_to_user(value, false, true);
                if (formatted && formatted !== "Invalid date") {
                    return formatted;
                }
            }
            return String(value);
        }

        case "Datetime": {
            if (typeof frappe !== "undefined" && frappe.datetime?.str_to_user) {
                const formatted = frappe.datetime.str_to_user(value);
                if (formatted && formatted !== "Invalid date") {
                    return formatted;
                }
            }
            return String(value);
        }

        case "Time": {
            if (typeof frappe !== "undefined" && frappe.datetime?.str_to_user) {
                const formatted = frappe.datetime.str_to_user(value, true);
                if (formatted && formatted !== "Invalid date") {
                    return formatted;
                }
            }
            return String(value);
        }

        case "Duration":
            if (typeof frappe !== "undefined" && frappe.format) {
                return frappe.format(value, { fieldtype: "Duration", options: options });
            }
            return String(value);

        case "Rating":
            if (typeof frappe !== "undefined" && frappe.format) {
                return frappe.format(value, { fieldtype: "Rating", options: options });
            }
            return String(value);

        case "Color": {
            const safeColor = escapeHtmlAttr(String(value));
            return `<span class="my-child-table-color-cell"><span class="my-child-table-color-swatch" style="background:${safeColor}"></span><span>${safeColor}</span></span>`;
        }

        case "Icon": {
            const safeIcon = escapeHtmlAttr(String(value));
            const svg =
                typeof frappe !== "undefined" && frappe.utils?.icon
                    ? frappe.utils.icon(String(value), "sm")
                    : "";
            return `<span class="my-child-table-icon-cell">${svg}<span>${safeIcon}</span></span>`;
        }

        case "Password":
            return "••••••••";

        case "Phone": {
            const parsed = parsePhoneDisplay(String(value));
            if (!parsed.isd && !parsed.countryCode) {
                return escapeHtmlAttr(String(value));
            }
            const flagHtml = parsed.countryCode
                ? typeof frappe !== "undefined" && frappe.utils?.flag
                    ? frappe.utils.flag(parsed.countryCode)
                    : `<img src="https://flagcdn.com/${escapeHtmlAttr(parsed.countryCode)}.svg" width="20" height="15" alt="">`
                : "";
            const safeIsd = escapeHtmlAttr(parsed.isd);
            const safeNum = escapeHtmlAttr(parsed.number);
            return `<span class="my-child-table-phone-cell">${flagHtml}${
                safeIsd ? `<span class="my-child-table-phone-isd">${safeIsd}</span>` : ""
            }${safeNum ? `<span class="my-child-table-phone-num">${safeNum}</span>` : ""}</span>`;
        }

        case "Barcode": {
            const rawStr = String(value).trim();
            if (!rawStr) return "";
            if (/^<svg\b/i.test(rawStr)) {
                const hasShapes = /<(rect|path|g|polygon|line)\b/i.test(rawStr);
                if (hasShapes && !/<script\b/i.test(rawStr)) {
                    return `<div class="my-child-table-barcode-cell">${rawStr}</div>`;
                }
                const decoded = extractBarcodeText(rawStr);
                if (!decoded) return "";
                const generated = renderBarcodeSvg(decoded, column);
                return generated
                    ? `<div class="my-child-table-barcode-cell">${generated}</div>`
                    : escapeHtmlAttr(decoded);
            }
            const svgHtml = renderBarcodeSvg(rawStr, column);
            if (svgHtml) {
                return `<div class="my-child-table-barcode-cell">${svgHtml}</div>`;
            }
            return escapeHtmlAttr(rawStr);
        }

        case "Signature":
            if (typeof value === "string" && value.startsWith("data:image/")) {
                return `<img src="${escapeHtmlAttr(value)}" alt="Signature" class="my-child-table-signature-thumb" />`;
            }
            return escapeHtmlAttr(String(value));

        case "Code":
            return `<pre class="my-child-table-code-cell">${escapeHtmlAttr(String(value))}</pre>`;

        case "HTML":
            return `<div class="my-child-table-html-cell">${String(value)}</div>`;

        case "Text Editor":
            return `
            <div class="my-child-table-text-editor">
                ${value}
            </div>
        `;

        case "Attach":
        case "Attach Image": {
            if (!value) return "";
            const safeUrl = escapeHtmlAttr(String(value));
            return `
                <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" class="my-child-table-attach-image">
                    ${safeUrl}
                </a>
            `;
        }

        case "Image": {
            if (!value) return "";
            const safeUrl = escapeHtmlAttr(String(value));
            return `<img src="${safeUrl}" alt="" class="my-child-table-image-thumb" />`;
        }

        case "Table":
        case "Table MultiSelect":
            if (Array.isArray(value)) {
                return value.length ? `${value.length} row(s)` : "";
            }
            return String(value);

        case "Geolocation":
            if (typeof value === "string" && value.includes("FeatureCollection")) {
                return "Map / GeoJSON";
            }
            return String(value);

        default:
            return String(value);
    }
}

/** Returns the raw default specification configured on a column, if any. */
export function getColumnDefaultSpec(column?: TableColumn | null): any {
    if (!column) return undefined;
    if (column.default !== undefined && column.default !== null) return column.default;
    if (column.default_value !== undefined && column.default_value !== null) {
        return column.default_value;
    }
    return undefined;
}

/** Resolves a column's static, function, or Frappe keyword default value for a row. */
export function resolveColumnDefaultValue(
    column: TableColumn,
    row: Record<string, any> = {},
    store?: any
): any {
    const spec = getColumnDefaultSpec(column);
    if (spec === undefined) return undefined;

    if (typeof spec === "function") {
        try {
            return spec(row, column, store);
        } catch (err) {
            console.error("[MyChildTable] Column default function error:", err);
            return undefined;
        }
    }

    if (typeof spec === "string") {
        const lower = spec.toLowerCase();
        if (spec === "Today" || (lower === "today" && column.fieldtype === "Date")) {
            if (typeof frappe !== "undefined" && frappe.datetime?.get_today) {
                return frappe.datetime.get_today();
            }
        } else if (
            spec === "Now" ||
            (lower === "now" && (column.fieldtype === "Datetime" || column.fieldtype === "Time"))
        ) {
            if (typeof frappe !== "undefined") {
                if (column.fieldtype === "Time" && frappe.datetime?.now_time) {
                    return frappe.datetime.now_time();
                }
                if (frappe.datetime?.now_datetime) {
                    return frappe.datetime.now_datetime();
                }
            }
        } else if (spec === "__user") {
            if (typeof frappe !== "undefined" && frappe.session?.user) {
                return frappe.session.user;
            }
        }
    }

    if (column.fieldtype === "Check") {
        return isChecked(spec) ? 1 : 0;
    }

    return spec;
}

function isEmptyDefaultTarget(value: any): boolean {
    return value === undefined || value === null || value === "";
}

/** Populates column default values on a single data row. */
export function applyRowDefaults(
    row: Record<string, any>,
    columns: TableColumn[],
    store?: any,
    options: { onlyIfMissing?: boolean; skipTotalRow?: boolean } = {}
): Record<string, any> {
    if (!row || !Array.isArray(columns)) return row;
    const { onlyIfMissing = true, skipTotalRow = true } = options;
    if (skipTotalRow && containsTotal(row)) return row;

    for (const col of columns) {
        if (!col || !col.fieldname) continue;
        if (col.fieldname === "sequence_number" || col.fieldname === "__row_select") continue;
        if (getColumnDefaultSpec(col) === undefined) continue;
        if (onlyIfMissing && !isEmptyDefaultTarget(row[col.fieldname])) continue;

        const resolved = resolveColumnDefaultValue(col, row, store);
        if (resolved !== undefined) {
            row[col.fieldname] = resolved;
        }
    }
    return row;
}

/** Populates missing field values from column defaults across a list of rows. */
export function applyDefaultsToRows(
    rows: Record<string, any>[],
    columns: TableColumn[],
    store?: any,
    lastRow?: Record<string, any>
): void {
    if (!Array.isArray(rows) || !Array.isArray(columns) || rows.length === 0) return;
    if (!columns.some((c) => getColumnDefaultSpec(c) !== undefined)) return;

    for (const row of rows) {
        if (!row) continue;
        if (lastRow && row === lastRow && containsTotal(row)) continue;
        applyRowDefaults(row, columns, store, { onlyIfMissing: true, skipTotalRow: true });
    }
}

export interface SelectOptionItem {
    value: string;
    label: string;
    bg?: string;
    color?: string;
}

export interface SelectPillColors {
    bg: string;
    color: string;
    isEmpty: boolean;
}

export const SELECT_PILL_COLOR_PRESETS: Record<string, { bg: string; color: string }> = {
    blue: { bg: "#d3e3fd", color: "#0842a0" },
    yellow: { bg: "#fef3c7", color: "#78350f" },
    red: { bg: "#fad2cf", color: "#8c1d18" },
    green: { bg: "#ceead6", color: "#0d652d" },
    purple: { bg: "#e9d5ff", color: "#6b21a8" },
    orange: { bg: "#ffedd5", color: "#9a3412" },
    teal: { bg: "#ccfbf1", color: "#115e59" },
    pink: { bg: "#fce7f3", color: "#9d174d" },
    gray: { bg: "#e8eaed", color: "#3c4043" },
};

export const SELECT_PILL_COLOR_PRESETS_DARK: Record<string, { bg: string; color: string }> = {
    blue: { bg: "rgba(59, 130, 246, 0.22)", color: "#93c5fd" },
    yellow: { bg: "rgba(234, 179, 8, 0.22)", color: "#fde047" },
    red: { bg: "rgba(239, 68, 68, 0.22)", color: "#fca5a5" },
    green: { bg: "rgba(34, 197, 94, 0.22)", color: "#86efac" },
    purple: { bg: "rgba(168, 85, 247, 0.22)", color: "#d8b4fe" },
    orange: { bg: "rgba(249, 115, 22, 0.22)", color: "#fdba74" },
    teal: { bg: "rgba(20, 184, 166, 0.22)", color: "#5eead4" },
    pink: { bg: "rgba(236, 72, 153, 0.22)", color: "#f472b6" },
    gray: { bg: "rgba(148, 163, 184, 0.2)", color: "#cbd5e1" },
};

const SELECT_PILL_PALETTE_ORDER = [
    SELECT_PILL_COLOR_PRESETS.blue,
    SELECT_PILL_COLOR_PRESETS.yellow,
    SELECT_PILL_COLOR_PRESETS.red,
    SELECT_PILL_COLOR_PRESETS.green,
    SELECT_PILL_COLOR_PRESETS.purple,
    SELECT_PILL_COLOR_PRESETS.orange,
    SELECT_PILL_COLOR_PRESETS.teal,
    SELECT_PILL_COLOR_PRESETS.pink,
];

const SELECT_PILL_PALETTE_ORDER_DARK = [
    SELECT_PILL_COLOR_PRESETS_DARK.blue,
    SELECT_PILL_COLOR_PRESETS_DARK.yellow,
    SELECT_PILL_COLOR_PRESETS_DARK.red,
    SELECT_PILL_COLOR_PRESETS_DARK.green,
    SELECT_PILL_COLOR_PRESETS_DARK.purple,
    SELECT_PILL_COLOR_PRESETS_DARK.orange,
    SELECT_PILL_COLOR_PRESETS_DARK.teal,
    SELECT_PILL_COLOR_PRESETS_DARK.pink,
];

const SELECT_SEMANTIC_KEYWORDS: { test: RegExp; preset: keyof typeof SELECT_PILL_COLOR_PRESETS }[] = [
    { test: /\b(high|urgent|critical|blocked|rejected|cancelled|canceled|failed|error|overdue)\b/i, preset: "red" },
    { test: /\b(medium|warning|waiting|hold|on hold|partial)\b/i, preset: "yellow" },
    { test: /\b(low|done|complete|completed|approved|resolved|closed|active|pass|passed|success|yes)\b/i, preset: "green" },
    { test: /\b(open|working|in progress|progress|new|started|not started|info)\b/i, preset: "blue" },
    { test: /\b(review|pending|draft|planning)\b/i, preset: "purple" },
];

/** Computes readable foreground text color (#ffffff or #1f2937) for a CSS hex or rgb background. */
export function getContrastTextColor(bgColor: string): string {
    const raw = String(bgColor || "").trim();
    let r = -1;
    let g = -1;
    let b = -1;

    const hexMatch = raw.match(/^#([0-9a-f]{3,8})$/i);
    if (hexMatch) {
        const hex = hexMatch[1];
        if (hex.length === 3 || hex.length === 4) {
            r = parseInt(hex[0] + hex[0], 16);
            g = parseInt(hex[1] + hex[1], 16);
            b = parseInt(hex[2] + hex[2], 16);
        } else if (hex.length === 6 || hex.length === 8) {
            r = parseInt(hex.slice(0, 2), 16);
            g = parseInt(hex.slice(2, 4), 16);
            b = parseInt(hex.slice(4, 6), 16);
        }
    } else {
        const rgbMatch = raw.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
        if (rgbMatch) {
            r = Number(rgbMatch[1]);
            g = Number(rgbMatch[2]);
            b = Number(rgbMatch[3]);
        }
    }

    if (r < 0 || g < 0 || b < 0 || Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
        return "#1f2937";
    }
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance < 0.56 ? "#ffffff" : "#1f2937";
}

/** Normalizes column Select options (string lines or object array) into uniform option items. */
export function parseSelectOptions(rawOptions: any): SelectOptionItem[] {
    if (!rawOptions) return [];
    if (Array.isArray(rawOptions)) {
        return rawOptions.map((item) => {
            if (item && typeof item === "object") {
                return {
                    value: String(item.value ?? item.label ?? ""),
                    label: String(item.label ?? item.value ?? ""),
                    bg: item.bg || item.background || undefined,
                    color: item.color || item.text_color || item.textColor || undefined,
                };
            }
            const str = String(item);
            return { value: str, label: str };
        });
    }
    return String(rawOptions)
        .split("\n")
        .map((line) => line.trimEnd())
        .map((opt) => ({ value: opt, label: opt }));
}

function resolveColorSpec(spec: any): { bg: string; color: string } | null {
    if (!spec) return null;
    if (typeof spec === "string") {
        const trimmed = spec.trim();
        if (!trimmed) return null;
        const preset = SELECT_PILL_COLOR_PRESETS[trimmed.toLowerCase()];
        if (preset) return { ...preset };
        return { bg: trimmed, color: getContrastTextColor(trimmed) };
    }
    if (typeof spec === "object") {
        const rawBg = spec.bg || spec.background;
        const rawColor = spec.color || spec.text_color || spec.textColor;
        if (rawBg) {
            const bgStr = String(rawBg).trim();
            const preset = SELECT_PILL_COLOR_PRESETS[bgStr.toLowerCase()];
            if (preset) {
                return {
                    bg: preset.bg,
                    color: rawColor ? String(rawColor).trim() : preset.color,
                };
            }
            return {
                bg: bgStr,
                color: rawColor ? String(rawColor).trim() : getContrastTextColor(bgStr),
            };
        }
        if (rawColor) {
            const colorStr = String(rawColor).trim();
            const preset = SELECT_PILL_COLOR_PRESETS[colorStr.toLowerCase()];
            if (preset) return { ...preset };
            return { bg: colorStr, color: getContrastTextColor(colorStr) };
        }
    }
    return null;
}

/** Resolves pastel Google Sheets-style background/text colors for a Select pill value. */
export function getSelectPillColors(
    column: TableColumn | undefined,
    value: any,
    parsedOptions?: SelectOptionItem[],
    isDark?: boolean
): SelectPillColors {
    const isDarkMode = isDark !== undefined ? isDark : (
        typeof document !== "undefined" && (
            document.documentElement?.getAttribute("data-theme") === "dark" ||
            document.body?.getAttribute("data-theme") === "dark" ||
            (window as any).frappe?.ui?.color_mode === "dark"
        )
    );

    const presets = isDarkMode ? SELECT_PILL_COLOR_PRESETS_DARK : SELECT_PILL_COLOR_PRESETS;
    const paletteOrder = isDarkMode ? SELECT_PILL_PALETTE_ORDER_DARK : SELECT_PILL_PALETTE_ORDER;

    const strVal = value == null ? "" : String(value);
    if (strVal === "") {
        return isDarkMode
            ? { bg: "rgba(148, 163, 184, 0.15)", color: "#94a3b8", isEmpty: true }
            : { bg: "#e8eaed", color: "#5f6368", isEmpty: true };
    }

    if ((column as any)?.pill_colors === false) {
        return isDarkMode
            ? { bg: "#334155", color: "#f1f5f9", isEmpty: false }
            : { bg: "#f1f3f4", color: "#202124", isEmpty: false };
    }

    const customMap = (column as any)?.option_colors || (column as any)?.select_colors;
    let rawSpec = customMap && typeof customMap === "object" ? customMap[strVal] : undefined;
    if (rawSpec === undefined && customMap && typeof customMap === "object") {
        const needle = strVal.toLowerCase();
        const matchKey = Object.keys(customMap).find((k) => k.toLowerCase() === needle);
        if (matchKey !== undefined) {
            rawSpec = customMap[matchKey];
        }
    }
    const mappedSpec = resolveColorSpec(rawSpec);
    if (mappedSpec) {
        return { ...mappedSpec, isEmpty: false };
    }

    const opts = parsedOptions || parseSelectOptions(column?.options);
    const matchedOpt = opts.find((o) => o.value === strVal);
    if (matchedOpt && (matchedOpt.bg || matchedOpt.color)) {
        const resolvedOpt = resolveColorSpec({ bg: matchedOpt.bg, color: matchedOpt.color });
        if (resolvedOpt) {
            return { ...resolvedOpt, isEmpty: false };
        }
    }

    const labelForMatch = matchedOpt?.label || strVal;
    for (const rule of SELECT_SEMANTIC_KEYWORDS) {
        if (rule.test.test(labelForMatch)) {
            return { ...presets[rule.preset], isEmpty: false };
        }
    }

    const nonEmptyOpts = opts.filter((o) => o.value !== "");
    const idx = nonEmptyOpts.findIndex((o) => o.value === strVal);
    if (idx >= 0) {
        return {
            ...paletteOrder[idx % paletteOrder.length],
            isEmpty: false,
        };
    }

    return { ...presets.gray, isEmpty: false };
}

/** Returns the explicit placeholder configured on a column, if provided. */
export function getColumnPlaceholder(column?: TableColumn | null): string {
    if (!column || column.placeholder == null) return "";
    const text = String(column.placeholder);
    return text !== "" ? text : "";
}

export function hasDependsOnExpression(expression: any): boolean {
    if (typeof expression === "boolean" || typeof expression === "function") return true;
    return typeof expression === "string" && expression.trim() !== "";
}

/**
 * Evaluates Frappe `depends_on`, `mandatory_depends_on`, and `read_only_depends_on` expressions
 * matching Frappe core (`eval:`, `fn:`, boolean, function, or fieldname truthiness).
 */
export function evaluateDependsOnValue(
    expression: any,
    doc: Record<string, any> | null | undefined,
    frm?: any
): boolean {
    if (!hasDependsOnExpression(expression)) return false;
    const resolvedDoc = doc || {};
    const parent = frm?.doc || resolvedDoc || null;

    if (typeof expression === "boolean") {
        return expression;
    }
    if (typeof expression === "function") {
        try {
            return Boolean(expression(resolvedDoc, parent));
        } catch (err) {
            console.warn("[MyChildTable] depends_on function error:", err);
            return false;
        }
    }

    const expr = String(expression).trim();
    if (!expr) return false;

    if (expr.startsWith("eval:")) {
        const code = expr.slice(5);
        try {
            const frappeObj = typeof window !== "undefined" ? (window as any).frappe : undefined;
            if (typeof frappeObj?.utils?.eval === "function") {
                return Boolean(frappeObj.utils.eval(code, { doc: resolvedDoc, parent }));
            }
            const fn = new Function("doc", "parent", `return (${code});`);
            return Boolean(fn(resolvedDoc, parent));
        } catch (err) {
            console.warn("[MyChildTable] Invalid depends_on expression:", expr, err);
            return false;
        }
    }

    if (expr.startsWith("fn:") && frm?.script_manager?.trigger) {
        try {
            return Boolean(
                frm.script_manager.trigger(expr.slice(3), resolvedDoc.doctype, resolvedDoc.name)
            );
        } catch (err) {
            console.warn("[MyChildTable] depends_on fn trigger error:", expr, err);
            return false;
        }
    }

    const value = resolvedDoc[expr];
    if (Array.isArray(value)) {
        return value.length > 0;
    }
    return Boolean(value);
}

export function isColumnReadOnlyByDependency(
    column: TableColumn | undefined,
    row: Record<string, any> | null | undefined,
    frm?: any
): boolean {
    if (!column || !hasDependsOnExpression(column.read_only_depends_on)) return false;
    return evaluateDependsOnValue(column.read_only_depends_on, row, frm);
}

export function isColumnMandatoryForRow(
    column: TableColumn | undefined,
    row: Record<string, any> | null | undefined,
    frm?: any
): boolean {
    if (!column) return false;
    if (hasDependsOnExpression(column.mandatory_depends_on)) {
        return evaluateDependsOnValue(column.mandatory_depends_on, row, frm);
    }
    return Boolean(column.reqd);
}
