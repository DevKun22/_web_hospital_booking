import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/network/connection_status.dart';
import 'package:hospital_booking_mobile/core/providers/app_providers.dart';

/// Cơ sở khám chính: nguồn địa chỉ và chỉ đường, cùng dữ liệu với chân trang web.
class MainFacility {
  const MainFacility({required this.address, this.mapUrl});

  final String address;
  final String? mapUrl;

  static MainFacility? pick(Object? data) {
    if (data is! List) return null;
    final items = data.whereType<Map<dynamic, dynamic>>().where(
      (item) => (item['address']?.toString().trim() ?? '').isNotEmpty,
    );
    if (items.isEmpty) return null;
    final item = items.firstWhere(
      (item) => item['isDefault'] == true,
      orElse: () => items.first,
    );
    return MainFacility(
      address: item['address'].toString().trim(),
      mapUrl: item['mapUrl']?.toString(),
    );
  }
}

// Không tự thử lại: người bấm Chỉ đường đang chờ, hỏng thì dùng ngay địa chỉ dự phòng.
final mainFacilityProvider = FutureProvider<MainFacility?>((ref) async {
  final dio = ref.watch(authDioProvider);
  return reloadOnReconnect(ref, () async {
    try {
      final body = (await dio.get<dynamic>('/facilities')).data;
      return MainFacility.pick(body is Map ? body['data'] : null);
    } on DioException catch (error) {
      throw ApiException.fromDio(error);
    }
  });
}, retry: (_, _) => null);
