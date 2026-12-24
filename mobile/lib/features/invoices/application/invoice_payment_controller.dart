import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/errors/swallowed_error.dart';
import 'package:hospital_booking_mobile/features/invoices/application/invoices_controller.dart';
import 'package:hospital_booking_mobile/features/invoices/application/patient_payment_controller.dart';
import 'package:hospital_booking_mobile/features/invoices/domain/patient_payment.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:uuid/uuid.dart';

/// Mở trang thanh toán của cổng ngay trong app (thẻ trình duyệt), đóng lại là về đúng hóa đơn; máy không hỗ trợ thì mở
/// trình duyệt. Tách ra để kiểm thử không phải gọi nền tảng thật.
final paymentUrlLauncherProvider = Provider<Future<bool> Function(Uri)>(
  (ref) => (uri) async {
    final inApp = await supportsLaunchMode(LaunchMode.inAppBrowserView);
    return launchUrl(
      uri,
      mode: inApp
          ? LaunchMode.inAppBrowserView
          : LaunchMode.externalApplication,
    );
  },
);

class InvoicePaymentState {
  const InvoicePaymentState({
    this.transaction,
    this.isCreating = false,
    this.isChecking = false,
    this.stillWaiting = false,
    this.errorMessage,
  });

  final PatientPaymentTransaction? transaction;
  final bool isCreating;

  /// Người dùng vừa bấm kiểm tra hoặc thanh toán tiếp; lần hỏi định kỳ chạy ngầm không bật cờ này.
  final bool isChecking;

  /// Đã bấm kiểm tra mà cổng vẫn chưa gửi kết quả.
  final bool stillWaiting;
  final String? errorMessage;

  bool get isPending => transaction?.status == PatientPaymentStatus.pending;
  bool get isUnderReview => transaction?.status == PatientPaymentStatus.review;

  InvoicePaymentState copyWith({
    PatientPaymentTransaction? transaction,
    bool? isChecking,
    bool? stillWaiting,
    String? errorMessage,
    bool clearError = false,
  }) => InvoicePaymentState(
    transaction: transaction ?? this.transaction,
    isCreating: isCreating,
    isChecking: isChecking ?? this.isChecking,
    stillWaiting: stillWaiting ?? this.stillWaiting,
    errorMessage: clearError ? null : errorMessage ?? this.errorMessage,
  );
}

final invoicePaymentProvider = NotifierProvider.autoDispose
    .family<InvoicePaymentController, InvoicePaymentState, String>(
      InvoicePaymentController.new,
    );

/// Thanh toán trực tuyến của một hóa đơn: tạo giao dịch, mở cổng, hỏi kết quả định kỳ và khi app quay lại.
/// Giao dịch còn dở lấy từ chính hóa đơn máy chủ trả về, nên mở lại app hay đổi máy vẫn thấy.
class InvoicePaymentController extends Notifier<InvoicePaymentState> {
  InvoicePaymentController(this.invoiceId);

  final String invoiceId;

  static const _pollInterval = Duration(seconds: 5);
  static const _maxWait = Duration(minutes: 15);

  Timer? _timer;
  DateTime? _pollStartedAt;
  bool _polling = false;

  @override
  InvoicePaymentState build() {
    ref.onDispose(() => _timer?.cancel());
    ref.listen(
      invoiceDetailProvider(
        invoiceId,
      ).select((detail) => detail.value?.onlinePayment),
      (_, ongoing) {
        final current = state.transaction?.status;
        // Đang theo dõi một giao dịch thì trạng thái ở đây mới hơn bản đi kèm hóa đơn.
        final free =
            current == null ||
            (current.isFinal && current != PatientPaymentStatus.success);
        if (ongoing != null && free && !state.isCreating) _apply(ongoing);
      },
    );
    final ongoing = ref
        .read(invoiceDetailProvider(invoiceId))
        .value
        ?.onlinePayment;
    if (ongoing != null) {
      Future<void>.microtask(() {
        if (ref.mounted) _startPolling();
      });
    }
    return InvoicePaymentState(transaction: ongoing);
  }

  /// Hỏi máy chủ kết quả của giao dịch đang theo dõi; trả false khi chưa hỏi được.
  Future<bool> _lookup() async {
    final current = state.transaction;
    if (current == null) return false;
    try {
      final payment = await ref
          .read(patientPaymentControllerProvider)
          .refresh(current.id);
      if (!ref.mounted) return false;
      // Trong lúc chờ mà đã sang giao dịch mới thì bỏ câu trả lời của giao dịch cũ.
      if (state.transaction?.id == current.id) _apply(payment);
      return true;
    } on ApiException catch (error) {
      if (ref.mounted) state = state.copyWith(errorMessage: error.message);
      return false;
    }
  }

