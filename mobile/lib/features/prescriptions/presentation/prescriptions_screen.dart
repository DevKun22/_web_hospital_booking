import 'package:hospital_booking_mobile/core/navigation/open_screen.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/prescriptions/application/prescriptions_controller.dart';
import 'package:hospital_booking_mobile/features/prescriptions/domain/patient_prescription.dart';
import 'package:hospital_booking_mobile/features/prescriptions/presentation/widgets/prescription_row.dart';

class PrescriptionsScreen extends ConsumerWidget {
  const PrescriptionsScreen({this.visitId, super.key});

  /// Mở từ một lần khám: chỉ hiện đơn của lần khám đó, kèm lối xem tất cả.
  final String? visitId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(prescriptionsControllerProvider);
    final controller = ref.read(prescriptionsControllerProvider.notifier);
    final all = PrescriptionVisit.group(state.items);
    final only = all.where((visit) => visit.appointmentId == visitId).toList();
    final visits = only.isEmpty ? all : only;
    return Scaffold(
      appBar: AppBar(
        leading: const AppRouteBackButton(fallbackLocation: '/profile'),
        title: const Text('Đơn thuốc'),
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
            ? const _PrescriptionsLoading()
            : !state.hasItems && state.error != null
            ? AppListErrorState(
                title: 'Chưa tải được đơn thuốc',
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
                          Text(
                            'Dùng đúng liều bác sĩ ghi, không tự dùng lại đơn cũ.',
                            style: Theme.of(context).textTheme.bodySmall,
                          ),
                          if (only.isNotEmpty)
                            Align(
                              alignment: Alignment.centerLeft,
                              child: TextButton(
                                key: const Key('prescriptions-show-all'),
                                onPressed: () =>
                                    context.pushReplacement('/prescriptions'),
                                child: const Text('Xem tất cả đơn thuốc'),
                              ),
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
                          icon: Icons.medication_outlined,
                          title: 'Chưa có đơn thuốc',
                          message:
                              'Đơn thuốc sẽ xuất hiện sau khi bác sĩ phát hành trên hệ thống.',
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
                          itemCount: visits.length,
                          separatorBuilder: (_, _) =>
                              const SizedBox(height: AppSpacing.sm),
                          itemBuilder: (context, index) =>
                              _VisitCard(visit: visits[index]),
                        ),
                      ),
                    if (state.hasNextPage && only.isEmpty)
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
                                  : 'Xem thêm lần khám',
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

/// Một lần khám: đầu thẻ là lịch khám, bên trong là mọi đơn thuốc của lịch đó.
class _VisitCard extends StatelessWidget {
  const _VisitCard({required this.visit});

  final PrescriptionVisit visit;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final first = visit.first;
    return Material(
      key: Key('prescription-visit-${visit.appointmentId}'),
      color: colors.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppRadius.lg),
        side: BorderSide(color: colors.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          ColoredBox(
            color: colors.primarySoft,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.md,
                AppSpacing.sm,
                AppSpacing.md,
                AppSpacing.xxs,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Lịch khám ${formatDateVi(first.appointmentDate)} · ${formatTimeShort(first.startTime)}',
                    style: text.titleSmall,
                  ),
                  if (first.isDependentPrescription &&
                      first.patientName != null)
                    Text(
                      'Khám cho ${first.patientName}',
                      style: text.bodySmall,
                    ),
                  Wrap(
                    spacing: AppSpacing.sm,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      Text(
                        '${first.doctorName} · ${visit.prescriptions.length} đơn',
                        style: text.bodySmall,
                      ),
                      TextButton(
                        key: Key('open-visit-${visit.appointmentId}'),
                        onPressed: () => openScreen(
                          GoRouter.of(context),
                          '/appointments/${visit.appointmentId}',
                        ),
                        child: const Text('Xem lịch'),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
          for (final (index, prescription) in visit.prescriptions.indexed) ...[
            if (index > 0) const Divider(height: 1),
            PrescriptionRow(prescription: prescription),
          ],
        ],
      ),
    );
  }
}

class _PrescriptionsLoading extends StatelessWidget {
  const _PrescriptionsLoading();

  @override
  Widget build(BuildContext context) => ListView.separated(
    padding: const EdgeInsets.all(AppSpacing.md),
    itemCount: 4,
    separatorBuilder: (_, _) => const SizedBox(height: AppSpacing.sm),
    itemBuilder: (_, _) => const AppLoadingSkeleton(height: 210),
  );
}
