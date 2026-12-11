export const API_ENDPOINTS = {
    SAVE_TABLE_CONFIG: "frappe_toolkit.helper.table_setting.save_table_report_config",
    GET_TABLE_CONFIG: "frappe_toolkit.helper.table_setting.get_table_report_config",
    TESTING_BUNDLE: "frappe_toolkit.bundle.ts",
} as const;

export type ApiEndpointKey = keyof typeof API_ENDPOINTS;

