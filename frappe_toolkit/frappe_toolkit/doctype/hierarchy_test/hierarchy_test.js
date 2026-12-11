// Copyright (c) 2026, tiv and contributors
// For license information, please see license.txt

function generateRowName() {
	if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
		return crypto.randomUUID().replace(/-/g, "").slice(0, 10);
	}
	return Math.random().toString(36).slice(2, 12);
}

function buildSampleHierarchyRows() {
	return [
		{
			row_code: "1",
			row_name: "row_struct_01",
			parent_row_name: "",
			indent: 0,
			is_group: 1,
			title: "1. Structural Works",
			uom: "",
			qty: 0,
			rate: 0,
			amount: 3500,
			status: "In Progress",
		},
		{
			row_code: "1.1",
			row_name: "row_conc_01",
			parent_row_name: "row_struct_01",
			indent: 1,
			is_group: 1,
			title: "1.1 Concrete & Foundation",
			uom: "",
			qty: 0,
			rate: 0,
			amount: 2500,
			status: "In Progress",
		},
		{
			row_code: "1.1.1",
			row_name: "row_c30_001",
			parent_row_name: "row_conc_01",
			indent: 2,
			is_group: 0,
			title: "Ready-mix Concrete C30",
			uom: "m3",
			qty: 10,
			rate: 150,
			amount: 1500,
			status: "Done",
		},
		{
			row_code: "1.1.2",
			row_name: "row_rebar_02",
			parent_row_name: "row_conc_01",
			indent: 2,
			is_group: 0,
			title: "Reinforcement Steel Bar",
			uom: "Kg",
			qty: 1000,
			rate: 1,
			amount: 1000,
			status: "In Progress",
		},
		{
			row_code: "1.2",
			row_name: "row_form_02",
			parent_row_name: "row_struct_01",
			indent: 1,
			is_group: 0,
			title: "Formwork & Shoring",
			uom: "m2",
			qty: 50,
			rate: 20,
			amount: 1000,
			status: "Planned",
		},
		{
			row_code: "2",
			row_name: "row_finish_02",
			parent_row_name: "",
			indent: 0,
			is_group: 1,
			title: "2. Finishing Works",
			uom: "",
			qty: 0,
			rate: 0,
			amount: 1200,
			status: "Planned",
		},
		{
			row_code: "2.1",
			row_name: "row_gyp_001",
			parent_row_name: "row_finish_02",
			indent: 1,
			is_group: 0,
			title: "Gypsum Ceiling 9mm",
			uom: "m2",
			qty: 80,
			rate: 15,
			amount: 1200,
			status: "Planned",
		},
	];
}

function reorderAndComputeHierarchy(rows) {
	const items = Array.isArray(rows) ? rows : [];
	const byKey = new Map();
	for (const item of items) {
		if (!item.row_name) {
			item.row_name = generateRowName();
		}
		byKey.set(item.row_name, item);
	}

	const childrenMap = new Map();
	const roots = [];

	for (const item of items) {
		const parentKey = (item.parent_row_name || "").trim();
		if (parentKey && byKey.has(parentKey) && parentKey !== item.row_name) {
			if (!childrenMap.has(parentKey)) childrenMap.set(parentKey, []);
			childrenMap.get(parentKey).push(item);
		} else {
			item.parent_row_name = "";
			roots.push(item);
		}
	}

	const ordered = [];
	const visited = new Set();

	function walk(item, depth) {
		if (!item || visited.has(item)) return;
		visited.add(item);

		const children = childrenMap.get(item.row_name) || [];
		item.indent = depth;
		item.is_group = children.length > 0 ? 1 : item.is_group ? 1 : 0;
		ordered.push(item);

		for (const child of children) {
			walk(child, depth + 1);
		}
	}

	for (const root of roots) {
		walk(root, 0);
	}
	for (const item of items) {
		if (!visited.has(item)) {
			walk(item, Number(item.indent) || 0);
		}
	}

	ordered.forEach((row, idx) => {
		row.idx = idx + 1;
	});

	return ordered;
}

function recalculateHierarchyAmounts(rows) {
	const list = Array.isArray(rows) ? rows : [];

	for (const row of list) {
		if (!row.is_group) {
			row.amount = flt(row.qty) * flt(row.rate);
		}
	}

	for (let i = list.length - 1; i >= 0; i--) {
		const row = list[i];
		if (!row.is_group) continue;

		const parentIndent = Number(row.indent) || 0;
		let sum = 0;
		for (let j = i + 1; j < list.length; j++) {
			const child = list[j];
			const childIndent = Number(child.indent) || 0;
			if (childIndent <= parentIndent) break;
			if (childIndent === parentIndent + 1) {
				sum += flt(child.amount);
			}
		}
		row.amount = sum;
	}
}

