import 'package:hospital_booking_mobile/core/network/json_readers.dart';
import 'package:hospital_booking_mobile/features/articles/domain/article_markdown.dart';
import 'package:hospital_booking_mobile/features/articles/domain/article_summary.dart';

/// Bài viết đầy đủ: phần tóm tắt, nội dung Markdown đã tách khối và số phút đọc ước tính.
class ArticleDetail {
  const ArticleDetail({
    required this.summary,
    required this.blocks,
    required this.readingMinutes,
  });

  factory ArticleDetail.fromJson(Map<String, dynamic> json) {
    final content = jsonString(json['content']);
    return ArticleDetail(
      summary: ArticleSummary.fromJson(json),
      blocks: parseArticleMarkdown(content),
      readingMinutes: estimateReadingMinutes(content),
    );
  }

  final ArticleSummary summary;
  final List<ArticleBlock> blocks;
  final int readingMinutes;
}
