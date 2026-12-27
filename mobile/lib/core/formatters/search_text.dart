const _withMarks =
    'àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ';
const _plain =
    'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd';

/// Chữ thường, bỏ dấu tiếng Việt để tìm "nhi" ra "Nhi" và "nhí".
String foldVietnamese(String value) {
  final lower = value.toLowerCase();
  final buffer = StringBuffer();
  for (final rune in lower.runes) {
    final char = String.fromCharCode(rune);
    final index = _withMarks.indexOf(char);
    buffer.write(index >= 0 ? _plain[index] : char);
  }
  return buffer.toString();
}

/// Mọi từ trong [query] (đã bỏ dấu) đều xuất hiện trong [haystack].
bool matchesSearch(String haystack, String query) {
  final terms = foldVietnamese(
    query,
  ).split(RegExp(r'\s+')).where((term) => term.isNotEmpty);
  if (terms.isEmpty) return true;
  final text = foldVietnamese(haystack);
  return terms.every(text.contains);
}

/// Các đoạn (đầu, cuối) trong [text] khớp [query], không phân biệt dấu: có cả cụm thì lấy cụm,
/// không thì từng từ đứng riêng ("huyết áp cao" khớp "huyết áp").
List<(int, int)> searchMatches(String text, String query) {
  final folded = foldVietnamese(text);
  final phrase = foldVietnamese(query.trim());
  // Chữ hiếm có thể đổi độ dài khi viết thường: thà không tô còn hơn tô lệch.
  if (phrase.length < 2 || folded.length != text.length) return const [];
  final words = phrase
      .split(RegExp('[^a-z0-9]+'))
      .where((word) => word.length > 1)
      .join('|');
  if (!folded.contains(phrase) && words.isEmpty) return const [];
  final pattern = folded.contains(phrase)
      ? RegExp(RegExp.escape(phrase))
      : RegExp('\\b(?:$words)(?:[^a-z0-9]+(?:$words))*\\b');
  return [
    for (final match in pattern.allMatches(folded)) (match.start, match.end),
  ];
}
