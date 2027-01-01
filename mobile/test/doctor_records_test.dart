import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/paging/catalog_page.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_auth_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_file_picker.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_records_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_appointments_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_workspace_provider.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_appointments_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_appointment.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_workspace.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_prescriptions_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_records_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_attachment.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_record.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_session.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_appointment_detail_screen.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_lab_file_screen.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_lab_form_screen.dart';
import 'package:hospital_booking_mobile/features/medical_records/domain/patient_medical_record.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_prescription_item_screen.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_prescription_screen.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_previous_records_screen.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_record_edit_screen.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_records_screen.dart';

/// Máy chủ giả giữ một hồ sơ dạng JSON; các kho giả sửa JSON này rồi trả lại đúng dạng phản hồi thật.
class _World {
  bool stockShort = false;
  int collected = 0;
  String? resultFile;
  DoctorPrescriptionItemInput? lastItem;
  List<DoctorMedicineOption> medicines = const [];

  String status = 'DRAFT';
  String appointmentStatus = 'IN_PROGRESS';
  Map<String, dynamic> fields = {
    'symptoms': 'Ho kéo dài',
    'diagnosis': null,
    'treatment': null,
    'doctorNotes': null,
  };
  final labs = <Map<String, dynamic>>[];
  final prescriptions = <Map<String, dynamic>>[];
  final log = <String>[];
  final previous = <Map<String, dynamic>>[];
  bool previousFails = false;

  Map<String, dynamic> get json => {
    'id': 'r1',
    'recordCode': 'HS001',
    'status': status,
    ...fields,
    'appointment': {
      'id': 'a1',
      'bookingCode': 'BK1',
      'status': appointmentStatus,
      'patientName': 'Nguyễn Văn An',
      'appointmentDate': '2026-12-01T00:00:00.000Z',
      'startTime': '08:00',
      'endTime': '08:30',
    },
    'resultPdfUrl': resultFile,
    'labResults': labs,
    'prescriptions': prescriptions,
    // Máy chủ xét phần còn thiếu; máy chủ giả làm theo đúng quy tắc đó.
    'gaps': [
      if (fields['diagnosis'] == null && fields['treatment'] == null)
        'CONCLUSION',
      if (prescriptions.any((rx) => rx['status'] == 'DRAFT'))
        'DRAFT_PRESCRIPTION',
    ],
    'prescriptionAccess': true,
  };

  Map<String, dynamic> rx(String id) =>
      prescriptions.firstWhere((item) => item['id'] == id);

  List<Map<String, dynamic>> itemsOf(String id) =>
      (rx(id)['items'] as List).cast<Map<String, dynamic>>();
}

class _Records extends DoctorRecordsRepository {
  _Records(this.world) : super(Dio());

  final _World world;
  final views = <DoctorRecordView>[];

  @override
  Future<CatalogPage<DoctorRecord>> fetchPrevious(String recordId) async {
    if (world.previousFails) {
      throw const ApiException(kind: ApiErrorKind.unknown, message: 'Lỗi thử');
    }
    final items = world.previous.map(DoctorRecord.fromJson).toList();
    return CatalogPage(
      items: items,
      page: 1,
      limit: 100,
      total: items.length,
      totalPages: 1,
    );
  }

  @override
  Future<DoctorRecord> archive(String id) async {
    world.log.add('archive');
    world.status = 'ARCHIVED';
    return getById(id);
  }

  @override
  Future<CatalogPage<DoctorRecord>> fetchPage({
    required DoctorRecordView view,
    String? search,
    int page = 1,
    int limit = 20,
    CancelToken? cancelToken,
  }) async {
    views.add(view);
    return CatalogPage(
      items: [DoctorRecord.fromJson(world.json)],
      page: 1,
      limit: 20,
      total: 1,
      totalPages: 1,
    );
  }

  @override
  Future<DoctorRecord> getById(String id) async =>
      DoctorRecord.fromJson(world.json);

  @override
  Future<DoctorRecord?> findByAppointment({
    required String appointmentId,
    required String bookingCode,
  }) async => DoctorRecord.fromJson(world.json);

  @override
  Future<DoctorRecord> updateContent(
    String id,
    DoctorRecordContent content,
  ) async {
    final changes = content.toJson();
    final previous = changes.remove('previous') as Map<String, dynamic>? ?? {};
    // Như máy chủ: ô vừa bị nơi khác đổi thì từ chối.
    if (changes.keys.any(
      (key) =>
          (world.fields[key] ?? '') != (previous[key] ?? '') &&
          world.fields[key] != changes[key],
    )) {
      throw const ApiException(
        kind: ApiErrorKind.conflict,
        code: 'RECORD_FIELD_CHANGED',
        message: 'Chẩn đoán vừa được sửa ở nơi khác nên chưa lưu.',
      );
    }
    world.log.add('content:${changes['diagnosis']}');
    world.fields = {...world.fields, ...changes};
    return getById(id);
  }

  @override
  Future<DoctorRecord> publish(String id) async {
    world.log.add('publish');
    world.status = 'PUBLISHED';
    return getById(id);
  }

  final uploads = <String>[];

  /// Lần tải lên đầu báo lỗi, để thử nút Thử lại.
  bool failFirstUpload = false;
  int fetches = 0;

  @override
  Future<String> uploadMedicalFile(
    DoctorAttachment file, {
    CancelToken? cancelToken,
  }) async {
    uploads.add(file.name);
    if (failFirstUpload && uploads.length == 1) {
      throw const ApiException(
        kind: ApiErrorKind.network,
        message: 'Mất kết nối khi tải tệp.',
      );
    }
    return 'https://files.example/${file.name}';
  }

