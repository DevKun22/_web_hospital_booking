import 'package:hospital_booking_mobile/core/formatters/health_insurance.dart';
import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/features/appointments/presentation/appointment_status_visuals.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/appointments/domain/appointment_guide.dart';
import 'package:hospital_booking_mobile/features/appointments/domain/patient_appointment.dart';

class AppointmentStatusHeader extends StatelessWidget {
  const AppointmentStatusHeader({super.key, required this.appointment});

  final PatientAppointment appointment;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final tone = appointment.statusTone;
    final background = switch (tone) {
      AppStatusTone.success => colors.successContainer,
      AppStatusTone.warning => colors.warningContainer,
      AppStatusTone.danger => colors.dangerContainer,
      _ => colors.infoContainer,
    };
    final foreground = switch (tone) {
      AppStatusTone.success => colors.success,
      AppStatusTone.warning => colors.warning,
      AppStatusTone.danger => colors.danger,
      _ => colors.info,
    };
    return Container(
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(AppRadius.lg),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 40,
            height: 40,
            decoration: BoxDecoration(
              color: colors.surface,
              shape: BoxShape.circle,
            ),
            child: Icon(appointment.statusIcon, color: foreground),
          ),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  appointment.statusLabel,
                  style: text.titleSmall?.copyWith(color: foreground),
                ),
                const SizedBox(height: AppSpacing.hair),
                for (final line in [
                  // Khám xong thì ngày giờ, bác sĩ gói gọn ở đây, không cần thẻ thông tin riêng.
                  if (appointment.status ==
                      PatientAppointmentStatus.completed) ...[
                    '${formatDateVi(appointment.appointmentDate)} · ${formatTimeRange(appointment.startTime, appointment.endTime)}',
                    if (appointment.patientName.isNotEmpty)
                      'Khám cho ${appointment.patientName}',
                    [
                      appointment.doctorName,
                      appointment.careUnit,
                    ].where((part) => part.isNotEmpty).join(' · '),
                    ?appointment.facilityName,
                  ],
                  ?appointment.guide?.message,
                ])
                  Text(
                    line,
                    style: text.bodySmall?.copyWith(color: colors.ink),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class AppointmentInformationCard extends StatelessWidget {
  const AppointmentInformationCard({super.key, required this.appointment});

  final PatientAppointment appointment;

  @override
  Widget build(BuildContext context) => AppointmentInfoCard(
    title: 'Thông tin lịch khám',
    icon: Icons.event_note_outlined,
    children: [
      _DetailRow(
        icon: appointment.isDependentBooking
            ? Icons.family_restroom_outlined
            : Icons.person_outline_outlined,
        label: 'Người đến khám',
        value: appointment.patientName.isEmpty
            ? 'Đang cập nhật'
            : appointment.patientName,
      ),
      _DetailRow(
        icon: Icons.calendar_today_outlined,
        label: 'Ngày khám',
        value: formatDateVi(appointment.appointmentDate),
      ),
      _DetailRow(
        icon: Icons.schedule_outlined,
        label: 'Khung giờ',
        value: formatTimeRange(appointment.startTime, appointment.endTime),
      ),
      if (appointment.facilityName != null)
        _DetailRow(
          icon: Icons.place_outlined,
          label: 'Nơi khám',
          value: appointment.facilityAddress == null
              ? appointment.facilityName!
              : '${appointment.facilityName}, ${appointment.facilityAddress}',
        ),
      _DetailRow(
        icon: Icons.medical_services_outlined,
        label: 'Bác sĩ',
        value: appointment.doctorName.isEmpty
            ? 'Đang cập nhật'
            : appointment.doctorName,
      ),
      if (distinctSpecialization(
            appointment.specialization,
            appointment.careUnit,
          ) !=
          null)
        _DetailRow(
          icon: Icons.workspace_premium_outlined,
          label: 'Chuyên môn',
          value: appointment.specialization!,
        ),
      if (appointment.hasBhyt &&
          appointment.guide?.phase != AppointmentPhase.closed &&
          (appointment.guide?.phase != AppointmentPhase.done ||
              const {
                'VERIFIED',
                'REJECTED',
              }.contains(appointment.insuranceStatus)))
        _DetailRow(
          icon: Icons.health_and_safety_outlined,
          label: 'Thẻ BHYT',
          value: patientInsuranceText(
            appointment.insuranceStatus,
            appointment.insuranceRejectReason,
          ),
        ),
      _DetailRow(
        icon: Icons.local_hospital_outlined,
        label: appointment.packageName == null ? 'Chuyên khoa' : 'Gói khám',
        value: appointment.careUnit.isEmpty
            ? 'Đang cập nhật'
            : appointment.careUnit,
        showDivider: false,
      ),
    ],
  );
}

class AppointmentPriceInformation extends StatelessWidget {
  const AppointmentPriceInformation({super.key, required this.appointment});

  final PatientAppointment appointment;

  @override
  Widget build(BuildContext context) => AppointmentInfoCard(
    title: 'Chi phí dự kiến',
    icon: Icons.payments_outlined,
    children: [
      if (appointment.estimatedPrice > 0)
        _PriceRow(
          label: 'Phí khám',
          value: formatVnd(appointment.estimatedPrice),
        ),
      if (appointment.serviceFee > 0)
        _PriceRow(
          label: 'Phí dịch vụ',
          value: formatVnd(appointment.serviceFee),
        ),
      if (appointment.bhytDiscount > 0)
        _PriceRow(
          label: 'Hỗ trợ BHYT',
          value: '-${formatVnd(appointment.bhytDiscount)}',
        ),
      _PriceRow(
        label: 'Tạm tính',
        value: formatVnd(appointment.finalAmount),
        emphasized: true,
      ),
      const SizedBox(height: AppSpacing.xs),
      Text(
        'Số tiền có thể thay đổi theo chỉ định thực tế tại cơ sở khám.',
        style: Theme.of(context).textTheme.bodySmall?.copyWith(
          color: Theme.of(context).colorScheme.onSurfaceVariant,
        ),
      ),
    ],
  );
}

class AppointmentInfoCard extends StatelessWidget {
  const AppointmentInfoCard({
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
          const SizedBox(height: AppSpacing.md),
          ...children,
        ],
      ),
    ),
  );
}

