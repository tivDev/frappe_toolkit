# Copyright (c) 2026, tiv and contributors
# For license information, please see license.txt

import frappe
from frappe import _


# --------------------------------------------------------
# MAIN EXECUTE
# --------------------------------------------------------
def execute(filters=None):
    columns = get_columns()
    data = get_account_tree(filters)
    return columns, data


# --------------------------------------------------------
# COLUMNS
# --------------------------------------------------------
def get_columns():
    return [
        {
            "fieldname": "account",
            "label": _("Account"),
            "fieldtype": "Link",
            "options": "Account",
            "width": 400,
        },
        {
            "fieldname": "account_number",
            "label": _("Account Number"),
            "fieldtype": "Data",
            "width": 120,
        },
        {
            "fieldname": "account_type",
            "label": _("Account Type"),
            "fieldtype": "Data",
            "width": 150,
        },
        {
            "fieldname": "report_type",
            "label": _("Report Type"),
            "fieldtype": "Data",
            "width": 120,
        },
        {
            "fieldname": "root_type",
            "label": _("Root Type"),
            "fieldtype": "Data",
            "width": 120,
        },
        {
            "fieldname": "disabled",
            "label": _("Disabled"),
            "fieldtype": "Check",
            "width": 80,
        },
        {
            "fieldname": "is_group",
            "label": _("Is Group"),
            "fieldtype": "Check",
            "width": 80,
        },
        {
            "fieldname": "freeze_account",
            "label": _("Freeze Account"),
            "fieldtype": "Data",
            "width": 120,
        },
    ]


# --------------------------------------------------------
# GET FULL ACCOUNT TREE
# --------------------------------------------------------
def get_account_tree(filters):
    filters = filters or {}
    company = filters.get("company")

    if not company:
        frappe.throw(_("Please select Company"))

    query_filters = {
        "company": company,
    }

    if filters.get("freeze_account"):
        if filters.get("freeze_account") == "No":
            query_filters["freeze_account"] = ["in", ["No", ""]]
        else:
            query_filters["freeze_account"] = filters.get("freeze_account")

    # --------------------------------------------------------
    # FETCH ALL ACCOUNTS
    # --------------------------------------------------------
    accounts = frappe.get_all(
        "Account",
        filters=query_filters,
        fields=[
            "name",
            "company",
            "parent_account",
            "account_number",
            "account_type",
            "report_type",
            "root_type",
            "disabled",
            "is_group",
            "freeze_account",
        ],
        order_by="lft",
    )

    if not accounts:
        return []

    # --------------------------------------------------------
    # BUILD TREE MAP
    # --------------------------------------------------------
    account_names = {acc.name for acc in accounts}
    tree = {}

    for acc in accounts:
        parent = acc.parent_account if acc.parent_account in account_names else "ROOT"
        tree.setdefault(parent, []).append(acc)

    # --------------------------------------------------------
    # SORT BY ACCOUNT NUMBER
    # --------------------------------------------------------
    def sort_key(acc):
        try:
            return int(acc.account_number or 0)
        except (ValueError, TypeError):
            return 0

    for parent in tree:
        tree[parent].sort(key=sort_key)

    # --------------------------------------------------------
    # BUILD HIERARCHICAL ROWS
    # --------------------------------------------------------
    result = []
    visited = set()

    def add_children(parent, indent=0):
        for acc in tree.get(parent, []):
            if acc.name in visited:
                continue
            visited.add(acc.name)
            result.append({
                "account": acc.name,
                "parent_account": acc.parent_account,
                "account_number": acc.account_number,
                "account_type": acc.account_type,
                "report_type": acc.report_type,
                "root_type": acc.root_type,
                "disabled": acc.disabled,
                "is_group": acc.is_group,
                "freeze_account": acc.freeze_account,
                "indent": indent,
            })

            if acc.is_group or acc.name in tree:
                add_children(
                    acc.name,
                    indent + 1,
                )

    # --------------------------------------------------------
    # ROOT ACCOUNTS
    # --------------------------------------------------------
    add_children("ROOT", 0)

    # Fallback for any unvisited accounts
    for acc in accounts:
        if acc.name not in visited:
            visited.add(acc.name)
            result.append({
                "account": acc.name,
                "parent_account": acc.parent_account,
                "account_number": acc.account_number,
                "account_type": acc.account_type,
                "report_type": acc.report_type,
                "root_type": acc.root_type,
                "disabled": acc.disabled,
                "is_group": acc.is_group,
                "freeze_account": acc.freeze_account,
                "indent": 0,
            })

    return result