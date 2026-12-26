import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/design/article_palette.dart';
import 'package:hospital_booking_mobile/features/articles/domain/article_markdown.dart';

/// Kiểu chữ của một dấu trong bài; dấu lạ thì giữ nguyên chữ thường.
TextStyle articleMarkStyle(String tag, TextStyle base, Brightness brightness) {
  if (tag == 'u') return base.copyWith(decoration: TextDecoration.underline);
  final color = ArticlePalette.text(tag, brightness);
  if (color != null) return base.copyWith(color: color);
  final highlight = ArticlePalette.highlight(tag, brightness);
  return highlight == null ? base : base.copyWith(backgroundColor: highlight);
}

/// Bảng trong bài viết: hàng đầu nền đậm, cột đầu in đậm. Bảng rộng hơn màn hình thì vuốt ngang.
class ArticleTableView extends StatelessWidget {
  const ArticleTableView({required this.rows, required this.spanOf, super.key});

  static const _minColumnWidth = 132.0;

  final List<List<List<ArticleInline>>> rows;
  final TextSpan Function(List<ArticleInline> nodes, TextStyle base) spanOf;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final body = Theme.of(
      context,
    ).textTheme.bodyMedium!.copyWith(color: colors.ink, height: 1.5);
    final strong = body.copyWith(fontWeight: AppFontWeight.strong);
    final brightness = Theme.of(context).brightness;
    final columns = rows.first.length;
    return LayoutBuilder(
      builder: (context, constraints) {
        // Chữ phóng to thì cột rộng theo để từ không bị vỡ.
        final minWidth = MediaQuery.textScalerOf(
          context,
        ).scale(_minColumnWidth);
        final width = math.max(minWidth, constraints.maxWidth / columns);
        return SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Table(
            defaultColumnWidth: FixedColumnWidth(width),
            border: TableBorder(
              horizontalInside: BorderSide(color: colors.border),
              bottom: BorderSide(color: colors.border),
            ),
            children: [
              for (final (line, row) in rows.indexed)
                TableRow(
                  decoration: line == 0
                      ? BoxDecoration(
                          color: ArticlePalette.tableHead(brightness),
                        )
                      : null,
                  children: [
                    for (final (column, cell) in row.indexed)
                      Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: AppSpacing.sm,
                          vertical: AppSpacing.sm,
                        ),
                        child: Text.rich(
                          spanOf(
                            cell,
                            line == 0
                                ? strong.copyWith(
                                    color: ArticlePalette.onTableHead,
                                  )
                                : column == 0
                                ? strong
                                : body,
                          ),
                        ),
                      ),
                  ],
                ),
            ],
          ),
        );
      },
    );
  }
}
