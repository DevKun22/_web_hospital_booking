import 'package:hospital_booking_mobile/core/widgets/related_links_section.dart';
import 'package:hospital_booking_mobile/core/widgets/app_load_failure.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:hospital_booking_mobile/core/widgets/app_detail.dart';
import 'package:hospital_booking_mobile/features/appointments/presentation/widgets/appointment_review_tab.dart';
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:hospital_booking_mobile/core/widgets/app_sheet.dart';
import 'package:hospital_booking_mobile/features/appointments/presentation/widgets/appointment_reschedule_sheet.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:go_router/go_router.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/features/appointments/application/appointments_controller.dart';
import 'package:hospital_booking_mobile/features/appointments/domain/patient_appointment.dart';
import 'package:hospital_booking_mobile/features/appointments/presentation/widgets/appointment_preparation_card.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_controller.dart';
import 'package:hospital_booking_mobile/features/notifications/domain/patient_notification.dart';
import 'package:hospital_booking_mobile/features/appointments/presentation/widgets/appointment_detail_sections.dart';
import 'package:hospital_booking_mobile/features/appointments/presentation/widgets/appointment_visit_widgets.dart';

class AppointmentDetailScreen extends ConsumerWidget {
  const AppointmentDetailScreen({
    required this.appointmentId,
    this.notificationType,
    this.notificationPublishedAt,
    super.key,
  });

  final String appointmentId;
  final PatientNotificationType? notificationType;
  final DateTime? notificationPublishedAt;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final detail = ref.watch(appointmentDetailProvider(appointmentId));
    final listState = ref.watch(appointmentsControllerProvider);
    final userId = ref.watch(
      authControllerProvider.select((state) => state.user?.id),
    );
    final isCancelling = listState.busyItemId == appointmentId;

