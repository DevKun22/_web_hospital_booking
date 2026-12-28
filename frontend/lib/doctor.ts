type DoctorNameSource = { title?: string | null; user: { fullName: string } };

// "BS.CKII Trần Thị Mai": chức danh (nếu có) và họ tên.
export const doctorDisplayName = (doctor: DoctorNameSource) =>
  [doctor.title, doctor.user.fullName].filter(Boolean).join(" ");

// Chữ cái đầu của tên gọi (chữ cuối trong họ tên, như app) để làm ảnh đại diện khi bác sĩ chưa có ảnh.
export const doctorInitial = (fullName: string, fallback = "B") => (fullName.trim().split(/\s+/).pop() ?? "").slice(0, 1).toUpperCase() || fallback;

type DoctorBookingSource = {
  id: string;
  department: { id: string };
  todayAvailableSlots?: { id: string; startTime: string }[];
  nextAvailableSlot?: { id?: string; date: string; startTime: string } | null;
};

/**
 * Nút đặt lịch trên thẻ bác sĩ: có giờ trống hôm nay thì đặt giờ đầu tiên, không thì giờ gần nhất, không có giờ nào thì mở luồng đặt lịch của bác sĩ.
 * `today` là ngày hôm nay theo giờ Việt Nam (YYYY-MM-DD).
 */
export function doctorBookingAction(doctor: DoctorBookingSource, today: string) {
  const base = `/dat-lich?departmentId=${doctor.department.id}&doctorId=${doctor.id}`;
  const slotHref = (date: string, slotId: string) => `${base}&date=${date}&timeSlotId=${slotId}`;
  const first = doctor.todayAvailableSlots?.[0];
  const next = doctor.nextAvailableSlot;
  if (first) return { href: slotHref(today, first.id), label: `Đặt giờ ${first.startTime.slice(0, 5)}`, base, slotHref };
  if (next) return { href: next.id ? slotHref(next.date.slice(0, 10), next.id) : `${base}&date=${next.date.slice(0, 10)}`, label: "Đặt sớm nhất", base, slotHref };
  return { href: base, label: "Đặt lịch", base, slotHref };
}
