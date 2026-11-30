import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/formatters/vietnam_time.dart';
import 'package:hospital_booking_mobile/core/widgets/app_dialogs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_load_failure.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_auth_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_schedule_providers.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_schedule.dart';

/// Các yêu cầu đổi lịch đã gửi: trạng thái duyệt, ghi chú của người duyệt, và hủy được khi còn chờ duyệt.
class DoctorRequestsPage extends ConsumerWidget {
  const DoctorRequestsPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final requests = ref.watch(doctorChangeRequestsProvider);
    return RefreshIndicator(
      onRefresh: () => ref.refresh(doctorChangeRequestsProvider.future),
      child: requests.when(
        loading: () => const Padding(
          padding: EdgeInsets.all(AppSpacing.page),
          child: AppLoadingSkeleton(height: 180),
        ),
        error: (error, _) => ListView(
          children: [
            AppLoadFailure(
              inline: true,
              error: error,
              onRetry: () => ref.invalidate(doctorChangeRequestsProvider),
            ),
          ],
        ),
        data: (items) => ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(
            AppSpacing.page,
            AppSpacing.sm,
            AppSpacing.page,
            AppSpacing.xl,
          ),
          children: [
            if (items.isEmpty)
              const AppEmptyState(
                icon: Icons.fact_check_outlined,
                title: 'Chưa có yêu cầu nào',
                message:
                    'Yêu cầu đổi lịch đã gửi sẽ hiện ở đây cùng kết quả duyệt.',
              )
            else
              for (final item in items)
                Padding(
                  padding: const EdgeInsets.only(bottom: AppSpacing.xs),
                  child: _RequestCard(item: item),
                ),
          ],
        ),
      ),
    );
  }
}

class _RequestCard extends ConsumerWidget {
  const _RequestCard({required this.item});

  final ScheduleChangeRequest item;

  Future<void> _cancel(BuildContext context, WidgetRef ref) async {
    final ok = await showAppConfirmDialog(
      context,
      title: 'Hủy yêu cầu?',
      message: 'Yêu cầu chưa duyệt sẽ bị thu hồi.',
      confirmLabel: 'Hủy yêu cầu',
      cancelLabel: 'Giữ lại',
    );
    if (!ok || !context.mounted) return;
    try {
      await ref.read(doctorScheduleActionsProvider).cancelChange(item.id);
      if (context.mounted) {
        showAppToast(context, 'Đã hủy yêu cầu.', tone: AppStatusTone.success);
      }
    } on ApiException catch (error) {
      if (context.mounted) {
        showAppToast(context, error.message, tone: AppStatusTone.danger);
      }
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    final tone = switch (item.status) {
      'APPROVED' => AppStatusTone.success,
      'PENDING' => AppStatusTone.warning,
      _ => AppStatusTone.danger,
    };
    final from = item.effectiveFrom;
    final canRequest =
        ref.watch(doctorAuthControllerProvider).user?.can('schedule.request') ??
        false;
    return AppSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(child: Text(item.summary, style: text.titleSmall)),
              AppStatusBadge(label: item.statusLabel, tone: tone),
            ],
          ),
          if (from != null)
            Text(
              'Áp dụng từ ${formatDateVi(formatApiDate(from))}',
              style: text.bodySmall?.copyWith(color: colors.muted),
            ),
          const SizedBox(height: AppSpacing.xxs),
          Text(
            item.reason,
            style: text.bodyMedium?.copyWith(color: colors.textSoft),
          ),
          if (item.reviewerNote != null) ...[
            const SizedBox(height: AppSpacing.xxs),
            Text(
              'Ý kiến người duyệt: ${item.reviewerNote}',
              style: text.bodySmall?.copyWith(color: colors.muted),
            ),
          ],
          if (item.isPending && canRequest)
            Align(
              alignment: Alignment.centerRight,
              child: TextButton(
                onPressed: () => unawaited(_cancel(context, ref)),
                child: const Text('Hủy yêu cầu'),
              ),
            ),
        ],
      ),
    );
  }
}
