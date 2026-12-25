// Bắt đầu khám đi thẳng vào hồ sơ khám của ca đó (soạn hồ sơ, kê đơn, hoàn tất khám trên cùng một màn).
// `part` chọn phần mở sẵn trên màn hình hẹp, nơi bệnh án và đơn thuốc nằm ở hai tab.
export const examRecordHref = (code: string, part?: "rx") => `/dashboard/medical-records?recordCode=${encodeURIComponent(code)}${part ? `&part=${part}` : ""}`;

/** Danh sách ca đã khám xong còn việc phải làm; danh sách hồ sơ chưa công bố. */
export const recordListHref = (status: "UNFINISHED" | "DRAFT") => `/dashboard/medical-records?status=${status}`;
