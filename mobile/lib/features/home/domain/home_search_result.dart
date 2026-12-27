import 'package:hospital_booking_mobile/core/network/json_readers.dart';

/// Loại kết quả theo thứ tự hiện, cùng tên gọi và thứ tự với web. [apiType] là tên máy chủ dùng.
enum HomeSearchKind {
  department('department', 'Chuyên khoa'),
  doctor('doctor', 'Bác sĩ'),
  medicalPackage('package', 'Gói khám'),
  article('article', 'Bài viết');

  const HomeSearchKind(this.apiType, this.label);

  final String apiType;
  final String label;
}

/// Một dòng kết quả tìm ở trang chủ, chỉ gồm loại nội dung mà app có màn để mở.
class HomeSearchHit {
  const HomeSearchHit({
    required this.title,
    required this.kind,
    required this.location,
    this.description,
    this.departmentName,
    this.price,
  });

  /// Câu hỏi thường gặp chưa có màn riêng trên app nên bỏ qua.
  static HomeSearchHit? fromJson(Map<String, dynamic> json) {
    final id = Uri.encodeComponent(json['id']?.toString() ?? '');
    final slug = Uri.parse(json['url']?.toString() ?? '').pathSegments;
    final target = switch (json['type']) {
      'department' => (HomeSearchKind.department, '/departments/$id'),
      'doctor' => (HomeSearchKind.doctor, '/doctors/$id'),
      'package' when slug.length > 1 => (
        HomeSearchKind.medicalPackage,
        '/packages/${Uri.encodeComponent(slug.last)}',
      ),
      'article' when slug.length > 1 => (
        HomeSearchKind.article,
        '/articles/${Uri.encodeComponent(slug.last)}',
      ),
      _ => null,
    };
    if (target == null || id.isEmpty) return null;
    return HomeSearchHit(
      title: json['title']?.toString() ?? '',
      kind: target.$1,
      location: target.$2,
      description: json['description']?.toString(),
      departmentName: json['departmentName']?.toString(),
      price: json['price'] == null ? null : jsonInt(json['price']),
    );
  }

  final String title;
  final HomeSearchKind kind;
  final String location;
  final String? description;
  final String? departmentName;
  final int? price;

  /// Bác sĩ cần biết khám khoa nào, đoạn giới thiệu dài không giúp chọn; loại khác dùng mô tả ngắn.
  String get detail =>
      (kind == HomeSearchKind.doctor ? departmentName : description)?.trim() ??
      '';
}

class HomeSearchResults {
  const HomeSearchResults({
    required this.hits,
    required this.totals,
    this.near = false,
  });

  factory HomeSearchResults.fromJson(Map<String, dynamic> json) {
    final totals = Map<String, dynamic>.from(
      json['totals'] as Map? ?? const {},
    );
    return HomeSearchResults(
      hits: [
        for (final item in json['items'] as List? ?? const [])
          if (item is Map)
            ?HomeSearchHit.fromJson(Map<String, dynamic>.from(item)),
      ],
      totals: {
        for (final kind in HomeSearchKind.values)
          kind: jsonInt(totals[kind.apiType]),
      },
      near: json['near'] == true,
    );
  }

  final List<HomeSearchHit> hits;

  /// Tổng số mục khớp trên máy chủ, kể cả phần chưa hiện.
  final Map<HomeSearchKind, int> totals;

  /// Không mục nào chứa đủ mọi từ, đây là các mục khớp nhiều từ nhất.
  final bool near;

  static const _few = 3;

  /// Kết quả ít hoặc chưa khớp đủ thì mời hỏi Kun tiếp, cùng quy tắc với web.
  bool get offerKun => near || totalOf(null) <= _few;

  /// Số kết quả của một loại, null là tất cả.
  int totalOf(HomeSearchKind? kind) => kind == null
      ? totals.values.fold(0, (sum, total) => sum + total)
      : totals[kind] ?? 0;

  /// Kết quả xếp theo thứ tự loại, trong mỗi loại giữ thứ tự của máy chủ.
  List<HomeSearchHit> get inOrder => [
    for (final kind in HomeSearchKind.values)
      ...hits.where((hit) => hit.kind == kind),
  ];
}
