import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/widgets/app_detail.dart';
import 'package:hospital_booking_mobile/features/appointments/application/appointments_controller.dart';
import 'package:hospital_booking_mobile/features/appointments/data/appointments_repository.dart';
import 'package:hospital_booking_mobile/features/appointments/domain/patient_appointment.dart';
import 'package:hospital_booking_mobile/features/appointments/presentation/appointment_detail_screen.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_controller.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_state.dart';
import 'package:hospital_booking_mobile/features/auth/domain/patient_user.dart';
import 'package:hospital_booking_mobile/features/invoices/application/invoices_controller.dart';
import 'package:hospital_booking_mobile/features/invoices/domain/patient_invoice.dart';
import 'package:hospital_booking_mobile/features/invoices/presentation/invoice_detail_screen.dart';
import 'package:hospital_booking_mobile/features/invoices/presentation/widgets/invoice_pay_bar.dart';
import 'package:hospital_booking_mobile/features/prescriptions/application/prescriptions_controller.dart';
import 'package:hospital_booking_mobile/features/prescriptions/data/prescriptions_repository.dart';
import 'package:hospital_booking_mobile/features/prescriptions/domain/patient_prescription.dart';
import 'package:hospital_booking_mobile/features/prescriptions/presentation/prescription_detail_screen.dart';
import 'package:hospital_booking_mobile/features/prescriptions/presentation/prescriptions_screen.dart';

class _Authenticated extends AuthController {
  @override
  AuthState build() => const AuthState(
    status: AuthStatus.authenticated,
    user: PatientUser(
      id: 'p1',
      fullName: 'Người Khám Thử',
      phone: '0900000000',
      isEmailVerified: true,
    ),
  );
}

const _related = {
  'appointmentId': 'v1',
  'invoiceId': 'i1',
  'invoiceStatus': 'PAID',
  'recordId': 'r1',
  'todos': [
    {
      'kind': 'PICKUP',
      'title': 'Nhận thuốc đã trả tiền',
      'detail': 'Thuốc thử A 200 mg · 4 gói',
      'hint': 'Đến quầy thuốc, đọc mã đơn PR-CHO',
      'target': {'kind': 'prescription', 'id': 'cho'},
    },
    {
      'kind': 'REFUND',
      'title': 'Nhận lại 99.000 đ',
      'detail': 'Tiền thuốc không được cấp',
      'hint': 'Đến quầy thu ngân, đọc mã hóa đơn INV-THU',
      'target': {'kind': 'invoice', 'id': 'i1'},
    },
  ],
  'links': [
    {
      'kind': 'appointment',
      'id': 'v1',
      'label': 'Lịch khám',
      'note': '23/12/2026 · 14:30',
    },
    {'kind': 'record', 'id': 'r1', 'label': 'Kết quả khám', 'note': 'Đã có'},
    {
      'kind': 'prescriptions',
      'id': null,
      'label': 'Đơn thuốc (2)',
      'note': '1 chờ nhận · 1 đã hủy',
    },
    {
      'kind': 'invoice',
      'id': 'i1',
      'label': 'Hóa đơn 651.000 đ',
      'note': 'Đã thanh toán · chờ hoàn 99.000 đ',
    },
  ],
};

