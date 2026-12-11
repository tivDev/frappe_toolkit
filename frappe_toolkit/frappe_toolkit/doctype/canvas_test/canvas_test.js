// // Copyright (c) 2026, tiv and contributors
// // For license information, please see license.txt

// function generateRowName() {
// 	if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
// 		return crypto.randomUUID().replace(/-/g, "").slice(0, 10);
// 	}
// 	return Math.random().toString(36).slice(2, 12);
// }

// function buildSampleHierarchyRows() {
// 	return [
// 		{
// 			row_code: "1",
// 			row_name: "row_struct_01",
// 			parent_row_name: "",
// 			indent: 0,
// 			is_group: 1,
// 			title: "1. Structural Works",
// 			uom: "",
// 			qty: 0,
// 			rate: 0,
// 			amount: 3500,
// 			status: "In Progress",
// 		},
// 		{
// 			row_code: "1.1",
// 			row_name: "row_conc_01",
// 			parent_row_name: "row_struct_01",
// 			indent: 1,
// 			is_group: 1,
// 			title: "1.1 Concrete & Foundation",
// 			uom: "",
// 			qty: 0,
// 			rate: 0,
// 			amount: 2500,
// 			status: "In Progress",
// 		},
// 		{
// 			row_code: "1.1.1",
// 			row_name: "row_c30_001",
// 			parent_row_name: "row_conc_01",
// 			indent: 2,
// 			is_group: 0,
// 			title: "Ready-mix Concrete C30",
// 			uom: "m3",
// 			qty: 10,
// 			rate: 150,
// 			amount: 1500,
// 			status: "Completed",
// 		},
// 		{
// 			row_code: "1.1.2",
// 			row_name: "row_rebar_02",
// 			parent_row_name: "row_conc_01",
// 			indent: 2,
// 			is_group: 0,
// 			title: "Reinforcement Steel Bar",
// 			uom: "Kg",
// 			qty: 1000,
// 			rate: 1,
// 			amount: 1000,
// 			status: "Completed",
// 		},
// 		{
// 			row_code: "1.2",
// 			row_name: "row_masonry_01",
// 			parent_row_name: "row_struct_01",
// 			indent: 1,
// 			is_group: 1,
// 			title: "1.2 Brick & Masonry Works",
// 			uom: "",
// 			qty: 0,
// 			rate: 0,
// 			amount: 1000,
// 			status: "In Progress",
// 		},
// 		{
// 			row_code: "1.2.1",
// 			row_name: "row_brick_001",
// 			parent_row_name: "row_masonry_01",
// 			indent: 2,
// 			is_group: 0,
// 			title: "Clay Bricks Installation",
// 			uom: "m2",
// 			qty: 50,
// 			rate: 20,
// 			amount: 1000,
// 			status: "In Progress",
// 		},
// 		{
// 			row_code: "2",
// 			row_name: "row_arch_01",
// 			parent_row_name: "",
// 			indent: 0,
// 			is_group: 1,
// 			title: "2. Architectural & Finishing Works",
// 			uom: "",
// 			qty: 0,
// 			rate: 0,
// 			amount: 5200,
// 			status: "In Progress",
// 		},
// 		{
// 			row_code: "2.1",
// 			row_name: "row_paint_01",
// 			parent_row_name: "row_arch_01",
// 			indent: 1,
// 			is_group: 0,
// 			title: "Interior Acrylic Emulsion Paint",
// 			uom: "m2",
// 			qty: 200,
// 			rate: 12,
// 			amount: 2400,
// 			status: "In Progress",
// 		},
// 		{
// 			row_code: "2.2",
// 			row_name: "row_tiles_01",
// 			parent_row_name: "row_arch_01",
// 			indent: 1,
// 			is_group: 0,
// 			title: "Ceramic Floor Tiles 60x60",
// 			uom: "m2",
// 			qty: 80,
// 			rate: 35,
// 			amount: 2800,
// 			status: "In Progress",
// 		},
// 	];
// }

// function buildMassiveRows(count, frm) {
// 	const rows = [];
// 	const categories = ["Civil", "Electrical", "Mechanical", "Finishing", "Plumbing"];
// 	const uoms = ["m2", "m3", "Kg", "pcs", "Nos"];
// 	const statuses = ["In Progress", "In Progress", "Completed"];
// 	const parent = frm?.doc?.name || "";
// 	const parenttype = frm?.doc?.doctype || "Canvas Test";
// 	const parentfield = "items";

// 	for (let i = 1; i <= count; i++) {
// 		const isGroup = i % 20 === 1;
// 		const indent = isGroup ? 0 : 1;
// 		const qty = isGroup ? 0 : (i % 50) + 1;
// 		const rate = isGroup ? 0 : ((i * 17) % 300) + 15;
// 		const amount = qty * rate;
// 		const name = `row_${String(i).padStart(5, "0")}`;

