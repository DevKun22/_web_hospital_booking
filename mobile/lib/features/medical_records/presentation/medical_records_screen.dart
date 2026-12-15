import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_record_card.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/medical_records/application/medical_records_controller.dart';
import 'package:hospital_booking_mobile/features/medical_records/domain/patient_medical_record.dart';

class MedicalRecordsScreen extends ConsumerWidget {
  const MedicalRecordsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(medicalRecordsControllerProvider);
    final controller = ref.read(medicalRecordsControllerProvider.notifier);

    return Scaffold(
      appBar: AppBar(
        leading: Navigator.of(context).canPop()
            ? null
            : IconButton(
                tooltip: 'Trang chủ',
                onPressed: () => context.go('/home'),
                icon: const Icon(Icons.home_outlined),
              ),
        title: const Text('Kết quả khám'),
        actions: [
          IconButton(
            tooltip: 'Làm mới',
            onPressed: state.isRefreshing ? null : controller.refresh,
            icon: const Icon(Icons.refresh_outlined),
          ),
        ],
      ),
      body: SafeArea(
        child: (state.isInitialLoading || state.isRefreshing) && !state.hasItems
            ? const _MedicalRecordsLoading()
            : !state.hasItems && state.error != null
            ? AppListErrorState(
                title: 'Chưa tải được kết quả khám',
                message: state.error!.message,
                onRetry: controller.refresh,
              )
            : RefreshIndicator(
                onRefresh: controller.refresh,
                child: CustomScrollView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  slivers: [
                    SliverPadding(
                      padding: const EdgeInsets.fromLTRB(
                        AppSpacing.md,
                        AppSpacing.xs,
                        AppSpacing.md,
                        AppSpacing.md,
                      ),
                      sliver: SliverList.list(
                        children: [
                          AppGradientOverviewCard(
                            icon: Icons.folder_shared_outlined,
                            title: '${state.total} hồ sơ đã công bố',
                            subtitle: state.items.length < state.total
                                ? 'Đang hiển thị ${state.items.length} kết quả gần nhất'
                                : 'Dữ liệu được bảo vệ theo tài khoản người khám',
                          ),
                          if (state.error != null) ...[
                            const SizedBox(height: AppSpacing.md),
                            AppErrorBanner(
                              error: state.error!,
                              onDismiss: controller.dismissError,
                              onRetry: state.isRefreshing
                                  ? null
                                  : controller.refresh,
                            ),
                          ],
                          if (state.isRefreshing) ...[
                            const SizedBox(height: AppSpacing.sm),
                            const LinearProgressIndicator(minHeight: 2),
                          ],
                        ],
                      ),
                    ),
                    if (!state.hasItems)
                      const SliverFillRemaining(
                        hasScrollBody: false,
                        child: AppEmptyState(
                          icon: Icons.folder_open_outlined,
                          title: 'Chưa có kết quả khám',
                          message:
                              'Kết quả sẽ xuất hiện tại đây sau khi bác sĩ hoàn tất và cơ sở khám công bố hồ sơ.',
                        ),
                      )
                    else
                      SliverPadding(
                        padding: const EdgeInsets.fromLTRB(
                          AppSpacing.md,
                          0,
                          AppSpacing.md,
                          AppSpacing.lg,
                        ),
                        sliver: SliverList.separated(
                          itemCount: state.items.length,
                          separatorBuilder: (_, _) =>
                              const SizedBox(height: AppSpacing.sm),
                          itemBuilder: (context, index) {
                            final record = state.items[index];
                            return _MedicalRecordCard(
                              record: record,
                              onTap: () =>
                                  context.push('/medical-records/${record.id}'),
                            );
                          },
                        ),
                      ),
                    if (state.hasNextPage)
                      SliverPadding(
                        padding: const EdgeInsets.fromLTRB(
                          AppSpacing.md,
                          0,
                          AppSpacing.md,
                          AppSpacing.xxl,
                        ),
                        sliver: SliverToBoxAdapter(
                          child: OutlinedButton.icon(
                            onPressed: state.isLoadingMore
                                ? null
                                : controller.loadMore,
                            icon: state.isLoadingMore
                                ? const SizedBox.square(
                                    dimension: 18,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                    ),
                                  )
                                : const Icon(Icons.expand_more_outlined),
                            label: Text(
                              state.isLoadingMore
                                  ? 'Đang tải thêm…'
                                  : 'Xem thêm kết quả',
                            ),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
      ),
    );
  }
}

class _MedicalRecordCard extends StatelessWidget {
  const _MedicalRecordCard({required this.record, required this.onTap});

  final PatientMedicalRecord record;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => AppRecordCard(
    onTap: onTap,
    badge: const AppStatusBadge(
      label: 'Đã công bố',
      tone: AppStatusTone.success,
      icon: Icons.verified_outlined,
    ),
    code: record.recordCode,
    title: record.diagnosis ?? 'Kết quả khám đã được công bố',
    subtitles: [
      record.doctorName.isEmpty ? 'Bác sĩ phụ trách' : record.doctorName,
      if (record.careUnit.isNotEmpty) record.careUnit,
    ],
    meta: [
      if (record.isDependentRecord && record.patientName != null)
        AppRecordMeta(
          Icons.family_restroom_outlined,
          'Người khám: ${record.patientName}',
        ),
    ],
    footer: AppRecordFooter(
      icon: Icons.calendar_today_outlined,
      label:
          '${formatDateVi(record.appointmentDate)} · ${formatTimeRange(record.startTime, record.endTime)}',
      trailing: record.resultFile.available || record.labResults.isNotEmpty
          ? Icon(
              Icons.attach_file_outlined,
              size: AppIconSize.md,
              color: context.colors.primaryDark,
            )
          : null,
    ),
  );
}

class _MedicalRecordsLoading extends StatelessWidget {
  const _MedicalRecordsLoading();

  @override
  Widget build(BuildContext context) => ListView.separated(
    padding: const EdgeInsets.all(AppSpacing.md),
    itemCount: 4,
    separatorBuilder: (_, _) => const SizedBox(height: AppSpacing.sm),
    itemBuilder: (_, index) =>
        AppLoadingSkeleton(height: index == 0 ? 112 : 210),
  );
}
