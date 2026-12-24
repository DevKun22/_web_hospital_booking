import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/widgets/app_dialogs.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_records_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_record.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_action_guard.dart';

/// Hỏi lại rồi công bố hồ sơ cho người khám; dùng chung cho danh sách hồ sơ và ca khám.
Future<void> publishDoctorRecord(
  BuildContext context,
  WidgetRef ref,
  DoctorRecord record,
) async {
  final actions = ref.read(doctorRecordActionsProvider);
  final missing = record.missingLabel;
  final ok = await showAppConfirmDialog(
    context,
    title: 'Công bố hồ sơ?',
    message:
        '${missing == null ? '' : 'Còn thiếu: $missing. '}Người khám sẽ nhận được thông báo và xem được hồ sơ ngay.',
    confirmLabel: 'Công bố',
  );
  if (!ok || !context.mounted) return;
  await runDoctorAction(
    context,
    () => actions.publish(record.id),
    'Đã công bố hồ sơ cho người khám.',
  );
}
