import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/network/connection_status.dart';
import 'package:hospital_booking_mobile/core/paging/catalog_page.dart';
import 'package:hospital_booking_mobile/core/paging/paged_catalog_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_providers.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_records_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_workspace_provider.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_appointments_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_appointment.dart';

final doctorAppointmentsRepositoryProvider =
    Provider<DoctorAppointmentsRepository>(
      (ref) => DoctorAppointmentsRepository(ref.watch(doctorDioProvider)),
    );

typedef DoctorAppointmentsState =
    PagedCatalogState<DoctorAppointment, DoctorAppointmentView>;

final doctorAppointmentsControllerProvider =
    NotifierProvider<DoctorAppointmentsController, DoctorAppointmentsState>(
      DoctorAppointmentsController.new,
    );

/// Danh sách lịch hẹn của bác sĩ: cùng cơ chế tải theo trang, hủy yêu cầu cũ và tự tải lại khi có mạng
/// với các danh mục khác (xem [PagedCatalogController]); bộ lọc là cách xem [DoctorAppointmentView].
class DoctorAppointmentsController
    extends PagedCatalogController<DoctorAppointment, DoctorAppointmentView> {
  @override
  DoctorAppointmentView get initialFilter => DoctorAppointmentView.today;

  @override
  String idOf(DoctorAppointment item) => item.id;

  @override
  Future<CatalogPage<DoctorAppointment>> fetchPage({
    required String query,
    required DoctorAppointmentView filter,
    required int page,
    CancelToken? cancelToken,
  }) => ref
      .read(doctorAppointmentsRepositoryProvider)
      .fetchPage(
        view: filter,
        search: query,
        page: page,
        cancelToken: cancelToken,
      );
}

/// Chi tiết một lịch hẹn; lỗi đường truyền thì tự tải lại khi có mạng.
final doctorAppointmentDetailProvider = FutureProvider.autoDispose
    .family<DoctorAppointment, String>(
      (ref, id) => reloadOnReconnect(
        ref,
        () => ref.watch(doctorAppointmentsRepositoryProvider).getById(id),
      ),
    );

/// Thao tác chuyển trạng thái lịch hẹn. Sau mỗi thao tác làm mới chi tiết, danh sách và màn Hôm nay để mọi nơi cùng đúng.
final doctorAppointmentActionsProvider = Provider<DoctorAppointmentActions>(
  DoctorAppointmentActions.new,
);

class DoctorAppointmentActions {
  DoctorAppointmentActions(this._ref);

  final Ref _ref;

  DoctorAppointmentsRepository get _repository =>
      _ref.read(doctorAppointmentsRepositoryProvider);

  Future<DoctorAppointment> start(String id) =>
      _run(id, () => _repository.start(id));

  Future<DoctorAppointment> complete(
    String id, {
    bool acknowledgeShortage = false,
  }) => _run(
    id,
    () => _repository.complete(id, acknowledgeShortage: acknowledgeShortage),
  );

  Future<DoctorAppointment> cancel(String id, String reason) =>
      _run(id, () => _repository.cancel(id, reason));

  Future<DoctorAppointment> _run(
    String id,
    Future<DoctorAppointment> Function() action,
  ) async {
    final updated = await action();
    _ref.invalidate(doctorAppointmentDetailProvider(id));
    _ref.invalidate(doctorWorkspaceProvider);
    // Bắt đầu khám tạo hồ sơ nháp: chi tiết lịch phải thấy hồ sơ mới.
    _ref.invalidate(doctorRecordOfAppointmentProvider);
    await _ref.read(doctorAppointmentsControllerProvider.notifier).load();
    return updated;
  }
}
