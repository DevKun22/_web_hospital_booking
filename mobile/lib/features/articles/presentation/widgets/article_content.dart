import 'dart:async';

import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/config/app_brand.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/features/articles/domain/article_markdown.dart';
import 'package:hospital_booking_mobile/features/articles/presentation/widgets/article_figure.dart';
import 'package:hospital_booking_mobile/features/articles/presentation/widgets/article_table_view.dart';
import 'package:url_launcher/url_launcher.dart';

/// Nội dung bài viết từ các khối Markdown: tiêu đề mục, đoạn, danh sách, trích dẫn; liên kết mở bằng trình duyệt.
class ArticleContent extends StatefulWidget {
  const ArticleContent({required this.blocks, super.key});

  final List<ArticleBlock> blocks;

  @override
  State<ArticleContent> createState() => _ArticleContentState();
}

class _ArticleContentState extends State<ArticleContent> {
  final _recognizers = <TapGestureRecognizer>[];

  void _disposeRecognizers() {
    for (final recognizer in _recognizers) {
      recognizer.dispose();
    }
    _recognizers.clear();
  }

  @override
  void dispose() {
    _disposeRecognizers();
    super.dispose();
  }

  TextSpan _span(List<ArticleInline> nodes, TextStyle base) => TextSpan(
    style: base,
    children: [
      for (final node in nodes)
        switch (node) {
          ArticleText(:final text) => TextSpan(text: text),
          ArticleBreak() => const TextSpan(text: '\n'),
          ArticleStyled(:final tag, :final children) => _span(
            children,
            articleMarkStyle(tag, base, Theme.of(context).brightness),
          ),
          ArticleBold(:final children) => _span(
            children,
            base.copyWith(fontWeight: AppFontWeight.strong),
          ),
          ArticleItalic(:final children) => _span(
            children,
            base.copyWith(fontStyle: FontStyle.italic),
          ),
          ArticleLink(:final href, :final children) => _link(
            href,
            children,
            base,
          ),
        },
    ],
  );

  TextSpan _link(String href, List<ArticleInline> children, TextStyle base) {
    final recognizer = TapGestureRecognizer()
      ..onTap = () {
        final uri = href.startsWith('/')
            ? Uri.parse('${AppBrand.webUrl}$href')
            : Uri.tryParse(href);
        if (uri != null) {
          unawaited(launchUrl(uri, mode: LaunchMode.externalApplication));
        }
      };
    _recognizers.add(recognizer);
    return TextSpan(
      recognizer: recognizer,
      style: base.copyWith(
        color: context.colors.primary,
        decoration: TextDecoration.underline,
      ),
      children: [
        _span(
          children,
          base.copyWith(
            color: context.colors.primary,
            decoration: TextDecoration.underline,
          ),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    _disposeRecognizers();
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    final body = text.bodyLarge!.copyWith(color: colors.ink, height: 1.6);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (final block in widget.blocks)
          Padding(
            padding: const EdgeInsets.only(bottom: AppSpacing.md),
            child: switch (block) {
              ArticleHeading(:final level, :final children) => Padding(
                padding: const EdgeInsets.only(top: AppSpacing.xs),
                child: Text.rich(
                  _span(
                    children,
                    (level == 2 ? text.titleLarge : text.titleMedium)!.copyWith(
                      color: colors.ink,
                    ),
                  ),
                  style: (level == 2 ? text.titleLarge : text.titleMedium)
                      ?.copyWith(color: colors.ink),
                ),
              ),
              ArticleParagraph(:final children) => Text.rich(
                _span(children, body),
                style: body,
              ),
              ArticleList(:final ordered, :final items) => Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  for (final (index, item) in items.indexed)
                    Padding(
                      padding: const EdgeInsets.only(bottom: AppSpacing.xs),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          SizedBox(
                            width: 28,
                            child: Text(
                              ordered ? '${index + 1}.' : '•',
                              style: body,
                            ),
                          ),
                          Expanded(
                            child: Text.rich(_span(item, body), style: body),
                          ),
                        ],
                      ),
                    ),
                ],
              ),
              ArticleDivider() => Divider(color: colors.border),
              ArticleTable(:final rows) => ArticleTableView(
                rows: rows,
                spanOf: _span,
              ),
              ArticleImage(:final url, :final alt) => ArticleFigure(
                url: url,
                caption: alt,
              ),
              ArticleQuote(:final children) => Container(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.md,
                  AppSpacing.xs,
                  AppSpacing.sm,
                  AppSpacing.xs,
                ),
                decoration: BoxDecoration(
                  border: Border(
                    left: BorderSide(color: colors.primary, width: 3),
                  ),
                ),
                child: Text.rich(
                  _span(
                    children,
                    body.copyWith(
                      fontStyle: FontStyle.italic,
                      color: colors.textSoft,
                    ),
                  ),
                  style: body.copyWith(
                    fontStyle: FontStyle.italic,
                    color: colors.textSoft,
                  ),
                ),
              ),
            },
          ),
      ],
    );
  }
}
