import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/network/connection_status.dart';
import 'package:hospital_booking_mobile/core/paging/catalog_page.dart';
import 'package:hospital_booking_mobile/core/paging/paged_catalog_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_providers.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_workspace_provider.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_prescriptions_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_records_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_attachment.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_record.dart';
import 'package:hospital_booking_mobile/features/medical_records/domain/patient_medical_record.dart';

final doctorRecordsRepositoryProvider = Provider<DoctorRecordsRepository>(
  (ref) => DoctorRecordsRepository(ref.watch(doctorDioProvider)),
);

final doctorPrescriptionsRepositoryProvider =
    Provider<DoctorPrescriptionsRepository>(
      (ref) => DoctorPrescriptionsRepository(ref.watch(doctorDioProvider)),
    );

typedef DoctorRecordsState = PagedCatalogState<DoctorRecord, DoctorRecordView>;

final doctorRecordsControllerProvider =
    NotifierProvider<DoctorRecordsController, DoctorRecordsState>(
      DoctorRecordsController.new,
    );

/// Danh sách hồ sơ khám của bác sĩ theo trang; bộ lọc là cách xem [DoctorRecordView] (mặc định hồ sơ nháp cần hoàn thiện).
class DoctorRecordsController
    extends PagedCatalogController<DoctorRecord, DoctorRecordView> {
  @override
  DoctorRecordView get initialFilter => DoctorRecordView.draft;

  @override
  String idOf(DoctorRecord item) => item.id;

  @override
  Future<CatalogPage<DoctorRecord>> fetchPage({
    required String query,
    required DoctorRecordView filter,
    required int page,
    CancelToken? cancelToken,
  }) => ref
      .read(doctorRecordsRepositoryProvider)
      .fetchPage(
        view: filter,
        search: query,
        page: page,
        cancelToken: cancelToken,
      );
}

/// Chi tiết một hồ sơ khám (kèm xét nghiệm và đơn thuốc); lỗi đường truyền thì tự tải lại khi có mạng.
final doctorRecordDetailProvider = FutureProvider.autoDispose
    .family<DoctorRecord, String>(
      (ref, id) => reloadOnReconnect(
        ref,
        () => ref.watch(doctorRecordsRepositoryProvider).getById(id),
      ),
    );

/// Các lần khám trước của người khám trong một hồ sơ; lỗi đường truyền thì tự tải lại khi có mạng.
final doctorPreviousRecordsProvider = FutureProvider.autoDispose
    .family<CatalogPage<DoctorRecord>, String>(
      (ref, recordId) => reloadOnReconnect(
        ref,
        () =>
            ref.watch(doctorRecordsRepositoryProvider).fetchPrevious(recordId),
      ),
    );

/// Tệp đính kèm của một kết quả xét nghiệm, tải về để xem; lỗi đường truyền thì tự tải lại khi có mạng.
/// [labId] null là tệp kết quả chung của hồ sơ.
typedef DoctorLabFileKey = ({String recordId, String? labId});

final doctorLabFileProvider = FutureProvider.autoDispose
    .family<MedicalDocument, DoctorLabFileKey>(
      (ref, key) => reloadOnReconnect(
        ref,
        () => ref
            .watch(doctorRecordsRepositoryProvider)
            .fetchFile(key.recordId, labId: key.labId),
      ),
    );

/// Khóa tìm hồ sơ của một lịch hẹn: id và mã đặt lịch (record Dart nên so sánh được theo giá trị).
typedef DoctorAppointmentKey = ({String appointmentId, String bookingCode});

/// Hồ sơ của một lịch hẹn, hoặc null khi lịch chưa bắt đầu khám. Dùng ở chi tiết lịch hẹn để mở hồ sơ.
final doctorRecordOfAppointmentProvider = FutureProvider.autoDispose
    .family<DoctorRecord?, DoctorAppointmentKey>(
      (ref, key) => reloadOnReconnect(
        ref,
        () => ref
            .watch(doctorRecordsRepositoryProvider)
            .findByAppointment(
              appointmentId: key.appointmentId,
              bookingCode: key.bookingCode,
            ),
      ),
    );

/// Thao tác ghi trên hồ sơ khám, xét nghiệm và đơn thuốc. Sau mỗi thao tác làm mới chi tiết hồ sơ, danh sách và màn Hôm
/// nay (số hồ sơ nháp) để mọi nơi cùng đúng.
final doctorRecordActionsProvider = Provider<DoctorRecordActions>(
  DoctorRecordActions.new,
);

class DoctorRecordActions {
  DoctorRecordActions(this._ref);

  final Ref _ref;

