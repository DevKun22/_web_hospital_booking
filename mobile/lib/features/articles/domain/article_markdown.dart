import 'dart:math' as math;

/// Bộ đọc Markdown tối giản cho bài viết, cùng quy tắc với website (`frontend/lib/markdown.ts`): tiêu đề mục cấp 2 và 3,
/// đoạn văn, danh sách, trích dẫn, bảng, đường kẻ, ảnh, in đậm, in nghiêng, gạch chân, màu chữ, tô nền, liên kết. Trả về cấu trúc dữ liệu, không có đường chèn mã.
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

class ArticleBreak extends ArticleInline {
  const ArticleBreak();
}

/// Gạch chân (`u`), màu chữ (`c-…`) hoặc tô nền (`n-…`), cùng quy ước với `frontend/lib/article-marks.ts`.
class ArticleStyled extends ArticleInline {
  const ArticleStyled(this.tag, this.children);
  final String tag;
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

class ArticleDivider extends ArticleBlock {
  const ArticleDivider();
}

/// Hàng đầu là hàng tiêu đề; mọi hàng có cùng số ô.
class ArticleTable extends ArticleBlock {
  const ArticleTable(this.rows);
  final List<List<List<ArticleInline>>> rows;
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
  r'\\([\\`*_[\]~|])|(<br>)|<(u|[cn]-[a-z]+)>(.+?)</\3>|\*\*(.+?)\*\*|(?<![*\w])\*(?!\s)(.+?)(?<!\s)\*(?![*\w])|\[((?:\\.|[^\]\\])+)\]\(([^)\s]+)\)',
);

/// Trình soạn mã hóa &, <, > trong chữ người viết gõ.
String _decode(String text) => text
    .replaceAll('&nbsp;', ' ')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&');
final _safeHref = RegExp(r'^(https?://|/(?!/)|#)', caseSensitive: false);

List<ArticleInline> parseArticleInline(String text) {
  final nodes = <ArticleInline>[];
  // Ảnh lẫn trong dòng chữ không dựng thành ảnh: chỉ giữ phần mô tả.
  var rest = text.replaceAllMapped(_inlineImage, (match) => match.group(1)!);
  while (rest.isNotEmpty) {
    final match = _inline.firstMatch(rest);
    if (match == null) {
      nodes.add(ArticleText(_decode(rest)));
      break;
    }
    if (match.start > 0) {
      nodes.add(ArticleText(_decode(rest.substring(0, match.start))));
    }
    if (match.group(1) != null) {
      nodes.add(ArticleText(match.group(1)!));
    } else if (match.group(2) != null) {
      nodes.add(const ArticleBreak());
    } else if (match.group(3) != null) {
      nodes.add(
        ArticleStyled(match.group(3)!, parseArticleInline(match.group(4)!)),
      );
    } else if (match.group(5) != null) {
      nodes.add(ArticleBold(parseArticleInline(match.group(5)!)));
    } else if (match.group(6) != null) {
      nodes.add(ArticleItalic(parseArticleInline(match.group(6)!)));
    } else if (_safeHref.hasMatch(match.group(8)!.trim())) {
      nodes.add(
        ArticleLink(match.group(8)!, parseArticleInline(match.group(7)!)),
      );
    } else {
      nodes.add(ArticleText(_decode(match.group(7)!)));
    }
    rest = rest.substring(match.end);
  }
  return nodes;
}

final _headingRe = RegExp(r'^(#{2,3})\s+(.+?)\s*#*$');
final _bulletRe = RegExp(r'^\s*[-*+]\s+(.+)$');
final _numberedRe = RegExp(r'^\s*\d+[.)]\s+(.+)$');
final _quoteRe = RegExp(r'^>\s?(.*)$');

// Xuống dòng trong đoạn được lưu là hai dấu cách ở cuối dòng: đổi về `<br>` để cả đoạn nằm trên một dòng.
final _softBreak = RegExp(
  r' {2,}\n[ \t]*(?:> ?)?(?=\S)(?![-*+]\s|\d+[.)]\s|#{2,3}\s|\||!\[|-{3,}\s*(?:\n|$))',
);
final _tableRule = RegExp(r'^\|?(?:\s*:?-{3,}:?\s*\|)+(?:\s*:?-{3,}:?\s*)?$');
final _dividerRe = RegExp(r'^-{3,}$');

List<String> _splitCells(String line) => line
    .trim()
    .replaceAll(RegExp(r'^\||(?<!\\)\|$'), '')
    .split(RegExp(r'(?<!\\)\|'))
    .map((cell) => cell.trim())
    .toList(growable: false);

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

  final lines = source
      .replaceAll('\r\n', '\n')
      .replaceAll(_softBreak, '<br>')
      .split('\n');
  bool isRow(int at) => at < lines.length && lines[at].trim().startsWith('|');
  for (var index = 0; index < lines.length; index += 1) {
    final line = lines[index].trimRight();
    final heading = _headingRe.firstMatch(line);
    final bullet = _bulletRe.firstMatch(line);
    final numbered = _numberedRe.firstMatch(line);
    final quote = _quoteRe.firstMatch(line);
    final image = _imageLine.firstMatch(line.trim());
    if (line.trim().isEmpty || line.trim() == '&nbsp;') {
      flushParagraph();
      flushList();
    } else if (isRow(index) &&
        index + 1 < lines.length &&
        _tableRule.hasMatch(lines[index + 1].trim())) {
      flushParagraph();
      flushList();
      final rows = [_splitCells(line)];
      for (index += 2; isRow(index); index += 1) {
        final cells = _splitCells(lines[index]);
        // Hàng người viết để trống thì không hiện.
        if (cells.any((cell) => cell.isNotEmpty)) rows.add(cells);
      }
      index -= 1;
      final width = rows.map((row) => row.length).reduce(math.max);
      blocks.add(
        ArticleTable([
          for (final row in rows)
            [
              for (var cell = 0; cell < width; cell += 1)
                parseArticleInline(cell < row.length ? row[cell] : ''),
            ],
        ]),
      );
    } else if (_dividerRe.hasMatch(line.trim())) {
      flushParagraph();
      flushList();
      blocks.add(const ArticleDivider());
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
  final letter = RegExp(r'[\p{L}\d]', unicode: true);
  final words = source.split(RegExp(r'\s+')).where(letter.hasMatch).length;
  return (words / 200).round().clamp(1, 9999);
}

String _plainText(List<ArticleInline> nodes) => nodes
    .map(
      (node) => switch (node) {
        ArticleText(:final text) => text,
        ArticleBreak() => ' ',
        ArticleBold(:final children) ||
        ArticleItalic(:final children) ||
        ArticleLink(:final children) ||
        ArticleStyled(:final children) => _plainText(children),
      },
    )
    .join();

/// Phần chữ để đọc một bài viết, cùng quy tắc với website (`frontend/lib/article-speech.ts`): tiêu đề, các mục, đoạn văn,
/// danh sách, trích dẫn. Bỏ ảnh, bảng và địa chỉ web vì đọc lên khó hiểu.
String articleSpeechText(String title, List<ArticleBlock> blocks) =>
    [
          title,
          for (final block in blocks)
            ...switch (block) {
              ArticleHeading(:final children) ||
              ArticleParagraph(:final children) ||
              ArticleQuote(:final children) => [_plainText(children)],
              ArticleList(:final items) => items.map(_plainText),
              ArticleTable() ||
              ArticleImage() ||
              ArticleDivider() => const <String>[],
            },
        ]
        .map((part) => part.replaceAll(RegExp(r'https?://\S+'), '').trim())
        .where((part) => part.isNotEmpty)
        .join('\n');
