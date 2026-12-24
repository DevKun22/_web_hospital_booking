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

  /// Mỗi lần tạo cho một mã và link riêng, như máy chủ thật.
  bool newCodeEachTime = false;
  ApiException? lookupError;

  PatientPaymentTransaction _tx() => PatientPaymentTransaction(
    id: newCodeEachTime ? 'pay-$created' : 'pay-1',
    provider: 'VNPAY',
    status: status,
    amount: 250000,
    transactionCode: 'TX1',
    paymentUrl:
        'https://sandbox.example/pay${newCodeEachTime ? '-$created' : ''}',
  );

  @override
  Future<PatientPaymentTransaction> create({
    required String invoiceId,
    required String provider,
    required String idempotencyKey,
  }) async {
    created += 1;
    return _tx();
  }

  @override
  Future<PatientPaymentTransaction> getById(String paymentId) async {
    final error = lookupError;
    if (error != null) throw error;
    return _tx();
  }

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
  bool canOpen = true,
  bool ongoing = false,
}) {
  final container = ProviderContainer(
    overrides: [
      patientPaymentRepositoryProvider.overrideWithValue(repo),
      invoiceDetailProvider.overrideWith(
        (ref, id) async => _invoice(ongoing ? repo._tx() : null),
      ),
      invoicesControllerProvider.overrideWith(_NoInvoices.new),
      paymentUrlLauncherProvider.overrideWithValue((uri) async {
        opened?.add(uri);
        return canOpen;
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

  test('bỏ dở rồi mở lại cổng: lấy mã mới, không mở lại link cũ', () async {
    final repo = _FakeRepository(PatientPaymentStatus.pending)
      ..newCodeEachTime = true;
    final opened = <Uri>[];
    final container = _container(repo, opened: opened);
    final provider = invoicePaymentProvider('inv-1');
    final sub = container.listen(provider, (_, _) {});
    addTearDown(sub.close);
    final notifier = container.read(provider.notifier);

    await notifier.start('VNPAY');
    await notifier.reopen();
    expect(opened.map((uri) => uri.path), ['/pay-1', '/pay-2']);

    // Mất mạng, chưa biết đã trả hay chưa: giữ giao dịch, không tạo thêm.
    repo.lookupError = const ApiException(
      kind: ApiErrorKind.network,
      code: 'NETWORK',
      message: 'Mất kết nối',
    );
    await notifier.reopen();
    expect(repo.created, 2);
    expect(container.read(provider).isPending, isTrue);

    // Hóa ra đã trả xong thì báo thành công, không mở cổng nữa.
    repo
      ..lookupError = null
      ..status = PatientPaymentStatus.success;
    await notifier.reopen();
    expect(repo.created, 2);
    expect(opened, hasLength(2));
    expect(
      container.read(provider).transaction?.status,
      PatientPaymentStatus.success,
    );
  });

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

  test(
    'không mở được cổng thì vẫn giữ giao dịch vừa tạo để trả tiếp',
    () async {
      final repo = _FakeRepository(PatientPaymentStatus.pending);
      final container = _container(repo, canOpen: false);
      final provider = invoicePaymentProvider('inv-6');
      final sub = container.listen(provider, (_, _) {});
      addTearDown(sub.close);
      await container.read(provider.notifier).start('VNPAY');
      expect(container.read(provider).isPending, isTrue);
      expect(container.read(provider).errorMessage, isNotNull);
    },
  );
}
