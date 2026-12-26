import 'dart:async';

import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/visit_code.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/prescriptions/domain/patient_prescription.dart';

extension PrescriptionToneColor on PrescriptionTone {
  Color of(AppColors colors) => switch (this) {
    PrescriptionTone.todo => colors.warning,
    PrescriptionTone.done => colors.success,
    PrescriptionTone.cancelled => colors.danger,
    PrescriptionTone.neutral => colors.textSoft,
  };
}

/// Một đơn thuốc trong thẻ của lần khám và trong kết quả khám: tình trạng, thuốc, cách dùng, tiền.
class PrescriptionRow extends StatelessWidget {
  const PrescriptionRow({required this.prescription, super.key});

  final PatientPrescription prescription;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final cancelled = prescription.isCancelled;
    final row = InkWell(
      key: Key('prescription-${prescription.id}'),
      onTap: () =>
          unawaited(context.push<void>('/prescriptions/${prescription.id}')),
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    prescription.stateLabel,
                    style: text.titleSmall?.copyWith(
                      color: prescription.tone.of(colors),
                    ),
                  ),
                  for (final item in prescription.items) ...[
                    const SizedBox(height: AppSpacing.xxs),
                    Text(
                      item.nameWithQuantity,
                      style: text.bodyMedium?.copyWith(
                        fontWeight: AppFontWeight.strong,
                        color: cancelled ? colors.muted : colors.ink,
                        decoration: cancelled
                            ? TextDecoration.lineThrough
                            : null,
                      ),
                    ),
                    if (!cancelled && item.usageSummary != null)
                      Text(item.usageSummary!, style: text.bodyMedium),
                  ],
                  const SizedBox(height: AppSpacing.xxs),
                  Text(
                    [
                      ?prescription.stateNote,
                      prescription.prescriptionCode,
                    ].join(' · '),
                    style: text.bodySmall?.copyWith(color: colors.muted),
                  ),
                ],
              ),
            ),
            const SizedBox(width: AppSpacing.xs),
            Icon(Icons.chevron_right_outlined, color: colors.muted),
          ],
        ),
      ),
    );
    if (!prescription.awaitingPickup) return row;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        row,
        Padding(
          padding: const EdgeInsets.fromLTRB(
            AppSpacing.md,
            0,
            AppSpacing.md,
            AppSpacing.md,
          ),
          child: VisitCodeButton(
            counter: VisitCounter.pharmacy,
            bookingCode: prescription.bookingCode,
            patientName: prescription.patientName,
            appointmentDate: prescription.appointmentDate,
            startTime: prescription.startTime,
          ),
        ),
      ],
    );
  }
}
