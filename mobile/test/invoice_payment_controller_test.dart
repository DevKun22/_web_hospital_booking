import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/features/invoices/application/invoice_payment_controller.dart';
import 'package:hospital_booking_mobile/features/invoices/application/invoices_controller.dart';
import 'package:hospital_booking_mobile/features/invoices/application/patient_payment_controller.dart';
import 'package:hospital_booking_mobile/features/invoices/data/patient_payment_repository.dart';
import 'package:hospital_booking_mobile/features/invoices/domain/patient_invoice.dart';
import 'package:hospital_booking_mobile/features/invoices/domain/patient_payment.dart';
import 'package:hospital_booking_mobile/features/invoices/presentation/widgets/invoice_pay_bar.dart';

class _FakeRepository implements PatientPaymentRepository {
  _FakeRepository(this.status);

  PatientPaymentStatus status;
  int created = 0;

  /// Số lần máy chủ từ chối tạo giao dịch.
  int refused = 0;
  DateTime? expiredAt;
  ApiException? createError;

  PatientPaymentTransaction _tx() => PatientPaymentTransaction(
    id: 'pay-1',
    provider: 'VNPAY',
    status: status,
    amount: 250000,
    transactionCode: 'TX1',
    paymentUrl: 'https://sandbox.example/pay',
    expiredAt: expiredAt,
  );

  @override
  Future<PatientPaymentTransaction> create({
    required String invoiceId,
    required String provider,
    required String idempotencyKey,
  }) async {
    if (createError case final error?) {
      refused += 1;
      throw error;
    }
    created += 1;
    return _tx();
  }

  @override
  Future<PatientPaymentTransaction> getById(String paymentId) async => _tx();

  @override
  Future<PatientPaymentCapabilities> getCapabilities() async =>
      const PatientPaymentCapabilities(
        providers: [PatientPaymentProvider(code: 'VNPAY', label: 'VNPay')],
      );
}

/// Trả xong thì app tải lại danh sách hóa đơn; các test này không xét danh sách đó.
class _NoInvoices extends InvoicesController {
  @override
  InvoicesState build() => const InvoicesState();

  @override
  Future<void> refresh() async {}
}

PatientInvoice _invoice(PatientPaymentTransaction? ongoing) => PatientInvoice(
  id: 'inv',
  invoiceCode: 'INV-1',
  totalAmount: 250000,
  bhytDiscount: 0,
  finalAmount: 250000,
  insuranceEligibleAmount: 0,
  insuranceCoverageRate: 0,
  items: const [],
  status: PatientInvoiceStatus.unpaid,
  appointmentId: 'a',
  bookingCode: 'HB-1',
  appointmentDate: '2026-12-24',
  startTime: '08:00',
  endTime: '08:30',
  doctorName: '',
  departmentName: '',
  onlinePayment: ongoing,
);

/// [ongoing] là giao dịch còn dở mà máy chủ báo kèm hóa đơn.
ProviderContainer _container(
  _FakeRepository repo, {
  List<Uri>? opened,
  bool Function()? canOpen,
  bool ongoing = false,
  bool Function()? ongoingWhen,
}) {
  final container = ProviderContainer(
    overrides: [
      patientPaymentRepositoryProvider.overrideWithValue(repo),
      invoiceDetailProvider.overrideWith(
        (ref, id) async =>
            _invoice(ongoingWhen?.call() ?? ongoing ? repo._tx() : null),
      ),
      invoicesControllerProvider.overrideWith(_NoInvoices.new),
      paymentUrlLauncherProvider.overrideWithValue((uri) async {
        opened?.add(uri);
        return canOpen?.call() ?? true;
      }),
    ],
  );
  addTearDown(container.dispose);
  return container;
}