  @override
  Future<MedicalDocument> fetchFile(String id, {String? labId}) async {
    fetches += 1;
    return MedicalDocument(
      bytes: Uint8List.fromList([0xFF, 0xD8, 0xFF]),
      contentType: 'text/plain',
      fileName: 'x.txt',
    );
  }

  @override
  Future<DoctorRecord> addLab(String id, DoctorLabInput input) async {
    world.log.add('lab:${input.testName}:file=${input.fileUrl}');
    world.labs.add({
      'id': 'l${world.labs.length + 1}',
      'testName': input.testName,
      'resultValue': input.resultValue,
      'unit': input.unit,
      'fileUrl': input.fileUrl,
    });
    return getById(id);
  }

  @override
  Future<DoctorRecord> updateLab(
    String id,
    String labId,
    DoctorLabInput input,
  ) async {
    world.log.add(
      'lab-update:${input.testName}:change=${input.changeFile}:file=${input.fileUrl}',
    );
    final lab = world.labs.firstWhere((entry) => entry['id'] == labId);
    lab['testName'] = input.testName;
    if (input.changeFile) lab['fileUrl'] = input.fileUrl;
    return getById(id);
  }
}

class _Appointments extends DoctorAppointmentsRepository {
  _Appointments(this.world) : super(Dio());

  final _World world;

  @override
  Future<DoctorAppointment> getById(String id) async => DoctorAppointment(
    id: id,
    bookingCode: 'BK1',
    status: world.appointmentStatus,
    startTime: '08:00',
    endTime: '08:30',
    patientName: 'Nguyễn Văn An',
  );
}

/// Ảnh thật nhỏ nhất, để ảnh thu nhỏ và màn xem giải mã được.
final _onePixelPng = base64Decode(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
);

class _Picker implements DoctorFilePicker {
  DoctorAttachment? next;
  int photos = 0;
  int documents = 0;

  @override
  Future<DoctorAttachment?> pickPhoto({required bool camera}) async {
    photos += 1;
    return next;
  }

  @override
  Future<DoctorAttachment?> pickDocument() async {
    documents += 1;
    return next;
  }
}

class _Prescriptions extends DoctorPrescriptionsRepository {
  _Prescriptions(this.world) : super(Dio());

  final _World world;

  @override
  Future<List<DoctorMedicineOption>> medicineOptions(
    String query, {
    CancelToken? cancelToken,
  }) async => world.medicines;

  @override
  Future<String> create(
    String recordId, {
    String? note,
    List<DoctorPrescriptionItemInput> items = const [],
  }) async {
    world.log.add('rx:create');
    world.prescriptions.add({
      'id': 'p1',
      'prescriptionCode': 'DT001',
      'status': 'DRAFT',
      'items': <Map<String, dynamic>>[],
    });
    return 'p1';
  }

  @override
  Future<void> addItem(String id, DoctorPrescriptionItemInput item) async {
    world.log.add('rx:item:${item.medicineName}:${item.medicineId}');
    world.lastItem = item;
    world.itemsOf(id).add({
      'id': 'i${world.itemsOf(id).length + 1}',
      'medicineId': item.medicineId,
      'medicineName': item.medicineName,
      'dosage': item.dosage,
      'quantity': item.quantity,
      'fulfillmentStatus': item.medicineId == null ? 'OUTSIDE' : 'PENDING',
    });
  }

  @override
  Future<void> issue(String id, {bool acknowledgeShortage = false}) async {
    if (world.stockShort && !acknowledgeShortage) {
      throw const ApiException(
        kind: ApiErrorKind.conflict,
        code: 'STOCK_SHORT_ACK_REQUIRED',
        message: 'Kho không đủ thuốc cho 1 dòng (Amoxicillin).',
      );
    }
    world.log.add('rx:issue${acknowledgeShortage ? ':ack' : ''}');
    world.rx(id)['status'] = 'ISSUED';
  }

  @override
  Future<int> collected(String id) async => world.collected;

  @override
  Future<void> cancel(String id, {String? reason}) async {
    world.log.add('rx:cancel:$reason');
    world.rx(id)['status'] = 'CANCELLED';
  }

  @override
  Future<void> resolveItem(
    String id,
    String itemId, {
    required bool outOfStock,
    String? note,
  }) async {
    world.log.add('rx:resolve:${outOfStock ? 'oos' : 'outside'}');
    final item = world.itemsOf(id).firstWhere((entry) => entry['id'] == itemId);
    item['fulfillmentStatus'] = outOfStock ? 'OUT_OF_STOCK' : 'OUTSIDE';
  }
}

class _Auth extends DoctorAuthController {
  @override
  DoctorAuthState build() => const DoctorAuthState(
    status: DoctorAuthStatus.authenticated,
    user: DoctorUser(
      id: 'u1',
      fullName: 'Bác sĩ',
      permissions: {
        'record.view',
        'record.edit',
        'record.archive',
        'prescription.view',
        'prescription.write',
      },
    ),
  );
}

