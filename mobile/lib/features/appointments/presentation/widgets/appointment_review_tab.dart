import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/appointments/application/appointments_controller.dart';

/// Đánh giá sau khám: chưa đánh giá thì chấm ba tiêu chí và ghi nhận xét, đã đánh giá thì xem lại.
class AppointmentReviewTab extends ConsumerStatefulWidget {
  const AppointmentReviewTab({required this.appointmentId, super.key});

  final String appointmentId;

  @override
  ConsumerState<AppointmentReviewTab> createState() =>
      _AppointmentReviewTabState();
}

class _AppointmentReviewTabState extends ConsumerState<AppointmentReviewTab> {
  static const _criteria = [
    ('doctor', 'Bác sĩ'),
    ('service', 'Dịch vụ'),
    ('facility', 'Cơ sở vật chất'),
  ];

  final _scores = <String, int>{};
  final _comment = TextEditingController();
  bool _busy = false;

  @override
  void dispose() {
    _comment.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() => _busy = true);
    try {
      await ref
          .read(appointmentsRepositoryProvider)
          .submitReview(
            id: widget.appointmentId,
            doctorRating: _scores['doctor']!,
            serviceRating: _scores['service']!,
            facilityRating: _scores['facility']!,
            comment: _comment.text,
          );
      ref.invalidate(appointmentReviewProvider(widget.appointmentId));
    } on ApiException catch (error) {
      if (mounted) {
        showAppToast(context, error.message, tone: AppStatusTone.warning);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final review = ref.watch(appointmentReviewProvider(widget.appointmentId));
    return review.when(
      loading: () => const AppLoadingSkeleton(height: 160),
      error: (_, _) => OutlinedButton.icon(
        onPressed: () =>
            ref.invalidate(appointmentReviewProvider(widget.appointmentId)),
        icon: const Icon(Icons.refresh_outlined),
        label: const Text('Tải lại đánh giá'),
      ),
      data: (saved) {
        if (saved != null) {
          return AppSurfaceCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Bạn đã đánh giá ${saved.rating.toStringAsFixed(1).replaceAll('.', ',')}/5',
                  style: text.titleMedium,
                ),
                if (saved.comment != null) ...[
                  const SizedBox(height: AppSpacing.xs),
                  Text(saved.comment!, style: text.bodyMedium),
                ],
                const SizedBox(height: AppSpacing.xs),
                Text(
                  'Cảm ơn bạn đã phản hồi.',
                  style: text.bodySmall?.copyWith(color: colors.muted),
                ),
              ],
            ),
          );
        }
        final complete = _criteria.every((item) => _scores[item.$1] != null);
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('Bạn thấy buổi khám thế nào?', style: text.titleMedium),
            for (final (key, label) in _criteria) ...[
              const SizedBox(height: AppSpacing.sm),
              Text(label, style: text.labelLarge),
              // Wrap: màn hẹp hoặc chữ lớn thì sao xuống dòng.
              Wrap(
                children: [
                  for (var score = 1; score <= 5; score++)
                    IconButton(
                      key: Key('review-$key-$score'),
                      tooltip: '$label: $score sao',
                      onPressed: () => setState(() => _scores[key] = score),
                      icon: Icon(
                        score <= (_scores[key] ?? 0)
                            ? Icons.star_outlined
                            : Icons.star_border_outlined,
                        color: AppPalette.star,
                        size: 32,
                      ),
                    ),
                ],
              ),
            ],
            const SizedBox(height: AppSpacing.sm),
            TextField(
              controller: _comment,
              maxLength: 1000,
              minLines: 3,
              maxLines: 5,
              decoration: const InputDecoration(
                hintText: 'Nhận xét (không bắt buộc)',
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            FilledButton(
              key: const Key('review-submit'),
              onPressed: complete && !_busy ? () => unawaited(_submit()) : null,
              child: Text(_busy ? 'Đang gửi…' : 'Gửi đánh giá'),
            ),
          ],
        );
      },
    );
  }
}