// 		rows.push({
// 			doctype: "Canvas Test Item",
// 			name: name,
// 			row_name: name,
// 			row_code: isGroup ? `${Math.floor(i / 20) + 1}` : `${Math.floor(i / 20) + 1}.${i % 20}`,
// 			parent_row_name: isGroup ? "" : `row_${String(Math.floor((i - 1) / 20) * 20 + 1).padStart(5, "0")}`,
// 			indent: indent,
// 			is_group: isGroup ? 1 : 0,
// 			title: isGroup ? `Section ${Math.floor(i / 20) + 1}: ${categories[i % categories.length]} Works` : `Item ${i}: Material Specification`,
// 			uom: isGroup ? "" : uoms[i % uoms.length],
// 			qty: qty,
// 			rate: rate,
// 			amount: amount,
// 			status: statuses[i % statuses.length],
// 			parent: parent,
// 			parenttype: parenttype,
// 			parentfield: parentfield,
// 			idx: i,
// 			docstatus: 0,
// 			__islocal: 1,
// 		});
// 	}
// 	return rows;
// }

// frappe.ui.form.on("Canvas Test", {
// 	refresh(frm) {
// 		renderCanvasChildTable(frm);
// 		setupToolbarActions(frm);
// 	},
// 	validate(frm) {
// 		if (frm._canvasTable && typeof frm._canvasTable.syncDataToFrappeModel === "function") {
// 			frm._canvasTable.syncDataToFrappeModel();
// 		}
// 	},
// });

// frappe.ui.form.on("Canvas Test Item", {
// 	test_button(frm, cdt, cdn) {
// 		const row = (locals[cdt] && locals[cdt][cdn]) || (frm._canvasTable?.getData()?.find(r => r.name === cdn));
// 		const label = row?.title || row?.row_code || row?.name || cdn;
// 		const Snackbar = window.Snackbar || frappe.snackbar;
// 		const message = __("Button clicked on row: {0}", [label]);
// 		if (Snackbar) {
// 			Snackbar.success(message, {
// 				duration: 3500,
// 				showProgress: true,
// 				action: {
// 					text: __("View"),
// 					onClick: (instance) => {
// 						frappe.msgprint({
// 							title: __("Row Info"),
// 							message: `<pre>${frappe.utils.escape_html(JSON.stringify(row, null, 2))}</pre>`,
// 						});
// 						instance.dismiss();
// 					},
// 				},
// 			});
// 		} else {
// 			frappe.show_alert({
// 				message: message,
// 				indicator: "green",
// 			});
// 		}
// 	},
// });

// let snackbarDemoIndex = 0;

// function showTestSnackbar(frm, type) {
// 	const Snackbar = window.Snackbar || frappe.snackbar;
// 	if (!Snackbar) {
// 		frappe.show_alert({
// 			message: __("Snackbar component is not loaded. Please verify frappe_toolkit bundle."),
// 			indicator: "red",
// 		});
// 		return;
// 	}

// 	const rowCount = (frm && frm.doc && frm.doc.items) ? frm.doc.items.length : 0;

// 	if (!type) {
// 		const demoTypes = ["success", "info", "warning", "error"];
// 		type = demoTypes[snackbarDemoIndex % demoTypes.length];
// 		snackbarDemoIndex++;
// 	}

// 	switch (type) {
// 		case "success":
// 			Snackbar.success(__("Operation succeeded! Table contains {0} rows.", [rowCount]), {
// 				duration: 4000,
// 				showProgress: true,
// 				action: {
// 					text: __("Undo"),
// 					onClick: (instance) => {
// 						Snackbar.info(__("Undo action executed!"));
// 						instance.dismiss();
// 					},
// 				},
// 			});
// 			break;

// 		case "info":
// 			Snackbar.info(__("Canvas table currently has {0} rows loaded.", [rowCount]), {
// 				duration: 4500,
// 				showProgress: true,
// 				action: {
// 					text: __("Details"),
// 					onClick: (instance) => {
// 						frappe.msgprint({
// 							title: __("Canvas Table Info"),
// 							message: __("Doc: <b>{0}</b><br>Rows: <b>{1}</b>", [
// 								frappe.utils.escape_html(frm.doc.name || "New"),
// 								rowCount,
// 							]),
// 						});
// 						instance.dismiss();
// 					},
// 				},
// 			});
// 			break;

// 		case "warning":
// 			Snackbar.warning(__("Warning: Please verify all row quantities and rates."), {
// 				duration: 5000,
// 				showProgress: true,
// 				action: {
// 					text: __("Review"),
// 					onClick: (instance) => {
// 						frm.scroll_to_field("items");
// 						instance.dismiss();
// 					},
// 				},
// 			});
// 			break;

// 		case "error":
// 			Snackbar.error(__("Error: Simulated operation failed on Canvas Test!"), {
// 				duration: 5000,
// 				showProgress: true,
// 				action: {
// 					text: __("Retry"),
// 					onClick: (instance) => {
// 						Snackbar.success(__("Retry action executed successfully!"));
// 						instance.dismiss();
// 					},
// 				},
// 			});
// 			break;

