import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/network/connection_status.dart';

/// Lỗi gọi API trong màn. Lỗi đường truyền dùng tông cảnh báo, kèm nút thử lại, và tự mất khi mạng
/// đã trở lại (dải [AppConnectionOverlay] lo thông báo chung); lỗi khác giữ tông lỗi và nút đóng.
class AppErrorBanner extends ConsumerWidget {
  const AppErrorBanner({
    super.key,
    required this.error,
    this.onDismiss,
    this.onRetry,
  });

  final ApiException error;
  final VoidCallback? onDismiss;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final connection = error.isConnectionIssue;
    if (connection && ref.watch(connectionStatusProvider).online) {
      return const SizedBox.shrink();
    }
    final colors = context.colors;
    final foreground = connection
        ? colors.warning
        : Theme.of(context).colorScheme.onErrorContainer;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(AppSpacing.sm),
      decoration: BoxDecoration(
        color: connection
            ? colors.warningContainer
            : Theme.of(context).colorScheme.errorContainer,
        borderRadius: BorderRadius.circular(AppRadius.md),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Text(
                  error.message,
                  style: TextStyle(
                    color: foreground,
                    fontWeight: AppFontWeight.strong,
                  ),
                ),
              ),
              if (connection && onRetry != null)
                TextButton(
                  onPressed: onRetry,
                  style: TextButton.styleFrom(
                    foregroundColor: foreground,
                    visualDensity: VisualDensity.compact,
                  ),
                  child: const Text('Thử lại'),
                )
              else if (onDismiss != null) ...[
                const SizedBox(width: AppSpacing.xs),
                IconButton(
                  visualDensity: VisualDensity.compact,
                  padding: EdgeInsets.zero,
                  constraints: const BoxConstraints.tightFor(
                    width: 32,
                    height: 32,
                  ),
                  onPressed: onDismiss,
                  tooltip: 'Đóng thông báo',
                  icon: const Icon(Icons.close_outlined, size: 20),
                ),
              ],
            ],
          ),
          if (error.requestId != null) ...[
            const SizedBox(height: AppSpacing.xxs),
            Text(
              'Mã hỗ trợ: ${error.requestId}',
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ],
        ],
      ),
    );
  }
}
