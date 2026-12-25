import 'package:hospital_booking_mobile/core/network/json_readers.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_appointment.dart';

/// Việc của bác sĩ trong một ngày (`/dashboard/statistics/doctor-workspace`). Số đếm lấy từ máy chủ, không đếm danh sách
/// vì danh sách chỉ có vài mục đầu.
class DoctorWorkspace {
  const DoctorWorkspace({
    required this.today,
    required this.overdueCount,
    required this.draftRecordCount,
    this.unfinishedCount = 0,
  });

  factory DoctorWorkspace.fromJson(Map<String, dynamic> json) {
    final counts = jsonMap(json['counts']);
    return DoctorWorkspace(
      today: decodeJsonList(
        json['todayAppointments'],
        DoctorAppointment.fromJson,
      ),
      overdueCount: jsonInt(counts['overdue']),
      draftRecordCount: jsonInt(counts['draftRecords']),
      unfinishedCount: jsonInt(counts['unfinished']),
    );
  }

  final List<DoctorAppointment> today;
  final int overdueCount;

  /// Mọi hồ sơ chưa công bố, kể cả hồ sơ đã ghi đủ đang chờ thu tiền.
  final int draftRecordCount;

  /// Ca đã khám xong mà bác sĩ còn việc phải làm: thiếu kết luận hoặc còn đơn nháp. Máy chủ xét, web dùng cùng số này.
  final int unfinishedCount;

  /// Số lịch còn phải khám hôm nay (chưa hoàn tất, chưa hủy, chưa quá giờ).
  int get remainingToday => today
      .where((item) => _order.contains(item.status) && !item.isOverdue)
      .length;

  /// Người cần khám tiếp: ca đang khám, rồi người đã đến, rồi lịch gần giờ nhất.
  DoctorAppointment? get next {
    for (final status in _order) {
      for (final item in today) {
        if (item.status == status && !item.isOverdue) return item;
      }
    }
    return null;
  }

  static const _order = [
    'IN_PROGRESS',
    'CHECKED_IN',
    'CONFIRMED',
    'PENDING_CONFIRM',
  ];
}
