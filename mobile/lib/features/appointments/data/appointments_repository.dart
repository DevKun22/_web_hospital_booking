import 'package:dio/dio.dart';
import 'package:hospital_booking_mobile/core/network/api_contract.dart';
import 'package:hospital_booking_mobile/features/appointments/domain/patient_appointment.dart';

import 'package:hospital_booking_mobile/core/network/json_readers.dart';

import 'package:hospital_booking_mobile/core/network/api_guard.dart';

class AppointmentsRepository {
  AppointmentsRepository(this._dio);

  final Dio _dio;

  Future<AppointmentPage> list({int page = 1, int limit = 20}) async {
    return guardApi(() async {
      final response = await _dio.get<dynamic>(
        '/me/appointments',
        queryParameters: {'page': page, 'limit': limit},
      );
      final items = requireDataList(
        response.data,
      ).map(PatientAppointment.fromJson).toList(growable: false);
      final body = response.data;
      final meta = body is Map
          ? jsonMap(body['meta'])
          : const <String, dynamic>{};
      return AppointmentPage(
        items: items,
        page: jsonInt(meta['page'], fallback: page),
        total: jsonInt(meta['total'], fallback: items.length),
        hasNextPage: meta['hasNextPage'] == true,
      );
    });
  }

  Future<PatientAppointment> getById(String id) async {
    return guardApi(() async {
      final response = await _dio.get<dynamic>('/me/appointments/$id');
      return PatientAppointment.fromJson(requireDataMap(response.data));
    });
  }

  /// Đánh giá đã gửi của lịch; null khi chưa đánh giá.
  Future<AppointmentReview?> getReview(String id) async {
    return guardApi(() async {
      final response = await _dio.get<dynamic>('/me/appointments/$id/review');
      final body = response.data;
      final data = body is Map ? body['data'] : null;
      return data is Map
          ? AppointmentReview.fromJson(Map<String, dynamic>.from(data))
          : null;
    });
  }

  Future<void> submitReview({
    required String id,
    required int doctorRating,
    required int serviceRating,
    required int facilityRating,
    String? comment,
  }) async {
    final note = comment?.trim() ?? '';
    return guardApi(() async {
      await _dio.post<dynamic>(
        '/me/appointments/$id/review',
        data: {
          'doctorRating': doctorRating,
          'serviceRating': serviceRating,
          'facilityRating': facilityRating,
          if (note.isNotEmpty) 'comment': note,
        },
      );
    });
  }

  /// Người khám tự đổi giờ; trả về lịch MỚI (mã mới), lịch cũ chuyển sang đã đổi.
  Future<PatientAppointment> reschedule({
    required String id,
    required String timeSlotId,
    String? reason,
  }) async {
    return guardApi(() async {
      final note = reason?.trim() ?? '';
      final response = await _dio.post<dynamic>(
        '/me/appointments/$id/reschedule',
        data: {'timeSlotId': timeSlotId, if (note.isNotEmpty) 'reason': note},
      );
      return PatientAppointment.fromJson(requireDataMap(response.data));
    });
  }

  Future<PatientAppointment> cancel({
    required String id,
    required String reason,
  }) async {
    return guardApi(() async {
      final response = await _dio.post<dynamic>(
        '/me/appointments/$id/cancel',
        data: {'reason': reason.trim()},
      );
      return PatientAppointment.fromJson(requireDataMap(response.data));
    });
  }
}
