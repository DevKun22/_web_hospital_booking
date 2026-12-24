import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_appointments_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_notifications_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_records_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_schedule_providers.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_workspace_provider.dart';

final doctorDataRefreshProvider = Provider<DoctorDataRefresh>(
  DoctorDataRefresh.new,
);

/// Một chỗ làm mới mọi dữ liệu đang giữ của bác sĩ, dùng khi có push và khi mở lại ứng dụng, để danh sách, chi tiết và
/// số đếm luôn cùng một thời điểm. Danh sách chưa mở lần nào thì bỏ qua: mở ra là tự tải.
class DoctorDataRefresh {
  DoctorDataRefresh(this._ref);

  /// Rời ứng dụng ngắn hơn mức này (chọn ảnh, xem thông báo) thì chưa cần tải lại.
  static const awayBeforeRefresh = Duration(seconds: 30);

  final Ref _ref;

  Future<void> all() async {
    _ref.invalidate(doctorUnreadCountProvider);
    _ref.invalidate(doctorWorkspaceProvider);
    _ref.invalidate(doctorAppointmentDetailProvider);
    _ref.invalidate(doctorRecordOfAppointmentProvider);
    _ref.invalidate(doctorRecordDetailProvider);
    _ref.invalidate(doctorPreviousRecordsProvider);
    _ref.invalidate(doctorSlotsProvider);
    _ref.invalidate(doctorShiftsProvider);
    _ref.invalidate(doctorChangeRequestsProvider);
    await Future.wait([
      if (_ref.read(doctorAppointmentsControllerProvider).page > 0)
        _ref.read(doctorAppointmentsControllerProvider.notifier).load(),
      if (_ref.read(doctorRecordsControllerProvider).page > 0)
        _ref.read(doctorRecordsControllerProvider.notifier).load(),
      if (_ref.read(doctorNotificationsControllerProvider).page > 0)
        _ref.read(doctorNotificationsControllerProvider.notifier).load(),
    ]);
  }
}
