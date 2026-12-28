import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/widgets/app_motion.dart';
import 'package:hospital_booking_mobile/core/widgets/app_topic_mark.dart';
import 'package:hospital_booking_mobile/core/widgets/resized_network_image.dart';
import 'package:hospital_booking_mobile/features/articles/domain/article_summary.dart';

/// Dòng bài viết dùng ở Trang chủ và danh sách Kiến thức: ô ảnh vuông 64 (ảnh bìa hoặc biểu tượng), tiêu đề,
/// danh mục, dấu bác sĩ duyệt và ngày đăng.
class ArticleRow extends StatelessWidget {
  const ArticleRow({required this.item, required this.onTap, super.key});

  final ArticleSummary item;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    final mark = topicMark(item.category, fallback: Icons.menu_book_outlined);
    final tint = colors.zone(mark.zone);
    final url = item.coverImage?.trim() ?? '';
    final image = url.isEmpty
        ? null
        : widthResizedNetworkImage(context, url, logicalWidth: 128);
    final published = item.publishedAt;
    return PressScale(
      child: Material(
        color: colors.surface,
        clipBehavior: Clip.antiAlias,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.md),
          side: BorderSide(color: colors.border, width: 0.5),
        ),
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.sm),
            child: Row(
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(AppRadius.sm + 2),
                  child: Container(
                    width: 64,
                    height: 64,
                    color: tint.background,
                    child: image == null
                        ? Icon(mark.icon, color: tint.foreground, size: 28)
                        : Image(image: image, fit: BoxFit.cover),
                  ),
                ),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        item.title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: text.titleSmall?.copyWith(color: colors.ink),
                      ),
                      const SizedBox(height: AppSpacing.xxs),
                      Wrap(
                        spacing: AppSpacing.xs,
                        children: [
                          if (item.category != null)
                            Text(
                              item.category!,
                              style: text.labelMedium?.copyWith(
                                color: colors.muted,
                              ),
                            ),
                          if (item.reviewerName != null)
                            Text(
                              'Bác sĩ duyệt',
                              style: text.labelMedium?.copyWith(
                                color: colors.primary,
                              ),
                            ),
                          if (published != null)
                            Text(
                              formatArticleDate(published),
                              style: text.bodySmall?.copyWith(
                                color: colors.muted,
                              ),
                            ),
                        ],
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

String formatArticleDate(DateTime value) =>
    '${value.day.toString().padLeft(2, '0')}/${value.month.toString().padLeft(2, '0')}/${value.year}';
