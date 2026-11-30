import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';

/// Chạy một thao tác ghi của bác sĩ: thành công thì báo [done] bằng toast, máy chủ từ chối (hết quyền, đơn đã đổi trạng
/// thái...) thì báo lý do bằng toast để bác sĩ không mất ngữ cảnh đang xem. Trả true khi thành công.
Future<bool> runDoctorAction(
  BuildContext context,
  Future<void> Function() action,
  String done,
) async {
  try {
    await action();
    if (context.mounted) {
      showAppToast(context, done, tone: AppStatusTone.success);
    }
    return true;
  } on ApiException catch (error) {
    if (context.mounted) {
      showAppToast(context, error.message, tone: AppStatusTone.danger);
    }
    return false;
  }
}