function renderHierarchyTable(frm) {
	const field = frm.fields_dict.my_child_table_html;
	if (!field || !field.$wrapper || !window.ditech?.ui?.MyChildTable) return;

	if (frm._hierarchy_table && typeof frm._hierarchy_table.destroy === "function") {
		frm._hierarchy_table.destroy();
		frm._hierarchy_table = null;
	}

	for (const row of frm.doc.items || []) {
		if (!row.row_name) {
			row.row_name = generateRowName();
		}
	}

	const container = field.$wrapper[0];
	container.innerHTML = "";

	const mountEl = document.createElement("div");
	container.appendChild(mountEl);

	const tbl = new ditech.ui.MyChildTable({
		parent: mountEl,
		frm: frm,
		fieldname: "items",
		indent_field: "row_code",
		collapse_all: false,
		edit_trigger: "dblclick",
		show_toolbar: true,
		show_stats_bar: true,
		show_filter_row: true,
		pagination: {
			enabled: true,
			pageSize: 25,
		},
		// height: "360px",
		on_row_add: ({ row }) => {
			if (row && !row.row_name) {
				row.row_name = generateRowName();
				tbl.render();
			}
		},
		on_cell_change: ({ column }) => {
			if (["qty", "rate", "indent", "is_group"].includes(column?.fieldname)) {
				recalculateHierarchyAmounts(frm.doc.items || []);
				tbl.render();
				frm.refresh_field("items");
			}
		},
	});

	for (const col of tbl.columns || []) {
		if (col && col.fieldname !== "__row_select" && col.fieldname !== "sequence_number") {
			col.width = 150;
		}
	}
	tbl.render();

	tbl.setColumnDecorator("*", {
		body: ({ cell, row }) => {
			if (row && row.is_group) {
				cell.style.fontWeight = "600";
				cell.style.backgroundColor = "#f8fafc";
			} else {
				cell.style.fontWeight = "";
				cell.style.backgroundColor = "";
			}

			if (row && row.status === "Done") {
				return { backgroundColor: "rgb(206, 234, 214)", color: "rgb(13, 101, 45)" };
			} else {
				cell.style.color = "";
			}
		},
	});

	frm._hierarchy_table = tbl;
}

function loadLargeHierarchyRows(frm, count = 1000) {
	if (!frm._hierarchy_table) return;
	const uoms = ["Nos", "m2", "m3", "Kg", "pcs"];
	const statuses = ["Planned", "In Progress", "Done"];
	const rows = new Array(count);
	const t0 = performance.now();

	let sectionIdx = 0;
	let subIdx = 0;
	let currentSectionName = "";
	let currentSubName = "";

	for (let i = 0; i < count; i++) {
		const mod100 = i % 100;
		const mod10 = i % 10;
		const rowName = `row_${String(i + 1).padStart(5, "0")}`;

		if (mod100 === 0) {
			sectionIdx++;
			subIdx = 0;
			currentSectionName = rowName;
			rows[i] = {
				idx: i + 1,
				row_code: String(sectionIdx),
				row_name: rowName,
				parent_row_name: "",
				indent: 0,
				is_group: 1,
				title: `${sectionIdx}. Section ${sectionIdx}`,
				uom: "",
				qty: 0,
				rate: 0,
				amount: 0,
				status: statuses[sectionIdx % statuses.length],
			};
		} else if (mod10 === 0) {
			subIdx++;
			currentSubName = rowName;
			rows[i] = {
				idx: i + 1,
				row_code: `${sectionIdx}.${subIdx}`,
				row_name: rowName,
				parent_row_name: currentSectionName,
				indent: 1,
				is_group: 1,
				title: `${sectionIdx}.${subIdx} Sub-section ${subIdx}`,
				uom: "",
				qty: 0,
				rate: 0,
				amount: 0,
				status: statuses[(sectionIdx + subIdx) % statuses.length],
			};
		} else {
			const qty = (i % 10) + 1;
			const rate = ((i % 20) + 1) * 2.5;
			const uom = uoms[i % uoms.length];
			rows[i] = {
				idx: i + 1,
				row_code: `${sectionIdx}.${subIdx}.${mod10}`,
				row_name: rowName,
				parent_row_name: currentSubName,
				indent: 2,
				is_group: 0,
				title: `Item ${i + 1}`,
				uom,
				qty,
				rate,
				amount: qty * rate,
				status: statuses[i % statuses.length],
			};
		}
	}

	recalculateHierarchyAmounts(rows);
	const tGen = performance.now();
	frm._hierarchy_table.setData(rows);
	const tEnd = performance.now();
	const totalMs = (tEnd - t0).toFixed(1);
	const renderMs = (tEnd - tGen).toFixed(1);
	console.log(`[HierarchyTest] ${count} rows benchmark: total=${totalMs}ms, setData=${renderMs}ms`);
	frappe.show_alert({
		message: __("Loaded {0} rows in {1} ms (render: {2} ms)", [count, totalMs, renderMs]),
		indicator: "green",
	});
}

frappe.ui.form.on("Hierarchy Test", {
	refresh(frm) {
		renderHierarchyTable(frm);

		if (!(frm.doc.items || []).length) {
			loadLargeHierarchyRows(frm, 1000);
		}

		if (frm.doc.docstatus === 0) {
			frm.add_custom_button(__("Load Sample Hierarchy"), () => {
				frm.clear_table("items");
				for (const sample of buildSampleHierarchyRows()) {
					const row = frm.add_child("items");
					Object.assign(row, sample);
				}
				recalculateHierarchyAmounts(frm.doc.items || []);
				frm.refresh_field("items");
				renderHierarchyTable(frm);
			});

			frm.add_custom_button(__("Rebuild Tree from Parent"), () => {
				const ordered = reorderAndComputeHierarchy(frm.doc.items || []);
				frm.doc.items = ordered;
				recalculateHierarchyAmounts(frm.doc.items);
				frm.refresh_field("items");
				renderHierarchyTable(frm);
			});

			frm.add_custom_button(__("Load 10,000 Rows"), () => {
				loadLargeHierarchyRows(frm, 10000);
			});
		}
	},
});