// 		case "top-right":
// 			Snackbar.show({
// 				message: __("Top-Right notification with custom duration!"),
// 				type: "info",
// 				position: "top-right",
// 				duration: 4000,
// 				showProgress: true,
// 				action: {
// 					text: __("Close"),
// 					onClick: (instance) => instance.dismiss(),
// 				},
// 			});
// 			break;

// 		default:
// 			Snackbar.show({
// 				message: __("Snackbar test: {0}", [type]),
// 				type: "default",
// 				duration: 4000,
// 				showProgress: true,
// 			});
// 			break;
// 	}
// }

// let easyDialogDemoIndex = 0;

// function showTestEasyDialog(frm, mode) {
// 	const EasyDialog = window.EasyDialog || frappe.EasyDialog || (window.frappe_toolkit && window.frappe_toolkit.EasyDialog);
// 	const Snackbar = window.Snackbar || frappe.snackbar;

// 	if (!EasyDialog) {
// 		frappe.show_alert({
// 			message: __("EasyDialog component is not loaded. Please verify frappe_toolkit bundle."),
// 			indicator: "red",
// 		});
// 		return;
// 	}

// 	const rowCount = (frm && frm.doc && frm.doc.items) ? frm.doc.items.length : 0;
// 	const docName = frm?.doc?.name || "New Canvas Test";

// 	if (!mode) {
// 		const modes = ["responsive", "confirm", "prompt", "top", "locked", "fullscreen"];
// 		mode = modes[easyDialogDemoIndex % modes.length];
// 		easyDialogDemoIndex++;
// 	}

// 	switch (mode) {
// 		case "responsive":
// 		default:
// 			new EasyDialog({
// 				title: __("EasyDialog: Responsive Position"),
// 				icon: "info",
// 				size: "md",
// 				position: "middle",
// 				mobilePosition: "bottom",
// 				content: `
// 					<p><b>Desktop:</b> Centered vertically in the middle.</p>
// 					<p style="margin-top: 8px;"><b>Mobile (&le; 600px):</b> Slides up from bottom as an elegant bottom sheet.</p>
// 					<div style="margin-top: 14px; padding: 12px; background: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0; font-size: 13px;">
// 						<div>Docname: <b>${frappe.utils.escape_html(docName)}</b></div>
// 						<div>Current Rows: <b>${rowCount}</b></div>
// 					</div>
// 				`,
// 				buttons: [
// 					{
// 						text: __("Dismiss"),
// 						style: "secondary",
// 						onClick: (m) => m.close(),
// 					},
// 					{
// 						text: __("Confirm Action"),
// 						style: "primary",
// 						onClick: (m) => {
// 							m.close();
// 							if (Snackbar) {
// 								Snackbar.success(__("EasyDialog action confirmed for {0}!", [docName]));
// 							}
// 						},
// 					},
// 				],
// 			}).open();
// 			break;

// 		case "top":
// 			new EasyDialog({
// 				title: __("Top Anchored Modal"),
// 				icon: "info",
// 				position: "top",
// 				mobilePosition: "top",
// 				content: __("This modal is anchored to the top of the viewport with a smooth slide-down animation on both desktop and mobile."),
// 				buttons: [
// 					{
// 						text: __("Close"),
// 						style: "secondary",
// 						onClick: (m) => m.close(),
// 					},
// 				],
// 			}).open();
// 			break;

// 		case "bottom":
// 			new EasyDialog({
// 				title: __("Bottom Anchored Modal"),
// 				icon: "warning",
// 				position: "bottom",
// 				mobilePosition: "bottom",
// 				content: __("Anchored to the bottom on desktop, and operates as a native-feeling slide-up bottom sheet on mobile."),
// 				buttons: [
// 					{
// 						text: __("Got it"),
// 						style: "primary",
// 						onClick: (m) => m.close(),
// 					},
// 				],
// 			}).open();
// 			break;

// 		case "middle":
// 			new EasyDialog({
// 				title: __("Centered Everywhere"),
// 				icon: "success",
// 				position: "middle",
// 				mobilePosition: "middle",
// 				content: __("Strictly centered vertically and horizontally on both desktop and mobile screens."),
// 				buttons: [
// 					{
// 						text: __("OK"),
// 						style: "primary",
// 						onClick: (m) => m.close(),
// 					},
// 				],
// 			}).open();
// 			break;

// 		case "locked":
// 			new EasyDialog({
// 				title: __("Locked Modal (Attention Shake)"),
// 				icon: "warning",
// 				position: "middle",
// 				mobilePosition: "bottom",
// 				closeOnClickOutside: false,
// 				closeOnEsc: false,
// 				showCloseButton: false,
// 				content: `
// 					<p><b>Notice:</b> <code>closeOnClickOutside: false</code> and <code>closeOnEsc: false</code> are enabled.</p>
// 					<p style="margin-top: 8px;">Try clicking the backdrop outside or pressing ESC — the dialog will shake to draw attention.</p>
// 				`,
// 				buttons: [
// 					{
// 						text: __("Cancel"),
// 						style: "secondary",
// 						onClick: (m) => m.close(),
// 					},
// 					{
// 						text: __("I Understand"),
// 						style: "primary",
// 						onClick: (m) => {
// 							m.close();
// 							if (Snackbar) {
// 								Snackbar.info(__("Locked modal dismissed safely"));
// 							}
// 						},
// 					},
// 				],
// 			}).open();
// 			break;

