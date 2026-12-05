/// Bộ đọc Markdown tối giản cho bài viết, cùng quy tắc với website (`frontend/lib/markdown.ts`): tiêu đề mục cấp 2 và 3,
/// đoạn văn, danh sách, trích dẫn, in đậm, in nghiêng, liên kết. Trả về cấu trúc dữ liệu, không có đường chèn mã.
sealed class ArticleInline {
  const ArticleInline();
}

class ArticleText extends ArticleInline {
  const ArticleText(this.text);
  final String text;
}

class ArticleBold extends ArticleInline {
  const ArticleBold(this.children);
  final List<ArticleInline> children;
}

class ArticleItalic extends ArticleInline {
  const ArticleItalic(this.children);
  final List<ArticleInline> children;
}

class ArticleLink extends ArticleInline {
  const ArticleLink(this.href, this.children);
  final String href;
  final List<ArticleInline> children;
}

sealed class ArticleBlock {
  const ArticleBlock();
}

class ArticleHeading extends ArticleBlock {
  const ArticleHeading({required this.level, required this.children});
  final int level;
  final List<ArticleInline> children;
}

class ArticleParagraph extends ArticleBlock {
  const ArticleParagraph(this.children);
  final List<ArticleInline> children;
}

class ArticleList extends ArticleBlock {
  const ArticleList({required this.ordered, required this.items});
  final bool ordered;
  final List<List<ArticleInline>> items;
}

class ArticleQuote extends ArticleBlock {
  const ArticleQuote(this.children);
  final List<ArticleInline> children;
}

class ArticleImage extends ArticleBlock {
  const ArticleImage({required this.url, required this.alt});
  final String url;
  final String alt;
}

/// Chỉ hiển thị ảnh nằm trong kho ảnh của hệ thống, cùng quy tắc với website.
final _allowedImage = RegExp(
  r'^https://res\.cloudinary\.com/',
  caseSensitive: false,
);
final _imageLine = RegExp(r'^!\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+"[^"]*")?\s*\)$');
final _inlineImage = RegExp(r'!\[([^\]]*)\]\([^)]*\)');

final _inline = RegExp(
  r'\*\*(.+?)\*\*|(?<![*\w])\*(?!\s)(.+?)(?<!\s)\*(?![*\w])|\[([^\]]+)\]\(([^)\s]+)\)',
);
final _safeHref = RegExp(r'^(https?://|/(?!/)|#)', caseSensitive: false);

List<ArticleInline> parseArticleInline(String text) {
  final nodes = <ArticleInline>[];
  // Ảnh lẫn trong dòng chữ không dựng thành ảnh: chỉ giữ phần mô tả.
  var rest = text.replaceAllMapped(_inlineImage, (match) => match.group(1)!);
  while (rest.isNotEmpty) {
    final match = _inline.firstMatch(rest);
    if (match == null) {
      nodes.add(ArticleText(rest));
      break;
    }
    if (match.start > 0) nodes.add(ArticleText(rest.substring(0, match.start)));
    if (match.group(1) != null) {
      nodes.add(ArticleBold(parseArticleInline(match.group(1)!)));
    } else if (match.group(2) != null) {
      nodes.add(ArticleItalic(parseArticleInline(match.group(2)!)));
    } else if (_safeHref.hasMatch(match.group(4)!.trim())) {
      nodes.add(
        ArticleLink(match.group(4)!, parseArticleInline(match.group(3)!)),
      );
    } else {
      nodes.add(ArticleText(match.group(3)!));
    }
    rest = rest.substring(match.end);
  }
  return nodes;
}

final _headingRe = RegExp(r'^(#{2,3})\s+(.+?)\s*#*$');
final _bulletRe = RegExp(r'^\s*[-*+]\s+(.+)$');
final _numberedRe = RegExp(r'^\s*\d+[.)]\s+(.+)$');
final _quoteRe = RegExp(r'^>\s?(.*)$');

List<ArticleBlock> parseArticleMarkdown(String source) {
  final blocks = <ArticleBlock>[];
  final paragraph = <String>[];
  var listOrdered = false;
  var listItems = <String>[];

  void flushParagraph() {
    if (paragraph.isNotEmpty) {
      blocks.add(ArticleParagraph(parseArticleInline(paragraph.join(' '))));
      paragraph.clear();
    }
  }

  void flushList() {
    if (listItems.isNotEmpty) {
      blocks.add(
        ArticleList(
          ordered: listOrdered,
          items: listItems.map(parseArticleInline).toList(growable: false),
        ),
      );
      listItems = <String>[];
    }
  }

  for (final raw in source.replaceAll('\r\n', '\n').split('\n')) {
    final line = raw.trimRight();
    final heading = _headingRe.firstMatch(line);
    final bullet = _bulletRe.firstMatch(line);
    final numbered = _numberedRe.firstMatch(line);
    final quote = _quoteRe.firstMatch(line);
    final image = _imageLine.firstMatch(line.trim());
    if (line.trim().isEmpty) {
      flushParagraph();
      flushList();
    } else if (image != null) {
      flushParagraph();
      flushList();
      if (_allowedImage.hasMatch(image.group(2)!)) {
        blocks.add(
          ArticleImage(url: image.group(2)!, alt: image.group(1)!.trim()),
        );
      }
    } else if (heading != null) {
      flushParagraph();
      flushList();
      blocks.add(
        ArticleHeading(
          level: heading.group(1)!.length,
          children: parseArticleInline(heading.group(2)!),
        ),
      );
    } else if (bullet != null || numbered != null) {
      flushParagraph();
      final ordered = numbered != null;
      if (listItems.isNotEmpty && listOrdered != ordered) flushList();
      listOrdered = ordered;
      listItems.add((bullet ?? numbered)!.group(1)!);
    } else if (quote != null) {
      flushParagraph();
      flushList();
      blocks.add(ArticleQuote(parseArticleInline(quote.group(1)!)));
    } else {
      flushList();
      paragraph.add(line.trim());
    }
  }
  flushParagraph();
  flushList();
  return blocks;
}

/// Thời gian đọc ước tính (khoảng 200 từ mỗi phút), tối thiểu 1 phút.
int estimateReadingMinutes(String source) {
  final words = source.split(RegExp(r'\s+')).where((w) => w.isNotEmpty).length;
  return (words / 200).round().clamp(1, 9999);
}
