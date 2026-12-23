import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/core/widgets/app_retry_button.dart';
import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/network/connection_status.dart';
import 'package:hospital_booking_mobile/core/widgets/app_result_view.dart';

/// Khối "Không tải được" dùng chung cho màn toàn trang khi lần tải đầu hỏng: một kiểu, một nút "Thử lại".
/// Lỗi đường truyền dùng tông cảnh báo và biểu tượng mất mạng; các provider dùng `reloadOnReconnect` tự tải lại khi có mạng.
class AppLoadFailure extends StatelessWidget {
  const AppLoadFailure({
    required this.error,
    required this.onRetry,
    super.key,
    this.title,
    this.inline = false,
  });

  /// Lỗi bất kỳ: chỉ [ApiException] có thông điệp riêng, còn lại dùng câu chung.
  final Object error;
  final VoidCallback onRetry;
  final String? title;

  /// Đặt trong danh sách cuộn (chiều cao không giới hạn): cho khối chiều cao cố định thay vì chiếm cả màn.
  final bool inline;

  @override
  Widget build(BuildContext context) {
    final api = error is ApiException ? error as ApiException : null;
    final connection = api?.isConnectionIssue ?? false;
    final limited = api?.kind == ApiErrorKind.rateLimited;
    final view = AppResultView(
      tone: connection ? AppStatusTone.warning : AppStatusTone.danger,
      icon: connection ? Icons.wifi_off_outlined : null,
      title:
          title ??
          (connection
              ? 'Mất kết nối'
              : limited
              ? 'Bạn thao tác quá nhanh'
              : 'Không tải được'),
      message: api?.message ?? 'Đã xảy ra lỗi. Vui lòng thử lại.',
      actions: [
        AppRetryButton(
          waitSeconds: limited ? api?.retryAfterSeconds : null,
          onPressed: onRetry,
        ),
      ],
    );
    return inline ? SizedBox(height: 380, child: view) : view;
  }
}
