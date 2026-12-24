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

class _MemoryStore implements PendingPaymentStore {
  final values = <String, String>{};

  @override
  Future<void> clear(String invoiceId) async => values.remove(invoiceId);

  @override
  Future<String?> read(String invoiceId) async => values[invoiceId];

  @override
  Future<void> write(String invoiceId, String paymentId) async =>
      values[invoiceId] = paymentId;
}

ProviderContainer _container(
  _FakeRepository repo,
  _MemoryStore store, {
  List<Uri>? opened,
}) {
  final container = ProviderContainer(
    overrides: [
      patientPaymentRepositoryProvider.overrideWithValue(repo),
      pendingPaymentStoreProvider.overrideWithValue(store),
      invoicesControllerProvider.overrideWith(_NoInvoices.new),
      paymentUrlLauncherProvider.overrideWithValue((uri) async {
        opened?.add(uri);
        return true;
      }),
    ],
  );
  addTearDown(container.dispose);
  return container;
}

void main() {
  test('tạo giao dịch, mở cổng và nhớ mã giao dịch đang chờ', () async {
    final repo = _FakeRepository(PatientPaymentStatus.pending);
    final store = _MemoryStore();
    final container = _container(repo, store);
    final sub = container.listen(invoicePaymentProvider('inv-1'), (_, _) {});
    addTearDown(sub.close);

    await container
        .read(invoicePaymentProvider('inv-1').notifier)
        .start('VNPAY');

    final state = container.read(invoicePaymentProvider('inv-1'));
    expect(state.isPending, isTrue);
    expect(state.transaction?.transactionCode, 'TX1');
    expect(store.values['inv-1'], 'pay-1');
    expect(repo.created, 1);
  });

  test('bỏ dở rồi mở lại cổng: lấy mã mới, không mở lại link cũ', () async {
    final repo = _FakeRepository(PatientPaymentStatus.pending)
      ..newCodeEachTime = true;
    final store = _MemoryStore();
    final opened = <Uri>[];
    final container = _container(repo, store, opened: opened);
    final provider = invoicePaymentProvider('inv-1');
    final sub = container.listen(provider, (_, _) {});
    addTearDown(sub.close);
    final notifier = container.read(provider.notifier);

    await notifier.start('VNPAY');
    await notifier.reopen();
    expect(opened.map((uri) => uri.path), ['/pay-1', '/pay-2']);
    expect(store.values['inv-1'], 'pay-2');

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

  test('mở lại màn thấy giao dịch đang chờ đã lưu', () async {
    final repo = _FakeRepository(PatientPaymentStatus.pending);
    final store = _MemoryStore()..values['inv-2'] = 'pay-1';
    final container = _container(repo, store);
    final sub = container.listen(invoicePaymentProvider('inv-2'), (_, _) {});
    addTearDown(sub.close);

    await Future<void>.delayed(const Duration(milliseconds: 50));

    final state = container.read(invoicePaymentProvider('inv-2'));
    expect(state.isPending, isTrue);
    expect(store.values['inv-2'], 'pay-1');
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
      final store = _MemoryStore()..values['inv-9'] = 'pay-1';
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            patientPaymentRepositoryProvider.overrideWithValue(repo),
            pendingPaymentStoreProvider.overrideWithValue(store),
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
      expect(find.text('Mở lại trang thanh toán'), findsNothing);
      expect(store.values['inv-9'], 'pay-1');

      // Cổng kết luận thất bại thì mới cho trả lại.
      repo.status = PatientPaymentStatus.failed;
      await tester.tap(find.text('Kiểm tra lại'));
      await tester.pumpAndSettle();
      expect(find.textContaining('Thanh toán lại'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  test('giao dịch thất bại được quên để người dùng thanh toán lại', () async {
    final repo = _FakeRepository(PatientPaymentStatus.failed);
    final store = _MemoryStore()..values['inv-3'] = 'pay-1';
    final container = _container(repo, store);
    final sub = container.listen(invoicePaymentProvider('inv-3'), (_, _) {});
    addTearDown(sub.close);

    await Future<void>.delayed(const Duration(milliseconds: 50));

    final state = container.read(invoicePaymentProvider('inv-3'));
    expect(state.transaction?.status, PatientPaymentStatus.failed);
    expect(state.isPending, isFalse);
    expect(store.values.containsKey('inv-3'), isFalse);
  });

  test(
    'mất mạng khi mở lại màn: giữ giao dịch chờ, không cho trả lần hai',
    () async {
      final repo = _FakeRepository(PatientPaymentStatus.pending)
        ..lookupError = const ApiException(
          kind: ApiErrorKind.network,
          code: 'NETWORK_ERROR',
          message: 'Mất mạng',
        );
      final store = _MemoryStore()..values['inv-4'] = 'pay-1';
      final container = _container(repo, store);
      final sub = container.listen(invoicePaymentProvider('inv-4'), (_, _) {});
      addTearDown(sub.close);
      await Future<void>.delayed(const Duration(milliseconds: 50));

      expect(store.values['inv-4'], 'pay-1');
      expect(
        container.read(invoicePaymentProvider('inv-4')).resumePending,
        isTrue,
      );

      // Bấm thanh toán khi chưa kiểm tra được: chỉ kiểm tra lại, không tạo giao dịch mới.
      repo.lookupError = null;
      await container
          .read(invoicePaymentProvider('inv-4').notifier)
          .start('VNPAY');

      final state = container.read(invoicePaymentProvider('inv-4'));
      expect(repo.created, 0);
      expect(state.isPending, isTrue);
      expect(state.resumePending, isFalse);
    },
  );

  test(
    'máy chủ không còn giao dịch đã lưu thì quên để thanh toán lại',
    () async {
      final repo = _FakeRepository(PatientPaymentStatus.pending)
        ..lookupError = const ApiException(
          kind: ApiErrorKind.notFound,
          code: 'NOT_FOUND',
          message: 'Không tìm thấy',
        );
      final store = _MemoryStore()..values['inv-5'] = 'pay-1';
      final container = _container(repo, store);
      final sub = container.listen(invoicePaymentProvider('inv-5'), (_, _) {});
      addTearDown(sub.close);
      await Future<void>.delayed(const Duration(milliseconds: 50));

      expect(store.values.containsKey('inv-5'), isFalse);
      expect(
        container.read(invoicePaymentProvider('inv-5')).resumePending,
        isFalse,
      );
    },
  );

  test('không mở được cổng thì vẫn giữ giao dịch vừa tạo để mở lại', () async {
    final repo = _FakeRepository(PatientPaymentStatus.pending);
    final store = _MemoryStore();
    final container = ProviderContainer(
      overrides: [
        patientPaymentRepositoryProvider.overrideWithValue(repo),
        pendingPaymentStoreProvider.overrideWithValue(store),
        paymentUrlLauncherProvider.overrideWithValue((_) async => false),
      ],
    );
    addTearDown(container.dispose);
    final sub = container.listen(invoicePaymentProvider('inv-6'), (_, _) {});
    addTearDown(sub.close);

    await container
        .read(invoicePaymentProvider('inv-6').notifier)
        .start('VNPAY');

    final state = container.read(invoicePaymentProvider('inv-6'));
    expect(state.isPending, isTrue);
    expect(state.errorMessage, isNotNull);
    expect(store.values['inv-6'], 'pay-1');
  });
}
