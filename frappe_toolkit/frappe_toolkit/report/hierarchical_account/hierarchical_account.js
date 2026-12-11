// Copyright (c) 2026, tiv and contributors
// For license information, please see license.txt
frappe.query_reports["Hierarchical Account"] = {
	filters: [
		{
			fieldname: "company",
			label: __("Company"),
			fieldtype: "Link",
			options: "Company",
			reqd: 1,
			default: frappe.defaults.get_user_default("Company"),
		},
		{
			fieldname: "freeze_account",
			label: __("Freeze"),
			fieldtype: "Select",
			options: [
				"",
				"Yes",
				"No",
			],
		},
	],
	onload: function (report) {
		this.configure_report(report);
	},
	configure_report(report) {
		report.updateColumn = this.updateColumn;
		report.createColumnDecorator = this.createColumnDecorator;

		const configureReport = () => {
			try {
				ditech.ui.EasyTable.configureReport(report, {
					disableColumnMove: true,
					before_render: function () {
						this.columns.forEach(column => {
							this.updateColumn(
								this.columns,
								column.fieldname,
								{
									cell_decorator: this.createColumnDecorator(column.fieldname)
								}
							);

						});
					},
					additional_header_rows: [
						{
							classname: "easy-table-group-row-primary",
							cells: [
								{
									label: __("No"),
									fieldname: "sequence_number",
									rowspan: 3,
									styles: {
										backgroundColor:
											"var(--rp-color-bg-sequence)",
									},
								},
								{
									label: __("Chart of Accounts"),
									fieldname: "account",
									endFieldname: "account_number",
									align: "center",
									rowspan: 2,
									styles: { backgroundColor: "#0b5394", color: "#ffffff" }
								},
								{
									label: __("Classification"),
									fieldname: "account_type",
									endFieldname: "root_type",
									align: "center",
									styles: { backgroundColor: "#0b5394", color: "#ffffff" }
								},
								{
									label: __("Flags"),
									fieldname: "disabled",
									endFieldname: "freeze_account",
									align: "center",
									styles: { backgroundColor: "#0b5394", color: "#ffffff" }
								},
							],
						},
						{
							cells: [
								{
									label: __("Account Type"),
									fieldname: "account_type",
									align: "center",
									styles: { backgroundColor: "#0b5394", color: "#ffffff" }
								},
								{
									label: __("Report / Root"),
									fieldname: "report_type",
									endFieldname: "root_type",
									align: "center",
									styles: { backgroundColor: "#0b5394", color: "#ffffff" }
								},
								{
									label: __("Status"),
									fieldname: "disabled",
									endFieldname: "freeze_account",
									align: "center",
									styles: { backgroundColor: "#0b5394", color: "#ffffff" }
								},
							],
						},
					],

					custom_button: [
						{
							label: __("Help"),
							classname: "btn btn-secondary btn-sm text-info",
							action: "help",
							tooltip: __("Click for help on this report"),

							onclick: function () {
								frappe.msgprint({
									title: __("Help"),
									message: __(
										"This report displays the hierarchical structure of accounts in the selected company. You can expand or collapse account groups to view their child accounts. Use the filters to select a specific company."
									),
									indicator: "blue",
								});
							},
						},
					],
				});
			} catch (error) {
				// if (typeof ditech === "undefined" || !ditech?.ui?.EasyTable) {
				// 	frappe.throw(
				// 		__("EasyTable failed to load from testing.bundle.js.")
				// 	);
				// }
				// throw error;
				console.error(error);
			}
		};

		configureReport();
	},


	updateColumn(columns, fieldname, values) {
		const column = columns.find(
			(column) => column.fieldname === fieldname
		);

		if (!column) {
			return false;
		}

		Object.assign(column, values);

		return true;
	},
	createColumnDecorator(fieldname) {
		return {
			header(value, row, column, me) {
				return {
					styles: { backgroundColor: "#0b5394", color: "#ffffff", fontStyle: "italic" },
				};
			},

			body(value, row, column, me) {
				const n = Number(value);
				if (row.is_group) {
					return {
						styles: { background: "#fef9c3" },
						classname: "row-group",
					};
				}
			},
		};
	}
}