    return Scaffold(
      appBar: AppBar(
        leading: const AppRouteBackButton(
          fallbackLocation: '/appointment-list',
        ),
        title: const Text('Chi tiết lịch khám'),
        actions: [
          IconButton(
            tooltip: 'Làm mới',
            onPressed: () =>
                ref.invalidate(appointmentDetailProvider(appointmentId)),
            icon: const Icon(Icons.refresh_outlined),
          ),
        ],
      ),
      body: SafeArea(
        child: detail.when(
          loading: () => const AppointmentDetailLoading(),
          error: (error, _) => AppLoadFailure(
            error: error,
            title: 'Không tải được lịch khám',
            onRetry: () =>
                ref.invalidate(appointmentDetailProvider(appointmentId)),
          ),
          data: (appointment) {
            Future<void> refresh() async {
              ref.invalidate(appointmentDetailProvider(appointmentId));
              await ref.read(appointmentDetailProvider(appointmentId).future);
            }

            final completed =
                appointment.status == PatientAppointmentStatus.completed;
            final details = <Widget>[
              AppointmentStatusHeader(appointment: appointment),
              if (_supportsVisitActions(appointment.status)) ...[
                const SizedBox(height: AppSpacing.sm),
                AppointmentVisitActions(appointment: appointment),
              ],
              if (notificationType != null) ...[
                const SizedBox(height: AppSpacing.md),
                AppointmentNotificationHistoryNotice(
                  type: notificationType!,
                  publishedAt: notificationPublishedAt,
                ),
              ],
              if (listState.error != null) ...[
                const SizedBox(height: AppSpacing.md),
                AppErrorBanner(
                  error: listState.error!,
                  onDismiss: ref
                      .read(appointmentsControllerProvider.notifier)
                      .dismissError,
                ),
              ],
              const SizedBox(height: AppSpacing.md),
              VisitTodosSection(related: appointment.related),
              RelatedLinksSection(
                related: appointment.related,
                current: RelatedScreen.appointment,
              ),
              if (!completed) ...[
                const SizedBox(height: AppSpacing.md),
                AppointmentJourneyTimeline(status: appointment.status),
                const SizedBox(height: AppSpacing.md),
                AppointmentInformationCard(appointment: appointment),
              ],
              if (userId != null &&
                  AppointmentPreparationCard.supports(appointment.status)) ...[
                const SizedBox(height: AppSpacing.md),
                AppointmentPreparationCard(
                  key: ValueKey('preparation-${appointment.id}'),
                  userId: userId,
                  appointment: appointment,
                ),
              ],
              // Có hóa đơn thì số tiền thật nằm ở "Hồ sơ lần khám".
              if (appointment.related?.invoiceId == null) ...[
                const SizedBox(height: AppSpacing.md),
                AppointmentPriceInformation(appointment: appointment),
              ],
              if (appointment.reason != null) ...[
                const SizedBox(height: AppSpacing.md),
                AppointmentInfoCard(
                  title: 'Lý do khám',
                  icon: Icons.notes_outlined,
                  children: [Text(appointment.reason!)],
                ),
              ],
              if (appointment.cancelledReason != null) ...[
                const SizedBox(height: AppSpacing.md),
                AppointmentInfoCard(
                  title: 'Thông tin hủy lịch',
                  icon: Icons.cancel_outlined,
                  children: [Text(appointment.cancelledReason!)],
                ),
              ],
              ...switch (appointment.rescheduleAt(DateTime.now())) {
                RescheduleAvailability.open => [
                  const SizedBox(height: AppSpacing.lg),
                  FilledButton.icon(
                    key: const Key('appointment-reschedule'),
                    onPressed: () =>
                        unawaited(_reschedule(context, appointment)),
                    icon: const Icon(Icons.edit_calendar_outlined),
                    label: const Text('Đổi lịch'),
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Text(
                    'Còn đổi được ${appointment.rescheduleRemaining} lần, trước ${formatDateTimeVi(appointment.rescheduleDeadline!)}.',
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                ],
                RescheduleAvailability.expired ||
                RescheduleAvailability.used => [
                  const SizedBox(height: AppSpacing.lg),
                  Text(
                    'Không tự đổi giờ được nữa. Liên hệ cơ sở khám nếu cần đổi.',
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                ],
                RescheduleAvailability.none => const <Widget>[],
              },
              if (appointment.canCancel) ...[
                const SizedBox(height: AppSpacing.lg),
                OutlinedButton.icon(
                  style: OutlinedButton.styleFrom(
                    foregroundColor: Theme.of(context).colorScheme.error,
                  ),
                  onPressed: isCancelling
                      ? null
                      : () => _requestCancellation(context, ref, appointment),
                  icon: isCancelling
                      ? const SizedBox.square(
                          dimension: 18,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.event_busy_outlined),
                  label: Text(
                    isCancelling ? 'Đang hủy lịch…' : 'Yêu cầu hủy lịch',
                  ),
                ),
              ],
            ];
            // Khám xong mới đánh giá được: khi đó màn chia hai tab.
            if (completed) {
              return AppDetailTabbedBody(
                keyPrefix: 'appointment',
                header: const SizedBox.shrink(),
                tabs: [
                  AppDetailTab(
                    id: 'info',
                    label: 'Thông tin',
                    children: details,
                  ),
                  AppDetailTab(
                    id: 'review',
                    label: 'Đánh giá',
                    children: [
                      AppointmentReviewTab(appointmentId: appointment.id),
                    ],
                  ),
                ],
              );
            }
            return RefreshIndicator(
              onRefresh: refresh,
              child: ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.md,
                  AppSpacing.xs,
                  AppSpacing.md,
                  AppSpacing.xxl,
                ),
                children: details,
              ),
            );
          },
        ),
      ),
    );
  }

  Future<void> _reschedule(
    BuildContext context,
    PatientAppointment appointment,
  ) async {
    final newId = await showRescheduleSheet(context, appointment);
    if (newId == null || !context.mounted) return;
    context.pushReplacement('/appointments/$newId');
  }

  Future<void> _requestCancellation(
    BuildContext context,
    WidgetRef ref,
    PatientAppointment appointment,
  ) async {
    final reason = await _showCancellationSheet(context, appointment);
    if (reason == null || !context.mounted) return;
    final succeeded = await ref
        .read(appointmentsControllerProvider.notifier)
        .cancel(id: appointment.id, reason: reason);
    if (!context.mounted) return;
    if (!succeeded) return;
    showAppToast(
      context,
      'Đã hủy lịch. Khung giờ có thể được mở lại cho người khác.',
      tone: AppStatusTone.success,
    );
  }

  Future<String?> _showCancellationSheet(
    BuildContext context,
    PatientAppointment appointment,
  ) => showAppSheet<String>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => AppointmentCancellationSheet(appointment: appointment),
  );
}

bool _supportsVisitActions(PatientAppointmentStatus status) => switch (status) {
  PatientAppointmentStatus.pendingConfirm ||
  PatientAppointmentStatus.confirmed => true,
  _ => false,
};
