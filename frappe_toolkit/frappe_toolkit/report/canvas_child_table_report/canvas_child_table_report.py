# Copyright (c) 2026, tiv and contributors
# For license information, please see license.txt

import frappe
from frappe import _


def execute(filters=None):
	filters = filters or {}
	company = filters.get("company")

	if not company:
		frappe.throw(_("Please select Company"))

	return get_columns(), get_account_rows(company)


def get_columns():
	return [
		{
			"fieldname": "account",
			"label": _("Account"),
			"fieldtype": "Link",
			"options": "Account",
			"width": 320,
		},
		{
			"fieldname": "account_number",
			"label": _("Account Number"),
			"fieldtype": "Data",
			"width": 130,
		},
		{
			"fieldname": "account_type",
			"label": _("Account Type"),
			"fieldtype": "Data",
			"width": 160,
		},
		{
			"fieldname": "report_type",
			"label": _("Report Type"),
			"fieldtype": "Data",
			"width": 130,
		},
		{
			"fieldname": "root_type",
			"label": _("Root Type"),
			"fieldtype": "Data",
			"width": 130,
		},
		{
			"fieldname": "disabled",
			"label": _("Disabled"),
			"fieldtype": "Check",
			"width": 90,
		},
		{
			"fieldname": "is_group",
			"label": _("Is Group"),
			"fieldtype": "Check",
			"width": 90,
		},
	]


def get_account_rows(company):
	accounts = frappe.get_all(
		"Account",
		filters={"company": company},
		fields=[
			"name",
			"parent_account",
			"account_number",
			"account_type",
			"report_type",
			"root_type",
			"disabled",
			"is_group",
		],
		order_by="lft",
	)

	if not accounts:
		return []

	account_names = {account.name for account in accounts}
	children_by_parent = {}

	for account in accounts:
		parent = account.parent_account if account.parent_account in account_names else ""
		children_by_parent.setdefault(parent, []).append(account)

	for parent in children_by_parent:
		children_by_parent[parent].sort(key=lambda account: int(account.account_number or 0))

	rows = []

	def add_children(parent, indent):
		for account in children_by_parent.get(parent, []):
			rows.append({
				"name": account.name,
				"parent_account": account.parent_account or "",
				"account": account.name,
				"account_number": account.account_number,
				"account_type": account.account_type,
				"report_type": account.report_type,
				"root_type": account.root_type,
				"disabled": account.disabled,
				"is_group": account.is_group,
				"indent": indent,
			})
			add_children(account.name, indent + 1)

	add_children("", 0)

	return rows
