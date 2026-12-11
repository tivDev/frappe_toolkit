import { applyCellWidth, applyFieldAttributes } from "./body";
import { getLastVisibleColumnIndex } from "../utils/format";
import { setFilter, setFilterMatchCase } from "../state/actions";
import { TableStore } from "../state/store";
import { EventBus } from "../bus";

export function createFilterRow(store: TableStore, bus: EventBus): HTMLElement {
    const filterRow = document.createElement("div");
    filterRow.className = "my-child-table-row my-child-table-filter-row";
    const lastVisibleIndex = getLastVisibleColumnIndex(store.columns);

    store.columns.forEach((col, index) => {
        const th = document.createElement("div");
        th.className = "my-child-table-cell my-child-table-filter-cell";

        applyCellWidth(th, col, index, index === lastVisibleIndex);
        applyFieldAttributes(th, col);

        if (col.freeze) th.classList.add("my-child-table-frozen");
        th.dataset.frozen = col.freeze ? "1" : "0";

        if (col.custom_class) {
            col.custom_class.split(" ").forEach((cls: string) => {
                if (cls) th.classList.add(cls);
            });
        }

        const skipFilter = col.no_filter === true || col.fieldname === "__row_select";
        const isCheckCol = col.fieldtype === "Check";

        if (!skipFilter) {
            if (isCheckCol) {
                const wrap = document.createElement("div");
                wrap.className = "my-child-table-filter-wrap my-child-table-filter-check-wrap";

                const select = document.createElement("select");
                select.className = "my-child-table-filter-check-select";
                select.dataset.fieldname = col.fieldname;
                select.setAttribute("aria-label", `Filter ${col.label || col.fieldname}`);
                select.title = "Filter by TRUE / FALSE";

                const current = store.filters[col.fieldname];
                const currentValue =
                    current === "1" ? "TRUE" : current === "0" ? "FALSE" : "";

                [
                    { value: "", label: "" },
                    { value: "TRUE", label: "TRUE" },
                    { value: "FALSE", label: "FALSE" },
                ].forEach(({ value, label }) => {
                    const opt = document.createElement("option");
                    opt.value = value;
                    opt.textContent = label;
                    select.appendChild(opt);
                });

                select.value = currentValue;

                select.addEventListener("change", (e) => {
                    const v = (e.target as HTMLSelectElement).value;
                    const val = v === "TRUE" ? "1" : v === "FALSE" ? "0" : "";
                    setFilter(store, bus, col.fieldname, val);
                });

                wrap.appendChild(select);
                th.appendChild(wrap);
            } else {
                const wrap = document.createElement("div");
                wrap.className = "my-child-table-filter-wrap";

                const input = document.createElement("input");
                input.type = "text";
                input.className = "my-child-table-filter-input";
                input.value = store.filters[col.fieldname] || "";
                input.dataset.fieldname = col.fieldname;
                input.setAttribute("aria-label", `Filter by ${col.label || col.fieldname}`);

                input.addEventListener("input", (e) => {
                    const value = (e.target as HTMLInputElement).value;
                    setFilter(store, bus, col.fieldname, value);
                });

                const caseBtn = document.createElement("button");
                caseBtn.type = "button";
                caseBtn.className = "my-child-table-filter-case-btn";
                caseBtn.textContent = "Aa";
                caseBtn.title = "Match case (case-sensitive filtering)";
                caseBtn.dataset.fieldname = col.fieldname;

                const isActive = !!store.filterMatchCase[col.fieldname];
                caseBtn.setAttribute("aria-pressed", String(isActive));
                if (isActive) caseBtn.classList.add("active");

                caseBtn.addEventListener("click", (e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    const nextVal = !store.filterMatchCase[col.fieldname];
                    setFilterMatchCase(store, bus, col.fieldname, nextVal);
                    caseBtn.classList.toggle("active", nextVal);
                    caseBtn.setAttribute("aria-pressed", String(nextVal));
                });

                wrap.appendChild(input);
                wrap.appendChild(caseBtn);
                th.appendChild(wrap);
            }
        }

        filterRow.appendChild(th);
    });

    return filterRow;
}
