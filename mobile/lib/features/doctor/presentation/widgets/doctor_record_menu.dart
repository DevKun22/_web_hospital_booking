import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/widgets/app_dialogs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_records_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_record.dart';

/// Menu ba chấm của chi tiết hồ sơ: lưu trữ (hỏi lại trước khi làm).
class DoctorRecordMenu extends ConsumerWidget {
  const DoctorRecordMenu({required this.record, super.key});

  final DoctorRecord record;

  Future<void> _archive(BuildContext context, WidgetRef ref) async {
    final actions = ref.read(doctorRecordActionsProvider);
    final ok = await showAppConfirmDialog(
      context,
      title: 'Lưu trữ hồ sơ này?',
      message: record.isPublished
          ? 'Người khám sẽ không còn thấy kết quả này. Muốn hiện lại phải công bố lại trên web.'
          : 'Hồ sơ chuyển sang mục Lưu trữ và không sửa được trên ứng dụng. Muốn mở lại phải công bố trên web.',
      confirmLabel: 'Lưu trữ',
      cancelLabel: 'Giữ lại',
      danger: true,
    );
    if (!ok) return;
    try {
      await actions.archive(record.id);
      if (context.mounted) {
        showAppToast(context, 'Đã lưu trữ hồ sơ.', tone: AppStatusTone.success);
      }
    } on ApiException catch (error) {
      if (context.mounted) {
        showAppToast(context, error.message, tone: AppStatusTone.danger);
      }
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) => PopupMenuButton<void>(
    key: const Key('doctor-record-menu'),
    tooltip: 'Thao tác khác',
    icon: const Icon(Icons.more_vert_outlined),
    itemBuilder: (_) => [
      PopupMenuItem<void>(
        onTap: () => unawaited(_archive(context, ref)),
        child: const Text('Lưu trữ hồ sơ'),
      ),
    ],
  );
}
