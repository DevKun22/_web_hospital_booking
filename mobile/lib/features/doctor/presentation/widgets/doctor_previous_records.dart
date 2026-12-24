import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/formatters/vietnam_time.dart';
import 'package:hospital_booking_mobile/core/widgets/app_detail.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_records_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_record.dart';

/// Số lần khám gần nhất hiện ngay trong chi tiết hồ sơ.
const _preview = 2;

String doctorVisitDate(DoctorRecord record) {
  final date = record.appointmentDate;
  return date == null ? record.recordCode : formatDateVi(formatApiDate(date));
}

String _attachments(DoctorRecord record) => [
  if (record.labResults.isNotEmpty) '${record.labResults.length} xét nghiệm',
  if (record.prescriptions.isNotEmpty)
    '${record.prescriptions.length} đơn thuốc',
].join(' · ');

/// Mục "Lần khám trước" trong chi tiết hồ sơ. Lỗi tải được nói rõ, vì im lặng sẽ khiến bác sĩ tưởng người khám chưa từng đến.
class DoctorPreviousRecordsSection extends ConsumerWidget {
  const DoctorPreviousRecordsSection({required this.recordId, super.key});

  final String recordId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final previous = ref.watch(doctorPreviousRecordsProvider(recordId));
    final text = Theme.of(context).textTheme;
    final muted = text.bodySmall?.copyWith(color: context.colors.muted);
    // Có lỗi thì báo ngay, kể cả khi đang tự thử lại: khung chờ kéo dài dễ bị đọc là "không có gì".
    if (previous.hasError && !previous.hasValue) {
      return AppDetailSection(
        title: 'Lần khám trước',
        actionLabel: 'Thử lại',
        onAction: () => ref.invalidate(doctorPreviousRecordsProvider(recordId)),
        child: Text('Chưa tải được các lần khám trước.', style: muted),
      );
    }
    final page = previous.value;
    if (page == null) return const AppLoadingSkeleton(height: 90);
    return AppDetailSection(
      title: 'Lần khám trước',
      actionLabel: page.total > _preview ? 'Xem tất cả (${page.total})' : null,
      onAction: page.total > _preview
          ? () => context.push('/doctor/records/$recordId/history')
          : null,
      child: page.items.isEmpty
          ? Text('Chưa có lần khám trước do bạn lập hồ sơ.', style: muted)
          : Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (final item in page.items.take(_preview))
                  InkWell(
                    key: Key('doctor-previous-${item.id}'),
                    onTap: () => context.push(
                      '/doctor/appointments/${item.appointmentId}',
                    ),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(
                        vertical: AppSpacing.xs,
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${doctorVisitDate(item)} · ${item.diagnosis ?? 'Chưa ghi chẩn đoán'}',
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: text.bodyMedium,
                          ),
                          if (_attachments(item).isNotEmpty)
                            Text(_attachments(item), style: muted),
                        ],
                      ),
                    ),
                  ),
              ],
            ),
    );
  }
}
