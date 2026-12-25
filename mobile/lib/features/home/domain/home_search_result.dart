import 'package:hospital_booking_mobile/core/network/json_readers.dart';
import 'package:hospital_booking_mobile/features/home/domain/home_search_history_entry.dart';

/// Một dòng kết quả tìm ở trang chủ, chỉ gồm loại nội dung mà app có màn để mở.
class HomeSearchHit {
  const HomeSearchHit({
    required this.title,
    required this.kind,
    required this.location,
    this.departmentName,
    this.price,
  });

  /// Câu hỏi thường gặp chưa có màn riêng trên app nên bỏ qua.
  static HomeSearchHit? fromJson(Map<String, dynamic> json) {
    final id = Uri.encodeComponent(json['id']?.toString() ?? '');
    final slug = Uri.parse(json['url']?.toString() ?? '').pathSegments;
    final target = switch (json['type']) {
      'department' => (HomeSearchHistoryKind.department, '/departments/$id'),
      'doctor' => (HomeSearchHistoryKind.doctor, '/doctors/$id'),
      'package' when slug.length > 1 => (
        HomeSearchHistoryKind.medicalPackage,
        '/packages/${Uri.encodeComponent(slug.last)}',
      ),
      _ => null,
    };
    if (target == null || id.isEmpty) return null;
    return HomeSearchHit(
      title: json['title']?.toString() ?? '',
      kind: target.$1,
      location: target.$2,
      departmentName: json['departmentName']?.toString(),
      price: json['price'] == null ? null : jsonInt(json['price']),
    );
  }

  final String title;
  final HomeSearchHistoryKind kind;
  final String location;
  final String? departmentName;
  final int? price;
}

class HomeSearchResults {
  const HomeSearchResults({required this.hits, required this.totals});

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
        HomeSearchHistoryKind.department: jsonInt(totals['department']),
        HomeSearchHistoryKind.doctor: jsonInt(totals['doctor']),
        HomeSearchHistoryKind.medicalPackage: jsonInt(totals['package']),
      },
    );
  }

  final List<HomeSearchHit> hits;

  /// Tổng số mục khớp trên máy chủ, kể cả phần chưa hiện.
  final Map<HomeSearchHistoryKind, int> totals;
}
