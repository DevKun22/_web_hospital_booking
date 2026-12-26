/// Múi giờ cố định của dịch vụ: Việt Nam (UTC+7, không đổi giờ mùa hè).
///
/// Lịch khám, khung giờ và nội dung thông báo đều theo giờ Việt Nam, nên mọi phép
/// so sánh "hôm nay/hôm qua/vừa xong" dùng cùng múi giờ này thay vì múi giờ của máy.
const vietnamUtcOffset = Duration(hours: 7);

/// Đổi một thời điểm sang "giờ tường" Việt Nam. Kết quả là [DateTime] UTC đã cộng 7
/// giờ: chỉ dùng để đọc năm/tháng/ngày/giờ/phút và so sánh, không dùng để lưu hay gửi.
DateTime toVietnamTime(DateTime value) => value.toUtc().add(vietnamUtcOffset);

DateTime vietnamNow([DateTime? now]) => toVietnamTime(now ?? DateTime.now());

/// Ngày hôm nay ở Việt Nam, 00:00 (giờ tường).
DateTime vietnamToday([DateTime? now]) {
  final current = vietnamNow(now);
  return DateTime.utc(current.year, current.month, current.day);
}

DateTime vietnamDateOf(DateTime value) {
  final local = toVietnamTime(value);
  return DateTime.utc(local.year, local.month, local.day);
}

String _two(int value) => value.toString().padLeft(2, '0');

/// "Vừa xong", "5 phút trước", "09:30", "Hôm qua · 09:30" hoặc "12/11/2026 · 09:30".
String formatRelativeVietnamTime(DateTime value, {DateTime? now}) {
  final at = toVietnamTime(value);
  final current = vietnamNow(now);
  final age = current.difference(at);
  if (!age.isNegative && age < const Duration(minutes: 1)) return 'Vừa xong';
  if (!age.isNegative && age < const Duration(hours: 1)) {
    return '${age.inMinutes} phút trước';
  }
  final time = '${_two(at.hour)}:${_two(at.minute)}';
  final today = vietnamToday(now);
  final day = vietnamDateOf(value);
  if (day == today) return time;
  if (day == today.subtract(const Duration(days: 1))) return 'Hôm qua · $time';
  return '${_two(at.day)}/${_two(at.month)}/${at.year} · $time';
}

/// Giờ rút gọn cho dòng thông báo: "Vừa xong", "5 phút", giờ trong ngày, "Hôm qua", rồi ngày/tháng.
String formatCompactVietnamTime(DateTime value, {DateTime? now}) {
  final at = toVietnamTime(value);
  final current = vietnamNow(now);
  final age = current.difference(at);
  if (!age.isNegative && age < const Duration(minutes: 1)) return 'Vừa xong';
  if (!age.isNegative && age < const Duration(hours: 1)) {
    return '${age.inMinutes} phút';
  }
  final today = vietnamToday(now);
  final day = vietnamDateOf(value);
  if (day == today) return '${_two(at.hour)}:${_two(at.minute)}';
  if (day == today.subtract(const Duration(days: 1))) return 'Hôm qua';
  return '${_two(at.day)}/${_two(at.month)}';
}

/// Giờ gửi dưới tin nhắn: "00:21" trong ngày, "00:21 26/12" cho ngày khác.
String formatMessageTime(DateTime value, {DateTime? now}) {
  final at = toVietnamTime(value);
  final time = '${_two(at.hour)}:${_two(at.minute)}';
  return vietnamDateOf(value) == vietnamToday(now)
      ? time
      : '$time ${_two(at.day)}/${_two(at.month)}';
}

/// Ngày dạng yyyy-MM-dd (tham số ngày của API), lấy theo các thành phần ngày của [value] không đổi múi giờ.
String formatApiDate(DateTime value) =>
    '${value.year.toString().padLeft(4, '0')}-${_two(value.month)}-${_two(value.day)}';

/// "Thứ ba, 2/12" cho một ngày (chỉ phần ngày có nghĩa).
String formatWeekdayDate(DateTime value) {
  final day = DateTime.utc(value.year, value.month, value.day);
  final weekday = switch (day.weekday) {
    DateTime.monday => 'Thứ hai',
    DateTime.tuesday => 'Thứ ba',
    DateTime.wednesday => 'Thứ tư',
    DateTime.thursday => 'Thứ năm',
    DateTime.friday => 'Thứ sáu',
    DateTime.saturday => 'Thứ bảy',
    _ => 'Chủ nhật',
  };
  return '$weekday, ${day.day}/${day.month}';
}

/// Tiêu đề nhóm theo ngày: "Hôm nay", "Ngày mai", "Hôm qua" hoặc "Thứ ba, 2/12". [value] là ngày khám.
String formatDayHeading(DateTime value, {DateTime? now}) {
  final day = DateTime.utc(value.year, value.month, value.day);
  final diff = day.difference(vietnamToday(now)).inDays;
  return switch (diff) {
    0 => 'Hôm nay',
    1 => 'Ngày mai',
    -1 => 'Hôm qua',
    _ => formatWeekdayDate(day),
  };
}