Map<String, dynamic> _json(
  String id,
  String visit,
  String day, {
  bool cancelled = false,
}) => {
  'id': id,
  'prescriptionCode': 'PR-${id.toUpperCase()}',
  'status': cancelled ? 'CANCELLED' : 'ISSUED',
  'state': cancelled ? 'CANCELLED' : 'WAITING',
  'stateLabel': cancelled
      ? 'Bác sĩ đã hủy, không dùng'
      : 'Chờ nhận tại quầy thuốc',
  'stateTone': cancelled ? 'CANCELLED' : 'TODO',
  'stateNote': cancelled ? 'Chờ hoàn 99.000 đ' : 'Đã trả 172.000 đ',
  'billing': {'refundPending': cancelled ? 99000 : 0},
  'related': _related,
  'appointment': {
    'id': visit,
    'bookingCode': 'BK-$visit',
    'appointmentDate': day,
    'startTime': '14:30',
    'endTime': '15:00',
  },
  'doctor': {
    'title': 'BS.',
    'user': {'fullName': 'Bác Sĩ Thử Tên Rất Dài'},
    'department': {'name': 'Khoa tổng quát'},
  },
  'items': [
    {
      'id': 'm-$id',
      'medicineName': 'Thuốc thử $id',
      'dosage': '1 gói',
      'frequency': '2 lần/ngày',
      'duration': '2 ngày',
      'quantity': 4,
      'unit': 'gói',
    },
  ],
};

class _Prescriptions extends PrescriptionsRepository {
  _Prescriptions() : super(Dio());

  static final _all = [
    _json('cho', 'v1', '2026-12-23'),
    _json('huy', 'v1', '2026-12-23', cancelled: true),
    _json('cu', 'v0', '2026-12-21'),
  ].map(PatientPrescription.fromJson).toList();

  @override
  Future<PrescriptionPage> list({int page = 1, int limit = 20}) async =>
      PrescriptionPage(items: _all, page: 1, total: 2, hasNextPage: false);

  @override
  Future<PatientPrescription> getById(String id) async =>
      _all.firstWhere((item) => item.id == id);
}

class _Appointments extends AppointmentsRepository {
  _Appointments() : super(Dio());

  @override
  Future<PatientAppointment> getById(String id) async =>
      PatientAppointment.fromJson({
        'id': id,
        'bookingCode': 'BK-V1',
        'status': 'COMPLETED',
        'appointmentDate': '2026-12-23',
        'startTime': '14:30',
        'endTime': '15:00',
        'patientName': 'Người Khám Thử',
        'estimatedPrice': 300000,
        'finalAmount': 651000,
        'related': _related,
      });

  @override
  Future<AppointmentReview?> getReview(String id) async => null;
}

final _invoice = PatientInvoice.fromJson({
  'id': 'i1',
  'invoiceCode': 'INV-THU',
  'status': 'PAID',
  'paymentMethod': 'VNPAY',
  'totalAmount': 651000,
  'finalAmount': 651000,
  'refundPending': 99000,
  'items': [
    {
      'id': 'line-1',
      'description': 'Thuốc thử huy',
      'quantity': 1,
      'unitPrice': 99000,
      'amount': 99000,
    },
  ],
  'refundLines': [
    {
      'id': 'line-1',
      'description': 'Thuốc thử huy',
      'amount': 99000,
      'reason': 'CANCELLED',
    },
  ],
  'related': _related,
});

