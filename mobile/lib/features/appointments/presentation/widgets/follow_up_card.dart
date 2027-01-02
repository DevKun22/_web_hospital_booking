import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/navigation/open_screen.dart';
import 'package:hospital_booking_mobile/app/navigation/booking_navigation.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/formatters/vietnam_time.dart';
import 'package:hospital_booking_mobile/features/appointments/domain/follow_up_offer.dart';

/// Lời hẹn tái khám: ngày hẹn, lời dặn và nút đặt lịch đã điền sẵn bác sĩ, người được khám và ngày.
class FollowUpCard extends StatelessWidget {
  const FollowUpCard({required this.offer, super.key});

  final FollowUpOffer offer;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final booked = offer.appointment;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: colors.primarySoft,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        border: Border.all(color: colors.primary),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            'Hẹn tái khám ${formatDateVi(offer.date)}',
            style: text.titleMedium,
          ),
          const SizedBox(height: AppSpacing.xxs),
          Text(
            '${offer.doctorName} hẹn ${offer.patientName}',
            style: text.bodyMedium?.copyWith(color: colors.textSoft),
          ),
          if (offer.note != null) ...[
            const SizedBox(height: AppSpacing.xs),
            Text(offer.note!, style: text.bodyMedium),
          ],
          if (booked != null) ...[
            const SizedBox(height: AppSpacing.sm),
            OutlinedButton(
              onPressed: () => openScreen(
                GoRouter.of(context),
                '/appointments/${booked.id}',
              ),
              child: Text(
                'Xem lịch tái khám ${formatTimeShort(booked.startTime)}, ${formatDateVi(booked.date)}',
              ),
            ),
          ] else if (offer.canBook) ...[
            const SizedBox(height: AppSpacing.sm),
            FilledButton(
              key: const Key('follow-up-book'),
              onPressed: () => openBookingFromCurrentRoute(
                context,
                offer.bookingLocation(formatApiDate(vietnamToday())),
              ),
              child: const Text('Đặt lịch tái khám'),
            ),
          ],
        ],
      ),
    );
  }
}
