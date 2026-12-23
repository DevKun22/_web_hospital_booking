import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/invoices/domain/patient_invoice.dart';

/// Khoản còn phải trả, ngay đầu Trang chủ. Tiền thuốc bổ sung chỉ trả tại quầy nên không có nút thanh toán.
class HomeDueCard extends StatelessWidget {
  const HomeDueCard({required this.invoices, super.key});

  /// Các hóa đơn còn nợ, ít nhất một.
  final List<PatientInvoice> invoices;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final total = invoices.fold<int>(0, (sum, item) => sum + item.amountDue);
    final single = invoices.length == 1 ? invoices.first : null;
    final canPayOnline = invoices.any(
      (item) => item.status == PatientInvoiceStatus.unpaid,
    );
    void open() => unawaited(
      context.push<void>(
        single == null ? '/invoices' : '/invoices/${single.id}',
      ),
    );

    return Material(
      color: colors.warningContainer,
      borderRadius: BorderRadius.circular(AppRadius.card),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        key: const Key('home-due-card'),
        onTap: open,
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.md),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Cần thanh toán · ${invoices.length} hóa đơn',
                style: text.labelLarge?.copyWith(color: colors.warning),
              ),
              const SizedBox(height: AppSpacing.xxs),
              // Wrap: cỡ chữ lớn thì nút xuống dòng thay vì tràn.
              SizedBox(
                width: double.infinity,
                child: Wrap(
                  alignment: WrapAlignment.spaceBetween,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  spacing: AppSpacing.sm,
                  runSpacing: AppSpacing.xs,
                  children: [
                    Text(
                      formatVnd(total),
                      style: text.headlineSmall?.copyWith(color: colors.ink),
                    ),
                    if (canPayOnline)
                      FilledButton(
                        key: const Key('home-due-pay'),
                        onPressed: open,
                        style: FilledButton.styleFrom(
                          minimumSize: const Size(0, 44),
                        ),
                        child: const Text('Thanh toán'),
                      )
                    else
                      Text(
                        'Trả tại quầy',
                        style: text.labelLarge?.copyWith(color: colors.ink),
                      ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
