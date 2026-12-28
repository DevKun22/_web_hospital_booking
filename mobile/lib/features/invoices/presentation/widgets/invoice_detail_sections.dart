import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:flutter/services.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/invoices/domain/patient_invoice.dart';
import 'package:hospital_booking_mobile/features/invoices/presentation/invoice_status_visuals.dart';
import 'package:hospital_booking_mobile/features/invoices/presentation/widgets/invoice_detail_rows.dart';

/// Đầu trang: số tiền và trạng thái, thứ người khám cần thấy trước tiên; sau đó là mã để đọc tại quầy.
class InvoiceHeader extends StatelessWidget {
  const InvoiceHeader({super.key, required this.invoice});

  final PatientInvoice invoice;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final paid = invoice.status == PatientInvoiceStatus.paid;
    final muted = text.bodySmall?.copyWith(color: colors.muted);
    final label = paid && invoice.supplementDue > 0
        ? 'Hóa đơn chính đã thanh toán'
        : invoice.status.amountLabel;
    final paidLine = [
      ?invoice.paymentMethod?.label,
      if (invoice.paidAt != null) formatDateTimeVi(invoice.paidAt!),
    ].join(' · ');
    return Container(
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: colors.surface,
        borderRadius: BorderRadius.circular(AppRadius.card),
        border: Border.all(
          color: paid ? colors.success : colors.border,
          width: paid ? 1.5 : 1,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              if (paid) ...[
                Icon(invoice.status.icon, size: 20, color: colors.success),
                const SizedBox(width: AppSpacing.xs),
              ],
              Expanded(
                child: Text(
                  label,
                  style: text.titleSmall?.copyWith(
                    color: paid ? colors.success : colors.muted,
                  ),
                ),
              ),
            ],
          ),
          Text(
            formatVnd(invoice.finalAmount),
            key: const Key('invoice-amount'),
            style: text.headlineMedium?.copyWith(
              fontWeight: AppFontWeight.strong,
            ),
          ),
          if (paidLine.isNotEmpty) Text(paidLine, style: text.bodyMedium),
          if (invoice.paymentReference case final reference?)
            Row(
              children: [
                Expanded(child: Text('Mã tham chiếu $reference', style: muted)),
                IconButton(
                  tooltip: 'Sao chép mã tham chiếu',
                  onPressed: () async {
                    await Clipboard.setData(ClipboardData(text: reference));
                    if (context.mounted) {
                      showAppToast(context, 'Đã sao chép mã tham chiếu.');
                    }
                  },
                  icon: const Icon(Icons.copy_outlined, size: 18),
                ),
              ],
            ),
          if (invoice.status == PatientInvoiceStatus.cancelled ||
              invoice.status == PatientInvoiceStatus.refunded)
            Text(invoice.status.guidance, style: text.bodyMedium),
          const SizedBox(height: AppSpacing.xs),
          for (final line in [
            'Mã hóa đơn ${invoice.invoiceCode}',
            [
              if (invoice.careUnit.isNotEmpty) invoice.careUnit,
              if (invoice.doctorName.isNotEmpty) invoice.doctorName,
              formatDateVi(invoice.appointmentDate),
            ].join(' · '),
            if (invoice.isDependentInvoice && invoice.patientName != null)
              'Người đến khám: ${invoice.patientName}',
          ])
            Text(line, style: muted),
        ],
      ),
    );
  }
}

/// Các dòng chi phí. Thu gọn khi trang còn việc cần làm khác (giao dịch dở, thuốc phải trả thêm).
class InvoiceCostSection extends StatelessWidget {
  const InvoiceCostSection({super.key, required this.invoice});

  final PatientInvoice invoice;

