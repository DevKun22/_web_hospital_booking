import 'dart:async';

import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/app_sheet.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/features/invoices/application/invoice_payment_controller.dart';
import 'package:hospital_booking_mobile/features/invoices/application/patient_payment_controller.dart';
import 'package:hospital_booking_mobile/features/invoices/domain/patient_invoice.dart';
import 'package:hospital_booking_mobile/features/invoices/domain/patient_payment.dart';

/// Thanh thanh toán dính đáy màn chi tiết hóa đơn: nút thanh toán kèm số tiền, và khi đã có giao dịch
/// thì hiện trạng thái (đang chờ, đang kiểm tra, thành công, thất bại, hết hạn) cùng việc kế tiếp.
class InvoicePayBar extends ConsumerStatefulWidget {
  const InvoicePayBar({super.key, required this.invoice});

  final PatientInvoice invoice;

  @override
  ConsumerState<InvoicePayBar> createState() => _InvoicePayBarState();
}

class _InvoicePayBarState extends ConsumerState<InvoicePayBar>
    with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // Người dùng thường quay lại từ trình duyệt ngay sau khi trả xong: kiểm tra liền, không chờ chu kỳ.
    if (state == AppLifecycleState.resumed) {
      unawaited(
        ref.read(invoicePaymentProvider(widget.invoice.id).notifier).refresh(),
      );
    }
  }

  Future<void> _pay(List<PatientPaymentProvider> providers) async {
    final notifier = ref.read(
      invoicePaymentProvider(widget.invoice.id).notifier,
    );
    var provider = providers.first;
    if (providers.length > 1) {
      final chosen = await showAppSheet<PatientPaymentProvider>(
        context: context,
        useRootNavigator: true,
        builder: (sheetContext) => SafeArea(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              for (final item in providers)
                ListTile(
                  leading: const Icon(Icons.account_balance_wallet_outlined),
                  title: Text(item.label),
                  onTap: () => Navigator.of(sheetContext).pop(item),
                ),
            ],
          ),
        ),
      );
      if (chosen == null) return;
      provider = chosen;
    }
    await notifier.start(provider.code);
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final invoiceId = widget.invoice.id;
    final state = ref.watch(invoicePaymentProvider(invoiceId));
    final notifier = ref.read(invoicePaymentProvider(invoiceId).notifier);
    final capabilities = ref.watch(patientPaymentCapabilitiesProvider);
    final payment = state.transaction;
    final amount = formatVnd(widget.invoice.finalAmount);
    return Material(
      color: colors.surface,
      shape: Border(top: BorderSide(color: colors.border, width: 0.5)),
      child: SafeArea(
        top: false,
        minimum: const EdgeInsets.fromLTRB(
          AppSpacing.page,
          AppSpacing.sm,
          AppSpacing.page,
          AppSpacing.sm,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (payment != null) ...[
              _StatusPanel(payment: payment, isChecking: state.isChecking),
              const SizedBox(height: AppSpacing.xs),
            ],
            if (state.errorMessage ??
                    (state.stillWaiting
                        ? 'VNPay chưa gửi kết quả. Nếu đã bị trừ tiền, hãy đợi vài phút rồi kiểm tra lại hoặc hỏi quầy thu ngân.'
                        : null)
                case final message?) ...[
              Text(
                message,
                style: Theme.of(
                  context,
                ).textTheme.bodySmall?.copyWith(color: colors.danger),
              ),
              const SizedBox(height: AppSpacing.xs),
            ],
            if (state.isPending) ...[
              if (state.unopened) ...[
                FilledButton.icon(
                  onPressed: notifier.openAgain,
                  icon: const Icon(Icons.credit_card_outlined),
                  label: const Text('Mở trang thanh toán'),
                ),
                const SizedBox(height: AppSpacing.xs),
              ],
              OutlinedButton(
                key: const Key('invoice-pay-check'),
                onPressed: state.isChecking ? null : notifier.check,
                child: const Text('Tôi đã trả, kiểm tra lại'),
              ),
            ] else if (state.isUnderReview)
              OutlinedButton.icon(
                onPressed: state.isChecking ? null : notifier.check,
                icon: const Icon(Icons.refresh_outlined),
                label: const Text('Kiểm tra lại'),
              )
            else if (payment?.status == PatientPaymentStatus.success)
              const SizedBox.shrink()
            else
              capabilities.when(
                loading: () => const LinearProgressIndicator(minHeight: 2),
                error: (_, _) => TextButton.icon(
                  onPressed: () =>
                      ref.invalidate(patientPaymentCapabilitiesProvider),
                  icon: const Icon(Icons.refresh_outlined),
                  label: const Text('Không tải được cổng thanh toán. Thử lại'),
                ),
                data: (data) => data.providers.isEmpty
                    ? Text(
                        'Chưa có cổng thanh toán trực tuyến. Bạn có thể thanh toán tại cơ sở khám.',
                        style: Theme.of(
                          context,
                        ).textTheme.bodySmall?.copyWith(color: colors.muted),
                      )
                    : FilledButton.icon(
                        onPressed: state.isCreating
                            ? null
                            : () => _pay(data.providers),
                        icon: state.isCreating
                            ? const SizedBox.square(
                                dimension: 18,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                ),
                              )
                            : const Icon(Icons.credit_card_outlined),
                        label: Text(
                          payment == null
                              ? 'Thanh toán online · $amount'
                              : 'Thanh toán lại · $amount',
                        ),
                      ),
              ),
            if (payment == null && !state.isCreating) ...[
              const SizedBox(height: AppSpacing.xs),
              Text(
                [
                  // Tên cổng dài nên ghi ở đây, nút chỉ nói việc và số tiền.
                  if (capabilities.value?.providers case [final only])
                    'Qua ${only.label}.',
                  'Hoặc trả tại quầy, đọc mã hóa đơn ${widget.invoice.invoiceCode}.',
                ].join('\n'),
                textAlign: TextAlign.center,
                style: Theme.of(
                  context,
                ).textTheme.bodySmall?.copyWith(color: colors.muted),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _StatusPanel extends StatelessWidget {
  const _StatusPanel({required this.payment, required this.isChecking});

  final PatientPaymentTransaction payment;
  final bool isChecking;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final (title, detail, icon, foreground) = switch (payment.status) {
      PatientPaymentStatus.success => (
        'Thanh toán thành công',
        'Mã giao dịch ${payment.transactionCode}',
        Icons.check_circle_outlined,
        colors.success,
      ),
      PatientPaymentStatus.review => (
        'Giao dịch đang được kiểm tra',
        'Ngân hàng có thể đã trừ tiền nhưng VNPay chưa xác nhận. Vui lòng khoan thanh toán lại; cần gấp hãy liên hệ quầy thu ngân và đọc mã ${payment.transactionCode}.',
        Icons.policy_outlined,
        colors.info,
      ),
      PatientPaymentStatus.failed => (
        'Chưa thanh toán được',
        'Bạn có thể thử lại.',
        Icons.error_outline_outlined,
        colors.danger,
      ),
      PatientPaymentStatus.cancelled => (
        'Giao dịch đã hủy',
        'Bạn có thể thanh toán lại.',
        Icons.cancel_outlined,
        colors.danger,
      ),
      PatientPaymentStatus.expired => (
        'Mã thanh toán đã hết hạn',
        'Hóa đơn vẫn giữ nguyên. Bấm thanh toán lại để lấy mã mới.',
        Icons.timer_off_outlined,
        colors.warning,
      ),
      _ => (
        'Đang mở thanh toán ở trang VNPay',
        'Hãy trả hoặc bấm Hủy ở trang đó, trên máy này hoặc máy khác. Nếu đã lỡ đóng trang, bạn thanh toán lại được sau:',
        Icons.schedule_outlined,
        colors.warning,
      ),
    };
    return Container(
      padding: const EdgeInsets.all(AppSpacing.sm),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(AppRadius.md),
        border: Border.all(color: foreground),
      ),
      child: Row(
        children: [
          !payment.status.isFinal && isChecking
              ? SizedBox.square(
                  dimension: 22,
                  child: CircularProgressIndicator(
                    strokeWidth: 2.5,
                    color: foreground,
                  ),
                )
              : Icon(icon, color: foreground),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: text.titleSmall?.copyWith(color: foreground),
                ),
                Text(
                  detail,
                  style: text.bodySmall?.copyWith(color: colors.ink),
                ),
                if (payment.expiredAt case final until?
                    when payment.status == PatientPaymentStatus.pending)
                  _Countdown(key: ValueKey(until), until: until),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Đếm lùi tới lúc hóa đơn cho thanh toán lại; chỉ dòng này vẽ lại mỗi giây.
class _Countdown extends StatefulWidget {
  const _Countdown({super.key, required this.until});

  final DateTime until;

  @override
  State<_Countdown> createState() => _CountdownState();
}

class _CountdownState extends State<_Countdown> {
  Timer? _timer;

  int get _seconds {
    final left = widget.until.difference(DateTime.now()).inMilliseconds;
    return left <= 0 ? 0 : (left / 1000).ceil();
  }

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(seconds: 1), (timer) {
      setState(() {});
      if (_seconds == 0) timer.cancel();
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Text(
    '${_seconds ~/ 60}:${(_seconds % 60).toString().padLeft(2, '0')}',
    style: Theme.of(context).textTheme.titleLarge?.copyWith(
      color: context.colors.ink,
      fontFeatures: const [FontFeature.tabularFigures()],
    ),
  );
}