Widget _app(
  _World world, {
  String initial = '/doctor/appointments/a1',
  double textScale = 1,
  _Picker? picker,
  _Records? records,
}) {
  return ProviderScope(
    overrides: [
      doctorRecordsRepositoryProvider.overrideWithValue(
        records ?? _Records(world),
      ),
      doctorPrescriptionsRepositoryProvider.overrideWithValue(
        _Prescriptions(world),
      ),
      doctorAppointmentsRepositoryProvider.overrideWithValue(
        _Appointments(world),
      ),
      doctorWorkspaceProvider.overrideWith(
        (ref) async => const DoctorWorkspace(
          today: [],
          overdueCount: 0,
          draftRecordCount: 27,
          unfinishedCount: 2,
        ),
      ),
      doctorAuthControllerProvider.overrideWith(_Auth.new),
      if (picker != null) doctorFilePickerProvider.overrideWithValue(picker),
    ],
    child: MaterialApp.router(
      theme: AppTheme.light,
      builder: (context, child) => MediaQuery(
        data: MediaQuery.of(
          context,
        ).copyWith(textScaler: TextScaler.linear(textScale)),
        child: child!,
      ),
      routerConfig: GoRouter(
        initialLocation: initial,
        routes: [
          GoRoute(
            path: '/doctor/records',
            builder: (_, _) => const DoctorRecordsScreen(),
          ),
          GoRoute(
            path: '/doctor/records/:id/history',
            builder: (_, state) => DoctorPreviousRecordsScreen(
              recordId: state.pathParameters['id']!,
            ),
          ),
          GoRoute(
            path: '/doctor/records/:id/edit',
            builder: (_, state) =>
                DoctorRecordEditScreen(recordId: state.pathParameters['id']!),
          ),
          GoRoute(
            path: '/doctor/records/:id/lab',
            builder: (_, state) => DoctorLabFormScreen(
              recordId: state.pathParameters['id']!,
              lab: state.extra as DoctorLabResult?,
            ),
          ),
          GoRoute(
            path: '/doctor/records/:id/lab/:labId/file',
            builder: (_, state) => DoctorLabFileScreen(
              recordId: state.pathParameters['id']!,
              labId: state.pathParameters['labId']!,
              version: state.extra as String?,
            ),
          ),
          GoRoute(
            path: '/doctor/records/:id/prescriptions/:pid',
            builder: (_, state) => DoctorPrescriptionScreen(
              recordId: state.pathParameters['id']!,
              prescriptionId: state.pathParameters['pid']!,
            ),
          ),
          GoRoute(
            path: '/doctor/records/:id/prescriptions/:pid/item',
            builder: (_, state) => DoctorPrescriptionItemScreen(
              recordId: state.pathParameters['id']!,
              prescriptionId: state.pathParameters['pid']!,
              item: state.extra as DoctorPrescriptionItem?,
            ),
          ),
          GoRoute(
            path: '/doctor/appointments/:id',
            builder: (_, state) => DoctorAppointmentDetailScreen(
              appointmentId: state.pathParameters['id']!,
            ),
          ),
        ],
      ),
    ),
  );
}

void _bigScreen(WidgetTester tester) {
  tester.view.physicalSize = const Size(1080, 2400);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
}

Map<String, dynamic> _rx(String status) => {
  'id': 'p1',
  'prescriptionCode': 'DT001',
  'status': status,
  'items': [
    <String, dynamic>{
      'id': 'i1',
      'medicineId': 'm1',
      'medicineName': 'Amoxicillin',
      'fulfillmentStatus': 'PENDING',
    },
  ],
};

Future<void> _fillDosing(
  WidgetTester tester, {
  required String dose,
  required String frequency,
  required String days,
}) async {
  await tester.enterText(find.byKey(const Key('rx-dose')), dose);
  await tester.ensureVisible(find.byKey(const Key('rx-frequency')));
  await tester.pumpAndSettle();
  await tester.tap(find.byKey(const Key('rx-frequency')));
  await tester.pumpAndSettle();
  await tester.tap(find.text(frequency).last);
  await tester.pumpAndSettle();
  await tester.enterText(find.byKey(const Key('rx-days')), days);
  await tester.pumpAndSettle();
}

String _quantityOf(WidgetTester tester) => tester
    .widget<TextFormField>(find.byKey(const Key('rx-quantity')))
    .controller!
    .text;

