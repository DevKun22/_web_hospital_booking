import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:hospital_booking_mobile/features/notifications/presentation/notification_type_visuals.dart';
import 'package:hospital_booking_mobile/features/appointments/presentation/appointment_status_visuals.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/appointments/application/appointment_device_actions.dart';
import 'package:hospital_booking_mobile/features/appointments/domain/patient_appointment.dart';
import 'package:hospital_booking_mobile/features/appointments/presentation/widgets/appointment_qr_ticket.dart';
import 'package:hospital_booking_mobile/features/notifications/domain/patient_notification.dart';
import 'package:hospital_booking_mobile/core/errors/swallowed_error.dart';

class AppointmentJourneyTimeline extends StatelessWidget {
  const AppointmentJourneyTimeline({super.key, required this.status});

  final PatientAppointmentStatus status;

  @override
  Widget build(BuildContext context) {
    final cancelled =
        status == PatientAppointmentStatus.cancelledByPatient ||
        status == PatientAppointmentStatus.cancelledByDoctor ||
        status == PatientAppointmentStatus.cancelledByAdmin ||
        status == PatientAppointmentStatus.noShow ||
        status == PatientAppointmentStatus.rescheduled;
    final currentIndex = switch (status) {
      PatientAppointmentStatus.pendingOtp ||
      PatientAppointmentStatus.pendingConfirm => 0,
      PatientAppointmentStatus.confirmed => 1,
      PatientAppointmentStatus.checkedIn => 2,
      PatientAppointmentStatus.inProgress => 3,
      PatientAppointmentStatus.completed => 4,
      _ => 0,
    };
    const steps = [
      ('Đặt lịch', Icons.event_available_outlined),
      ('Xác nhận', Icons.verified_outlined),
      ('Tiếp nhận', Icons.qr_code_scanner_outlined),
      ('Khám', Icons.medical_services_outlined),
      ('Khám xong', Icons.task_alt_outlined),
    ];
    return Card(
      margin: EdgeInsets.zero,
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Hành trình lịch khám',
              style: Theme.of(context).textTheme.titleMedium?.copyWith(
                fontWeight: AppFontWeight.strong,
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            if (cancelled)
              AppStatusBadge(
                label: status.label,
                tone: AppStatusTone.danger,
                icon: status.icon,
              )
            else
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  for (var index = 0; index < steps.length; index++)
                    Expanded(
                      child: Column(
                        children: [
                          Row(
                            children: [
                              if (index > 0)
                                Expanded(
                                  child: Container(
                                    height: 2,
                                    color: index <= currentIndex
                                        ? Theme.of(context).colorScheme.primary
                                        : Theme.of(
                                            context,
                                          ).colorScheme.outlineVariant,
                                  ),
                                ),
                              CircleAvatar(
                                radius: 15,
                                backgroundColor: index <= currentIndex
                                    ? Theme.of(context).colorScheme.primary
                                    : Theme.of(
                                        context,
                                      ).colorScheme.surfaceContainerHighest,
                                foregroundColor: index <= currentIndex
                                    ? Theme.of(context).colorScheme.onPrimary
                                    : Theme.of(
                                        context,
                                      ).colorScheme.onSurfaceVariant,
                                child: Icon(steps[index].$2, size: 16),
                              ),
                              if (index < steps.length - 1)
                                Expanded(
                                  child: Container(
                                    height: 2,
                                    color: index < currentIndex
                                        ? Theme.of(context).colorScheme.primary
                                        : Theme.of(
                                            context,
                                          ).colorScheme.outlineVariant,
                                  ),
                                ),
                            ],
                          ),
                          const SizedBox(height: AppSpacing.xs),
                          Text(
                            steps[index].$1,
                            textAlign: TextAlign.center,
                            maxLines: 2,
                            style: Theme.of(context).textTheme.labelSmall
                                ?.copyWith(
                                  fontWeight: index == currentIndex
                                      ? AppFontWeight.strong
                                      : AppFontWeight.medium,
                                ),
                          ),
                        ],
                      ),
                    ),
                ],
              ),
          ],
        ),
      ),
    );
  }
}

class AppointmentVisitActions extends ConsumerWidget {
  const AppointmentVisitActions({super.key, required this.appointment});

