export const PATIENT_REFRESH_REQUIRED = "PATIENT_REFRESH_REQUIRED";
export const PATIENT_REFRESH_HEADER = "X-Patient-Session-Refresh";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
export const PATIENT_FILE_ID = new RegExp(`^${UUID}$`, "i");
export const PATIENT_FILE_PATH = new RegExp(`^/api/nguoi-kham/tep/${UUID}(?:/xet-nghiem/${UUID})?$`, "i");
