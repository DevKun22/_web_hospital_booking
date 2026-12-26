import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/features/articles/domain/article_markdown.dart';

/// Màu chữ và nền trong bài viết, trùng với website (`frontend/app/globals.css`); chọn sẵn để dễ đọc ở nền sáng và nền tối.
const _textColors = {
  'c-xanh': (light: Color(0xFF1D4ED8), dark: Color(0xFF93C5FD)),
  'c-la': (light: Color(0xFF166534), dark: Color(0xFF86EFAC)),
  'c-cam': (light: Color(0xFF9A3412), dark: Color(0xFFFDBA74)),
  'c-do': (light: Color(0xFFB91C1C), dark: Color(0xFFFCA5A5)),
};
const _highlights = {
  'n-vang': (light: Color(0xFFFEF3C7), dark: Color(0xFF4A3A0C)),
  'n-xanh': (light: Color(0xFFDBEAFE), dark: Color(0xFF1C3A63)),
  'n-la': (light: Color(0xFFDCFCE7), dark: Color(0xFF12402A)),
  'n-do': (light: Color(0xFFFEE2E2), dark: Color(0xFF571D1D)),
};

/// Kiểu chữ của một dấu trong bài; dấu lạ thì giữ nguyên chữ thường.
TextStyle articleMarkStyle(String tag, TextStyle base, Brightness brightness) {
  Color pick(({Color light, Color dark}) color) =>
      brightness == Brightness.dark ? color.dark : color.light;
  if (tag == 'u') return base.copyWith(decoration: TextDecoration.underline);
  final color = _textColors[tag];
  if (color != null) return base.copyWith(color: pick(color));
  final highlight = _highlights[tag];
  return highlight == null
      ? base
      : base.copyWith(backgroundColor: pick(highlight));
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
    final dark = Theme.of(context).brightness == Brightness.dark;
    final head = dark ? const Color(0xFF11304F) : const Color(0xFF0C4A6E);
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
                  decoration: line == 0 ? BoxDecoration(color: head) : null,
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
                                ? strong.copyWith(color: Colors.white)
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
