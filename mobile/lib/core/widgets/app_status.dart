import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';

enum AppStatusTone { success, warning, danger, info }

/// Cặp màu chữ/nền theo tông trạng thái, dùng chung cho nhãn, thông báo, màn kết quả.
extension AppStatusToneColors on AppStatusTone {
  ({Color foreground, Color background}) colorsOf(BuildContext context) {
    final c = context.colors;
    return switch (this) {
      AppStatusTone.success => (
        foreground: c.success,
        background: c.successContainer,
      ),
      AppStatusTone.warning => (
        foreground: c.warning,
        background: c.warningContainer,
      ),
      AppStatusTone.danger => (
        foreground: c.danger,
        background: c.dangerContainer,
      ),
      AppStatusTone.info => (foreground: c.info, background: c.infoContainer),
    };
  }

  IconData get icon => switch (this) {
    AppStatusTone.success => Icons.check_circle_outlined,
    AppStatusTone.warning => Icons.error_outlined,
    AppStatusTone.danger => Icons.cancel_outlined,
    AppStatusTone.info => Icons.info_outline,
  };
}

class AppStatusBadge extends StatelessWidget {
  const AppStatusBadge({
    required this.label,
    required this.tone,
    super.key,
    this.icon,
  });

  final String label;
  final AppStatusTone tone;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final (:foreground, :background) = tone.colorsOf(context);

    return DecoratedBox(
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(AppRadius.pill),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.sm,
          vertical: AppSpacing.xs,
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (icon != null) ...[
              Icon(icon, size: 16, color: foreground),
              const SizedBox(width: AppSpacing.xxs),
            ],
            // Flexible để nhãn dài tự xuống dòng thay vì tràn khỏi khung.
            Flexible(
              child: Text(
                label,
                style: Theme.of(context).textTheme.labelMedium?.copyWith(
                  color: foreground,
                  fontWeight: AppFontWeight.strong,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
