import 'package:hospital_booking_mobile/core/widgets/related_links_section.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/medical_records/domain/patient_medical_record.dart';

class MedicalRecordDetailContent extends StatelessWidget {
  const MedicalRecordDetailContent({super.key, required this.record});

  final PatientMedicalRecord record;

  @override
  Widget build(BuildContext context) => ListView(
    padding: const EdgeInsets.fromLTRB(
      AppSpacing.md,
      AppSpacing.xs,
      AppSpacing.md,
      AppSpacing.xxl,
    ),
    children: [
      MedicalRecordHeader(record: record),
      const SizedBox(height: AppSpacing.md),
      RecordInfoSection(
        title: 'Kết luận khám',
        icon: Icons.medical_information_outlined,
        children: [
          RecordDetailRow(label: 'Triệu chứng', value: record.symptoms),
          RecordDetailRow(label: 'Chẩn đoán', value: record.diagnosis),
          RecordDetailRow(
            label: 'Hướng điều trị',
            value: record.treatment,
            showDivider: false,
          ),
        ],
      ),
      if (record.prescription != null) ...[
        const SizedBox(height: AppSpacing.md),
        RecordInfoSection(
          title: 'Chỉ định thuốc',
          icon: Icons.medication_outlined,
          children: [
            RecordDetailRow(
              label: 'Nội dung',
              value: record.prescription,
              showDivider: false,
            ),
          ],
        ),
      ],
      if (record.prescriptions.isNotEmpty) ...[
        const SizedBox(height: AppSpacing.md),
        RecordInfoSection(
          title: 'Đơn thuốc',
          icon: Icons.receipt_long_outlined,
          children: [
            for (final prescription in record.prescriptions)
              RecordPrescriptionTile(prescription: prescription),
          ],
        ),
      ],
      const SizedBox(height: AppSpacing.md),
      LabResultsSection(record: record),
      if (record.resultFile.available) ...[
        const SizedBox(height: AppSpacing.md),
        Card(
          margin: EdgeInsets.zero,
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Tệp kết quả tổng hợp',
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                    fontWeight: AppFontWeight.strong,
                  ),
                ),
                const SizedBox(height: AppSpacing.xs),
                Text(
                  'Tệp được tải qua phiên đăng nhập bảo mật và không lưu lâu dài trên thiết bị.',
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                ),
                const SizedBox(height: AppSpacing.md),
                SizedBox(
                  width: double.infinity,
                  child: FilledButton.icon(
                    onPressed: () =>
                        context.push('/medical-records/${record.id}/file'),
                    icon: const Icon(Icons.visibility_outlined),
                    label: const Text('Xem tệp kết quả'),
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
      const SizedBox(height: AppSpacing.md),
      RelatedLinksSection(
        related: record.related,
        current: RelatedScreen.record,
      ),
    ],
  );
}

class MedicalRecordHeader extends StatelessWidget {
  const MedicalRecordHeader({super.key, required this.record});

  final PatientMedicalRecord record;

  @override
  Widget build(BuildContext context) => Card(
    margin: EdgeInsets.zero,
    child: Padding(
      padding: const EdgeInsets.all(AppSpacing.lg),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const AppStatusBadge(
                label: 'Đã công bố',
                tone: AppStatusTone.success,
                icon: Icons.verified_outlined,
              ),
              const Spacer(),
              Text(
                record.recordCode,
                style: Theme.of(context).textTheme.labelLarge?.copyWith(
                  fontWeight: AppFontWeight.strong,
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.md),
          RecordIconLine(
            icon: Icons.calendar_today_outlined,
            value:
                '${formatDateVi(record.appointmentDate)} · ${formatTimeRange(record.startTime, record.endTime)}',
          ),
          if (record.isDependentRecord && record.patientName != null) ...[
            const SizedBox(height: AppSpacing.sm),
            RecordIconLine(
              icon: Icons.family_restroom_outlined,
              value: 'Người đến khám: ${record.patientName}',
            ),
          ],
          const SizedBox(height: AppSpacing.sm),
          RecordIconLine(
            icon: Icons.person_outline_outlined,
            value: record.doctorName.isEmpty
                ? 'Bác sĩ phụ trách'
                : record.doctorName,
          ),
          if (record.careUnit.isNotEmpty) ...[
            const SizedBox(height: AppSpacing.sm),
            RecordIconLine(
              icon: Icons.local_hospital_outlined,
              value: record.careUnit,
            ),
          ],
          if (record.publishedAt != null) ...[
            const SizedBox(height: AppSpacing.sm),
            RecordIconLine(
              icon: Icons.publish_outlined,
              value: 'Công bố ${formatDateTimeVi(record.publishedAt!)}',
            ),
          ],
        ],
      ),
    ),
  );
}

/// Một đơn thuốc của phiếu khám: tên thuốc và tiền của đơn.
class RecordPrescriptionTile extends StatelessWidget {
  const RecordPrescriptionTile({super.key, required this.prescription});

