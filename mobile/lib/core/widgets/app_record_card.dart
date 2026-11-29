import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';

/// Một dòng thông tin ngắn trong [AppRecordCard].
class AppRecordMeta {
  const AppRecordMeta(this.icon, this.label);

  final IconData icon;
  final String label;
}

/// Thẻ một bản ghi cá nhân (lịch hẹn, kết quả, đơn thuốc, hóa đơn, thông báo, người thân):
/// ô dẫn đầu, tiêu đề, dòng phụ, nhãn trạng thái và các dòng thông tin ngắn.
class AppRecordCard extends StatelessWidget {
  const AppRecordCard({
    required this.title,
    super.key,
    this.subtitle,
    this.leading,
    this.badge,
    this.meta = const [],
    this.onTap,
    this.semanticLabel,
  });

  final String title;
  final String? subtitle;
  final Widget? leading;
  final Widget? badge;

  /// Dòng thông tin ngắn (ngày giờ, nơi khám, số tiền...), tự xuống dòng khi chữ lớn.
  final List<AppRecordMeta> meta;
  final VoidCallback? onTap;
  final String? semanticLabel;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    return AppSurfaceCard(
      onTap: onTap,
      semanticLabel: semanticLabel,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (leading != null) ...[
            leading!,
            const SizedBox(width: AppSpacing.sm),
          ],
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: text.titleMedium,
                ),
                if (subtitle != null)
                  Padding(
                    padding: const EdgeInsets.only(top: AppSpacing.xxs),
                    child: Text(
                      subtitle!,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: text.bodyMedium?.copyWith(color: colors.muted),
                    ),
                  ),
                if (badge != null)
                  Padding(
                    padding: const EdgeInsets.only(top: AppSpacing.xs),
                    child: badge!,
                  ),
                for (final item in meta)
                  Padding(
                    padding: const EdgeInsets.only(top: AppSpacing.xs),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(
                          item.icon,
                          size: AppIconSize.sm,
                          color: colors.muted,
                        ),
                        const SizedBox(width: AppSpacing.xs),
                        Expanded(
                          child: Text(
                            item.label,
                            style: text.bodySmall?.copyWith(
                              color: colors.textSoft,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
              ],
            ),
          ),
          if (onTap != null)
            Padding(
              padding: const EdgeInsets.only(left: AppSpacing.xs),
              child: Icon(Icons.chevron_right_outlined, color: colors.muted),
            ),
        ],
      ),
    );
  }
}