void main() {
  test(
    'đọc hồ sơ kèm xét nghiệm và đơn thuốc, quyền công bố theo trạng thái',
    () {
      final world = _World()
        ..labs.add({
          'id': 'l1',
          'testName': 'Đường huyết',
          'resultValue': '5,2',
        })
        ..prescriptions.add({
          'id': 'p1',
          'prescriptionCode': 'DT1',
          'status': 'DRAFT',
          'items': [
            {
              'id': 'i1',
              'medicineId': 'm1',
              'medicineName': 'Paracetamol',
              'fulfillmentStatus': 'PENDING',
            },
          ],
        });
      final record = DoctorRecord.fromJson(world.json);
      expect(record.patientName, 'Nguyễn Văn An');
      expect(record.labResults.single.valueLabel, '5,2');
      expect(record.prescriptions.single.items.single.canResolve, isTrue);
      expect(record.canPublish, isTrue);
      expect(record.hasContent, isTrue);

      world.appointmentStatus = 'CHECKED_IN';
      expect(DoctorRecord.fromJson(world.json).canPublish, isFalse);
      world
        ..appointmentStatus = 'COMPLETED'
        ..status = 'PUBLISHED';
      expect(DoctorRecord.fromJson(world.json).canPublish, isFalse);
    },
  );

  test('thuốc mua ngoài hoặc đã cấp không còn đánh dấu được', () {
    DoctorPrescriptionItem item(String status, {String? medicineId = 'm'}) =>
        DoctorPrescriptionItem.fromJson({
          'id': 'i',
          'medicineName': 'X',
          'medicineId': medicineId,
          'fulfillmentStatus': status,
        });
    expect(item('PENDING').canResolve, isTrue);
    expect(item('DISPENSED').canResolve, isFalse);
    expect(item('OUTSIDE').canResolve, isFalse);
    expect(item('PENDING', medicineId: null).canResolve, isFalse);
  });

  testWidgets('danh sách hồ sơ: lọc theo cách xem và mở chi tiết', (
    tester,
  ) async {
    _bigScreen(tester);
    final world = _World();
    await tester.pumpWidget(_app(world, initial: '/doctor/records'));
    await tester.pumpAndSettle();
    expect(find.text('Nguyễn Văn An'), findsOneWidget);
    expect(find.text('Chưa ghi chẩn đoán'), findsOneWidget);

    expect(find.text('Chưa công bố 27'), findsOneWidget);
    expect(find.text('Còn dở 2'), findsOneWidget);
    expect(find.textContaining('Còn thiếu: chẩn đoán'), findsOneWidget);
    expect(find.byKey(const Key('doctor-publish-r1')), findsNothing);

    await tester.tap(find.text('Đã công bố'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Xem ca khám'));
    await tester.pumpAndSettle();
    expect(find.text('Ca khám'), findsOneWidget);
  });

  testWidgets('hồ sơ đủ nội dung công bố được ngay từ danh sách', (
    tester,
  ) async {
    _bigScreen(tester);
    final world = _World()..fields['diagnosis'] = 'Viêm họng';
    await tester.pumpWidget(_app(world, initial: '/doctor/records'));
    await tester.pumpAndSettle();
    expect(find.text('Đủ nội dung'), findsOneWidget);
    await tester.tap(find.byKey(const Key('doctor-publish-r1')));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Công bố').last);
    await tester.pumpAndSettle();
    expect(world.log, ['publish']);
    await tester.pump(const Duration(seconds: 5));
  });

  testWidgets('rời màn ghi nội dung khi chưa lưu thì hỏi lại', (tester) async {
    _bigScreen(tester);
    final world = _World()..appointmentStatus = 'COMPLETED';
    await tester.pumpWidget(_app(world));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Sửa'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('record-diagnosis')), 'Viêm');
    await tester.tap(find.byTooltip('Quay lại'));
    await tester.pumpAndSettle();
    expect(find.text('Bỏ nội dung chưa lưu?'), findsOneWidget);
    await tester.tap(find.text('Ghi tiếp'));
    await tester.pumpAndSettle();
    expect(find.text('Viêm'), findsOneWidget);
    await tester.tap(find.byTooltip('Quay lại'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Bỏ nội dung'));
    await tester.pumpAndSettle();
    expect(find.text('Ca khám'), findsOneWidget);
    expect(world.log, isEmpty);
  });

  testWidgets('ghi nội dung khám rồi công bố cho người khám', (tester) async {
    _bigScreen(tester);
    final world = _World()..appointmentStatus = 'COMPLETED';
    await tester.pumpWidget(_app(world));
    await tester.pumpAndSettle();
    expect(find.text('Ho kéo dài'), findsOneWidget);
    expect(find.byKey(const Key('doctor-record-publish')), findsOneWidget);
    expect(find.byKey(const Key('doctor-missing')), findsOneWidget);

    await tester.tap(find.text('Sửa'));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const Key('record-diagnosis')),
      'Viêm phế quản',
    );
    await tester.ensureVisible(find.byKey(const Key('record-save')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('record-save')));
    await tester.pumpAndSettle();
    expect(world.log, ['content:Viêm phế quản']);
    expect(find.text('Viêm phế quản'), findsOneWidget);
    expect(find.byKey(const Key('doctor-missing')), findsNothing);

    await tester.tap(find.byKey(const Key('doctor-record-publish')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Công bố').last);
    await tester.pumpAndSettle();
    expect(world.log.last, 'publish');
    expect(find.byKey(const Key('doctor-record-publish')), findsNothing);
  });

  testWidgets('thêm xét nghiệm: tên bắt buộc, lưu xong hiện trong hồ sơ', (
    tester,
  ) async {
    _bigScreen(tester);
    final world = _World();
    await tester.pumpWidget(_app(world));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Thêm'));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('lab-save')));
    await tester.pumpAndSettle();
    expect(find.text('Tên xét nghiệm tối thiểu 2 ký tự'), findsOneWidget);
    expect(world.labs, isEmpty);

    await tester.enterText(find.byKey(const Key('lab-name')), 'Đường huyết');
    await tester.enterText(find.byKey(const Key('lab-value')), '5,2');
    await tester.enterText(find.byKey(const Key('lab-unit')), 'mmol/L');
    await tester.tap(find.byKey(const Key('lab-save')));
    await tester.pumpAndSettle();
    expect(world.log, ['lab:Đường huyết:file=null']);
    expect(find.text('Đường huyết'), findsOneWidget);
    expect(find.text('5,2 mmol/L'), findsOneWidget);
  });

  testWidgets('kê đơn: thêm thuốc ngoài, phát hành, rồi đánh dấu dòng kho', (
    tester,
  ) async {
    _bigScreen(tester);
    final world = _World();
    await tester.pumpWidget(_app(world));
    await tester.pumpAndSettle();

    await tester.ensureVisible(find.text('Kê đơn'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Kê đơn'));
    await tester.pumpAndSettle();
    expect(find.text('DT001'), findsWidgets);
    expect(find.text('Phát hành đơn'), findsOneWidget);
    // Chưa có thuốc: không phát hành được.
    expect(
      tester
          .widget<FilledButton>(
            find.ancestor(
              of: find.text('Phát hành đơn'),
              matching: find.byType(FilledButton),
            ),
          )
          .onPressed,
      isNull,
    );

    await tester.tap(find.text('Thêm thuốc'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('rx-name')), 'Vitamin C');
    // Thiếu cách dùng thì chưa lưu được, giống web.
    await tester.ensureVisible(find.byKey(const Key('rx-item-save')));
    await tester.tap(find.byKey(const Key('rx-item-save')));
    await tester.pumpAndSettle();
    expect(find.text('Nhập liều mỗi lần, lớn hơn 0.'), findsOneWidget);
    await _fillDosing(tester, dose: '1', frequency: '2 lần/ngày', days: '5');
    expect(_quantityOf(tester), '10');
    await tester.ensureVisible(find.byKey(const Key('rx-item-save')));
    await tester.tap(find.byKey(const Key('rx-item-save')));
    await tester.pumpAndSettle();
    expect(world.log.last, 'rx:item:Vitamin C:null');
    expect(world.lastItem?.toJson(), containsPair('frequency', '2 lần/ngày'));
    expect(world.lastItem?.toJson(), containsPair('duration', '5 ngày'));
    expect(world.lastItem?.quantity, 10);
    expect(find.text('Vitamin C'), findsOneWidget);
    expect(find.text('Mua ngoài'), findsOneWidget);

    await tester.tap(find.byKey(const Key('rx-issue')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Phát hành').last);
    await tester.pumpAndSettle();
    expect(world.log.last, 'rx:issue');
    expect(find.text('Đã phát hành'), findsWidgets);
  });

  testWidgets('số lượng tự tính theo cách dùng, tự sửa rồi thì giữ nguyên', (
    tester,
  ) async {
    _bigScreen(tester);
    final world = _World()..prescriptions.add(_rx('DRAFT'));
    await tester.pumpWidget(
      _app(world, initial: '/doctor/records/r1/prescriptions/p1'),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Thêm thuốc'));
    await tester.pumpAndSettle();
    await _fillDosing(tester, dose: '0,5', frequency: '3 lần/ngày', days: '5');
    expect(_quantityOf(tester), '8');
    expect(
      find.textContaining('Mỗi lần 0,5, 3 lần/ngày, trong 5 ngày.'),
      findsOneWidget,
    );

    await tester.enterText(find.byKey(const Key('rx-quantity')), '6');
    await tester.enterText(find.byKey(const Key('rx-days')), '7');
    await tester.pumpAndSettle();
    expect(_quantityOf(tester), '6');
    expect(find.textContaining('Ít hơn lượng cần dùng (11)'), findsOneWidget);
    await tester.tap(find.byKey(const Key('rx-quantity-auto')));
    await tester.pumpAndSettle();
    expect(_quantityOf(tester), '11');
  });

  testWidgets('đổi sang thuốc khác thì đơn vị đổi theo thuốc mới', (
    tester,
  ) async {
    _bigScreen(tester);
    DoctorMedicineOption option(String id, String unit) => DoctorMedicineOption(
      id: id,
      name: 'Thuốc $id',
      unit: unit,
      availability: 'IN_STOCK',
    );
    final world = _World()
      ..prescriptions.add(_rx('DRAFT'))
      ..medicines = [option('a', 'viên'), option('b', 'gói')];
    await tester.pumpWidget(
      _app(world, initial: '/doctor/records/r1/prescriptions/p1'),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Thêm thuốc'));
    await tester.pumpAndSettle();
    for (final id in ['a', 'b']) {
      await tester.tap(find.byKey(const Key('rx-pick-medicine')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(Key('medicine-$id')));
      await tester.pumpAndSettle();
    }
    await _fillDosing(tester, dose: '1', frequency: '2 lần/ngày', days: '2');
    expect(_quantityOf(tester), '4');
    expect(find.text('Số lượng cấp (gói)'), findsOneWidget);

    // Gõ đơn vị liều khác đơn vị kho: báo rõ và vẫn gửi đơn vị của kho.
    await tester.enterText(find.byKey(const Key('rx-unit')), 'viên');
    await tester.pumpAndSettle();
    expect(find.textContaining('Kho cấp theo gói'), findsOneWidget);
    await tester.drag(find.byType(ListView).last, const Offset(0, -600));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.byKey(const Key('rx-item-save')));
    await tester.tap(find.byKey(const Key('rx-item-save')));
    await tester.pumpAndSettle();
    expect(world.lastItem?.medicineId, 'b');
    expect(world.lastItem?.unit, 'gói');
  });

  testWidgets('kho thiếu thuốc: hỏi lại, đồng ý thì phát hành kèm xác nhận', (
    tester,
  ) async {
    _bigScreen(tester);
    final world = _World()
      ..stockShort = true
      ..prescriptions.add(_rx('DRAFT'));
    await tester.pumpWidget(
      _app(world, initial: '/doctor/records/r1/prescriptions/p1'),
    );
    await tester.pumpAndSettle();
    Future<void> issue() async {
      await tester.tap(find.byKey(const Key('rx-issue')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Phát hành').last);
      // Nút còn quay sau hộp thoại nên không chờ mọi hiệu ứng dừng được.
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 500));
      expect(find.text('Kho không đủ thuốc'), findsOneWidget);
    }

    await issue();
    await tester.tap(find.text('Xem lại đơn'));
    await tester.pumpAndSettle();
    expect(world.log, isEmpty);
    expect(find.text('Đã phát hành đơn thuốc.'), findsNothing);

    await issue();
    await tester.tap(find.text('Vẫn phát hành'));
    await tester.pumpAndSettle();
    expect(world.log, ['rx:issue:ack']);
  });

  testWidgets('hủy đơn đã thu tiền thuốc phải ghi lý do', (tester) async {
    _bigScreen(tester);
    final world = _World()
      ..collected = 50000
      ..prescriptions.add(_rx('ISSUED'));
    await tester.pumpWidget(
      _app(world, initial: '/doctor/records/r1/prescriptions/p1'),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('rx-cancel')));
    await tester.pumpAndSettle();
    expect(find.textContaining('chuyển sang chờ hoàn'), findsOneWidget);
    await tester.enterText(find.byKey(const Key('reason-field')), 'Kê sai');
    await tester.pump();
    await tester.tap(find.widgetWithText(FilledButton, 'Hủy đơn'));
    await tester.pumpAndSettle();
    expect(world.log, ['rx:cancel:Kê sai']);
  });

  testWidgets('đang khám thì nội dung tự lưu, thoát ra không mất chữ', (
    tester,
  ) async {
    _bigScreen(tester);
    final world = _World()..appointmentStatus = 'IN_PROGRESS';
    await tester.pumpWidget(_app(world, initial: '/doctor/records/r1/edit'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('record-diagnosis')), 'Viêm');
    await tester.pump(const Duration(milliseconds: 1600));
    await tester.pumpAndSettle();
    expect(world.log, ['content:Viêm']);
    expect(find.text('Mọi thay đổi đã được lưu.'), findsOneWidget);
    expect(find.text('Viêm'), findsOneWidget);
  });

  testWidgets(
    'ô đang gõ vừa bị nơi khác sửa: hỏi trước khi thay, kể cả khi app đã tải lại',
    (tester) async {
      _bigScreen(tester);
      final world = _World()..appointmentStatus = 'IN_PROGRESS';
      await tester.pumpWidget(_app(world, initial: '/doctor/records/r1/edit'));
      await tester.pumpAndSettle();
      final field = find.byKey(const Key('record-diagnosis'));
      await tester.enterText(field, 'Viêm');
      world.fields = {...world.fields, 'diagnosis': 'Cảm cúm'};
      ProviderScope.containerOf(
        tester.element(field),
      ).invalidate(doctorRecordDetailProvider);
      await tester.pump(const Duration(milliseconds: 100));
      await tester.pump(const Duration(milliseconds: 1600));
      // Nút Lưu quay trong lúc chờ trả lời nên không đợi hết chuyển động được.
      await tester.pump(const Duration(milliseconds: 500));
      expect(
        find.textContaining('Chẩn đoán đang lưu: Cảm cúm'),
        findsOneWidget,
      );
      expect(world.fields['diagnosis'], 'Cảm cúm');

      await tester.tap(find.text('Lưu nội dung của tôi'));
      await tester.pumpAndSettle();
      expect(world.fields['diagnosis'], 'Viêm');
      await tester.enterText(field, 'Viêm họng');
      await tester.pump(const Duration(milliseconds: 1600));
      await tester.pumpAndSettle();
      expect(world.fields['diagnosis'], 'Viêm họng');
      expect(find.text('Lưu nội dung của tôi'), findsNothing);
    },
  );

  testWidgets(
    'hồ sơ tải lại lúc đang ghi: ô đang gõ giữ, ô khác nhận bản mới',
    (tester) async {
      _bigScreen(tester);
      final world = _World()..appointmentStatus = 'IN_PROGRESS';
      await tester.pumpWidget(_app(world, initial: '/doctor/records/r1/edit'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byKey(const Key('record-diagnosis')), 'Viêm');

      // Nơi khác vừa sửa triệu chứng của cùng hồ sơ.
      world.fields = {...world.fields, 'symptoms': 'Ho và sốt'};
      ProviderScope.containerOf(
        tester.element(find.byKey(const Key('record-diagnosis'))),
      ).invalidate(doctorRecordDetailProvider);
      await tester.pump(const Duration(milliseconds: 100));
      expect(find.text('Ho và sốt'), findsOneWidget);
      expect(find.text('Viêm'), findsOneWidget);

      // Sửa tiếp ở nơi khác ngay trước lúc tự lưu, app chưa kịp tải lại.
      world.fields = {...world.fields, 'treatment': 'Nghỉ ngơi'};
      await tester.pump(const Duration(milliseconds: 1600));
      await tester.pumpAndSettle();
      expect(world.fields['symptoms'], 'Ho và sốt');
      expect(world.fields['treatment'], 'Nghỉ ngơi');
      expect(world.fields['diagnosis'], 'Viêm');
    },
  );

  testWidgets('hồ sơ có tệp kết quả chung thì mở xem được', (tester) async {
    _bigScreen(tester);
    final world = _World()..resultFile = 'https://files.example/kq.pdf';
    await tester.pumpWidget(_app(world));
    await tester.pumpAndSettle();
    expect(find.text('Tệp kết quả'), findsOneWidget);
  });

  testWidgets('đơn đã phát hành: dòng kho chờ cấp đánh dấu được hết hàng', (
    tester,
  ) async {
    _bigScreen(tester);
    final world = _World()
      ..prescriptions.add({
        'id': 'p1',
        'prescriptionCode': 'DT001',
        'status': 'ISSUED',
        'items': [
          {
            'id': 'i1',
            'medicineId': 'm1',
            'medicineName': 'Amoxicillin',
            'fulfillmentStatus': 'PENDING',
          },
        ],
      });
    await tester.pumpWidget(
      _app(world, initial: '/doctor/records/r1/prescriptions/p1'),
    );
    await tester.pumpAndSettle();
    expect(find.text('Chờ cấp'), findsOneWidget);
    await tester.tap(find.byKey(const Key('rx-item-oos-i1')));
    await tester.pumpAndSettle();
    expect(world.log.last, 'rx:resolve:oos');
    expect(find.text('Hết hàng'), findsWidgets);
    expect(find.byKey(const Key('rx-item-oos-i1')), findsNothing);
  });

  testWidgets('hồ sơ, đơn thuốc và danh sách không vỡ ở cỡ chữ 2.0', (
    tester,
  ) async {
    _bigScreen(tester);
    final world = _World()
      ..labs.add({
        'id': 'l1',
        'testName': 'Công thức máu toàn phần',
        'resultValue': '12,5',
        'unit': 'g/dL',
      })
      ..prescriptions.add({
        'id': 'p1',
        'prescriptionCode': 'DT001',
        'status': 'ISSUED',
        'items': [
          {
            'id': 'i1',
            'medicineId': 'm1',
            'medicineName': 'Amoxicillin 500mg dạng viên nang',
            'dosage': '1 viên',
            'fulfillmentStatus': 'PENDING',
          },
        ],
      });
    for (final path in [
      '/doctor/appointments/a1',
      '/doctor/records',
      '/doctor/records/r1/prescriptions/p1',
    ]) {
      await tester.pumpWidget(_app(world, initial: path, textScale: 2));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull, reason: path);
    }
  });

  test('tệp đính kèm: loại và dung lượng được kiểm tra trước khi tải lên', () {
    final ok = DoctorAttachment(name: 'phieu.JPG', bytes: Uint8List(1000));
    expect(ok.mimeType, 'image/jpeg');
    expect(ok.problem, isNull);
    expect(
      DoctorAttachment(name: 'a.pdf', bytes: Uint8List(5)).mimeType,
      'application/pdf',
    );
    expect(
      DoctorAttachment(name: 'a.exe', bytes: Uint8List(5)).problem,
      contains('PDF, JPG, PNG hoặc WEBP'),
    );
    expect(
      DoctorAttachment(name: 'a.pdf', bytes: Uint8List(0)).problem,
      'Tệp không có dữ liệu.',
    );
    expect(
      DoctorAttachment(
        name: 'a.png',
        bytes: Uint8List(doctorAttachmentMaxBytes + 1),
      ).problem,
      contains('10 MB'),
    );
    expect(formatAttachmentSize(340 * 1024), '340 KB');
    expect(formatAttachmentSize(1536 * 1024), '1,5 MB');
  });

  testWidgets('thêm xét nghiệm kèm ảnh: tải tệp lên rồi gắn vào kết quả', (
    tester,
  ) async {
    _bigScreen(tester);
    final world = _World();
    final picker = _Picker()
      ..next = DoctorAttachment(name: 'phieu.jpg', bytes: _onePixelPng);
    await tester.pumpWidget(_app(world, picker: picker));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Thêm'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('lab-name')), 'Công thức máu');
    await tester.tap(find.byKey(const Key('lab-attach-gallery')));
    await tester.pumpAndSettle();
    expect(picker.photos, 1);
    expect(find.text('phieu.jpg'), findsOneWidget);
    // Tải lên ngay khi chọn, xem lại được mà chưa cần lưu.
    expect(find.textContaining('đã tải lên, bấm Lưu'), findsOneWidget);
    expect(find.byKey(const Key('lab-attachment-thumb')), findsOneWidget);
    await tester.tap(find.byKey(const Key('lab-attachment-view')));
    await tester.pumpAndSettle();
    expect(find.byType(InteractiveViewer), findsOneWidget);
    await tester.tap(find.byTooltip('Quay lại'));
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const Key('lab-save')));
    await tester.pumpAndSettle();
    expect(
      world.log.last,
      'lab:Công thức máu:file=https://files.example/phieu.jpg',
    );
  });

  testWidgets('tải tệp lỗi: tệp vẫn còn, bấm Lưu thì tự tải lại rồi mới lưu', (
    tester,
  ) async {
    _bigScreen(tester);
    final world = _World();
    final records = _Records(world)..failFirstUpload = true;
    final picker = _Picker()
      ..next = DoctorAttachment(name: 'phieu.pdf', bytes: Uint8List(2048));
    await tester.pumpWidget(_app(world, picker: picker, records: records));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Thêm'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('lab-name')), 'Công thức máu');
    await tester.tap(find.byKey(const Key('lab-attach-document')));
    await tester.pumpAndSettle();
    expect(find.text('Mất kết nối khi tải tệp.'), findsOneWidget);
    expect(find.byKey(const Key('lab-attachment-retry')), findsOneWidget);
    expect(find.text('phieu.pdf'), findsOneWidget);

    await tester.tap(find.byKey(const Key('lab-save')));
    await tester.pumpAndSettle();
    expect(records.uploads, ['phieu.pdf', 'phieu.pdf']);
    expect(
      world.log.last,
      'lab:Công thức máu:file=https://files.example/phieu.pdf',
    );
  });

  testWidgets(
    'hồ sơ đã khóa vẫn mở được tệp xét nghiệm, mở lại không tải lại',
    (tester) async {
      _bigScreen(tester);
      final world = _World()
        ..status = 'ARCHIVED'
        ..labs.add({
          'id': 'l1',
          'testName': 'Đường huyết',
          'fileUrl': 'https://files.example/old.pdf',
        });
      final records = _Records(world);
      await tester.pumpWidget(_app(world, records: records));
      await tester.pumpAndSettle();
      for (var turn = 0; turn < 2; turn += 1) {
        await tester.tap(find.byKey(const Key('doctor-lab-file-l1')));
        await tester.pumpAndSettle();
        expect(find.text('Tệp xét nghiệm'), findsOneWidget);
        await tester.tap(find.byTooltip('Quay lại'));
        await tester.pumpAndSettle();
      }
      expect(records.fetches, 1);
    },
  );

  testWidgets('tệp sai loại bị từ chối ngay, không đính kèm', (tester) async {
    _bigScreen(tester);
    final world = _World();
    final picker = _Picker()
      ..next = DoctorAttachment(name: 'virus.exe', bytes: Uint8List(10));
    await tester.pumpWidget(_app(world, picker: picker));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Thêm'));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('lab-attach-document')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('lab-attachment-problem')), findsOneWidget);
    expect(find.text('virus.exe'), findsNothing);
  });

  testWidgets('sửa xét nghiệm có tệp: xem tệp và gỡ tệp', (tester) async {
    _bigScreen(tester);
    final world = _World()
      ..labs.add({
        'id': 'l1',
        'testName': 'Đường huyết',
        'fileUrl': 'https://files.example/old.pdf',
      });
    await tester.pumpWidget(_app(world));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('doctor-lab-l1')));
    await tester.pumpAndSettle();
    expect(find.text('Đã có tệp đính kèm'), findsOneWidget);

    await tester.tap(find.byKey(const Key('lab-attachment-view')));
    await tester.pumpAndSettle();
    expect(find.text('Tệp xét nghiệm'), findsOneWidget);
    await tester.tap(find.byTooltip('Quay lại'));
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const Key('lab-attachment-clear')));
    await tester.pumpAndSettle();
    expect(find.text('Đã có tệp đính kèm'), findsNothing);
    await tester.tap(find.byKey(const Key('lab-save')));
    await tester.pumpAndSettle();
    expect(world.log.last, 'lab-update:Đường huyết:change=true:file=null');
    expect(world.labs.single['fileUrl'], isNull);
  });

  Map<String, dynamic> visit(String id, String date, String? diagnosis) => {
    'id': id,
    'recordCode': 'HS-$id',
    'status': 'PUBLISHED',
    'diagnosis': diagnosis,
    'appointment': {
      'id': 'a-$id',
      'bookingCode': 'BK-$id',
      'patientName': 'Nguyễn Văn An',
      'appointmentDate': '${date}T00:00:00.000Z',
    },
  };

  testWidgets('lần khám trước: hiện hai lần gần nhất và mở danh sách đầy đủ', (
    tester,
  ) async {
    final world = _World()
      ..previous.addAll([
        visit('p1', '2026-10-12', 'Viêm họng'),
        visit('p2', '2026-08-03', null),
        visit('p3', '2026-05-20', 'Viêm mũi'),
      ]);
    await tester.pumpWidget(_app(world));
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(
      find.text('Xem tất cả (3)'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.textContaining('Viêm họng'), findsOneWidget);
    expect(find.textContaining('Chưa ghi chẩn đoán'), findsWidgets);
    expect(find.textContaining('Viêm mũi'), findsNothing);

    await tester.tap(find.text('Xem tất cả (3)'));
    await tester.pumpAndSettle();
    expect(find.textContaining('chỉ hồ sơ do bạn lập'), findsOneWidget);
    expect(find.text('Viêm mũi'), findsOneWidget);
  });

  testWidgets(
    'lần khám trước: tải lỗi thì nói rõ, không giả như chưa từng khám',
    (tester) async {
      _bigScreen(tester);
      final world = _World()..previousFails = true;
      await tester.pumpWidget(_app(world));
      await tester.pumpAndSettle();
      expect(find.text('Chưa tải được các lần khám trước.'), findsOneWidget);
      expect(find.textContaining('Chưa có lần khám trước'), findsNothing);
    },
  );

  testWidgets('lưu trữ hồ sơ: hỏi lại, giữ lại thì không gọi máy chủ', (
    tester,
  ) async {
    final world = _World()..status = 'PUBLISHED';
    await tester.pumpWidget(_app(world));
    await tester.pumpAndSettle();
    Future<void> openArchive() async {
      await tester.tap(find.byKey(const Key('doctor-record-menu')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Lưu trữ hồ sơ'));
      await tester.pumpAndSettle();
    }

    await openArchive();
    expect(find.textContaining('không còn thấy kết quả này'), findsOneWidget);
    await tester.tap(find.text('Giữ lại'));
    await tester.pumpAndSettle();
    expect(world.log, isEmpty);

    await openArchive();
    await tester.tap(find.widgetWithText(FilledButton, 'Lưu trữ'));
    await tester.pumpAndSettle();
    expect(world.log, ['archive']);
    expect(find.byKey(const Key('doctor-record-menu')), findsNothing);
    await tester.pump(const Duration(seconds: 5));
  });
}
