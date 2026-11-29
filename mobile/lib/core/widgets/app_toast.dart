import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';

/// Thông báo ngắn theo tông trạng thái (biểu tượng và chữ, không chỉ dựa vào màu). Thay các `SnackBar` rời rạc.
void showAppToast(
  BuildContext context,
  String message, {
  AppStatusTone tone = AppStatusTone.info,
  String? actionLabel,
  VoidCallback? onAction,
}) {
  final messenger = ScaffoldMessenger.of(context);
  final (:foreground, :background) = tone.colorsOf(context);
  final textStyle = Theme.of(
    context,
  ).textTheme.bodyMedium?.copyWith(color: context.colors.ink);
  messenger
    ..hideCurrentSnackBar()
    ..showSnackBar(
      SnackBar(
        behavior: SnackBarBehavior.floating,
        backgroundColor: background,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.md),
          side: BorderSide(color: foreground),
        ),
        content: Row(
          children: [
            Icon(tone.icon, color: foreground, size: AppIconSize.lg),
            const SizedBox(width: AppSpacing.sm),
            Expanded(child: Text(message, style: textStyle)),
          ],
        ),
        action: actionLabel == null
            ? null
            : SnackBarAction(
                label: actionLabel,
                textColor: foreground,
                onPressed: onAction ?? () {},
              ),
      ),
    );
}
