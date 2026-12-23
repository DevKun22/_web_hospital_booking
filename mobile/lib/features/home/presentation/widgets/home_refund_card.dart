import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/invoices/domain/patient_invoice.dart';

/// Tiền thuốc người khám đang chờ được hoàn; bấm vào để xem khoản nào.
class HomeRefundCard extends StatelessWidget {
  const HomeRefundCard({required this.invoices, super.key});

  /// Các hóa đơn còn tiền chờ hoàn, ít nhất một.
  final List<PatientInvoice> invoices;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final total = invoices.fold<int>(
      0,
      (sum, item) => sum + item.refundPending,
    );
    return Material(
      color: colors.successContainer,
      borderRadius: BorderRadius.circular(AppRadius.card),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        key: const Key('home-refund-card'),
        onTap: () => unawaited(
          context.push<void>(
            invoices.length == 1
                ? '/invoices/${invoices.first.id}'
                : '/invoices',
          ),
        ),
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.md),
          child: SizedBox(
            width: double.infinity,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Bạn được hoàn',
                  style: text.labelLarge?.copyWith(color: colors.success),
                ),
                const SizedBox(height: AppSpacing.xxs),
                Text(
                  formatVnd(total),
                  style: text.headlineSmall?.copyWith(color: colors.ink),
                ),
                Text(
                  'Tiền thuốc không được cấp · nhận tại quầy thu ngân',
                  style: text.bodySmall?.copyWith(color: colors.textSoft),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
