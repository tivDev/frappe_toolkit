# Copyright (c) 2026, tiv and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from frappe.utils import flt


class CanvasTest(Document):
    pass
	# def validate(self):
	# 	self._ensure_row_names()
	# 	self._normalize_amounts()

	# def _ensure_row_names(self):
	# 	seen = set()
	# 	for row in self.items or []:
	# 		if not row.row_name or row.row_name in seen:
	# 			row.row_name = frappe.generate_hash(length=10)
	# 		seen.add(row.row_name)

	# def _normalize_amounts(self):
	# 	for row in self.items or []:
	# 		if not row.is_group:
	# 			row.amount = flt(row.qty) * flt(row.rate)