  @override
  Widget build(BuildContext context) => Card(
    margin: EdgeInsets.zero,
    clipBehavior: Clip.antiAlias,
    child: ExpansionTile(
      key: const Key('invoice-costs'),
      shape: const Border(),
      collapsedShape: const Border(),
      initiallyExpanded:
          invoice.onlinePayment == null && invoice.supplementDue == 0,
      title: Text(
        invoice.items.isEmpty
            ? 'Chi phí'
            : 'Chi phí · ${invoice.items.length} mục',
        style: Theme.of(
          context,
        ).textTheme.titleMedium?.copyWith(fontWeight: AppFontWeight.strong),
      ),
      childrenPadding: const EdgeInsets.fromLTRB(
        AppSpacing.md,
        0,
        AppSpacing.md,
        AppSpacing.md,
      ),
      expandedCrossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (final item in invoice.items)
          Padding(
            padding: const EdgeInsets.only(bottom: AppSpacing.xs),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(item.description),
                      if (item.quantity > 1)
                        Text(
                          '${item.quantity} × ${formatVnd(item.unitPrice)}',
                          style: Theme.of(context).textTheme.bodySmall
                              ?.copyWith(color: context.colors.muted),
                        ),
                      if (invoice.refundOf(item.id) case final line?)
                        InvoiceRefundState(line: line),
                    ],
                  ),
                ),
                const SizedBox(width: AppSpacing.sm),
                Text(
                  formatVnd(item.amount),
                  style: const TextStyle(fontWeight: AppFontWeight.strong),
                ),
              ],
            ),
          ),
        const Divider(height: 20),
        if (invoice.bhytDiscount > 0) ...[
          InvoiceMoneyRow(label: 'Tổng chi phí', amount: invoice.totalAmount),
          InvoiceMoneyRow(
            label: 'BHYT giảm trừ',
            amount: -invoice.bhytDiscount,
            highlight: true,
          ),
        ],
        InvoiceMoneyRow(label: 'Thành tiền', amount: invoice.finalAmount),
        if (invoice.status == PatientInvoiceStatus.paid) ...[
          if (invoice.paidTotal != invoice.finalAmount)
            InvoiceMoneyRow(
              label: 'Đã trả, gồm thuốc bổ sung',
              amount: invoice.paidTotal,
            ),
          if (invoice.refunded > 0)
            InvoiceMoneyRow(label: 'Đã hoàn', amount: -invoice.refunded),
          if (invoice.refundPending > 0)
            InvoiceMoneyRow(
              label: 'Chờ hoàn',
              amount: -invoice.refundPending,
              highlight: true,
            ),
          if (invoice.refunded + invoice.refundPending > 0)
            InvoiceMoneyRow(
              label: 'Còn lại sau hoàn',
              amount:
                  invoice.paidTotal - invoice.refunded - invoice.refundPending,
            ),
        ],
        if (invoice.refundedAt != null)
          InvoiceTextRow(
            label: 'Hoàn tiền lúc',
            value: formatDateTimeVi(invoice.refundedAt!),
          ),
        if (invoice.refundReference != null)
          InvoiceTextRow(
            label: 'Mã hoàn tiền',
            value: invoice.refundReference!,
          ),
        if (invoice.refundReason != null)
          InvoiceTextRow(label: 'Lý do hoàn', value: invoice.refundReason!),
      ],
    ),
  );
}

class InvoiceSupplementSection extends StatelessWidget {
  const InvoiceSupplementSection({
    super.key,
    required this.invoice,
    required this.supplement,
    this.onDecline,
  });

  /// Người khám bỏ khoản chưa thu; null khi không được bỏ.
  final VoidCallback? onDecline;

  final PatientInvoice invoice;
  final PatientInvoiceSupplement supplement;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final strong = theme.textTheme.titleMedium?.copyWith(
      fontWeight: AppFontWeight.strong,
    );
    // Khoản chưa trả được đóng viền để không lẫn với hóa đơn chính đã thanh toán.
    final warning = context.colors.zone(AppZone.warning);
    return Card(
      margin: EdgeInsets.zero,
      shape: supplement.isUnpaid
          ? RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(AppRadius.card),
              side: BorderSide(color: warning.foreground, width: 1.5),
            )
          : null,
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              supplement.isUnpaid
                  ? 'Cần trả thêm tại quầy'
                  : 'Tiền thuốc bổ sung',
              style: strong,
            ),
            if (supplement.isUnpaid)
              Text(
                formatVnd(supplement.amount),
                style: theme.textTheme.headlineMedium?.copyWith(
                  fontWeight: AppFontWeight.strong,
                ),
              ),
            Text(
              supplement.isUnpaid
                  ? 'Tiền thuốc bổ sung ${supplement.supplementCode}'
                  : supplement.supplementCode,
              style: theme.textTheme.bodySmall,
            ),
            const SizedBox(height: AppSpacing.sm),
            for (final item in supplement.items) ...[
              InvoiceTextRow(
                label: '${item.description} × ${item.quantity}',
                value: formatVnd(item.amount),
              ),
              if (invoice.refundOf(item.id) case final line?)
                InvoiceRefundState(line: line),
            ],
            if (!supplement.isUnpaid) ...[
              const Divider(height: 20),
              InvoiceTextRow(
                label: 'Đã thu',
                value: formatVnd(supplement.amount),
              ),
            ],
            if (supplement.isUnpaid) ...[
              const SizedBox(height: AppSpacing.xs),
              Text(
                'Khoản này chưa thanh toán. Nếu lấy thuốc, bạn trả tại quầy.',
                style: theme.textTheme.bodySmall,
              ),
              if (onDecline != null) ...[
                const SizedBox(height: AppSpacing.xs),
                OutlinedButton(
                  key: const Key('invoice-decline-supplement'),
                  onPressed: onDecline,
                  child: const Text('Tôi không lấy thuốc này'),
                ),
              ],
            ],
          ],
        ),
      ),
    );
  }
}

