import 'package:dio/dio.dart';
import 'package:hospital_booking_mobile/core/network/api_contract.dart';
import 'package:hospital_booking_mobile/core/network/api_guard.dart';
import 'package:hospital_booking_mobile/core/network/json_readers.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_schedule.dart';

/// Lịch làm việc của bác sĩ qua API dashboard (máy chủ tự giới hạn theo bác sĩ đang đăng nhập).
class DoctorScheduleRepository {
  DoctorScheduleRepository(this._dio);

  final Dio _dio;

  /// Khung giờ của một ngày (yyyy-MM-dd), theo giờ khám.
  Future<List<DoctorSlot>> slotsOf(String date) => guardApi(() async {
    final response = await _dio.get<dynamic>(
      '/dashboard/doctor-time-slots',
      queryParameters: {'date': date, 'limit': 200},
    );
    return decodeJsonList(
      requireDataMap(response.data)['items'],
      DoctorSlot.fromJson,
    );
  });

  Future<void> lockSlot(String id, String reason) => guardApi(() async {
    await _dio.patch<dynamic>(
      '/dashboard/doctor-time-slots/$id/lock',
      data: {'lockReason': reason},
    );
  });

  Future<void> unlockSlot(String id) => guardApi(() async {
    await _dio.patch<dynamic>('/dashboard/doctor-time-slots/$id/unlock');
  });

  /// Báo nghỉ: đóng mọi khung giờ trống từ [from] đến [to] (yyyy-MM-dd). Lịch đã đặt không bị hủy.
  Future<DoctorTimeOffResult> closeRange(
    String from,
    String to,
    String reason,
  ) => guardApi(() async {
    final response = await _dio.post<dynamic>(
      '/dashboard/doctor-time-slots/close-range',
      data: {'from': from, 'to': to, 'reason': reason},
    );
    return DoctorTimeOffResult.fromJson(requireDataMap(response.data));
  });

  /// Mở lại các khung giờ đã khóa trong khoảng ngày; trả số khung đã mở.
  Future<int> reopenRange(String from, String to) => guardApi(() async {
    final response = await _dio.post<dynamic>(
      '/dashboard/doctor-time-slots/reopen-range',
      data: {'from': from, 'to': to},
    );
    return jsonInt(requireDataMap(response.data)['reopenedSlots']);
  });

  Future<List<DoctorShift>> shifts() => guardApi(() async {
    final response = await _dio.get<dynamic>(
      '/dashboard/doctor-schedules',
      queryParameters: {'limit': 100},
    );
    return decodeJsonList(
      requireDataMap(response.data)['items'],
      DoctorShift.fromJson,
    );
  });

  Future<List<ScheduleChangeRequest>> changeRequests() => guardApi(() async {
    final response = await _dio.get<dynamic>(
      '/dashboard/schedule-change-requests',
      queryParameters: {'limit': 50},
    );
    return decodeJsonList(
      requireDataMap(response.data)['items'],
      ScheduleChangeRequest.fromJson,
    );
  });

  Future<void> createChangeRequest(ScheduleChangeInput input) =>
      guardApi(() async {
        await _dio.post<dynamic>(
          '/dashboard/schedule-change-requests',
          data: input.toJson(),
        );
      });

  Future<void> cancelChangeRequest(String id) => guardApi(() async {
    await _dio.patch<dynamic>('/dashboard/schedule-change-requests/$id/cancel');
  });
}
