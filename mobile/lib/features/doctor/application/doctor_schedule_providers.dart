import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/network/connection_status.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_providers.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_schedule_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_schedule.dart';

final doctorScheduleRepositoryProvider = Provider<DoctorScheduleRepository>(
  (ref) => DoctorScheduleRepository(ref.watch(doctorDioProvider)),
);

/// Khung giờ của một ngày (yyyy-MM-dd). Giữ khi đổi qua lại giữa các ngày trong lúc màn còn mở.
final doctorSlotsProvider = FutureProvider.autoDispose
    .family<List<DoctorSlot>, String>(
      (ref, date) => reloadOnReconnect(
        ref,
        () => ref.watch(doctorScheduleRepositoryProvider).slotsOf(date),
      ),
    );

final doctorShiftsProvider = FutureProvider.autoDispose<List<DoctorShift>>(
  (ref) => reloadOnReconnect(
    ref,
    () => ref.watch(doctorScheduleRepositoryProvider).shifts(),
  ),
);

final doctorChangeRequestsProvider =
    FutureProvider.autoDispose<List<ScheduleChangeRequest>>(
      (ref) => reloadOnReconnect(
        ref,
        () => ref.watch(doctorScheduleRepositoryProvider).changeRequests(),
      ),
    );

/// Thao tác lên lịch làm việc; sau mỗi thao tác làm mới phần dữ liệu bị ảnh hưởng.
final doctorScheduleActionsProvider = Provider<DoctorScheduleActions>(
  DoctorScheduleActions.new,
);

class DoctorScheduleActions {
  DoctorScheduleActions(this._ref);

  final Ref _ref;

  DoctorScheduleRepository get _repository =>
      _ref.read(doctorScheduleRepositoryProvider);

  /// Khóa một khung giờ hoặc cả buổi. Khung nào lỗi thì dừng ở đó, danh sách vẫn tải lại để thấy phần đã khóa.
  Future<void> lock(String date, List<String> slotIds, String reason) async {
    try {
      for (final id in slotIds) {
        await _repository.lockSlot(id, reason);
      }
    } finally {
      _ref.invalidate(doctorSlotsProvider(date));
    }
  }

  Future<DoctorTimeOffResult> closeRange(
    String from,
    String to,
    String reason,
  ) async {
    final result = await _repository.closeRange(from, to, reason);
    _ref.invalidate(doctorSlotsProvider);
    return result;
  }

  Future<int> reopenRange(String from, String to) async {
    final reopened = await _repository.reopenRange(from, to);
    _ref.invalidate(doctorSlotsProvider);
    return reopened;
  }

  Future<void> unlock(String date, String slotId) async {
    await _repository.unlockSlot(slotId);
    _ref.invalidate(doctorSlotsProvider(date));
  }

  Future<void> submitChange(ScheduleChangeInput input) async {
    await _repository.createChangeRequest(input);
    _ref.invalidate(doctorChangeRequestsProvider);
  }

  Future<void> cancelChange(String id) async {
    await _repository.cancelChangeRequest(id);
    _ref.invalidate(doctorChangeRequestsProvider);
  }
}
