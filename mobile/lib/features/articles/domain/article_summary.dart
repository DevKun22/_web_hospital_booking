import 'package:hospital_booking_mobile/core/network/json_readers.dart';

/// Bài viết kiến thức sức khỏe dạng tóm tắt: thẻ ở Trang chủ và danh sách Kiến thức.
class ArticleSummary {
  const ArticleSummary({
    required this.id,
    required this.slug,
    required this.title,
    this.summary,
    this.coverImage,
    this.category,
    this.authorName,
    this.reviewerName,
    this.reviewedAt,
    this.publishedAt,
    this.updatedAt,
    this.departmentId,
    this.departmentName,
  });

  factory ArticleSummary.fromJson(Map<String, dynamic> json) {
    final department = json['department'];
    return ArticleSummary(
      id: jsonString(json['id']),
      slug: jsonString(json['slug']),
      title: jsonString(json['title']),
      summary: jsonNullableString(json['summary']),
      coverImage: jsonNullableString(json['coverImage']),
      category: jsonNullableString(json['category']),
      authorName: jsonNullableString(json['authorName']),
      reviewerName: jsonNullableString(json['reviewerName']),
      reviewedAt: _date(json['reviewedAt']),
      publishedAt: _date(json['publishedAt']),
      updatedAt: _date(json['updatedAt']),
      departmentId: department is Map
          ? jsonNullableString(department['id'])
          : null,
      departmentName: department is Map
          ? jsonNullableString(department['name'])
          : null,
    );
  }

  final String id;
  final String slug;
  final String title;
  final String? summary;
  final String? coverImage;
  final String? category;
  final String? authorName;
  final String? reviewerName;
  final DateTime? reviewedAt;
  final DateTime? publishedAt;
  final DateTime? updatedAt;
  final String? departmentId;
  final String? departmentName;
}

DateTime? _date(Object? value) =>
    DateTime.tryParse(jsonString(value))?.toLocal();

/// Danh mục bài viết kèm số bài, làm chip lọc.
class ArticleCategory {
  const ArticleCategory({required this.name, required this.count});

  factory ArticleCategory.fromJson(Map<String, dynamic> json) =>
      ArticleCategory(
        name: jsonString(json['name']),
        count: jsonInt(json['count']),
      );

  final String name;
  final int count;
}