class _DetailRow extends StatelessWidget {
  const _DetailRow({
    required this.icon,
    required this.label,
    required this.value,
    this.showDivider = true,
  });

  final IconData icon;
  final String label;
  final String value;
  final bool showDivider;

  @override
  Widget build(BuildContext context) => Column(
    children: [
      Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(
            icon,
            size: 20,
            color: Theme.of(context).colorScheme.onSurfaceVariant,
          ),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                ),
                const SizedBox(height: AppSpacing.hair),
                Text(value, style: Theme.of(context).textTheme.bodyMedium),
              ],
            ),
          ),
        ],
      ),
      if (showDivider) ...[
        const SizedBox(height: AppSpacing.xs),
        const Divider(height: 1),
        const SizedBox(height: AppSpacing.xs),
      ],
    ],
  );
}

class _PriceRow extends StatelessWidget {
  const _PriceRow({
    required this.label,
    required this.value,
    this.emphasized = false,
  });

  final String label;
  final String value;
  final bool emphasized;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: AppSpacing.sm),
    child: Row(
      children: [
        Expanded(child: Text(label)),
        Text(
          value,
          style: Theme.of(context).textTheme.bodyLarge?.copyWith(
            color: emphasized ? Theme.of(context).colorScheme.primary : null,
            fontWeight: emphasized
                ? AppFontWeight.strong
                : AppFontWeight.strong,
          ),
        ),
      ],
    ),
  );
}

class AppointmentDetailLoading extends StatelessWidget {
  const AppointmentDetailLoading({super.key});

  @override
  Widget build(BuildContext context) => ListView(
    padding: const EdgeInsets.all(AppSpacing.md),
    children: const [
      AppLoadingSkeleton(height: 140),
      SizedBox(height: AppSpacing.md),
      AppLoadingSkeleton(height: 330),
      SizedBox(height: AppSpacing.md),
      AppLoadingSkeleton(height: 180),
    ],
  );
}
