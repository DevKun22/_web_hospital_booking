import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_load_failure.dart';
import 'package:hospital_booking_mobile/core/widgets/app_record_card.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_records_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_previous_records.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_record_card.dart';

/// Danh sách các lần khám trước của người khám trong một hồ sơ; chạm một dòng để mở hồ sơ đó.
class DoctorPreviousRecordsScreen extends ConsumerWidget {
  const DoctorPreviousRecordsScreen({required this.recordId, super.key});

  final String recordId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final previous = ref.watch(doctorPreviousRecordsProvider(recordId));
    final name = ref
        .watch(doctorRecordDetailProvider(recordId))
        .value
        ?.patientName;
    const fallback = '/doctor/records';
    final muted = Theme.of(
      context,
    ).textTheme.bodySmall?.copyWith(color: context.colors.muted);
    return AppRouteBackScope(
      fallbackLocation: fallback,
      child: Scaffold(
        appBar: AppBar(
          leading: const AppRouteBackButton(fallbackLocation: fallback),
          title: const Text('Lần khám trước'),
        ),
        body: previous.when(
          loading: () => const Padding(
            padding: EdgeInsets.all(AppSpacing.page),
            child: AppLoadingSkeleton(height: 220),
          ),
          error: (error, _) => AppLoadFailure(
            error: error,
            title: 'Không tải được các lần khám trước',
            onRetry: () =>
                ref.invalidate(doctorPreviousRecordsProvider(recordId)),
          ),
          data: (page) => RefreshIndicator(
            onRefresh: () =>
                ref.refresh(doctorPreviousRecordsProvider(recordId).future),
            child: ListView.builder(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.all(AppSpacing.page),
              itemCount: page.items.length + 1,
              itemBuilder: (context, index) {
                if (index == 0) {
                  return Padding(
                    padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                    child: Text(
                      [
                        ?name,
                        'chỉ hồ sơ do bạn lập',
                        if (page.total > page.items.length)
                          'hiện ${page.items.length} lần gần nhất',
                      ].join(' · '),
                      style: muted,
                    ),
                  );
                }
                final item = page.items[index - 1];
                return Padding(
                  padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                  child: AppRecordCard(
                    title: doctorVisitDate(item),
                    badge: DoctorRecordBadge(record: item),
                    subtitles: [
                      item.diagnosis ?? 'Chưa ghi chẩn đoán',
                      ?item.treatment,
                    ],
                    onTap: () => context.push(
                      '/doctor/appointments/${item.appointmentId}',
                    ),
                  ),
                );
              },
            ),
          ),
        ),
      ),
    );
  }
}
