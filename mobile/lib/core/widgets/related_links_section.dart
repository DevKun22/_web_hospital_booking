import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/state/related_records.dart';
import 'package:hospital_booking_mobile/core/widgets/app_detail.dart';

enum RelatedScreen { appointment, invoice, record, prescription }

/// Lối sang các hồ sơ cùng lần khám; mục đang xem hoặc chưa có thì ẩn.
class RelatedLinksSection extends StatelessWidget {
  const RelatedLinksSection({
    required this.related,
    required this.current,
    super.key,
  });

  final RelatedRecords? related;
  final RelatedScreen current;

  @override
  Widget build(BuildContext context) {
    final data = related;
    if (data == null) return const SizedBox.shrink();
    final links = [
      if (current != RelatedScreen.appointment)
        (
          'appointment',
          Icons.event_outlined,
          'Lịch khám',
          '/appointments/${data.appointmentId}',
        ),
      if (current != RelatedScreen.invoice && data.invoiceId != null)
        (
          'invoice',
          Icons.receipt_long_outlined,
          data.invoiceUnpaid ? 'Hóa đơn chờ thanh toán' : 'Hóa đơn',
          '/invoices/${data.invoiceId}',
        ),
      if (current != RelatedScreen.record && data.recordId != null)
        (
          'record',
          Icons.assignment_outlined,
          'Phiếu khám và đơn thuốc',
          '/medical-records/${data.recordId}',
        ),
    ];
    if (links.isEmpty) return const SizedBox.shrink();
    return AppDetailSection(
      title: 'Liên quan',
      child: Column(
        children: [
          for (final (id, icon, label, location) in links)
            ListTile(
              key: Key('related-$id'),
              contentPadding: EdgeInsets.zero,
              leading: Icon(icon),
              title: Text(label),
              trailing: const Icon(Icons.chevron_right_outlined),
              onTap: () => unawaited(context.push<void>(location)),
            ),
        ],
      ),
    );
  }
}