  DoctorRecordsRepository get _records =>
      _ref.read(doctorRecordsRepositoryProvider);
  DoctorPrescriptionsRepository get _prescriptions =>
      _ref.read(doctorPrescriptionsRepositoryProvider);

  Future<void> saveContent(String id, DoctorRecordContent content) =>
      _run(id, () => _records.updateContent(id, content));

  Future<void> publish(String id) => _run(id, () => _records.publish(id));

  Future<void> archive(String id) => _run(id, () => _records.archive(id));

  /// Thêm kết quả xét nghiệm; có [attachment] thì tải tệp lên trước rồi gắn địa chỉ tệp vào kết quả.
  Future<void> addLab(
    String id,
    DoctorLabInput input, {
    DoctorAttachment? attachment,
  }) => _run(id, () async {
    final withFile = await _withUploadedFile(input, attachment);
    return _records.addLab(id, withFile);
  });

  /// Sửa kết quả xét nghiệm. [attachment] thay tệp cũ; [input.changeFile] true mà không có tệp mới là gỡ tệp.
  Future<void> updateLab(
    String id,
    String labId,
    DoctorLabInput input, {
    DoctorAttachment? attachment,
  }) => _run(id, () async {
    final withFile = await _withUploadedFile(input, attachment);
    return _records.updateLab(id, labId, withFile);
  });

  Future<DoctorLabInput> _withUploadedFile(
    DoctorLabInput input,
    DoctorAttachment? attachment,
  ) async {
    if (attachment == null) return input;
    final url = await _records.uploadMedicalFile(attachment);
    return DoctorLabInput(
      testName: input.testName,
      resultValue: input.resultValue,
      unit: input.unit,
      referenceRange: input.referenceRange,
      conclusion: input.conclusion,
      changeFile: true,
      fileUrl: url,
    );
  }

  Future<void> deleteLab(String id, String labId) =>
      _run(id, () => _records.deleteLab(id, labId));

  /// Tạo đơn nháp rỗng cho hồ sơ; trả id đơn để mở màn soạn đơn.
  Future<String> createPrescription(String recordId) async {
    final id = await _prescriptions.create(recordId);
    await _refresh(recordId);
    return id;
  }

  Future<void> updatePrescriptionNote(
    String recordId,
    String prescriptionId,
    String? note,
  ) => _runRx(recordId, () => _prescriptions.updateNote(prescriptionId, note));

  Future<void> addItem(
    String recordId,
    String prescriptionId,
    DoctorPrescriptionItemInput item,
  ) => _runRx(recordId, () => _prescriptions.addItem(prescriptionId, item));

  Future<void> updateItem(
    String recordId,
    String prescriptionId,
    String itemId,
    DoctorPrescriptionItemInput item,
  ) => _runRx(
    recordId,
    () => _prescriptions.updateItem(prescriptionId, itemId, item),
  );

  Future<void> deleteItem(
    String recordId,
    String prescriptionId,
    String itemId,
  ) =>
      _runRx(recordId, () => _prescriptions.deleteItem(prescriptionId, itemId));

  Future<void> issue(
    String recordId,
    String prescriptionId, {
    bool acknowledgeShortage = false,
  }) => _runRx(
    recordId,
    () => _prescriptions.issue(
      prescriptionId,
      acknowledgeShortage: acknowledgeShortage,
    ),
  );

  Future<int> collectedOf(String prescriptionId) =>
      _prescriptions.collected(prescriptionId);

  Future<void> cancelPrescription(
    String recordId,
    String prescriptionId, {
    String? reason,
  }) => _runRx(
    recordId,
    () => _prescriptions.cancel(prescriptionId, reason: reason),
  );

  Future<void> resolveItem(
    String recordId,
    String prescriptionId,
    String itemId, {
    required bool outOfStock,
    String? note,
  }) => _runRx(
    recordId,
    () => _prescriptions.resolveItem(
      prescriptionId,
      itemId,
      outOfStock: outOfStock,
      note: note,
    ),
  );

  Future<void> _run(String id, Future<Object?> Function() action) async {
    await action();
    await _refresh(id);
  }

  Future<void> _runRx(String recordId, Future<void> Function() action) async {
    await action();
    await _refresh(recordId);
  }

  Future<void> _refresh(String id) async {
    _ref.invalidate(doctorRecordDetailProvider(id));
    _ref.invalidate(doctorPreviousRecordsProvider);
    _ref.invalidate(doctorRecordOfAppointmentProvider);
    _ref.invalidate(doctorWorkspaceProvider);
    await _ref.read(doctorRecordsControllerProvider.notifier).load();
  }
}