// 		case "fullscreen":
// 			new EasyDialog({
// 				title: __("Fullscreen Modal View"),
// 				icon: "info",
// 				size: "fullscreen",
// 				content: `
// 					<div style="max-width: 800px; margin: 0 auto;">
// 						<h2 style="font-size: 22px; color: var(--easy-modal-text-primary); margin-bottom: 12px;">Fullscreen Dialog Mode</h2>
// 						<p style="font-size: 15px; line-height: 1.7; color: var(--easy-modal-text-muted);">
// 							Takes up the entire viewport without distraction. Perfect for complex multi-step forms, document diffs, or data editors.
// 						</p>
// 						<div style="margin-top: 20px; padding: 16px; background: rgba(37, 99, 235, 0.05); border: 1px solid rgba(37, 99, 235, 0.2); border-radius: 12px;">
// 							<b>Table summary:</b> ${rowCount} row(s) loaded in Canvas Table.
// 						</div>
// 					</div>
// 				`,
// 				buttons: [
// 					{
// 						text: __("Exit Fullscreen"),
// 						style: "secondary",
// 						onClick: (m) => m.close(),
// 					},
// 				],
// 			}).open();
// 			break;

// 		case "confirm":
// 			EasyDialog.confirm({
// 				title: __("Delete Rows Confirmation?"),
// 				content: __("Are you sure you want to test the confirm helper? This is a simulation."),
// 				confirmType: "danger",
// 				confirmText: __("Yes, Proceed"),
// 				cancelText: __("Cancel"),
// 			}).then((confirmed) => {
// 				if (confirmed) {
// 					if (Snackbar) Snackbar.error(__("Confirmed action triggered!"));
// 					else frappe.show_alert({ message: __("Confirmed!"), indicator: "orange" });
// 				} else {
// 					if (Snackbar) Snackbar.info(__("Action cancelled"));
// 				}
// 			});
// 			break;

// 		case "prompt":
// 			EasyDialog.prompt({
// 				title: __("Quick Input Required"),
// 				content: __("Please enter a custom note for this Canvas Test:"),
// 				placeholder: __("e.g. Approved for production"),
// 				defaultValue: frm.doc.title || "",
// 			}).then((val) => {
// 				if (val !== null) {
// 					if (Snackbar) {
// 						Snackbar.success(__("You entered: {0}", [val]));
// 					} else {
// 						frappe.show_alert({ message: __("Entered: {0}", [val]), indicator: "green" });
// 					}
// 				}
// 			});
// 			break;

// 		case "alert":
// 			EasyDialog.alert(
// 				__("EasyDialog Alert"),
// 				__("This is a clean static alert helper powered by EasyDialog!"),
// 				"success"
// 			);
// 			break;
// 	}
// }

// function setupToolbarActions(frm) {
// 	// EasyDialog test buttons
// 	frm.add_custom_button(__("Test EasyDialog"), () => {
// 		showTestEasyDialog(frm);
// 	});

// 	frm.add_custom_button(__("Center + Mobile Sheet"), () => showTestEasyDialog(frm, "responsive"), __("EasyDialog Demos"));
// 	frm.add_custom_button(__("Top Position"), () => showTestEasyDialog(frm, "top"), __("EasyDialog Demos"));
// 	frm.add_custom_button(__("Bottom Position"), () => showTestEasyDialog(frm, "bottom"), __("EasyDialog Demos"));
// 	frm.add_custom_button(__("Middle Everywhere"), () => showTestEasyDialog(frm, "middle"), __("EasyDialog Demos"));
// 	frm.add_custom_button(__("Locked (Attention Shake)"), () => showTestEasyDialog(frm, "locked"), __("EasyDialog Demos"));
// 	frm.add_custom_button(__("Fullscreen View"), () => showTestEasyDialog(frm, "fullscreen"), __("EasyDialog Demos"));
// 	frm.add_custom_button(__("Static Confirm"), () => showTestEasyDialog(frm, "confirm"), __("EasyDialog Demos"));
// 	frm.add_custom_button(__("Static Prompt"), () => showTestEasyDialog(frm, "prompt"), __("EasyDialog Demos"));
// 	frm.add_custom_button(__("Static Alert"), () => showTestEasyDialog(frm, "alert"), __("EasyDialog Demos"));

// 	// Snackbar test buttons
// 	frm.add_custom_button(__("Test Snackbar"), () => {
// 		showTestSnackbar(frm);
// 	});