  final PatientAppointment appointment;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final payload = ref
        .read(appointmentDeviceActionsProvider)
        .qrPayload(appointment);
    return AppSurfaceCard(
      child: Column(
        children: [
          Text('Vé khám QR', style: text.titleSmall),
          const SizedBox(height: AppSpacing.sm),
          Semantics(
            button: true,
            label: 'Phóng to vé khám QR mã ${appointment.bookingCode}',
            child: ExcludeSemantics(
              child: InkWell(
                key: const Key('appointment-show-qr'),
                borderRadius: BorderRadius.circular(AppRadius.md),
                onTap: () => showAppointmentQrTicket(
                  context,
                  appointment: appointment,
                  payload: payload,
                ),
                child: Container(
                  padding: const EdgeInsets.all(AppSpacing.xs),
                  decoration: BoxDecoration(
                    color: AppPalette.onHero,
                    borderRadius: BorderRadius.circular(AppRadius.md),
                    border: Border.all(color: colors.border),
                  ),
                  child: QrImageView(data: payload, size: 150),
                ),
              ),
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
          SelectableText(
            appointment.bookingCode,
            style: text.titleMedium?.copyWith(
              color: colors.primaryDark,
              letterSpacing: 0.6,
            ),
          ),
          Text(
            'Chạm để phóng to. Đưa mã cho nhân viên tiếp nhận.',
            textAlign: TextAlign.center,
            style: text.bodySmall?.copyWith(color: colors.muted),
          ),
          const SizedBox(height: AppSpacing.sm),
          SizedBox(
            width: double.infinity,
            child: OutlinedButton.icon(
              key: const Key('appointment-add-calendar'),
              onPressed: () => _addToCalendar(context, ref),
              icon: const Icon(Icons.edit_calendar_outlined),
              label: const Text('Thêm vào lịch'),
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _addToCalendar(BuildContext context, WidgetRef ref) async {
    var opened = false;
    try {
      opened = await ref
          .read(appointmentDeviceActionsProvider)
          .addToCalendar(appointment);
    } catch (error) {
      logSwallowedError('appointment_visit_widgets', error);
      opened = false;
    }
    if (!context.mounted) return;
    showAppToast(
      context,
      opened
          ? 'Đã mở lịch thiết bị. Hãy xác nhận lưu và chọn nhắc lịch phù hợp.'
          : 'Không thể mở ứng dụng lịch trên thiết bị này.',
      tone: opened ? AppStatusTone.info : AppStatusTone.danger,
    );
  }
}

class AppointmentNotificationHistoryNotice extends StatelessWidget {
  const AppointmentNotificationHistoryNotice({
    super.key,
    required this.type,
    this.publishedAt,
  });

  final PatientNotificationType type;
  final DateTime? publishedAt;

  @override
  Widget build(BuildContext context) {
    final eventTime = publishedAt == null
        ? null
        : '${formatDateVi(_dateOnly(publishedAt!))} lúc ${_timeOfDay(publishedAt!)}';
    final foreground = type.foreground(context.colors);
    return Container(
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: type.background(context.colors),
        borderRadius: BorderRadius.circular(AppRadius.lg),
        border: Border.all(color: foreground.withValues(alpha: 0.2)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(Icons.history_outlined, color: foreground),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  eventTime == null
                      ? 'Mở từ thông báo: ${type.historyLabel}'
                      : '${type.historyLabel} · $eventTime',
                  style: Theme.of(context).textTheme.titleSmall?.copyWith(
                    color: foreground,
                    fontWeight: AppFontWeight.strong,
                  ),
                ),
                const SizedBox(height: AppSpacing.xxs),
                Text(
                  'Đây là thông báo tại thời điểm được gửi. Thông tin bên dưới là trạng thái mới nhất và có thể đã thay đổi sau đó.',
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                    height: 1.4,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

String _dateOnly(DateTime value) =>
    '${value.year.toString().padLeft(4, '0')}-'
    '${value.month.toString().padLeft(2, '0')}-'
    '${value.day.toString().padLeft(2, '0')}';

String _timeOfDay(DateTime value) =>
    '${value.hour.toString().padLeft(2, '0')}:'
    '${value.minute.toString().padLeft(2, '0')}';

class AppointmentCancellationSheet extends StatefulWidget {
  const AppointmentCancellationSheet({super.key, required this.appointment});

  final PatientAppointment appointment;

  @override
  State<AppointmentCancellationSheet> createState() =>
      _CancellationSheetState();
}

class _CancellationSheetState extends State<AppointmentCancellationSheet> {
  final _reasonController = TextEditingController();
  String? _validationMessage;

  @override
  void dispose() {
    _reasonController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.fromLTRB(
      20,
      16,
      20,
      20 + MediaQuery.viewInsetsOf(context).bottom,
    ),
    child: Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Center(
          child: Container(
            width: 42,
            height: 4,
            decoration: BoxDecoration(
              color: Theme.of(context).colorScheme.outline,
              borderRadius: BorderRadius.circular(AppRadius.pill),
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.lg),
        Text(
          'Xác nhận hủy lịch',
          style: Theme.of(
            context,
          ).textTheme.titleLarge?.copyWith(fontWeight: AppFontWeight.strong),
        ),
        const SizedBox(height: AppSpacing.xs),
        Text(
          'Lịch ${widget.appointment.bookingCode} · ${formatDateVi(widget.appointment.appointmentDate)} lúc ${formatTimeRange(widget.appointment.startTime, widget.appointment.endTime)} sẽ bị hủy và không thể hoàn tác.',
          style: Theme.of(context).textTheme.bodyMedium?.copyWith(
            color: Theme.of(context).colorScheme.onSurfaceVariant,
          ),
        ),
        const SizedBox(height: AppSpacing.md),
        TextField(
          controller: _reasonController,
          autofocus: true,
          minLines: 3,
          maxLines: 5,
          maxLength: 500,
          decoration: InputDecoration(
            labelText: 'Lý do hủy lịch',
            hintText: 'Ví dụ: Tôi có việc đột xuất',
            errorText: _validationMessage,
            alignLabelWithHint: true,
          ),
        ),
        const SizedBox(height: AppSpacing.xs),
        Row(
          children: [
            Expanded(
              child: OutlinedButton(
                onPressed: () => Navigator.pop(context),
                child: const Text('Giữ lịch'),
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: FilledButton(
                style: FilledButton.styleFrom(
                  backgroundColor: Theme.of(context).colorScheme.error,
                  foregroundColor: Theme.of(context).colorScheme.onError,
                ),
                onPressed: () {
                  final value = _reasonController.text.trim();
                  if (value.length < 3) {
                    setState(() {
                      _validationMessage =
                          'Vui lòng nhập lý do có ít nhất 3 ký tự.';
                    });
                    return;
                  }
                  Navigator.pop(context, value);
                },
                child: const Text('Xác nhận hủy'),
              ),
            ),
          ],
        ),
      ],
    ),
  );
}