  final RecordPrescription prescription;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final paid = prescription.collected - prescription.refundPending;
    final money = [
      if (prescription.unpaid > 0)
        '${prescription.unpaidAtCounter == prescription.unpaid ? 'Cần trả tại quầy' : 'Chưa thanh toán'} ${formatVnd(prescription.unpaid)}',
      if (prescription.refundPending > 0)
        'Cơ sở khám sẽ hoàn ${formatVnd(prescription.refundPending)}',
      if (prescription.refunded > 0)
        'Đã hoàn ${formatVnd(prescription.refunded)}',
      if (paid > 0) 'Đã thanh toán ${formatVnd(paid)}',
    ];
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            prescription.cancelled
                ? '${prescription.code} · đã huỷ'
                : prescription.code,
            style: theme.textTheme.titleSmall?.copyWith(
              fontWeight: AppFontWeight.strong,
            ),
          ),
          for (final medicine in prescription.medicines)
            Text(
              medicine,
              style: theme.textTheme.bodyMedium?.copyWith(
                decoration: prescription.cancelled
                    ? TextDecoration.lineThrough
                    : null,
              ),
            ),
          for (final line in money)
            Text(
              line,
              style: theme.textTheme.bodyMedium?.copyWith(
                fontWeight: AppFontWeight.strong,
              ),
            ),
          if (!prescription.cancelled)
            TextButton(
              onPressed: () =>
                  context.push('/prescriptions/${prescription.id}'),
              child: const Text('Xem cách dùng'),
            ),
        ],
      ),
    );
  }
}

class LabResultsSection extends StatelessWidget {
  const LabResultsSection({super.key, required this.record});

  final PatientMedicalRecord record;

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
                Icons.science_outlined,
                color: Theme.of(context).colorScheme.primary,
              ),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Text(
                  'Kết quả xét nghiệm',
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                    fontWeight: AppFontWeight.strong,
                  ),
                ),
              ),
              Text('${record.labResults.length} mục'),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          if (record.labResults.isEmpty)
            Text(
              'Hồ sơ này không có kết quả xét nghiệm đính kèm.',
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                color: Theme.of(context).colorScheme.onSurfaceVariant,
              ),
            )
          else
            for (var index = 0; index < record.labResults.length; index++) ...[
              LabResultTile(
                recordId: record.id,
                result: record.labResults[index],
              ),
              if (index != record.labResults.length - 1)
                const Divider(height: 24),
            ],
        ],
      ),
    ),
  );
}

class LabResultTile extends StatelessWidget {
  const LabResultTile({
    super.key,
    required this.recordId,
    required this.result,
  });

  final String recordId;
  final PatientLabResult result;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Text(
        result.testName,
        style: Theme.of(
          context,
        ).textTheme.titleSmall?.copyWith(fontWeight: AppFontWeight.strong),
      ),
      if (result.displayResult != null) ...[
        const SizedBox(height: AppSpacing.xxs),
        Text('Kết quả: ${result.displayResult}'),
      ],
      if (result.referenceRange != null) ...[
        const SizedBox(height: AppSpacing.xxs),
        Text(
          'Khoảng tham chiếu: ${result.referenceRange}',
          style: Theme.of(context).textTheme.bodySmall?.copyWith(
            color: Theme.of(context).colorScheme.onSurfaceVariant,
          ),
        ),
      ],
      if (result.conclusion != null) ...[
        const SizedBox(height: AppSpacing.xs),
        Text(result.conclusion!),
      ],
      if (result.file.available) ...[
        const SizedBox(height: AppSpacing.xs),
        TextButton.icon(
          onPressed: () => context.push(
            '/medical-records/$recordId/lab-results/${result.id}/file',
          ),
          icon: const Icon(Icons.visibility_outlined),
          label: const Text('Xem tệp xét nghiệm'),
        ),
      ],
    ],
  );
}

class RecordInfoSection extends StatelessWidget {
  const RecordInfoSection({
    super.key,
    required this.title,
    required this.icon,
    required this.children,
  });

  final String title;
  final IconData icon;
  final List<Widget> children;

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
              Icon(icon, color: Theme.of(context).colorScheme.primary),
              const SizedBox(width: AppSpacing.sm),
              Text(
                title,
                style: Theme.of(context).textTheme.titleMedium?.copyWith(
                  fontWeight: AppFontWeight.strong,
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          ...children,
        ],
      ),
    ),
  );
}

class RecordDetailRow extends StatelessWidget {
  const RecordDetailRow({
    super.key,
    required this.label,
    required this.value,
    this.showDivider = true,
  });

  final String label;
  final String? value;
  final bool showDivider;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Padding(
        padding: const EdgeInsets.symmetric(vertical: AppSpacing.xs),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              label,
              style: Theme.of(context).textTheme.labelLarge?.copyWith(
                color: Theme.of(context).colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: AppSpacing.xxs),
            Text(value ?? 'Chưa có thông tin'),
          ],
        ),
      ),
      if (showDivider) const Divider(height: 1),
    ],
  );
}

class RecordIconLine extends StatelessWidget {
  const RecordIconLine({super.key, required this.icon, required this.value});

  final IconData icon;
  final String value;

  @override
  Widget build(BuildContext context) => Row(
    children: [
      Icon(icon, size: 20, color: Theme.of(context).colorScheme.primary),
      const SizedBox(width: AppSpacing.sm),
      Expanded(child: Text(value)),
    ],
  );
}

class MedicalRecordDetailLoading extends StatelessWidget {
  const MedicalRecordDetailLoading({super.key});

  @override
  Widget build(BuildContext context) => ListView(
    padding: const EdgeInsets.all(AppSpacing.md),
    children: const [
      AppLoadingSkeleton(height: 210),
      SizedBox(height: AppSpacing.md),
      AppLoadingSkeleton(height: 280),
      SizedBox(height: AppSpacing.md),
      AppLoadingSkeleton(height: 220),
    ],
  );
}
