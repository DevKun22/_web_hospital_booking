import 'package:hospital_booking_mobile/core/widgets/app_dialogs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/providers/app_providers.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/booking/application/booking_flow_controller.dart';
import 'package:hospital_booking_mobile/features/booking/application/booking_submission_controller.dart';
import 'package:hospital_booking_mobile/features/booking/domain/booking_submission.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/widgets/booking_journey_indicator.dart';

class BookingVerifyOtpScreen extends ConsumerStatefulWidget {
  const BookingVerifyOtpScreen({super.key});

  @override
  ConsumerState<BookingVerifyOtpScreen> createState() =>
      _BookingVerifyOtpScreenState();
}

class _BookingVerifyOtpScreenState
    extends ConsumerState<BookingVerifyOtpScreen> {
  final _otpController = TextEditingController();
  Timer? _timer;
  late DateTime _resendAvailableAt;

  @override
  void initState() {
    super.initState();
    final seconds =
        ref
            .read(bookingSubmissionControllerProvider)
            .pending
            ?.resendAfterSeconds ??
        60;
    _resendAvailableAt = DateTime.now().add(Duration(seconds: seconds));
    _timer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      setState(() {});
      ref.read(bookingSubmissionControllerProvider.notifier).expirePending();
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _otpController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(bookingSubmissionControllerProvider);
    final config = ref.watch(appConfigProvider);
    final pending = state.pending;
    final isBusy = state.isBusy;

    ref.listen(
      bookingSubmissionControllerProvider.select((value) => value.status),
      (previous, next) {
        if (next == BookingSubmissionStatus.success &&
            previous != BookingSubmissionStatus.success) {
          WidgetsBinding.instance.addPostFrameCallback((_) {
            if (mounted) context.go('/booking/success');
          });
        }
      },
    );

    return PopScope<void>(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop && !isBusy) context.go('/home');
      },
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Xác thực đặt lịch'),
          leading: IconButton(
            onPressed: isBusy ? null : () => context.go('/home'),
            tooltip: 'Về trang chủ',
            icon: const Icon(Icons.close_outlined),
          ),
        ),
        body: SafeArea(
          child: switch (state.status) {
            BookingSubmissionStatus.restoring => const Center(
              child: CircularProgressIndicator(),
            ),
            BookingSubmissionStatus.expired => AppEmptyState(
              icon: Icons.timer_off_outlined,
              title: 'Đã hết thời gian giữ lịch',
              message:
                  state.error?.message ??
                  'Vui lòng chọn lại khung giờ để tạo lịch mới.',
              action: FilledButton.icon(
                onPressed: _chooseAgain,
                icon: const Icon(Icons.event_repeat_outlined),
                label: const Text('Chọn lại lịch'),
              ),
            ),
            _ when pending == null => AppEmptyState(
              icon: Icons.mark_email_read_outlined,
              title: 'Không có lịch chờ xác thực',
              message: 'Hãy chọn lịch khám trước khi nhập mã OTP.',
              action: FilledButton(
                onPressed: () => context.go('/booking'),
                child: const Text('Chọn lịch khám'),
              ),
            ),
            _ => _buildOtpForm(context, pending, config.enableNetworkLogs),
          },
        ),
      ),
    );
  }

  Widget _buildOtpForm(
    BuildContext context,
    PendingBooking pending,
    bool showDebugOtp,
  ) {
    final state = ref.watch(bookingSubmissionControllerProvider);
    final remaining = pending.holdExpiresAt?.difference(DateTime.now());
    final secondsUntilResend = _resendAvailableAt
        .difference(DateTime.now())
        .inSeconds
        .clamp(0, 60);
    final target = pending.otpTarget?.toString().trim();

    return Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.xl,
          AppSpacing.sm,
          AppSpacing.xl,
          AppSpacing.xxl,
        ),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 480),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const BookingJourneyIndicator(currentStep: 3),
              const SizedBox(height: AppSpacing.lg),
              const Icon(Icons.mark_email_unread_outlined, size: 58),
              const SizedBox(height: AppSpacing.lg),
              Text(
                'Nhập mã OTP',
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  fontWeight: AppFontWeight.strong,
                ),
              ),
              const SizedBox(height: AppSpacing.xs),
              Text(
                target == null || target.isEmpty
                    ? 'Mã xác thực đã được gửi qua kênh bạn đã chọn.'
                    : 'Mã xác thực đã được gửi đến ${_maskTarget(target)}.',
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: AppSpacing.sm),
              // Wrap thay Row: trên máy 1080 px với mã lịch 16 ký tự, hai chip đặt cạnh nhau tràn 2,1 px (thấy khi thử
              // trên máy thật); không đủ chỗ thì chip thời gian giữ xuống dòng.
              Wrap(
                alignment: WrapAlignment.center,
                spacing: AppSpacing.xs,
                runSpacing: AppSpacing.xs,
                children: [
                  AppStatusBadge(
                    label: 'MÃ LỊCH ${pending.bookingCode}',
                    tone: AppStatusTone.info,
                    icon: Icons.confirmation_number_outlined,
                  ),
                  if (remaining != null)
                    AppStatusBadge(
                      label: 'GIỮ ${_formatRemaining(remaining)}',
                      tone: remaining.inMinutes < 2
                          ? AppStatusTone.warning
                          : AppStatusTone.success,
                      icon: Icons.timer_outlined,
                    ),
                ],
              ),
              const SizedBox(height: AppSpacing.lg),
              if (pending.otpDeliveryStatus == 'FAILED') ...[
                const _DeliveryNotice(
                  icon: Icons.sms_failed_outlined,
                  message:
                      'Máy chủ chưa gửi được OTP. Vui lòng đợi hết thời gian giới hạn rồi chọn gửi lại.',
                  warning: true,
                ),
                const SizedBox(height: AppSpacing.sm),
              ] else if (pending.otpDeliveryStatus == 'PENDING') ...[
                const _DeliveryNotice(
                  icon: Icons.outgoing_mail,
                  message:
                      'Yêu cầu gửi OTP đang được xử lý. Nếu chưa nhận được mã, bạn có thể gửi lại sau thời gian chờ.',
                ),
                const SizedBox(height: AppSpacing.sm),
              ],
              if (showDebugOtp && pending.debugOtp != null) ...[
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(AppSpacing.sm),
                    child: Text(
                      'OTP local: ${pending.debugOtp}',
                      textAlign: TextAlign.center,
                      style: const TextStyle(fontWeight: AppFontWeight.strong),
                    ),
                  ),
                ),
                const SizedBox(height: AppSpacing.sm),
              ],
              if (state.error != null) ...[
                AppErrorBanner(
                  error: state.error!,
                  onDismiss: ref
                      .read(bookingSubmissionControllerProvider.notifier)
                      .dismissError,
                ),
                const SizedBox(height: AppSpacing.md),
              ],
              TextField(
                controller: _otpController,
                enabled: !state.isBusy,
                keyboardType: TextInputType.number,
                maxLength: 6,
                textAlign: TextAlign.center,
                autofillHints: const [AutofillHints.oneTimeCode],
                style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  letterSpacing: 10,
                  fontWeight: AppFontWeight.strong,
                ),
                decoration: const InputDecoration(
                  labelText: 'Mã OTP gồm 6 số',
                  counterText: '',
                ),
                onSubmitted: (_) => _verify(),
              ),
              const SizedBox(height: AppSpacing.lg),
              FilledButton(
                onPressed: state.isBusy ? null : _verify,
                child: state.status == BookingSubmissionStatus.verifyingOtp
                    ? const SizedBox.square(
                        dimension: 22,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Text('Xác nhận lịch khám'),
              ),
              const SizedBox(height: AppSpacing.xs),
              TextButton(
                onPressed: state.isBusy || secondsUntilResend > 0
                    ? null
                    : _resend,
                child: Text(
                  secondsUntilResend > 0
                      ? 'Gửi lại mã sau ${secondsUntilResend}s'
                      : state.status == BookingSubmissionStatus.resendingOtp
                      ? 'Đang gửi lại…'
                      : 'Gửi lại mã OTP',
                ),
              ),
              const SizedBox(height: AppSpacing.xxs),
              OutlinedButton.icon(
                onPressed: state.isBusy ? null : _confirmDiscard,
                icon: const Icon(Icons.event_busy_outlined),
                label: Text(
                  state.status == BookingSubmissionStatus.abandoning
                      ? 'Đang giải phóng khung giờ…'
                      : 'Bỏ lịch và chọn lại',
                ),
              ),
              const SizedBox(height: AppSpacing.xs),
              Text(
                'Bạn có thể về Trang chủ và tiếp tục xác thực sau, miễn là lịch vẫn còn thời gian giữ.',
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: Theme.of(context).colorScheme.onSurfaceVariant,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _verify() async {
    final otp = _otpController.text.trim();
    if (!RegExp(r'^\d{6}$').hasMatch(otp)) {
      showAppToast(
        context,
        'OTP phải có đúng 6 chữ số.',
        tone: AppStatusTone.warning,
      );
      return;
    }
    FocusScope.of(context).unfocus();
    await ref.read(bookingSubmissionControllerProvider.notifier).verifyOtp(otp);
  }

  Future<void> _resend() async {
    final sent = await ref
        .read(bookingSubmissionControllerProvider.notifier)
        .resendOtp();
    if (!mounted) return;
    final state = ref.read(bookingSubmissionControllerProvider);
    final seconds = sent
        ? state.pending?.resendAfterSeconds
        : state.error?.retryAfterSeconds;
    if (seconds != null) {
      setState(() {
        _resendAvailableAt = DateTime.now().add(Duration(seconds: seconds));
      });
    }
    if (!sent) return;
    showAppToast(context, 'Đã gửi lại mã OTP.', tone: AppStatusTone.success);
  }

  Future<void> _chooseAgain() async {
    await ref.read(bookingSubmissionControllerProvider.notifier).reset();
    await ref.read(bookingFlowControllerProvider.notifier).refreshSlots();
    if (mounted) context.go('/booking');
  }

  Future<void> _confirmDiscard() async {
    final confirmed = await showAppConfirmDialog(
      context,
      title: 'Bỏ lịch đang giữ?',
      message:
          'Khung giờ sẽ được giải phóng ngay để bạn hoặc người khác có thể đặt lại.',
      confirmLabel: 'Bỏ lịch',
      cancelLabel: 'Tiếp tục nhập OTP',
    );
    if (!confirmed || !mounted) return;
    final discarded = await ref
        .read(bookingSubmissionControllerProvider.notifier)
        .discardPending();
    if (!mounted || !discarded) return;
    await ref.read(bookingFlowControllerProvider.notifier).refreshSlots();
    if (mounted) context.go('/booking');
  }
}

class _DeliveryNotice extends StatelessWidget {
  const _DeliveryNotice({
    required this.icon,
    required this.message,
    this.warning = false,
  });

  final IconData icon;
  final String message;
  final bool warning;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.all(AppSpacing.sm),
      decoration: BoxDecoration(
        color: warning ? colors.errorContainer : colors.secondaryContainer,
        borderRadius: BorderRadius.circular(AppRadius.md),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(
            icon,
            color: warning
                ? colors.onErrorContainer
                : colors.onSecondaryContainer,
          ),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Text(
              message,
              style: TextStyle(
                color: warning
                    ? colors.onErrorContainer
                    : colors.onSecondaryContainer,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

String _maskTarget(String value) {
  if (value.contains('@')) {
    final parts = value.split('@');
    final name = parts.first;
    final visible = name.length <= 2
        ? name.characters.first
        : name.substring(0, 2);
    return '$visible***@${parts.last}';
  }
  if (value.length <= 4) return value;
  return '${value.substring(0, 3)}***${value.substring(value.length - 3)}';
}

String _formatRemaining(Duration duration) {
  final seconds = duration.inSeconds.clamp(0, 24 * 60 * 60);
  final minutesPart = seconds ~/ 60;
  final secondsPart = seconds % 60;
  return '${minutesPart.toString().padLeft(2, '0')}:${secondsPart.toString().padLeft(2, '0')}';
}