Future<void> _pump(
  WidgetTester tester,
  Widget screen, {
  double scale = 1,
  Size size = const Size(400, 3200),
  PatientInvoice? invoice,
}) async {
  await tester.binding.setSurfaceSize(size);
  addTearDown(() => tester.binding.setSurfaceSize(null));
  Widget stub(BuildContext _, GoRouterState state) =>
      Scaffold(body: Text('mở ${state.uri}'));
  final router = GoRouter(
    routes: [
      GoRoute(path: '/', builder: (_, _) => screen),
      GoRoute(path: '/prescriptions', builder: stub),
      GoRoute(path: '/prescriptions/:id', builder: stub),
      GoRoute(path: '/appointments/:id', builder: stub),
      GoRoute(path: '/invoices/:id', builder: stub),
    ],
  );
  addTearDown(router.dispose);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        authControllerProvider.overrideWith(_Authenticated.new),
        prescriptionsRepositoryProvider.overrideWithValue(_Prescriptions()),
        appointmentsRepositoryProvider.overrideWithValue(_Appointments()),
        invoiceDetailProvider.overrideWith(
          (ref, id) async => invoice ?? _invoice,
        ),
      ],
      child: MaterialApp.router(
        routerConfig: router,
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(
            context,
          ).copyWith(textScaler: TextScaler.linear(scale)),
          child: child!,
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets(
    'hóa đơn đang chờ VNPay hoàn: nói số tiền, tình trạng và lúc gửi',
    (tester) async {
      await _pump(
        tester,
        const InvoiceDetailScreen(invoiceId: 'i1'),
        scale: 1.6,
        invoice: PatientInvoice.fromJson({
          'id': 'i1',
          'invoiceCode': 'INV-HOAN',
          'status': 'PAID',
          'paymentMethod': 'VNPAY',
          'totalAmount': 378000,
          'finalAmount': 378000,
          'refundInProgress': {
            'amount': 378000,
            'requestedAt': '2026-12-21T03:00:00.000Z',
            'note': 'Cơ sở khám đang chờ kết quả.',
          },
        }),
      );
      expect(find.textContaining('Đang xử lý hoàn 378.000'), findsOneWidget);
      expect(find.text('Cơ sở khám đang chờ kết quả.'), findsOneWidget);
      expect(find.textContaining('Gửi lúc'), findsOneWidget);
      expect(find.textContaining('Đến quầy thu ngân'), findsNothing);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('đơn thuốc của cùng một lịch nằm chung một thẻ', (tester) async {
    await _pump(tester, const PrescriptionsScreen());
    final visit = find.byKey(const Key('prescription-visit-v1'));
    expect(visit, findsOneWidget);
    expect(find.byKey(const Key('prescription-visit-v0')), findsOneWidget);
    for (final id in ['cho', 'huy']) {
      expect(
        find.descendant(
          of: visit,
          matching: find.byKey(Key('prescription-$id')),
        ),
        findsOneWidget,
      );
    }
    expect(find.text('Lịch khám 23/12/2026 · 14:30'), findsOneWidget);
    expect(find.text('Mỗi lần 1 gói, 2 lần/ngày, 2 ngày'), findsNWidgets(2));
    expect(find.text('Bác sĩ đã hủy, không dùng'), findsOneWidget);
    await tester.tap(find.byKey(const Key('open-visit-v1')));
    await tester.pumpAndSettle();
    expect(find.text('mở /appointments/v1'), findsOneWidget);
  });

  testWidgets('mở từ một lịch thì chỉ hiện đơn của lịch đó', (tester) async {
    await _pump(tester, const PrescriptionsScreen(visitId: 'v1'));
    expect(find.byKey(const Key('prescription-visit-v1')), findsOneWidget);
    expect(find.byKey(const Key('prescription-visit-v0')), findsNothing);
    expect(find.byKey(const Key('prescriptions-show-all')), findsOneWidget);
  });

  testWidgets('đơn đã hủy nói rõ không dùng và cách nhận lại tiền', (
    tester,
  ) async {
    await _pump(tester, const PrescriptionDetailScreen(prescriptionId: 'huy'));
    expect(find.text('Không dùng thuốc trong đơn này.'), findsOneWidget);
    expect(find.textContaining('nhận lại 99.000'), findsOneWidget);
    expect(find.text('Mỗi lần'), findsNothing);
    await tester.tap(find.byKey(const Key('prescription-open-invoice')));
    await tester.pumpAndSettle();
    expect(find.text('mở /invoices/i1'), findsOneWidget);
  });

  testWidgets('đơn chờ nhận chỉ đúng quầy và mã cần đọc', (tester) async {
    await _pump(tester, const PrescriptionDetailScreen(prescriptionId: 'cho'));
    expect(find.text('Đến quầy thuốc, đọc mã đơn PR-CHO'), findsOneWidget);
    expect(find.text('Đơn thuốc (2)'), findsOneWidget);
  });

  testWidgets('lịch đã khám: việc còn lại và hồ sơ kèm tình trạng', (
    tester,
  ) async {
    await _pump(tester, const AppointmentDetailScreen(appointmentId: 'v1'));
    expect(find.text('Bạn còn 2 việc'), findsOneWidget);
    expect(find.text('Đã thanh toán · chờ hoàn 99.000 đ'), findsOneWidget);
    expect(find.text('Hành trình lịch khám'), findsNothing);
    expect(find.text('Chi phí dự kiến'), findsNothing);
    expect(find.textContaining('sẽ xuất hiện khi'), findsNothing);
    await tester.tap(find.byKey(const Key('related-prescriptions')));
    await tester.pumpAndSettle();
    expect(find.text('mở /prescriptions?visit=v1'), findsOneWidget);
  });

  testWidgets('hóa đơn: tiền nhận lại ở trên đầu, không hiện mục trống', (
    tester,
  ) async {
    await _pump(tester, const InvoiceDetailScreen(invoiceId: 'i1'));
    expect(
      find.text('Đến quầy thu ngân và đọc mã hóa đơn INV-THU.'),
      findsOneWidget,
    );
    expect(find.text('Chờ hoàn · bác sĩ hủy đơn thuốc'), findsOneWidget);
    expect(find.text('Còn lại sau hoàn'), findsOneWidget);
    expect(find.text('Quyền lợi BHYT'), findsNothing);
    expect(
      tester.getTopLeft(find.textContaining('Nhận lại 99.000')).dy,
      lessThan(tester.getTopLeft(find.text('Chi phí · 1 mục')).dy),
    );
  });

  testWidgets('hóa đơn: số tiền ở đầu, đã trả thì không còn nút thanh toán', (
    tester,
  ) async {
    await _pump(tester, const InvoiceDetailScreen(invoiceId: 'i1'));
    expect(
      tester.widget<Text>(find.byKey(const Key('invoice-amount'))).data,
      contains('651.000'),
    );
    expect(
      tester.getTopLeft(find.byKey(const Key('invoice-amount'))).dy,
      lessThan(tester.getTopLeft(find.byKey(const Key('invoice-costs'))).dy),
    );
    expect(find.byType(InvoicePayBar), findsNothing);
  });

  for (final (name, screen) in [
    ('danh sách đơn', const PrescriptionsScreen()),
    ('chi tiết đơn', const PrescriptionDetailScreen(prescriptionId: 'huy')),
    ('chi tiết lịch', const AppointmentDetailScreen(appointmentId: 'v1')),
    ('chi tiết hóa đơn', const InvoiceDetailScreen(invoiceId: 'i1')),
  ]) {
    testWidgets('$name không vỡ khi chữ rất lớn', (tester) async {
      await _pump(tester, screen, scale: 2, size: const Size(320, 5000));
      expect(tester.takeException(), isNull);
    });
  }

  testWidgets('tab mới mở luôn thấy từ đầu dù tab trước đã cuộn', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(400, 700));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: AppDetailTabbedBody(
            keyPrefix: 'thu',
            header: const SizedBox.shrink(),
            tabs: [
              AppDetailTab(
                id: 'mot',
                label: 'Một',
                children: [
                  for (var i = 0; i < 40; i++)
                    SizedBox(height: 50, child: Text('dòng $i')),
                ],
              ),
              const AppDetailTab(
                id: 'hai',
                label: 'Hai',
                children: [Text('Đầu tab hai'), SizedBox(height: 1500)],
              ),
            ],
          ),
        ),
      ),
    );
    await tester.drag(find.text('dòng 3'), const Offset(0, -500));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('thu-tab-hai')));
    await tester.pumpAndSettle();
    final bar = tester.getBottomLeft(find.byType(AppDetailTabStrip)).dy;
    expect(
      tester.getTopLeft(find.text('Đầu tab hai')).dy,
      greaterThanOrEqualTo(bar),
    );
  });
}
