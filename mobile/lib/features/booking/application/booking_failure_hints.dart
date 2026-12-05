/// Hướng xử lý cho lỗi gửi đặt lịch theo mã lỗi của máy chủ, giống web: [reschedule] gợi ý chọn lại ngày hoặc giờ, [appointments]
/// gợi ý xem lại lịch hẹn đang có. Mã chưa biết thì không có gợi ý (chỉ hiện nội dung máy chủ trả).
class BookingFailureHints {
  const BookingFailureHints({
    this.reschedule = false,
    this.appointments = false,
  });

  factory BookingFailureHints.forCode(String? code) => BookingFailureHints(
    reschedule: const {
      'DUPLICATE_SAME_DAY',
      'TIME_OVERLAP',
      'SLOT_UNAVAILABLE',
      'BOOKING_NOT_OPEN',
      'BOOKING_TOO_SOON',
    }.contains(code),
    appointments: const {
      'DUPLICATE_SAME_DAY',
      'TIME_OVERLAP',
      'ACTIVE_LIMIT',
    }.contains(code),
  );

  final bool reschedule;
  final bool appointments;

  bool get any => reschedule || appointments;
}