// 	frm.add_custom_button(__("Success"), () => showTestSnackbar(frm, "success"), __("Snackbar Demos"));
// 	frm.add_custom_button(__("Info with Action"), () => showTestSnackbar(frm, "info"), __("Snackbar Demos"));
// 	frm.add_custom_button(__("Warning"), () => showTestSnackbar(frm, "warning"), __("Snackbar Demos"));
// 	frm.add_custom_button(__("Error"), () => showTestSnackbar(frm, "error"), __("Snackbar Demos"));
// 	frm.add_custom_button(__("Top-Right Position"), () => showTestSnackbar(frm, "top-right"), __("Snackbar Demos"));
// 	frm.add_custom_button(__("Dismiss All"), () => {
// 		const Snackbar = window.Snackbar || frappe.snackbar;
// 		if (Snackbar?.dismissAll) {
// 			Snackbar.dismissAll();
// 		}
// 	}, __("Snackbar Demos"));

// 	frm.add_custom_button(__("Load Sample Hierarchy"), () => {
// 		frm.clear_table("items");
// 		buildSampleHierarchyRows().forEach((row) => {
// 			const child = frm.add_child("items");
// 			Object.assign(child, row);
// 			if (!child.row_name) child.row_name = generateRowName();
// 		});
// 		frm.refresh_field("items");
// 		if (frm._canvasTable) {
// 			frm._canvasTable.setData(frm.doc.items || []);
// 		}
// 		frappe.show_alert({ message: __("Loaded sample hierarchy data"), indicator: "green" });
// 	});

// 	frm.add_custom_button(__("Load 2,000 Rows"), () => {
// 		frm.clear_table("items");
// 		const rows = buildMassiveRows(2000, frm);
// 		frm.doc.items = rows;
// 		if (typeof locals !== "undefined") {
// 			if (!locals["Canvas Test Item"]) locals["Canvas Test Item"] = {};
// 			for (let i = 0; i < rows.length; i++) {
// 				locals["Canvas Test Item"][rows[i].name] = rows[i];
// 			}
// 		}
// 		frm.refresh_field("items");
// 		if (frm._canvasTable) {
// 			frm._canvasTable.setData(rows);
// 		}
// 		frappe.show_alert({ message: __("Loaded 2,000 rows into Canvas table"), indicator: "blue" });
// 	});

// 	frm.add_custom_button(__("Load 10,000 Rows"), () => {
// 		frm.clear_table("items");
// 		const rows = buildMassiveRows(10000, frm);
// 		frm.doc.items = rows;
// 		if (typeof locals !== "undefined") {
// 			if (!locals["Canvas Test Item"]) locals["Canvas Test Item"] = {};
// 			for (let i = 0; i < rows.length; i++) {
// 				locals["Canvas Test Item"][rows[i].name] = rows[i];
// 			}
// 		}
// 		frm.refresh_field("items");
// 		if (frm._canvasTable) {
// 			frm._canvasTable.setData(rows);
// 		}
// 		frappe.show_alert({ message: __("Loaded 10,000 rows into Canvas table!"), indicator: "green" });
// 	});
// }

// function getRealDocfieldColumns(frm, fieldname) {
// 	const childDoctype = frm.get_docfield(fieldname)?.options || "Canvas Test Item";
// 	const grid = frm.fields_dict?.[fieldname]?.grid;
// 	const rawFields = (grid && Array.isArray(grid.docfields) && grid.docfields.length > 0)
// 		? grid.docfields
// 		: (typeof frappe !== "undefined" && frappe.meta?.get_docfields ? frappe.meta.get_docfields(childDoctype) : []);

// 	const layoutTypes = new Set(["Section Break", "Column Break", "Tab Break", "HTML", "Fold"]);

// 	return (rawFields || [])
// 		.filter((df) => df && df.fieldname && !layoutTypes.has(df.fieldtype) && !df.hidden)
// 		.map((df) => {
// 			let width = 120;
// 			if (df.fieldname === "title") width = 240;
// 			else if (df.fieldname === "item_code") width = 140;
// 			else if (df.fieldname === "item_name") width = 180;
// 			else if (df.fieldname === "row_code" || df.fieldname === "row_name" || df.fieldname === "parent_row_name") width = 110;
// 			else if (df.fieldname === "indent" || df.fieldname === "is_group") width = 75;
// 			else if (df.fieldname === "uom") width = 85;
// 			else if (Number(df.columns)) width = Math.max(80, Number(df.columns) * 70);

// 			const isNumber = ["Currency", "Float", "Int", "Percent"].includes(df.fieldtype);
// 			const align = isNumber ? "right" : (df.fieldtype === "Check" ? "center" : "left");

// 			return {
// 				fieldname: df.fieldname,
// 				label: __(df.label || df.fieldname),
// 				fieldtype: df.fieldtype || "Data",
// 				options: df.options,
// 				default: df.default,
// 				placeholder: df.placeholder,
// 				precision: df.precision,
// 				fetch_from: df.fetch_from,
// 				fetch_if_empty: df.fetch_if_empty,
// 				width: width,
// 				align: align,
// 				read_only: Boolean(df.read_only),
// 				reqd: Boolean(df.reqd),
// 			};
// 		});
// }

// function renderCanvasChildTable(frm) {
// 	const field = frm.fields_dict.canvas_table_html;
// 	if (!field || !field.wrapper) return;