  /// Gọi định kỳ và khi ứng dụng quay lại từ cổng thanh toán.
  Future<void> refresh() async {
    if (_polling || state.transaction == null || state.isCreating) return;
    _polling = true;
    try {
      await _lookup();
    } finally {
      _polling = false;
    }
  }

  /// Người dùng bấm kiểm tra: phải có câu trả lời, kể cả khi cổng chưa gửi kết quả.
  Future<void> check() async {
    if (state.isChecking) return;
    state = state.copyWith(isChecking: true, clearError: true);
    final answered = await _lookup();
    if (!ref.mounted) return;
    state = state.copyWith(
      isChecking: false,
      stillWaiting: answered && state.isPending,
    );
  }

  Future<void> start(String provider) async {
    if (state.isCreating) return;
    _timer?.cancel();
    state = const InvoicePaymentState(isCreating: true);
    try {
      final payment = await ref
          .read(patientPaymentControllerProvider)
          .create(
            invoiceId: invoiceId,
            provider: provider,
            idempotencyKey: 'mobile:$invoiceId:${const Uuid().v4()}',
          );
      if (!ref.mounted) return;
      state = InvoicePaymentState(transaction: payment);
      try {
        await _open(payment);
      } on ApiException catch (error) {
        // Giao dịch đã tạo: giữ lại để người dùng bấm "Thanh toán tiếp".
        if (ref.mounted) {
          state = state.copyWith(errorMessage: error.message);
          _startPolling();
        }
        return;
      }
      if (ref.mounted) _startPolling();
    } on ApiException catch (error) {
      if (ref.mounted) state = InvoicePaymentState(errorMessage: error.message);
    } catch (error) {
      logSwallowedError('invoice_payment_controller', error);
      if (!ref.mounted) return;
      state = const InvoicePaymentState(
        errorMessage: 'Chưa thể bắt đầu thanh toán. Vui lòng thử lại sau.',
      );
    }
  }

  /// Vào lại cổng khi người dùng bỏ dở. Mỗi mã giao dịch VNPay chỉ mở được một lần, nên hỏi kết quả trước (có thể vừa
  /// trả xong), còn chờ thì xin mã mới như web thay vì mở link cũ.
  Future<void> reopen() async {
    final current = state.transaction;
    if (current == null || !state.isPending || state.isChecking) return;
    state = state.copyWith(isChecking: true, clearError: true);
    // Chưa biết đã trả hay chưa (mất mạng) thì không mở giao dịch thứ hai.
    final answered = await _lookup();
    if (!ref.mounted) return;
    state = state.copyWith(isChecking: false);
    if (answered && state.isPending) await start(current.provider);
  }

  Future<void> _open(PatientPaymentTransaction payment) async {
    final rawUrl = payment.paymentUrl;
    final uri = rawUrl == null ? null : Uri.tryParse(rawUrl);
    final opened =
        uri != null &&
        uri.scheme == 'https' &&
        await ref.read(paymentUrlLauncherProvider)(uri);
    if (!opened) {
      throw const ApiException(
        kind: ApiErrorKind.unknown,
        code: 'PAYMENT_URL_UNAVAILABLE',
        message: 'Không thể mở cổng thanh toán. Vui lòng thử lại.',
      );
    }
  }

  void _startPolling() {
    _timer?.cancel();
    if (!state.isPending) return;
    _pollStartedAt = DateTime.now();
    _timer = Timer.periodic(_pollInterval, (_) {
      final started = _pollStartedAt;
      if (started == null ||
          DateTime.now().difference(started) > _maxWait ||
          !state.isPending) {
        _timer?.cancel();
        return;
      }
      unawaited(refresh());
    });
  }

  void _apply(PatientPaymentTransaction payment) {
    state = state.copyWith(
      transaction: payment,
      clearError: true,
      stillWaiting:
          state.stillWaiting && payment.status == PatientPaymentStatus.pending,
    );
    if (payment.status == PatientPaymentStatus.pending) {
      if (_timer?.isActive != true) _startPolling();
      return;
    }
    _timer?.cancel();
    if (payment.status == PatientPaymentStatus.success) {
      ref.invalidate(invoiceDetailProvider(invoiceId));
      unawaited(ref.read(invoicesControllerProvider.notifier).refresh());
    }
  }
}
