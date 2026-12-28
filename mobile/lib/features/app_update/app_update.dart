import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/config/app_version.dart';
import 'package:hospital_booking_mobile/core/providers/app_providers.dart';

/// Bản app mới nhất đã phát hành, do máy chủ đọc từ nơi đăng APK.
class AppRelease {
  const AppRelease({
    required this.version,
    required this.downloadUrl,
    this.sizeBytes = 0,
    this.notes = const [],
  });

  final String version;
  final Uri downloadUrl;
  final int sizeBytes;
  final List<String> notes;

  bool get isNewer => isNewerVersion(version, appVersion);

  /// Null khi máy chủ chưa biết bản mới nhất hoặc địa chỉ tải không dùng được.
  static AppRelease? tryParse(Object? body) {
    final data = body is Map ? body['data'] : null;
    if (data is! Map) return null;
    final url = Uri.tryParse('${data['downloadUrl']}');
    final version = data['version'];
    if (version is! String || url == null || url.scheme != 'https') return null;
    return AppRelease(
      version: version,
      downloadUrl: url,
      sizeBytes: (data['sizeBytes'] as num?)?.toInt() ?? 0,
      notes: [
        for (final note in data['notes'] as List? ?? const [])
          if (note is String) note,
      ],
    );
  }
}

/// So từng phần số: 1.0.10 mới hơn 1.0.9. Số phiên bản lạ thì coi như không mới hơn.
bool isNewerVersion(String candidate, String current) {
  final next = candidate.split('.').map(int.tryParse).toList();
  final now = current.split('.').map(int.tryParse).toList();
  if (next.length != 3 || now.length != 3) return false;
  for (var i = 0; i < 3; i += 1) {
    final a = next[i];
    final b = now[i];
    if (a == null || b == null) return false;
    if (a != b) return a > b;
  }
  return false;
}

/// Hỏi một lần mỗi lần mở app. Không có mạng thì coi như chưa biết: app dùng bình thường, không báo lỗi.
final latestReleaseProvider = FutureProvider<AppRelease?>((ref) async {
  try {
    final response = await ref
        .watch(authDioProvider)
        .get<dynamic>('/public/app-version');
    return AppRelease.tryParse(response.data);
  } on Exception {
    return null;
  }
}, retry: (_, _) => null);

/// Bấm "Để sau" thì sau chừng này mới nhắc lại.
const appUpdateSnooze = Duration(days: 3);
