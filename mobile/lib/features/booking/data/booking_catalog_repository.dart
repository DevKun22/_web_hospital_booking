import 'dart:math' as math;

import 'package:hospital_booking_mobile/features/catalog/domain/catalog_entities.dart';
import 'package:dio/dio.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/network/api_contract.dart';
import 'package:hospital_booking_mobile/core/network/json_readers.dart';
import 'package:hospital_booking_mobile/features/booking/domain/booking_catalog.dart';
import 'package:hospital_booking_mobile/features/packages/domain/medical_package.dart';

import 'package:hospital_booking_mobile/core/network/api_guard.dart';

class BookingCatalog {
  const BookingCatalog({
    required this.departments,
    required this.doctors,
    this.packages = const [],
    this.listPageSize = 8,
  });

  final List<CatalogDepartment> departments;
  final List<CatalogDoctor> doctors;
  final List<MedicalPackage> packages;

  /// Số mục mỗi lần hiện của danh sách, quản trị đặt.
  final int listPageSize;
}

class BookingCatalogRepository {
  BookingCatalogRepository(this._dio);

  final Dio _dio;

  Future<BookingCatalog> fetchCatalog() async {
    return guardApi(() async {
      final response = await _dio.get<dynamic>(
        '/public/bootstrap',
        queryParameters: {'view': 'catalog'},
      );
      final data = requireDataMap(response.data);
      return BookingCatalog(
        departments: _list(
          data,
          'departments',
        ).map(CatalogDepartment.fromJson).toList(growable: false),
        doctors: _list(
          data,
          'doctors',
        ).map(CatalogDoctor.fromJson).toList(growable: false),
        packages: _list(
          data,
          'packages',
        ).map(MedicalPackage.fromJson).toList(growable: false),
        listPageSize: math.max(1, jsonInt(data['listPageSize'], fallback: 8)),
      );
    });
  }

  List<Map<String, dynamic>> _list(Map<String, dynamic> data, String key) {
    final value = data[key];
    if (value is! List) {
      throw const ApiException(
        kind: ApiErrorKind.unknown,
        code: 'INVALID_API_CONTRACT',
        message: 'Phản hồi máy chủ không đúng định dạng.',
      );
    }

    return value
        .whereType<Map>()
        .map((item) => Map<String, dynamic>.from(item))
        .toList(growable: false);
  }

  Future<CatalogDoctor> fetchDoctor(String doctorId) async {
    return guardApi(() async {
      final response = await _dio.get<dynamic>('/doctors/$doctorId');
      return CatalogDoctor.fromJson(requireDataMap(response.data));
    });
  }

  /// Số ngày đang mở đặt trực tuyến theo cấu hình của cơ sở khám.
  Future<int> fetchOpenDays() async {
    return guardApi(() async {
      final response = await _dio.get<dynamic>('/booking-window');
      final days = jsonInt(requireDataMap(response.data)['openDays']);
      return days > 0 ? days : 60;
    });
  }

  Future<List<BookingSlot>> fetchAvailableSlots({
    required String doctorId,
    required String date,
  }) async {
    return guardApi(() async {
      final response = await _dio.get<dynamic>(
        '/doctors/$doctorId/available-slots',
        queryParameters: {'date': date},
      );
      return requireDataList(
        response.data,
      ).map(BookingSlot.fromJson).toList(growable: false);
    });
  }

  /// Ngày còn khung giờ trống của bác sĩ trong khoảng [from, to] (yyyy-MM-dd) và số khung của từng ngày.
  Future<Map<String, int>> fetchAvailableDates({
    required String doctorId,
    required String from,
    required String to,
  }) async {
    return guardApi(() async {
      final response = await _dio.get<dynamic>(
        '/doctors/$doctorId/available-dates',
        queryParameters: {'from': from, 'to': to},
      );
      final result = <String, int>{};
      for (final item in requireDataList(response.data)) {
        final date = jsonDateOnly(item['date']?.toString() ?? '');
        final count = item['count'];
        if (date.isNotEmpty && count is num && count > 0) {
          result[date] = count.toInt();
        }
      }
      return result;
    });
  }
}
