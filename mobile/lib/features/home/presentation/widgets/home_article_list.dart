import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/resized_network_image.dart';
import 'package:hospital_booking_mobile/features/articles/domain/article_summary.dart';
import 'package:hospital_booking_mobile/features/articles/presentation/widgets/article_row.dart';
import 'package:hospital_booking_mobile/features/home/presentation/widgets/home_strip_parts.dart';

/// Bài viết mới: dải thẻ vuốt ngang có ảnh bìa lớn, danh mục, dấu bác sĩ duyệt và ngày; chạm mở bài trong ứng dụng.
class HomeArticleList extends StatelessWidget {
  const HomeArticleList({super.key, required this.items});

  final List<ArticleSummary> items;

  @override
  Widget build(BuildContext context) => HomeCardCarousel(
    cards: [
      for (final item in items.take(homeCarouselMaxCards))
        _ArticleCard(item: item),
    ],
  );
}

class _ArticleCard extends StatelessWidget {
  const _ArticleCard({required this.item});

  final ArticleSummary item;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    final tint = colors.zone(AppZone.primary);
    final image = resizedNetworkImage(
      context,
      item.coverImage,
      logicalWidth: 320,
      logicalHeight: 180,
    );
    final published = item.publishedAt;
    return HomeMediaCard(
      onTap: () => context.push('/articles/${item.slug}'),
      title: item.title,
      image: image == null
          ? ColoredBox(
              color: tint.background,
              child: Icon(
                Icons.menu_book_outlined,
                size: 40,
                color: tint.foreground,
              ),
            )
          : Image(image: image, fit: BoxFit.cover),
      lines: [
        Wrap(
          spacing: 8,
          children: [
            if (item.category != null)
              Text(
                item.category!,
                style: text.labelMedium?.copyWith(color: colors.muted),
              ),
            if (item.reviewerName != null)
              Text(
                'Bác sĩ duyệt',
                style: text.labelMedium?.copyWith(color: colors.primary),
              ),
            if (published != null)
              Text(
                formatArticleDate(published),
                style: text.bodySmall?.copyWith(color: colors.muted),
              ),
          ],
        ),
      ],
    );
  }
}
