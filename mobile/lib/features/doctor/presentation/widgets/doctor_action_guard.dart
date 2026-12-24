import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/widgets/app_dialogs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';

/// Chạy một thao tác ghi của bác sĩ: thành công thì báo [done] bằng toast, máy chủ từ chối (hết quyền, đơn đã đổi trạng
/// thái...) thì báo lý do bằng toast để bác sĩ không mất ngữ cảnh đang xem. [action] trả false là bác sĩ chọn dừng.
/// Trả true khi thành công.
Future<bool> runDoctorAction(
  BuildContext context,
  Future<Object?> Function() action,
  String done,
) async {
  try {
    if (await action() == false) return false;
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

/// Gửi thao tác có phát hành đơn. Kho không đủ thì hỏi bác sĩ; đồng ý thì gửi lại kèm xác nhận để phần thiếu chuyển sang
/// người khám tự mua. Trả false khi bác sĩ chọn dừng.
Future<bool> sendWithStockCheck(
  BuildContext context,
  Future<void> Function(bool acknowledgeShortage) send, {
  required String confirmLabel,
}) async {
  try {
    await send(false);
    return true;
  } on ApiException catch (error) {
    if (error.code != 'STOCK_SHORT_ACK_REQUIRED' || !context.mounted) rethrow;
    final agreed = await showAppConfirmDialog(
      context,
      title: 'Kho không đủ thuốc',
      message: error.message,
      confirmLabel: confirmLabel,
      cancelLabel: 'Xem lại đơn',
    );
    if (agreed) await send(true);
    return agreed;
  }
}
