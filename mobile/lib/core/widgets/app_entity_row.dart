import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';

/// Dòng danh mục dạng thẻ: ô nhận diện bên trái, tên và mô tả, dòng phụ tùy chọn (sao, giá), mũi tên bên phải.
/// Dùng cho chuyên khoa, bác sĩ, gói khám và lối vào dịch vụ để mọi danh sách cùng một kiểu.
class AppEntityRow extends StatelessWidget {
  const AppEntityRow({
    required this.leading,
    required this.title,
    required this.onTap,
    super.key,
    this.subtitle,
    this.meta,
    this.trailing,
    this.semanticLabel,
  });

  final Widget leading;
  final String title;
  final String? subtitle;

  /// Dòng phụ dưới mô tả (sao đánh giá, giá, trạng thái...).
  final Widget? meta;

  /// Thay mũi tên mặc định (ví dụ nhãn "Còn lịch").
  final Widget? trailing;
  final VoidCallback onTap;
  final String? semanticLabel;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    return AppSurfaceCard(
      onTap: onTap,
      semanticLabel: semanticLabel ?? title,
      padding: const EdgeInsets.all(AppSpacing.sm),
      child: Row(
        children: [
          leading,
          const SizedBox(width: AppSpacing.sm),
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
                if (subtitle != null && subtitle!.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: AppSpacing.hair),
                    child: Text(
                      subtitle!,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: text.bodySmall?.copyWith(color: colors.muted),
                    ),
                  ),
                if (meta != null)
                  Padding(
                    padding: const EdgeInsets.only(top: AppSpacing.xxs),
                    child: meta!,
                  ),
              ],
            ),
          ),
          const SizedBox(width: AppSpacing.xs),
          trailing ?? Icon(Icons.chevron_right_outlined, color: colors.muted),
        ],
      ),
    );
  }
}

/// Dòng sao đánh giá: "★ 4,9 (128 đánh giá)". Không hiện gì khi chưa có đánh giá.
class AppRatingLine extends StatelessWidget {
  const AppRatingLine({
    required this.rating,
    required this.count,
    super.key,
    this.extra,
  });

  final double rating;
  final int count;

  /// Thông tin kèm theo, ví dụ "17 năm kinh nghiệm".
  final String? extra;

  @override
  Widget build(BuildContext context) {
    if (count <= 0 && extra == null) return const SizedBox.shrink();
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    final value = rating.toStringAsFixed(1).replaceAll('.', ',');
    return Wrap(
      spacing: AppSpacing.xs,
      crossAxisAlignment: WrapCrossAlignment.center,
      children: [
        if (count > 0)
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(
                Icons.star_outlined,
                size: AppIconSize.sm,
                color: AppPalette.star,
              ),
              const SizedBox(width: AppSpacing.xxs),
              Flexible(
                child: Text(
                  '$value ($count đánh giá)',
                  style: text.bodySmall?.copyWith(color: colors.textSoft),
                ),
              ),
            ],
          ),
        if (extra != null)
          Text(extra!, style: text.bodySmall?.copyWith(color: colors.muted)),
      ],
    );
  }
}
