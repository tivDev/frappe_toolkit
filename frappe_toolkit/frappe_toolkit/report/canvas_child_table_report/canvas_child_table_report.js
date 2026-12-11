// Copyright (c) 2026, tiv and contributors
// For license information, please see license.txt

frappe.query_reports["Canvas Child Table Report"] = {
	filters: [
		{
			fieldname: "company",
			label: __("Company"),
			fieldtype: "Link",
			options: "Company",
			reqd: 1,
			default: frappe.defaults.get_user_default("Company"),
		},
	],

	onload: function (report) {
		this.configure_report(report);
	},

	configure_report(report) {
		report.render_datatable = function () {
			const self = this;

			const render = () => {
				const CanvasTable = window.ditech?.ui?.CanvasChildTable;

				if (typeof CanvasTable !== "function") {
					self.$report.empty().show();
					const warning = document.createElement("div");
					warning.className = "alert alert-warning";
					warning.textContent = __("CanvasChildTable failed to load from frappe_toolkit.bundle.ts.");
					self.$report.append(warning);
					return;
				}

				if (self.canvas_child_table) {
					self.canvas_child_table.destroy();
					self.canvas_child_table = null;
				}

				self.$report.empty().show();

				const mountPoint = document.createElement("div");
				mountPoint.style.width = "100%";
				mountPoint.style.height = "520px";
				self.$report.append(mountPoint);

				const columns = (self.columns || [])
					.filter((column) => !column.hidden)
					.map((column) => ({
						fieldname: column.fieldname,
						label: column.label || column.fieldname,
						fieldtype: column.fieldtype || "Data",
						options: column.options,
						width: Number(column.width) || 120,
					}));

				const additionalHeaderRows = [
					[
						{ fieldname: "account", rowspan: 2, label: __("Account") },
						{ fieldname: "account_number", label: __("Code") },
						{ fieldname: "account_type", endFieldname: "root_type", label: __("Classification") },
						{ fieldname: "disabled", endFieldname: "is_group", label: __("Flags") },
					],
					// [
					// 	{ fieldname: "account", label: __("Name") },
					// 	{ fieldname: "account_number", label: __("Number") },
					// 	{ fieldname: "account_type", label: __("Type") },
					// 	{ fieldname: "report_type", label: __("Report") },
					// 	{ fieldname: "root_type", label: __("Root") },
					// 	{ fieldname: "disabled", label: __("Disabled") },
					// 	{ fieldname: "is_group", label: __("Group") },
					// ],
				];

				self.canvas_child_table = new CanvasTable({
					parent: mountPoint,
					columns: columns,
					data: self.data || [],
					editable: false,
					// show_toolbar: false,
					show_column_filters: false,
					// hide_search_box_globle: true,
					show_status_bar: true,
					show_checkbox: false,
					show_context_menu: false,
					show_copy_buttons: false,
					// additional_header_rows: additionalHeaderRows,
					additional_header_start_index: 1,
					additional_header_row_height: 26,
					enable_hierarchy: true,
					hierarchy_field: "parent_account",
					indent_field: "indent",
					is_group_field: "is_group",
					row_height: 30,
				});
			};

			if (typeof window.ditech?.ui?.CanvasChildTable !== "function" && frappe.require) {
				frappe.require("frappe_toolkit.bundle.ts", render);
				return;
			}

			render();
		};

		if (report.data && report.$report) {
			report.render_datatable();
		}
	},
};