/// Dòng thuốc không được cấp: đang chờ hoàn hay đã hoàn, ghi ngay dưới tên thuốc.
class InvoiceRefundState extends StatelessWidget {
  const InvoiceRefundState({super.key, required this.line});

  final PatientInvoiceRefundLine line;

  @override
  Widget build(BuildContext context) => Text(
    line.refundedAt == null
        ? 'Chờ hoàn · ${line.reasonLabel}'
        : 'Đã hoàn ${formatDateTimeVi(line.refundedAt!)}',
    style: Theme.of(
      context,
    ).textTheme.bodySmall?.copyWith(color: context.colors.success),
  );
}

/// Số tiền được nhận lại và cách nhận, đặt trên đầu hóa đơn.
class InvoiceRefundNotice extends StatelessWidget {
  const InvoiceRefundNotice({
    super.key,
    required this.title,
    required this.message,
    this.sentAt,
    this.waiting = false,
  });

  final String title;
  final String message;

  /// Lúc gửi yêu cầu hoàn qua VNPay.
  final DateTime? sentAt;

  /// Tiền còn chờ hoàn thì tô màu nhắc, xong rồi thì màu xanh.
  final bool waiting;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final accent = waiting ? colors.warning : colors.success;
    return Container(
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: colors.surface,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        border: Border.all(color: accent, width: 1.5),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: text.titleMedium?.copyWith(color: accent)),
          const SizedBox(height: AppSpacing.xxs),
          Text(message, style: text.bodyMedium),
          if (sentAt case final sent?)
            Text(
              'Gửi lúc ${formatDateTimeVi(sent)}',
              style: text.bodySmall?.copyWith(color: colors.textSoft),
            ),
        ],
      ),
    );
  }
}

class InvoiceInsuranceSection extends StatelessWidget {
  const InvoiceInsuranceSection({super.key, required this.invoice});

  final PatientInvoice invoice;

  @override
  Widget build(BuildContext context) => Card(
    margin: EdgeInsets.zero,
    child: Padding(
      padding: const EdgeInsets.all(AppSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(
                Icons.health_and_safety_outlined,
                color: Theme.of(context).colorScheme.primary,
              ),
              const SizedBox(width: AppSpacing.sm),
              Text(
                'Quyền lợi BHYT',
                style: Theme.of(context).textTheme.titleMedium?.copyWith(
                  fontWeight: AppFontWeight.strong,
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          if (!invoice.hasInsuranceBenefit)
            Text(
              'Hóa đơn này không ghi nhận quyền lợi BHYT.',
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                color: Theme.of(context).colorScheme.onSurfaceVariant,
              ),
            )
          else ...[
            InvoiceTextRow(
              label: 'Chi phí đủ điều kiện',
              value: formatVnd(invoice.insuranceEligibleAmount),
            ),
            InvoiceTextRow(
              label: 'Mức hưởng',
              value: '${invoice.insuranceCoverageRate}%',
            ),
            InvoiceTextRow(
              label: 'Số tiền được giảm',
              value: formatVnd(invoice.bhytDiscount),
            ),
            if (invoice.insuranceRouteType != null)
              InvoiceTextRow(
                label: 'Tuyến BHYT',
                value: invoice.insuranceRouteType!.label,
              ),
          ],
        ],
      ),
    ),
  );
}
