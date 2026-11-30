import 'package:dio/dio.dart';
import 'package:hospital_booking_mobile/core/network/api_contract.dart';
import 'package:hospital_booking_mobile/core/network/api_guard.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_workspace.dart';

class DoctorWorkspaceRepository {
  DoctorWorkspaceRepository(this._dio);

  final Dio _dio;

  /// Việc trong ngày [date] (định dạng yyyy-MM-dd, giờ Việt Nam): lịch hẹn, bệnh án nháp, khung giờ.
  Future<DoctorWorkspace> fetch(String date) => guardApi(() async {
    final response = await _dio.get<dynamic>(
      '/dashboard/statistics/doctor-workspace',
      queryParameters: {'date': date},
    );
    return DoctorWorkspace.fromJson(requireDataMap(response.data));
  });
}