// 	field.wrapper.innerHTML = "";
// 	const mountPoint = document.createElement("div");
// 	mountPoint.style.width = "100%";
// 	mountPoint.style.height = "520px";
// 	field.wrapper.appendChild(mountPoint);

// 	const CanvasTableClass = (window.ditech && window.ditech.ui && window.ditech.ui.CanvasChildTable)
// 		? window.ditech.ui.CanvasChildTable
// 		: null;

// 	if (!CanvasTableClass) {
// 		mountPoint.innerHTML = `
// 			<div class="alert alert-warning" style="margin: 10px 0;">
// 				<strong>CanvasChildTable not loaded!</strong> Please check frappe_toolkit bundle assets.
// 			</div>
// 		`;
// 		return;
// 	}

// 	// let fields = getRealDocfieldColumns(frm, "items");

// 	// Set up the columns for the Canvas table based on the child doctype's fields
// 	let fields = [
// 		{
// 			columns: 1,
// 			fieldname: "row_code",
// 			fieldtype: "Data",
// 			in_list_view: 1,
// 			label: "Row Code"
// 		},
// 		{
// 			columns: 1,
// 			fieldname: "row_name",
// 			fieldtype: "Data",
// 			in_list_view: 1,
// 			label: "Row Name",
// 			read_only: 1
// 		},
// 		{
// 			columns: 1,
// 			fieldname: "parent_row_name",
// 			fieldtype: "Data",
// 			in_list_view: 1,
// 			label: "Parent Row Name",
// 			read_only: 1
// 		},
// 		{
// 			columns: 1,
// 			default: "0",
// 			fieldname: "indent",
// 			fieldtype: "Int",
// 			in_list_view: 1,
// 			label: "Indent"
// 		},
// 		{
// 			columns: 1,
// 			default: "0",
// 			fieldname: "is_group",
// 			fieldtype: "Check",
// 			in_list_view: 1,
// 			label: "Is Group"
// 		},
// 		{
// 			columns: 2,
// 			fieldname: "item_code",
// 			fieldtype: "Link",
// 			in_list_view: 1,
// 			label: "Item Code",
// 			options: "Item",
// 			width: 140
// 		},
// 		{
// 			columns: 2,
// 			fieldname: "item_name",
// 			fieldtype: "Data",
// 			in_list_view: 1,
// 			label: "Item Name",
// 			fetch_from: "item_code.item_name",
// 			read_only: 1,
// 			width: 180
// 		},
// 		{
// 			columns: 3,
// 			fieldname: "title",
// 			fieldtype: "Data",
// 			in_list_view: 1,
// 			label: "Title",
// 			reqd: 1
// 		},
// 		{
// 			columns: 1,
// 			fieldname: "uom",
// 			fieldtype: "Link",
// 			in_list_view: 1,
// 			label: "UOM",
// 			options: "UOM"
// 		},
// 		{
// 			columns: 1,
// 			default: "0",
// 			fieldname: "qty",
// 			fieldtype: "Float",
// 			in_list_view: 1,
// 			label: "Qty",
// 			align: "right"
// 		},
// 		{
// 			columns: 1,
// 			default: "0",
// 			fieldname: "rate",
// 			fieldtype: "Currency",
// 			in_list_view: 1,
// 			label: "Rate",
// 			align: "right"
// 		},
// 		{
// 			columns: 1,
// 			default: "0",
// 			fieldname: "amount",
// 			fieldtype: "Currency",
// 			in_list_view: 1,
// 			label: "Amount",
// 			align: "right",
// 			read_only: 1
// 		},
// 		{
// 			columns: 1,
// 			default: "Low",
// 			fieldname: "priority",
// 			fieldtype: "Select",
// 			in_list_view: 1,
// 			label: "Priority",
// 			options: "Low\nMedium\nHigh"
// 		},
// 		{
// 			columns: 1,
// 			default: "Open",
// 			fieldname: "status",
// 			fieldtype: "Select",
// 			in_list_view: 1,
// 			label: "Status",
// 			options: "Open\nIn Progress\nCompleted\nCancelled"
// 		},
// 		{
// 			fieldname: "test_percent",
// 			label: __("Percent"),
// 			fieldtype: "Percent",
// 			default: 0,
// 			width: 100,
// 			editable: true,
// 			in_list_view: 0,
// 			// placeholder: "0.00%",
// 		},
// 	];

