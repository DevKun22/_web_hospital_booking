import 'package:hospital_booking_mobile/features/booking/presentation/widgets/booking_patient_sections.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/features/booking/application/booking_failure_hints.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';

/// Lỗi gửi, nút giữ lịch và ghi chú ở cuối form đặt lịch.
class BookingPatientSubmitSection extends StatelessWidget {
  const BookingPatientSubmitSection({
    super.key,
    required this.error,
    required this.onDismissError,
    required this.onReselectSlot,
    required this.isBusy,
    required this.isSubmitting,
    required this.onSubmit,
    required this.priceLabel,
    required this.price,
    this.skipsOtp = false,
    this.termsConsent,
  });

  /// Dòng giá cố định trên nút đặt lịch, vd. "Chi phí dự kiến".
  final String priceLabel;
  final String price;

  final ApiException? error;
  final VoidCallback onDismissError;
  final VoidCallback onReselectSlot;
  final bool isBusy;
  final bool isSubmitting;
  final VoidCallback onSubmit;

  /// Không có bước OTP: nút ghi "Đặt lịch" và ghi chú nói cơ sở khám sẽ xác nhận.
  final bool skipsOtp;

  /// Ô đồng ý điều khoản (chỉ khi có bước OTP); tự ẩn khi cơ sở khám chưa soạn điều khoản.
  final Widget? termsConsent;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final slotTaken = isSlotTakenError(error);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (error != null && !slotTaken) ...[
          const SizedBox(height: AppSpacing.xs),
          AppErrorBanner(error: error!, onDismiss: onDismissError),
          // Trùng ngày, trùng giờ hoặc đủ số lịch: nêu thẳng việc nên làm tiếp thay vì chỉ báo lỗi.
          if (BookingFailureHints.forCode(error!.code).any)
            Wrap(
              spacing: AppSpacing.xs,
              children: [
                if (BookingFailureHints.forCode(error!.code).appointments)
                  TextButton(
                    key: const Key('booking-failure-appointments'),
                    onPressed: () => context.go('/appointments'),
                    child: const Text('Xem lịch hẹn của tôi'),
                  ),
                if (BookingFailureHints.forCode(error!.code).reschedule)
                  TextButton(
                    key: const Key('booking-failure-reschedule'),
                    onPressed: onReselectSlot,
                    child: const Text('Chọn ngày hoặc giờ khác'),
                  ),
              ],
            ),
        ],
        if (slotTaken) ...[
          const SizedBox(height: AppSpacing.xs),
          Container(
            padding: const EdgeInsets.all(AppSpacing.sm),
            decoration: BoxDecoration(
              color: colors.warningContainer,
              borderRadius: BorderRadius.circular(AppRadius.md),
            ),
            child: Row(
              children: [
                Icon(Icons.event_busy_outlined, color: colors.warning),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Giờ này vừa có người đặt',
                        style: text.titleSmall?.copyWith(color: colors.warning),
                      ),
                      Text(
                        'Hãy chọn một khung giờ trống khác.',
                        style: text.bodySmall?.copyWith(color: colors.ink),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: AppSpacing.xs),
                FilledButton.tonal(
                  onPressed: onReselectSlot,
                  child: const Text('Chọn giờ khác'),
                ),
              ],
            ),
          ),
        ],
        if (termsConsent != null) ...[
          const SizedBox(height: AppSpacing.xxs),
          termsConsent!,
        ],
        const SizedBox(height: AppSpacing.xs),
        // Hệ thống là đồ án: nhắc ngay trên nút để không ai tưởng đã đặt lịch khám thật.
        Container(
          key: const Key('booking-project-notice'),
          padding: const EdgeInsets.all(AppSpacing.sm),
          decoration: BoxDecoration(
            color: colors.warningContainer,
            borderRadius: BorderRadius.circular(AppRadius.md),
          ),
          child: Row(
            children: [
              Icon(Icons.info_outline, size: 18, color: colors.warning),
              const SizedBox(width: AppSpacing.xs),
              Expanded(
                child: Text(
                  'Lịch này chỉ để thử nghiệm đồ án, không có buổi khám thật.',
                  style: text.bodySmall?.copyWith(color: colors.ink),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.xs),
        Row(
          children: [
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  priceLabel,
                  style: text.labelMedium?.copyWith(color: colors.muted),
                ),
                Text(
                  price,
                  style: text.titleMedium?.copyWith(color: colors.primaryDark),
                ),
              ],
            ),
            const SizedBox(width: AppSpacing.md),
            Expanded(
              child: FilledButton.icon(
                style: FilledButton.styleFrom(
                  minimumSize: const Size.fromHeight(
                    AppSize.primaryControlHeight,
                  ),
                ),
                onPressed: isBusy ? null : onSubmit,
                icon: isBusy
                    ? const SizedBox.square(
                        dimension: 20,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Icon(Icons.lock_clock_outlined),
                label: Text(
                  isSubmitting
                      ? (skipsOtp ? 'Đang đặt lịch…' : 'Đang giữ lịch…')
                      : (skipsOtp ? 'Đặt lịch' : 'Giữ lịch, gửi OTP'),
                ),
              ),
            ),
          ],
        ),
        if (skipsOtp || termsConsent == null) ...[
          const SizedBox(height: AppSpacing.xs),
          Text(
            skipsOtp
                ? 'Cơ sở khám sẽ xác nhận lịch của bạn sau khi tiếp nhận.'
                : 'Khung giờ chỉ được giữ tạm thời cho đến khi bạn xác thực OTP.',
            textAlign: TextAlign.center,
            style: text.bodySmall?.copyWith(color: colors.muted),
          ),
        ],
      ],
    );
  }
}

/// Gợi ý nhanh cho ô "Lý do khám": chạm để điền hoặc nối thêm.
class BookingReasonChips extends StatelessWidget {
  const BookingReasonChips({super.key, required this.controller});

  final TextEditingController controller;

  static const suggestions = [
    'Khám tổng quát',
    'Tái khám',
    'Tư vấn sức khỏe',
    'Kiểm tra định kỳ',
  ];

  void _apply(String value) {
    final current = controller.text.trim();
    if (current.contains(value)) return;
    controller.text = current.isEmpty ? value : '$current, $value';
    controller.selection = TextSelection.collapsed(
      offset: controller.text.length,
    );
  }

  @override
  Widget build(BuildContext context) => Wrap(
    spacing: 8,
    runSpacing: 4,
    children: [
      for (final value in suggestions)
        ActionChip(
          label: Text(value),
          visualDensity: VisualDensity.compact,
          onPressed: () => _apply(value),
        ),
    ],
  );
}
