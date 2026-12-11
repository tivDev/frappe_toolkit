# Copyright (c) 2026, tiv and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from frappe.utils import flt


class HierarchyTest(Document):
	def validate(self):
		self._ensure_row_names()
		self._normalize_hierarchy_and_amounts()

	def _ensure_row_names(self):
		seen = set()
		for row in self.items or []:
			if not row.row_name or row.row_name in seen:
				row.row_name = frappe.generate_hash(length=10)
			seen.add(row.row_name)

	def _normalize_hierarchy_and_amounts(self):
		items = list(self.items or [])
		if not items:
			return

		children_map = {}
		by_row_name = {row.row_name: row for row in items if row.row_name}
		roots = []

		for row in items:
			parent_key = (row.parent_row_name or "").strip()
			if parent_key and parent_key in by_row_name and parent_key != row.row_name:
				children_map.setdefault(parent_key, []).append(row)
			else:
				row.parent_row_name = ""
				roots.append(row)

		ordered = []
		visited = set()

		def walk(item, depth=0):
			if item.row_name in visited:
				return
			visited.add(item.row_name)

			children = children_map.get(item.row_name, [])
			item.indent = depth
			item.is_group = 1 if children else (1 if item.is_group else 0)
			ordered.append(item)

			for child in children:
				walk(child, depth + 1)

		for root in roots:
			walk(root, 0)

		for item in items:
			if item.row_name not in visited:
				walk(item, int(item.indent or 0))

		for idx, row in enumerate(ordered, start=1):
			row.idx = idx
			if not row.is_group:
				row.amount = flt(row.qty) * flt(row.rate)

		for i in range(len(ordered) - 1, -1, -1):
			row = ordered[i]
			if not row.is_group:
				continue
			parent_indent = int(row.indent or 0)
			total = 0.0
			for j in range(i + 1, len(ordered)):
				child = ordered[j]
				child_indent = int(child.indent or 0)
				if child_indent <= parent_indent:
					break
				if child_indent == parent_indent + 1:
					total += flt(child.amount)
			row.amount = total

		self.set("items", ordered)
