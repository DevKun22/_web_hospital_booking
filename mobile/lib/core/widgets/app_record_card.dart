import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';

/// Một dòng thông tin ngắn (biểu tượng và chữ) trong [AppRecordCard].
class AppRecordMeta {
  const AppRecordMeta(this.icon, this.label);

  final IconData icon;
  final String label;
}

/// Dải nền nhạt cuối thẻ: biểu tượng, nội dung chính, phần phụ bên phải (ngày, biểu tượng tệp) và mũi tên.
class AppRecordFooter {
  const AppRecordFooter({
    required this.icon,
    required this.label,
    this.trailing,
  });

  final IconData icon;
  final String label;
  final Widget? trailing;
}

/// Thẻ một bản ghi cá nhân (kết quả khám, đơn thuốc, hóa đơn, lịch hẹn...): hàng đầu có nhãn trạng thái và mã,
/// tiêu đề, dòng phụ, các dòng thông tin ngắn, nội dung thêm tùy ý và dải cuối.
class AppRecordCard extends StatelessWidget {
  const AppRecordCard({
    required this.title,
    super.key,
    this.badge,
    this.code,
    this.subtitles = const [],
    this.meta = const [],
    this.extra,
    this.footer,
    this.onTap,
    this.semanticLabel,
  });

  final String title;
  final Widget? badge;

  /// Mã bản ghi hiện bên phải hàng đầu.
  final String? code;
  final List<String> subtitles;
  final List<AppRecordMeta> meta;
  final Widget? extra;
  final AppRecordFooter? footer;
  final VoidCallback? onTap;
  final String? semanticLabel;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    return AppSurfaceCard(
      onTap: onTap,
      semanticLabel: semanticLabel,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (badge != null || code != null)
            Wrap(
              alignment: WrapAlignment.spaceBetween,
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: AppSpacing.xs,
              runSpacing: AppSpacing.xxs,
              children: [
                ?badge,
                if (code != null)
                  Text(
                    code!,
                    style: text.labelMedium?.copyWith(
                      color: colors.muted,
                      fontWeight: AppFontWeight.strong,
                    ),
                  ),
              ],
            ),
          if (badge != null || code != null)
            const SizedBox(height: AppSpacing.sm),
          Text(
            title,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: text.titleMedium,
          ),
          for (final line in subtitles)
            Padding(
              padding: const EdgeInsets.only(top: AppSpacing.hair),
              child: Text(
                line,
                style: text.bodySmall?.copyWith(color: colors.muted),
              ),
            ),
          for (final item in meta)
            Padding(
              padding: const EdgeInsets.only(top: AppSpacing.xs),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(item.icon, size: AppIconSize.sm, color: colors.primary),
                  const SizedBox(width: AppSpacing.xs),
                  Expanded(
                    child: Text(
                      item.label,
                      style: text.labelMedium?.copyWith(
                        color: colors.textSoft,
                        fontWeight: AppFontWeight.strong,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          if (footer != null)
            Padding(
              padding: const EdgeInsets.only(top: AppSpacing.sm),
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: colors.primarySoft,
                  borderRadius: BorderRadius.circular(AppRadius.md),
                ),
                child: Padding(
                  padding: const EdgeInsets.all(AppSpacing.sm),
                  child: Row(
                    children: [
                      Icon(
                        footer!.icon,
                        size: AppIconSize.md,
                        color: colors.primaryDark,
                      ),
                      const SizedBox(width: AppSpacing.sm),
                      Expanded(
                        child: Text(
                          footer!.label,
                          style: text.bodyMedium?.copyWith(
                            color: colors.primaryDark,
                            fontWeight: AppFontWeight.strong,
                          ),
                        ),
                      ),
                      if (footer!.trailing != null) ...[
                        const SizedBox(width: AppSpacing.xs),
                        footer!.trailing!,
                      ],
                      if (onTap != null)
                        Icon(
                          Icons.chevron_right_outlined,
                          color: colors.primaryDark,
                        ),
                    ],
                  ),
                ),
              ),
            ),
          if (extra != null)
            Padding(
              padding: const EdgeInsets.only(top: AppSpacing.sm),
              child: extra!,
            ),
        ],
      ),
    );
  }
}
