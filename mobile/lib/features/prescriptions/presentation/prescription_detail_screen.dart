import 'package:hospital_booking_mobile/core/navigation/open_screen.dart';
import 'package:hospital_booking_mobile/core/widgets/related_links_section.dart';
import 'package:hospital_booking_mobile/core/widgets/app_load_failure.dart';
import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/visit_code.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/prescriptions/application/prescriptions_controller.dart';
import 'package:hospital_booking_mobile/features/prescriptions/domain/patient_prescription.dart';
import 'package:hospital_booking_mobile/features/prescriptions/presentation/widgets/prescription_row.dart';

class PrescriptionDetailScreen extends ConsumerWidget {
  const PrescriptionDetailScreen({required this.prescriptionId, super.key});

  final String prescriptionId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final detail = ref.watch(prescriptionDetailProvider(prescriptionId));
    return Scaffold(
      appBar: AppBar(
        leading: const AppRouteBackButton(fallbackLocation: '/prescriptions'),
        title: const Text('Chi tiết đơn thuốc'),
        actions: [
          IconButton(
            tooltip: 'Làm mới',
            onPressed: () =>
                ref.invalidate(prescriptionDetailProvider(prescriptionId)),
            icon: const Icon(Icons.refresh_outlined),
          ),
        ],
      ),
      body: SafeArea(
        child: detail.when(
          loading: () => const _DetailLoading(),
          error: (error, _) => AppLoadFailure(
            error: error,
            title: 'Không tải được đơn thuốc',
            onRetry: () =>
                ref.invalidate(prescriptionDetailProvider(prescriptionId)),
          ),
          data: (prescription) => _DetailContent(prescription: prescription),
        ),
      ),
    );
  }
}

class _DetailContent extends StatelessWidget {
  const _DetailContent({required this.prescription});

  final PatientPrescription prescription;

  @override
  Widget build(BuildContext context) => ListView(
    padding: const EdgeInsets.fromLTRB(
      AppSpacing.md,
      AppSpacing.xs,
      AppSpacing.md,
      AppSpacing.xxl,
    ),
    children: [
      _PrescriptionHeader(prescription: prescription),
      const SizedBox(height: AppSpacing.md),
      _StateCard(prescription: prescription),
      const SizedBox(height: AppSpacing.md),
      Text(
        prescription.isCancelled
            ? 'Thuốc trong đơn đã hủy'
            : 'Thuốc và cách dùng',
        style: Theme.of(
          context,
        ).textTheme.titleMedium?.copyWith(fontWeight: AppFontWeight.strong),
      ),
      const SizedBox(height: AppSpacing.sm),
      if (prescription.items.isEmpty)
        const AppEmptyState(
          icon: Icons.medication_outlined,
          title: 'Chưa có thuốc trong đơn',
          message: 'Vui lòng liên hệ cơ sở khám để kiểm tra lại đơn thuốc.',
        )
      else
        for (var index = 0; index < prescription.items.length; index++) ...[
          _MedicineCard(
            item: prescription.items[index],
            cancelled: prescription.isCancelled,
            // Đơn một thuốc thì tình trạng đã nằm ở thẻ trên cùng.
            showFulfillment: prescription.items.length > 1,
          ),
          if (index != prescription.items.length - 1)
            const SizedBox(height: AppSpacing.sm),
        ],
      if (!prescription.isCancelled) ...[
        const SizedBox(height: AppSpacing.sm),
        Text(
          'Dùng đúng liều bác sĩ ghi. Có dấu hiệu bất thường thì liên hệ cơ sở khám.',
          style: Theme.of(context).textTheme.bodySmall,
        ),
      ],
      if (prescription.note != null && !prescription.isCancelled) ...[
        const SizedBox(height: AppSpacing.md),
        Card(
          margin: EdgeInsets.zero,
          child: ListTile(
            leading: const Icon(Icons.notes_outlined),
            title: const Text('Ghi chú của bác sĩ'),
            subtitle: Padding(
              padding: const EdgeInsets.only(top: AppSpacing.xs),
              child: Text(prescription.note!),
            ),
          ),
        ),
      ],
      const SizedBox(height: AppSpacing.md),
      RelatedLinksSection(
        related: prescription.related,
        current: RelatedScreen.prescription,
      ),
    ],
  );
}

class _PrescriptionHeader extends StatelessWidget {
  const _PrescriptionHeader({required this.prescription});