// 	const testing_fields = [
// 		// Additional fieldtypes to test all Frappe fieldtype cases
// 		{
// 			fieldname: "test_attach",
// 			label: __("Attach"),
// 			fieldtype: "Attach",
// 			width: 150,
// 			editable: true,
// 		},
// 		{
// 			fieldname: "test_attach_image",
// 			label: __("Attach Image"),
// 			fieldtype: "Attach Image",
// 			width: 150,
// 			editable: true,
// 		},
// 		{
// 			fieldname: "test_autocomplete",
// 			label: __("Autocomplete"),
// 			fieldtype: "Autocomplete",
// 			options: "Option A\nOption B\nOption C",
// 			width: 140,
// 			editable: true,
// 		},
// 		{
// 			fieldname: "test_barcode",
// 			label: __("Barcode"),
// 			fieldtype: "Barcode",
// 			width: 140,
// 			editable: true,
// 		},
// 		{
// 			fieldname: "test_button",
// 			label: __("Button"),
// 			fieldtype: "Button",
// 			width: 110,
// 			editable: true,
// 		},
// 		{
// 			fieldname: "test_check",
// 			label: __("Check"),
// 			fieldtype: "Check",
// 			width: 80,
// 			editable: true,
// 		},
// 		{
// 			fieldname: "test_code",
// 			label: __("Code"),
// 			fieldtype: "Code",
// 			options: "Python",
// 			width: 160,
// 			editable: true,
// 		},
// 		{
// 			fieldname: "test_color",
// 			label: __("Color"),
// 			fieldtype: "Color",
// 			width: 110,
// 			editable: true,
// 		},
// 		{
// 			fieldname: "test_datetime",
// 			label: __("Datetime"),
// 			fieldtype: "Datetime",
// 			width: 170,
// 			editable: true,
// 			placeholder: "dd-mm-yyyy hh:mm:ss",
// 		},
// 		{
// 			fieldname: "test_duration",
// 			label: __("Duration"),
// 			fieldtype: "Duration",
// 			width: 120,
// 			editable: true,
// 		},
// 		{
// 			fieldname: "test_dynamic_doctype",
// 			label: __("Dynamic Ref Type"),
// 			fieldtype: "Link",
// 			options: "DocType",
// 			default: "Task",
// 			width: 150,
// 			editable: true,
// 		},
// 		{
// 			fieldname: "test_dynamic_link",
// 			label: __("Dynamic Link"),
// 			fieldtype: "Dynamic Link",
// 			options: "test_dynamic_doctype",
// 			width: 150,
// 			editable: true,
// 		},
// 		{
// 			fieldname: "test_geolocation",
// 			label: __("Geolocation"),
// 			fieldtype: "Geolocation",
// 			width: 160,
// 			editable: true,
// 		},
// 		{
// 			fieldname: "test_heading",
// 			label: __("Heading"),
// 			fieldtype: "Heading",
// 			width: 120,
// 			editable: false,
// 		},
// 		{
// 			fieldname: "test_html",
// 			label: __("HTML"),
// 			fieldtype: "HTML",
// 			options: '<span class="text-muted">Sample HTML Content</span>',
// 			width: 150,
// 			editable: false,
// 		},
// 		{
// 			fieldname: "test_html_editor",
// 			label: __("HTML Editor"),
// 			fieldtype: "HTML Editor",
// 			width: 180,
// 			editable: true,
// 		},
// 		{
// 			fieldname: "test_icon",
// 			label: __("Icon"),
// 			fieldtype: "Icon",
// 			width: 120,
// 			editable: true,
// 		},
// 		{
// 			fieldname: "test_image",
// 			label: __("Image"),
// 			fieldtype: "Image",
// 			options: "test_attach_image",
// 			width: 130,
// 			editable: false,
// 		},
// 		{
// 			fieldname: "test_int",
// 			label: __("Int"),
// 			fieldtype: "Int",
// 			default: 1,
// 			width: 90,
// 			editable: true,
// 			placeholder: "0",
// 		},
// 		{
// 			fieldname: "test_json",
// 			label: __("JSON"),
// 			fieldtype: "JSON",
// 			width: 160,
// 			editable: true,
// 		},
// 		{
// 			fieldname: "test_text_editor",
// 			label: __("Text Editor"),
// 			fieldtype: "Text Editor",
// 			width: 180,
// 			editable: true,
// 		},
// 		{
// 			fieldname: "test_long_text",
// 			label: __("Long Text"),
// 			fieldtype: "Long Text",
// 			width: 180,
// 			editable: true,
// 		},
// 		{
// 			fieldname: "test_markdown_editor",
// 			label: __("Markdown Editor"),
// 			fieldtype: "Markdown Editor",
// 			width: 180,
// 			editable: true,
// 		},
// 		{
// 			fieldname: "test_password",
// 			label: __("Password"),
// 			fieldtype: "Password",
// 			width: 130,
// 			editable: true,
// 		},
// 		{
// 			fieldname: "test_percent",
// 			label: __("Percent"),
// 			fieldtype: "Percent",
// 			default: 0,
// 			width: 100,
// 			editable: true,
// 			placeholder: "0.00%",
// 		},
// 		{
// 			fieldname: "test_phone",
// 			label: __("Phone"),
// 			fieldtype: "Phone",
// 			width: 140,
// 			editable: true,
// 		},
// 		{
// 			fieldname: "test_rating",
// 			label: __("Rating"),
// 			fieldtype: "Rating",
// 			width: 110,
// 			editable: true,
// 		},
// 		{
// 			fieldname: "test_read_only",
// 			label: __("Read Only"),
// 			fieldtype: "Read Only",
// 			default: "Read Only Value",
// 			width: 140,
// 			editable: false,
// 		},
// 		{
// 			fieldname: "test_signature",
// 			label: __("Signature"),
// 			fieldtype: "Signature",
// 			width: 150,
// 			editable: true,
// 		},
// 		{
// 			fieldname: "test_small_text",
// 			label: __("Small Text"),
// 			fieldtype: "Small Text",
// 			width: 160,
// 			editable: true,
// 		},
// 		{
// 			fieldname: "test_table",
// 			label: __("Table"),
// 			fieldtype: "Table",
// 			options: "Task Depends On",
// 			width: 140,
// 			editable: true,
// 		},
// 		{
// 			fieldname: "test_table_multiselect",
// 			label: __("Table MultiSelect"),
// 			fieldtype: "Table MultiSelect",
// 			options: "Task Depends On",
// 			width: 160,
// 			editable: true,
// 		},
// 		{
// 			fieldname: "test_text",
// 			label: __("Text"),
// 			fieldtype: "Text",
// 			width: 160,
// 			editable: true,
// 		},
// 		{
// 			fieldname: "test_time",
// 			label: __("Time"),
// 			fieldtype: "Time",
// 			width: 110,
// 			editable: true,
// 			placeholder: "hh:mm:ss",
// 		}
// 	]

