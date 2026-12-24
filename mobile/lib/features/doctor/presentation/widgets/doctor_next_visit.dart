import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_appointments_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_auth_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_appointment.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_action_guard.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_appointment_card.dart';

/// Thẻ "Người tiếp theo" ở đầu Lịch khám: bấm một lần là bắt đầu khám và vào thẳng ca khám.
class DoctorNextVisit extends ConsumerStatefulWidget {
  const DoctorNextVisit({required this.item, super.key});

  final DoctorAppointment item;

  @override
  ConsumerState<DoctorNextVisit> createState() => _DoctorNextVisitState();
}

class _DoctorNextVisitState extends ConsumerState<DoctorNextVisit> {
  bool _busy = false;

  void _open() =>
      unawaited(context.push('/doctor/appointments/${widget.item.id}'));

  Future<void> _start() async {
    setState(() => _busy = true);
    final router = GoRouter.of(context);
    final id = widget.item.id;
    final started = await runDoctorAction(
      context,
      () => ref.read(doctorAppointmentActionsProvider).start(id),
      'Đã bắt đầu khám.',
    );
    if (started) unawaited(router.push('/doctor/appointments/$id'));
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final item = widget.item;
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    final canStart =
        item.canStart &&
        (ref
                .watch(doctorAuthControllerProvider)
                .user
                ?.can('appointment.exam_start') ??
            false);
    return AppSurfaceCard(
      key: const Key('doctor-next-visit'),
      onTap: _open,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: AppSpacing.xs,
            runSpacing: AppSpacing.xxs,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Text(
                'Người tiếp theo',
                style: text.labelMedium?.copyWith(color: colors.primary),
              ),
              DoctorStatusBadge(item: item),
            ],
          ),
          const SizedBox(height: AppSpacing.xs),
          Text(item.patientName, style: text.titleLarge),
          Text(
            ['${item.startTime} - ${item.endTime}', ?item.reason].join(' · '),
            style: text.bodyMedium?.copyWith(color: colors.textSoft),
          ),
          const SizedBox(height: AppSpacing.sm),
          if (canStart)
            AppPrimaryButton(
              label: 'Bắt đầu khám',
              icon: Icons.play_arrow_outlined,
              loading: _busy,
              onPressed: _busy ? null : () => unawaited(_start()),
            )
          else if (item.canComplete)
            AppPrimaryButton(
              label: 'Khám tiếp',
              icon: Icons.edit_note_outlined,
              onPressed: _open,
            )
          else
            Text(
              'Chờ lễ tân tiếp nhận khi người khám đến.',
              style: text.bodySmall?.copyWith(color: colors.muted),
            ),
        ],
      ),
    );
  }
}