  final PatientPrescription prescription;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Đơn thuốc ${prescription.prescriptionCode}',
          style: text.titleLarge,
        ),
        const SizedBox(height: AppSpacing.xxs),
        Text(
          [
            if (prescription.isDependentPrescription &&
                prescription.patientName != null)
              'Kê cho ${prescription.patientName}',
            if (prescription.doctorName.isNotEmpty) prescription.doctorName,
            ?prescription.departmentName,
            if (prescription.issuedAt != null)
              formatDateTimeVi(prescription.issuedAt!),
          ].join(' · '),
          style: text.bodyMedium?.copyWith(color: context.colors.muted),
        ),
      ],
    );
  }
}

/// Tình trạng của đơn và việc phải làm: đến quầy nào, đọc mã gì; đơn đã hủy thì nói rõ không dùng.
class _StateCard extends StatelessWidget {
  const _StateCard({required this.prescription});

  final PatientPrescription prescription;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final color = prescription.tone.of(colors);
    final related = prescription.related;
    // Việc phải làm với chính đơn này lấy từ cùng danh sách việc của lần khám.
    final hint = related?.todos
        .where((todo) => todo.targetId == prescription.id)
        .firstOrNull
        ?.hint;
    final refund = prescription.refundPending;
    final lines = [
      if (prescription.isCancelled)
        'Không dùng thuốc trong đơn này.${prescription.cancelledAt == null ? '' : ' Hủy lúc ${formatDateTimeVi(prescription.cancelledAt!)}.'}',
      ?prescription.stateNote,
      if (hint != null && hint != prescription.stateNote) hint,
      if (refund > 0)
        'Đến quầy thu ngân và đọc mã hóa đơn để nhận lại ${formatVnd(refund)}.',
    ];
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: colors.surface,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        border: Border.all(color: color, width: 1.5),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            prescription.stateLabel,
            style: text.titleMedium?.copyWith(color: color),
          ),
          for (final line in lines) ...[
            const SizedBox(height: AppSpacing.xxs),
            Text(line, style: text.bodyMedium),
          ],
          if (related?.invoiceId != null &&
              (refund > 0 || prescription.awaitingPayment)) ...[
            const SizedBox(height: AppSpacing.sm),
            OutlinedButton(
              key: const Key('prescription-open-invoice'),
              onPressed: () => openScreen(
                GoRouter.of(context),
                '/invoices/${related!.invoiceId}',
              ),
              child: const Text('Mở hóa đơn'),
            ),
          ],
          if (prescription.awaitingPickup) ...[
            const SizedBox(height: AppSpacing.sm),
            VisitCodeButton(
              counter: VisitCounter.pharmacy,
              bookingCode: prescription.bookingCode,
              patientName: prescription.patientName,
              appointmentDate: prescription.appointmentDate,
              startTime: prescription.startTime,
            ),
          ],
        ],
      ),
    );
  }
}

class _MedicineCard extends StatelessWidget {
  const _MedicineCard({
    required this.item,
    required this.cancelled,
    required this.showFulfillment,
  });

  final PrescriptionMedicine item;
  final bool cancelled;
  final bool showFulfillment;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final fulfillment = [
      if (showFulfillment) ?item.fulfillmentLabel,
      ?item.fulfillmentNote,
    ];
    return AppSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            item.nameWithQuantity,
            style: text.titleSmall?.copyWith(
              color: cancelled ? colors.muted : colors.ink,
              decoration: cancelled ? TextDecoration.lineThrough : null,
            ),
          ),
          if (!cancelled) ...[
            if (fulfillment.isNotEmpty)
              Text(
                fulfillment.join(' · '),
                style: text.bodySmall?.copyWith(color: colors.textSoft),
              ),
            const SizedBox(height: AppSpacing.xs),
            for (final (label, value) in [
              ('Mỗi lần', item.dosage),
              ('Mỗi ngày', item.frequency),
              ('Trong', item.duration),
              ('Cách dùng', item.instruction),
            ])
              if (value != null) _MedicineRow(label: label, value: value),
          ],
        ],
      ),
    );
  }
}

class _MedicineRow extends StatelessWidget {
  const _MedicineRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: AppSpacing.xxs),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          child: Text(
            label,
            style: Theme.of(
              context,
            ).textTheme.bodyMedium?.copyWith(color: context.colors.muted),
          ),
        ),
        Expanded(
          flex: 2,
          child: Text(
            value,
            style: const TextStyle(fontWeight: AppFontWeight.strong),
          ),
        ),
      ],
    ),
  );
}

class _DetailLoading extends StatelessWidget {
  const _DetailLoading();

  @override
  Widget build(BuildContext context) => ListView(
    padding: const EdgeInsets.all(AppSpacing.md),
    children: const [
      AppLoadingSkeleton(height: 210),
      SizedBox(height: AppSpacing.md),
      AppLoadingSkeleton(height: 250),
      SizedBox(height: AppSpacing.sm),
      AppLoadingSkeleton(height: 250),
    ],
  );
}