// 	frm._canvasTable = new CanvasTableClass({
// 		parent: mountPoint,
// 		frm: frm,
// 		fieldname: "items",
// 		child_doctype: "Canvas Test Item",
// 		enable_hierarchy: true,
// 		indent_field: "indent",
// 		is_group_field: "is_group",
// 		hierarchy_field: "parent_row_name",
// 		only_in_list_view: true,
// 		// columns: fields,
// 		// TODO: Uncomment the following line to include testing fields in the Canvas table
// 		columns: [...fields, ...testing_fields],
// 		data: frm.doc.items || [],
// 		on_button_click: function (fieldname, row, frm) {
// 			if (fieldname === "test_button") {
// 				const Snackbar = window.Snackbar || frappe.snackbar;
// 				const label = row?.title || row?.row_code || row?.name || "Row";
// 				if (Snackbar) {
// 					Snackbar.success(__("Canvas Button clicked on: {0}", [label]), {
// 						duration: 3500,
// 						showProgress: true,
// 						action: {
// 							text: __("Details"),
// 							onClick: (instance) => {
// 								frappe.msgprint({
// 									title: __("Row Info"),
// 									message: `<pre>${frappe.utils.escape_html(JSON.stringify(row, null, 2))}</pre>`,
// 								});
// 								instance.dismiss();
// 							},
// 						},
// 					});
// 				} else {
// 					console.log("Button triggered via options:", fieldname, row);
// 				}
// 			}
// 		}
// 	});

// 	// Example: Add a custom dropdown option from instance
// 	frm._canvasTable.addToolbarDropdownItem({
// 		id: "test-easydialog-action",
// 		label: "Test EasyDialog",
// 		icon: "fa fa-window-maximize",
// 		on_click: () => {
// 			showTestEasyDialog(frm);
// 		},
// 	});

// 	frm._canvasTable.addToolbarDropdownItem({
// 		id: "test-snackbar-action",
// 		label: "Test Snackbar",
// 		icon: "fa fa-bell",
// 		on_click: () => {
// 			showTestSnackbar(frm);
// 		},
// 	});

// 	frm._canvasTable.addToolbarDropdownItem({
// 		id: "copy-visible-json",
// 		label: "Copy Visible as JSON",
// 		icon: "fa fa-code",
// 		on_click: (table) => {
// 			table.copyRowsAsJson(true);
// 		},
// 	});

// 	// Example: Column Decorator (supports object return and cell.style mutation)
// 	frm._canvasTable.setColumnDecorator("*", {
// 		body: ({ cell, row, value, isDark }) => {
// 			if (row && row.is_group) {
// 				cell.style.fontWeight = "600";
// 				cell.style.backgroundColor = isDark ? "#243144" : "#f8fafc";
// 			}
// 			if (row && row.status === "Completed") {
// 				return isDark
// 					? { backgroundColor: "rgba(34, 197, 94, 0.22)", color: "#86efac" }
// 					: { backgroundColor: "rgb(206, 234, 214)", color: "rgb(13, 101, 45)" };
// 			}
// 		},
// 	});

// 	// Example: Dynamic Cell Read-Only Rule (e.g. Completed rows lock all fields except status)
// 	frm._canvasTable.setCellReadOnlyRule(({ row, fieldname }) => {
// 		return Boolean(row && row.status === "Completed" && fieldname !== "status");
// 	});

// 	// Auto-compute amount when qty or rate changes
// 	frm._canvasTable.on("change", ({ row, fieldname }) => {
// 		if (fieldname === "qty" || fieldname === "rate") {
// 			const qty = parseFloat(row.qty) || 0;
// 			const rate = parseFloat(row.rate) || 0;
// 			row.amount = qty * rate;
// 			frm._canvasTable.requestRender();
// 		}
// 	});
// }
