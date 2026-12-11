import json
import frappe

SETTING_USER = "Administrator"

@frappe.whitelist()
def save_table_report_config(
    doctype,
    report_name,
    columns,
    additional_settings=None,
):
    frappe.enqueue(
        _save_table_report_config,
        doctype=doctype,
        report_name=report_name,
        columns=columns,
        additional_settings=additional_settings,
        queue="short",
        enqueue_after_commit=True,
    )


def _save_table_report_config(
    doctype,
    report_name,
    columns,
    additional_settings=None,
):
    setting_key = f"{doctype}/{report_name}"

    if isinstance(columns, str):
        columns = json.loads(columns)

    if isinstance(additional_settings, str):
        additional_settings = json.loads(additional_settings)

    data = {
        "columns": columns,
        "additional_settings": additional_settings or {},
    }

    data_json = frappe.as_json(data)

    # Check whether the setting already exists.
    existing = frappe.db.sql(
        """
        SELECT `user`
        FROM `__UserSettings`
        WHERE `user` = %s
          AND `doctype` = %s
        LIMIT 1
        """,
        (SETTING_USER, setting_key),
        as_dict=True,
    )

    if existing:
        frappe.db.sql(
            """
            UPDATE `__UserSettings`
            SET `data` = %s
            WHERE `user` = %s
              AND `doctype` = %s
            """,
            (
                data_json,
                SETTING_USER,
                setting_key,
            ),
        )
    else:
        frappe.db.sql(
            """
            INSERT INTO `__UserSettings`
                (`user`, `doctype`, `data`)
            VALUES
                (%s, %s, %s)
            """,
            (
                SETTING_USER,
                setting_key,
                data_json,
            ),
        )

    frappe.db.commit()

    return {
        "success": True,
        "setting_key": setting_key,
    }


@frappe.whitelist()
def get_table_report_config(doctype, report_name):
    setting_key = f"{doctype}/{report_name}"

    data = frappe.db.sql(
        """
        SELECT `data`
        FROM `__UserSettings`
        WHERE `user` = %s
          AND `doctype` = %s
        LIMIT 1
        """,
        (
            SETTING_USER,
            setting_key,
        ),
        as_dict=True,
    )

    if not data:
        return {
            "exists": False,
            "setting_key": setting_key,
            "data": None,
        }

    raw_data = data[0].get("data")

    try:
        parsed_data = json.loads(raw_data) if raw_data else {}
    except (TypeError, json.JSONDecodeError):
        parsed_data = {}

    return {
        "exists": True,
        "setting_key": setting_key,
        "data": parsed_data,
    }