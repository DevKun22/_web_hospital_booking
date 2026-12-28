import 'package:hospital_booking_mobile/core/widgets/app_status.dart';
import 'package:hospital_booking_mobile/core/widgets/related_links_section.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'dart:async';
import 'package:hospital_booking_mobile/core/widgets/app_load_failure.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/visit_code.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/features/invoices/application/invoices_controller.dart';
import 'package:hospital_booking_mobile/features/invoices/domain/patient_invoice.dart';
import 'package:hospital_booking_mobile/features/invoices/presentation/widgets/invoice_detail_sections.dart';
import 'package:hospital_booking_mobile/features/invoices/presentation/widgets/invoice_detail_states.dart';
import 'package:hospital_booking_mobile/features/invoices/presentation/widgets/invoice_pay_bar.dart';

class InvoiceDetailScreen extends ConsumerWidget {
  const InvoiceDetailScreen({required this.invoiceId, super.key});

  final String invoiceId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final detail = ref.watch(invoiceDetailProvider(invoiceId));
    final invoice = detail.value;
    return Scaffold(
      appBar: AppBar(
        leading: const AppRouteBackButton(fallbackLocation: '/invoices'),
        title: const Text('Chi tiết hóa đơn'),
        actions: [
          IconButton(
            tooltip: 'Làm mới',
            onPressed: () => ref.invalidate(invoiceDetailProvider(invoiceId)),
            icon: const Icon(Icons.refresh_outlined),
          ),
        ],
      ),
      body: SafeArea(
        child: detail.when(
          loading: () => const InvoiceDetailLoading(),
          error: (error, _) => AppLoadFailure(
            error: error,
            title: 'Không tải được hóa đơn',
            onRetry: () => ref.invalidate(invoiceDetailProvider(invoiceId)),
          ),
          data: (invoice) => _DetailContent(invoice: invoice),
        ),
      ),
      // Trả xong thì đầu trang đã báo số tiền và mã, không cần thanh đáy nữa.
      bottomNavigationBar: invoice?.status == PatientInvoiceStatus.unpaid
          ? InvoicePayBar(invoice: invoice!)
          : null,
    );
  }
}

class _DetailContent extends StatelessWidget {
  const _DetailContent({required this.invoice});

  final PatientInvoice invoice;

  Future<void> _decline(
    BuildContext context,
    WidgetRef ref,
    PatientInvoiceSupplement supplement,
  ) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Không lấy thuốc này?'),
        content: Text(
          'Bạn sẽ tự mua thuốc bên ngoài và không trả ${formatVnd(supplement.amount)} tại quầy.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Giữ lại'),
          ),
          FilledButton(
            key: const Key('invoice-decline-confirm'),
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('Đúng, tôi không lấy'),
          ),
        ],
      ),
    );
    if (confirmed != true || !context.mounted) return;
    try {
      await ref
          .read(invoicesRepositoryProvider)
          .declineSupplement(invoice.id, supplement.id);
      ref.invalidate(invoiceDetailProvider(invoice.id));
      ref.invalidate(invoicesControllerProvider);
    } on ApiException catch (error) {
      if (context.mounted) {
        showAppToast(context, error.message, tone: AppStatusTone.warning);
      }
    }
  }

  Widget _supplement(
    BuildContext context,
    PatientInvoiceSupplement supplement,
  ) => Padding(
    padding: const EdgeInsets.only(bottom: AppSpacing.md),
    child: Consumer(
      builder: (context, ref, _) => InvoiceSupplementSection(
        invoice: invoice,
        supplement: supplement,
        onDecline:
            supplement.isUnpaid && invoice.status == PatientInvoiceStatus.paid
            ? () => unawaited(_decline(context, ref, supplement))
            : null,
      ),
    ),
  );

  @override
  Widget build(BuildContext context) => ListView(
    padding: const EdgeInsets.fromLTRB(
      AppSpacing.md,
      AppSpacing.xs,
      AppSpacing.md,
      AppSpacing.xxl,
    ),
    children: [
      if (invoice.refundInProgress case final refund?) ...[
        InvoiceRefundNotice(
          title: 'Đang xử lý hoàn ${formatVnd(refund.amount)}',
          message: refund.note,
          sentAt: refund.requestedAt,
        ),
        const SizedBox(height: AppSpacing.md),
      ],
      if (invoice.refundPending > 0) ...[
        InvoiceRefundNotice(
          title: 'Nhận lại ${formatVnd(invoice.refundPending)}',
          message:
              'Đến quầy thu ngân và đọc mã hóa đơn ${invoice.invoiceCode}.',
        ),
        const SizedBox(height: AppSpacing.md),
      ],
      for (final payment in invoice.surplusPayments) ...[
        InvoiceRefundNotice(
          title: payment.title,
          message: '${payment.note}\nMã giao dịch ${payment.transactionCode}',
          waiting: payment.refundedAt == null,
        ),
        const SizedBox(height: AppSpacing.md),
      ],
      for (final supplement in invoice.supplements)
        if (supplement.isUnpaid) _supplement(context, supplement),
      InvoiceHeader(invoice: invoice),
      if (invoice.isDue) ...[
        const SizedBox(height: AppSpacing.xs),
        VisitCodeButton(
          counter: VisitCounter.cashier,
          bookingCode: invoice.bookingCode,
          patientName: invoice.patientName,
          appointmentDate: invoice.appointmentDate,
          startTime: invoice.startTime,
        ),
      ],
      const SizedBox(height: AppSpacing.md),
      InvoiceCostSection(invoice: invoice),
      const SizedBox(height: AppSpacing.md),
      for (final supplement in invoice.supplements)
        if (!supplement.isUnpaid) _supplement(context, supplement),
      if (invoice.hasInsuranceBenefit) ...[
        InvoiceInsuranceSection(invoice: invoice),
        const SizedBox(height: AppSpacing.md),
      ],
      RelatedLinksSection(
        related: invoice.related,
        current: RelatedScreen.invoice,
      ),
    ],
  );
}
