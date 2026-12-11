import frappe
from frappe.desk.query_report import run as query_report_run
from frappe_toolkit.helper.table_setting import get_table_report_config


def _sync_table_config_columns(doctype, report_name, table_config, report_columns):
	if not table_config or not table_config.get("exists") or not isinstance(table_config.get("data"), dict):
		return

	data = table_config["data"]
	db_columns = data.get("columns")
	if not isinstance(db_columns, list) or not report_columns:
		return

	def get_fieldname(c):
		if isinstance(c, dict):
			return c.get("fieldname") or c.get("id")
		if isinstance(c, str):
			return c.split(":")[0]
		return None

	report_col_map = {}
	for c in report_columns:
		fn = get_fieldname(c)
		if fn:
			report_col_map[fn] = c if isinstance(c, dict) else {"fieldname": fn, "label": fn}

	original_len = len(db_columns)
	valid_db_columns = [
		c
		for c in db_columns
		if isinstance(c, dict)
		and (c.get("fieldname") in report_col_map or c.get("fieldname") == "sequence_number")
	]
	valid_fieldnames = {
		c.get("fieldname")
		for c in valid_db_columns
		if isinstance(c, dict) and c.get("fieldname")
	}

	for fn, r_col in report_col_map.items():
		if fn not in valid_fieldnames:
			valid_db_columns.append(dict(r_col))
			valid_fieldnames.add(fn)

	data["columns"] = valid_db_columns

	if len(valid_db_columns) != original_len or any(
		i >= len(db_columns) or valid_db_columns[i].get("fieldname") != db_columns[i].get("fieldname")
		for i in range(len(valid_db_columns))
	):
		try:
			frappe.enqueue(
				"testing.helper.table_setting._save_table_report_config",
				doctype=doctype,
				report_name=report_name,
				columns=valid_db_columns,
				additional_settings=data.get("additional_settings"),
				queue="short",
				enqueue_after_commit=True,
			)
		except Exception:
			pass

@frappe.whitelist()
@frappe.read_only()
def run(
	report_name,
	filters=None,
	user=None,
	ignore_prepared_report=False,
	custom_columns=None,
	is_tree=False,
	parent_field=None,
	are_default_filters=True,
):
	result = query_report_run(
		report_name=report_name,
		filters=filters,
		user=user,
		ignore_prepared_report=ignore_prepared_report,
		custom_columns=custom_columns,
		is_tree=is_tree,
		parent_field=parent_field,
		are_default_filters=are_default_filters,
	)

	doctype = frappe.get_cached_value("Report", report_name, "ref_doctype")
	result["table_config"] = get_table_report_config(doctype, report_name)
	_sync_table_config_columns(doctype, report_name, result.get("table_config"), result.get("columns"))

	return result
