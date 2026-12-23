import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/features/articles/domain/article_summary.dart';
import 'package:hospital_booking_mobile/features/articles/presentation/widgets/article_row.dart';

/// Bài viết mới ở Trang chủ: ba dòng có ảnh nhỏ, cùng kiểu danh sách Kiến thức.
class HomeArticleList extends StatelessWidget {
  const HomeArticleList({super.key, required this.items});

  final List<ArticleSummary> items;

  @override
  Widget build(BuildContext context) => Column(
    children: [
      for (final (index, item) in items.take(3).indexed) ...[
        if (index > 0) const SizedBox(height: AppSpacing.xs),
        ArticleRow(
          item: item,
          onTap: () => context.push('/articles/${item.slug}'),
        ),
      ],
    ],
  );
}
