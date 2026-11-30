import 'package:dio/dio.dart';
import 'package:hospital_booking_mobile/core/network/api_contract.dart';
import 'package:hospital_booking_mobile/core/network/api_guard.dart';
import 'package:hospital_booking_mobile/core/network/json_readers.dart';
import 'package:hospital_booking_mobile/core/paging/catalog_page.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_notification.dart';

/// Hộp thư của bác sĩ. Khác hộp thư người khám ở dạng phản hồi (`{items, meta}` trong `data`).
class DoctorNotificationsRepository {
  DoctorNotificationsRepository(this._dio);

  final Dio _dio;

  Future<CatalogPage<DoctorNotification>> fetchPage({
    bool unreadOnly = false,
    int page = 1,
    int limit = 20,
    CancelToken? cancelToken,
  }) => guardApi(() async {
    final response = await _dio.get<dynamic>(
      '/dashboard/inbox',
      queryParameters: {
        'page': page,
        'limit': limit,
        if (unreadOnly) 'unread': true,
      },
      cancelToken: cancelToken,
    );
    final data = requireDataMap(response.data);
    final meta = jsonMap(data['meta']);
    return CatalogPage<DoctorNotification>(
      items: decodeJsonList(data['items'], DoctorNotification.fromJson),
      page: jsonInt(meta['page'], fallback: page),
      limit: jsonInt(meta['limit'], fallback: limit),
      total: jsonInt(meta['total']),
      totalPages: jsonInt(meta['totalPages']),
    );
  });

  Future<int> unreadCount() => guardApi(() async {
    final response = await _dio.get<dynamic>('/dashboard/inbox/unread-count');
    return jsonInt(requireDataMap(response.data)['unreadCount']);
  });

  Future<void> markRead(String id) => guardApi(() async {
    await _dio.patch<dynamic>(
      '/dashboard/inbox/${Uri.encodeComponent(id)}/read',
    );
  });

  Future<void> markAllRead() => guardApi(() async {
    await _dio.patch<dynamic>('/dashboard/inbox/read-all');
  });
}