void main() {
  test('tạo giao dịch, mở cổng và nhớ mã giao dịch đang chờ', () async {
    final repo = _FakeRepository(PatientPaymentStatus.pending);
    final container = _container(repo);
    final sub = container.listen(invoicePaymentProvider('inv-1'), (_, _) {});
    addTearDown(sub.close);

    await container
        .read(invoicePaymentProvider('inv-1').notifier)
        .start('VNPAY');

    final state = container.read(invoicePaymentProvider('inv-1'));
    expect(state.isPending, isTrue);
    expect(state.transaction?.transactionCode, 'TX1');
    expect(repo.created, 1);
  });

  test(
    'nơi khác đang mở thanh toán: báo lý do rồi theo giao dịch đang mở, không tạo thêm',
    () async {
      final repo = _FakeRepository(PatientPaymentStatus.pending)
        ..createError = const ApiException(
          kind: ApiErrorKind.conflict,
          code: 'ONLINE_PAYMENT_OPEN',
          message: 'Hóa đơn đang có một giao dịch thanh toán mở.',
        );
      final opened = <Uri>[];
      final container = _container(
        repo,
        opened: opened,
        ongoingWhen: () => repo.refused > 0,
      );
      final provider = invoicePaymentProvider('inv-1');
      final sub = container.listen(provider, (_, _) {});
      addTearDown(sub.close);
      await container.read(invoiceDetailProvider('inv-1').future);
      expect(container.read(provider).isPending, isFalse);

      await container.read(provider.notifier).start('VNPAY');
      await container.read(invoiceDetailProvider('inv-1').future);
      await Future<void>.delayed(const Duration(milliseconds: 10));
      expect(container.read(provider).isPending, isTrue);
      expect(repo.created, 0);
      expect(opened, isEmpty);
    },
  );

  testWidgets(
    'đang mở thanh toán: đếm lùi, không mời trả thêm, chữ lớn không vỡ',
    (tester) async {
      final repo = _FakeRepository(PatientPaymentStatus.pending)
        ..expiredAt = DateTime.now().add(const Duration(minutes: 8));
      final container = _container(repo, ongoing: true);
      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp(
            home: MediaQuery(
              data: const MediaQueryData(
                size: Size(360, 800),
                textScaler: TextScaler.linear(2),
              ),
              child: Scaffold(
                bottomNavigationBar: InvoicePayBar(invoice: _invoice(null)),
              ),
            ),
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 50));
      expect(find.text('Đang mở thanh toán ở trang VNPay'), findsOneWidget);
      expect(find.textContaining(RegExp(r'^[78]:[0-5]\d$')), findsOneWidget);
      expect(find.textContaining('Thanh toán online'), findsNothing);
      expect(find.text('Mở trang thanh toán'), findsNothing);
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox.shrink());
      container.dispose();
    },
  );

  test('mở lại màn thấy giao dịch còn dở máy chủ báo kèm hóa đơn', () async {
    final repo = _FakeRepository(PatientPaymentStatus.pending);
    final container = _container(repo, ongoing: true);
    final provider = invoicePaymentProvider('inv-2');
    final sub = container.listen(provider, (_, _) {});
    addTearDown(sub.close);
    await container.read(invoiceDetailProvider('inv-2').future);
    await Future<void>.delayed(const Duration(milliseconds: 10));
    expect(container.read(provider).isPending, isTrue);
    expect(repo.created, 0);

    // Bấm kiểm tra mà cổng chưa gửi kết quả thì phải nói rõ, không im lặng.
    await container.read(provider.notifier).check();
    expect(container.read(provider).stillWaiting, isTrue);
    repo.status = PatientPaymentStatus.failed;
    await container.read(provider.notifier).check();
    expect(container.read(provider).stillWaiting, isFalse);
    expect(container.read(provider).isPending, isFalse);
  });

  testWidgets('nút thanh toán chỉ ghi việc và số tiền, tên cổng ở dòng dưới', (
    tester,
  ) async {
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: _container(_FakeRepository(PatientPaymentStatus.pending)),
        child: MaterialApp(
          home: Scaffold(
            bottomNavigationBar: InvoicePayBar(invoice: _invoice(null)),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.textContaining('Thanh toán online · 250.000'), findsOneWidget);
    expect(find.textContaining('Qua VNPay.'), findsOneWidget);
    expect(find.textContaining('INV-1'), findsOneWidget);
  });

  test('máy chủ báo đang kiểm tra thì thắng mọi trạng thái khác', () {
    PatientPaymentStatus read(String status, {bool? underReview}) =>
        PatientPaymentTransaction.fromJson({
          'id': 'pay-1',
          'status': status,
          'underReview': ?underReview,
        }).status;

    expect(read('EXPIRED', underReview: true), PatientPaymentStatus.review);
    expect(read('EXPIRED', underReview: false), PatientPaymentStatus.expired);
    expect(read('PENDING'), PatientPaymentStatus.pending);
  });

  testWidgets(
    'giao dịch đang kiểm tra: nói rõ như web, không mời trả lại, chữ lớn không vỡ',
    (tester) async {
      final repo = _FakeRepository(PatientPaymentStatus.review);
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            patientPaymentRepositoryProvider.overrideWithValue(repo),
            invoiceDetailProvider.overrideWith(
              (ref, id) async => _invoice(repo._tx()),
            ),
          ],
          child: MaterialApp(
            home: MediaQuery(
              data: const MediaQueryData(
                size: Size(360, 800),
                textScaler: TextScaler.linear(2),
              ),
              child: Scaffold(
                body: const SizedBox.shrink(),
                bottomNavigationBar: InvoicePayBar(
                  invoice: PatientInvoice.fromJson(const {
                    'id': 'inv-9',
                    'status': 'UNPAID',
                    'finalAmount': 250000,
                  }),
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Giao dịch đang được kiểm tra'), findsOneWidget);
      expect(find.textContaining('khoan thanh toán lại'), findsOneWidget);
      expect(find.textContaining('TX1'), findsOneWidget);
      expect(find.textContaining('Thanh toán lại'), findsNothing);
      expect(find.text('Thanh toán tiếp'), findsNothing);

      // Cổng kết luận thất bại thì mới cho trả lại.
      repo.status = PatientPaymentStatus.failed;
      await tester.tap(find.text('Kiểm tra lại'));
      await tester.pumpAndSettle();
      expect(find.textContaining('Thanh toán lại'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  test('không mở được cổng thì mở lại đúng giao dịch vừa tạo', () async {
    final repo = _FakeRepository(PatientPaymentStatus.pending);
    final opened = <Uri>[];
    var canOpen = false;
    final container = _container(repo, opened: opened, canOpen: () => canOpen);
    final provider = invoicePaymentProvider('inv-6');
    final sub = container.listen(provider, (_, _) {});
    addTearDown(sub.close);
    final notifier = container.read(provider.notifier);
    await notifier.start('VNPAY');
    expect(container.read(provider).isPending, isTrue);
    expect(container.read(provider).unopened, isTrue);
    expect(container.read(provider).errorMessage, isNotNull);

    canOpen = true;
    await notifier.openAgain();
    expect(container.read(provider).unopened, isFalse);
    expect(container.read(provider).errorMessage, isNull);
    expect(opened.toSet(), hasLength(1));
    expect(repo.created, 1);
  });

  test('khoản trả thừa đọc nguyên lời báo của máy chủ', () {
    final invoice = PatientInvoice.fromJson(const {
      'id': 'i1',
      'status': 'PAID',
      'surplusPayments': [
        {
          'transactionCode': 'PAY-2',
          'title': 'Bạn đã trả hai lần',
          'note': 'Cơ sở khám sẽ hoàn lại.',
          'refundedAt': null,
        },
      ],
    });
    expect(invoice.surplusPayments.single.title, 'Bạn đã trả hai lần');
    expect(invoice.surplusPayments.single.refundedAt, isNull);
  });
}
