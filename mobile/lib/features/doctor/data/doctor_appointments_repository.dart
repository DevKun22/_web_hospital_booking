import 'package:dio/dio.dart';
import 'package:hospital_booking_mobile/core/formatters/vietnam_time.dart';
import 'package:hospital_booking_mobile/core/network/api_contract.dart';
import 'package:hospital_booking_mobile/core/network/api_guard.dart';
import 'package:hospital_booking_mobile/core/network/json_readers.dart';
import 'package:hospital_booking_mobile/core/paging/catalog_page.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_appointment.dart';

/// Cách xem danh sách lịch khám của bác sĩ, ánh xạ sang tham số của `/dashboard/appointments`.
enum DoctorAppointmentView {
  /// Mọi lịch của hôm nay.
  today,

  /// Lịch chưa khám từ ngày mai.
  upcoming,

  /// Lịch quá giờ mà chưa ghi nhận đến khám hoặc khám xong.
  overdue,

  /// Lịch đã khám xong.
  done,
}

class DoctorAppointmentsRepository {
  DoctorAppointmentsRepository(this._dio);

  final Dio _dio;

  Future<CatalogPage<DoctorAppointment>> fetchPage({
    required DoctorAppointmentView view,
    String? search,
    int page = 1,
    int limit = 20,
    CancelToken? cancelToken,
  }) => guardApi(() async {
    final filter = switch (view) {
      DoctorAppointmentView.today => {'date': formatApiDate(vietnamToday())},
      DoctorAppointmentView.upcoming => {'view': 'UPCOMING'},
      DoctorAppointmentView.overdue => {'view': 'OVERDUE'},
      DoctorAppointmentView.done => {'status': 'COMPLETED'},
    };
    final response = await _dio.get<dynamic>(
      '/dashboard/appointments',
      queryParameters: {
        ...filter,
        if (search != null && search.trim().isNotEmpty) 'q': search.trim(),
        'page': page,
        'limit': limit,
      },
      cancelToken: cancelToken,
    );
    final data = requireDataMap(response.data);
    final meta = jsonMap(data['pagination']);
    return CatalogPage<DoctorAppointment>(
      items: decodeJsonList(data['items'], DoctorAppointment.fromJson),
      page: jsonInt(meta['page'], fallback: page),
      limit: jsonInt(meta['limit'], fallback: limit),
      total: jsonInt(meta['total']),
      totalPages: jsonInt(meta['totalPages']),
    );
  });

  Future<DoctorAppointment> getById(String id) => guardApi(() async {
    final response = await _dio.get<dynamic>('/dashboard/appointments/$id');
    return DoctorAppointment.fromJson(requireDataMap(response.data));
  });

  /// Bắt đầu khám: lịch phải đang ở "Đã tiếp nhận"; máy chủ tạo sẵn hồ sơ khám nháp.
  Future<DoctorAppointment> start(String id) => _transition(id, 'start');

  /// Hoàn tất khám: lịch phải đang ở "Đang khám"; máy chủ phát hành đơn nháp đã có thuốc và lập hóa đơn.
  Future<DoctorAppointment> complete(
    String id, {
    bool acknowledgeShortage = false,
  }) => _transition(
    id,
    'complete',
    data: {if (acknowledgeShortage) 'acknowledgeShortage': true},
  );

  Future<DoctorAppointment> cancel(String id, String reason) =>
      _transition(id, 'cancel', data: {'reason': reason});

  Future<DoctorAppointment> _transition(
    String id,
    String action, {
    Map<String, dynamic>? data,
  }) => guardApi(() async {
    final response = await _dio.patch<dynamic>(
      '/dashboard/appointments/$id/$action',
      data: data,
    );
    return DoctorAppointment.fromJson(requireDataMap(response.data));
  });
}
