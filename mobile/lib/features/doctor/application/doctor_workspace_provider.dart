import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/formatters/vietnam_time.dart';
import 'package:hospital_booking_mobile/core/network/connection_status.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_providers.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_workspace_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_workspace.dart';

final doctorWorkspaceRepositoryProvider = Provider<DoctorWorkspaceRepository>(
  (ref) => DoctorWorkspaceRepository(ref.watch(doctorDioProvider)),
);

/// Việc của bác sĩ hôm nay; lỗi đường truyền thì tự tải lại khi có mạng.
final doctorWorkspaceProvider = FutureProvider.autoDispose<DoctorWorkspace>((
  ref,
) {
  final today = vietnamToday();
  final date =
      '${today.year}-${today.month.toString().padLeft(2, '0')}-${today.day.toString().padLeft(2, '0')}';
  return reloadOnReconnect(
    ref,
    () => ref.watch(doctorWorkspaceRepositoryProvider).fetch(date),
  );
});
