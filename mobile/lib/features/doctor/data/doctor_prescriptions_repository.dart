import 'package:dio/dio.dart';
import 'package:hospital_booking_mobile/core/network/api_contract.dart';
import 'package:hospital_booking_mobile/core/network/api_guard.dart';
import 'package:hospital_booking_mobile/core/network/json_readers.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_record.dart';

/// Một dòng thuốc bác sĩ kê. [medicineId] null (hoặc [buyOutside]) là thuốc người khám tự mua ngoài, không trừ kho.
class DoctorPrescriptionItemInput {
  const DoctorPrescriptionItemInput({
    required this.medicineName,
    this.medicineId,
    this.buyOutside = false,
    this.dosage,
    this.frequency,
    this.duration,
    this.quantity,
    this.unit,
    this.instruction,
  });

  final String medicineName;
  final String? medicineId;
  final bool buyOutside;
  final String? dosage;
  final String? frequency;
  final String? duration;
  final int? quantity;
  final String? unit;
  final String? instruction;

  Map<String, dynamic> toJson() => {
    'medicineId': medicineId,
    'buyOutside': buyOutside,
    'medicineName': medicineName.trim(),
    'dosage': _clean(dosage),
    'frequency': _clean(frequency),
    'duration': _clean(duration),
    'quantity': quantity,
    'unit': _clean(unit),
    'instruction': _clean(instruction),
  };
}

String? _clean(String? value) {
  final text = value?.trim();
  return text == null || text.isEmpty ? null : text;
}

/// Đơn thuốc qua `/dashboard/prescriptions` và `/dashboard/medical-records/:id/prescription`. Các thay đổi không trả dữ
/// liệu: màn hình đọc lại hồ sơ khám (đã nhúng đơn) để hiện trạng thái mới nhất.
class DoctorPrescriptionsRepository {
  DoctorPrescriptionsRepository(this._dio);

  final Dio _dio;

  /// Danh mục thuốc để chọn: chỉ tên, đơn vị và mức khả dụng, không có số tồn hay giá.
  Future<List<DoctorMedicineOption>> medicineOptions(
    String query, {
    CancelToken? cancelToken,
  }) => guardApi(() async {
    final response = await _dio.get<dynamic>(
      '/dashboard/prescriptions/medicine-options',
      queryParameters: {
        if (query.trim().isNotEmpty) 'q': query.trim(),
        'limit': 30,
      },
      cancelToken: cancelToken,
    );
    final body = response.data;
    return decodeJsonList(
      body is Map ? body['data'] : null,
      DoctorMedicineOption.fromJson,
    );
  });

  /// Tạo đơn nháp từ hồ sơ khám, có thể kèm các dòng thuốc ban đầu. Trả mã đơn mới.
  Future<String> create(
    String recordId, {
    String? note,
    List<DoctorPrescriptionItemInput> items = const [],
  }) => guardApi(() async {
    final response = await _dio.post<dynamic>(
      '/dashboard/medical-records/${Uri.encodeComponent(recordId)}/prescription',
      data: {
        'note': _clean(note),
        'items': [for (final item in items) item.toJson()],
      },
    );
    return jsonString(requireDataMap(response.data)['id']);
  });

  Future<void> updateNote(String id, String? note) => _send(
    () => _dio.patch<dynamic>(
      '/dashboard/prescriptions/${Uri.encodeComponent(id)}',
      data: {'note': _clean(note)},
    ),
  );

  Future<void> addItem(String id, DoctorPrescriptionItemInput item) => _send(
    () => _dio.post<dynamic>(
      '/dashboard/prescriptions/${Uri.encodeComponent(id)}/items',
      data: item.toJson(),
    ),
  );

  Future<void> updateItem(
    String id,
    String itemId,
    DoctorPrescriptionItemInput item,
  ) => _send(
    () => _dio.patch<dynamic>(
      '/dashboard/prescriptions/${Uri.encodeComponent(id)}/items/${Uri.encodeComponent(itemId)}',
      data: item.toJson(),
    ),
  );

  Future<void> deleteItem(String id, String itemId) => _send(
    () => _dio.delete<dynamic>(
      '/dashboard/prescriptions/${Uri.encodeComponent(id)}/items/${Uri.encodeComponent(itemId)}',
    ),
  );

  /// Phát hành đơn: từ đây dược sĩ thấy đơn để cấp thuốc, bác sĩ không sửa dòng thuốc được nữa.
  /// [acknowledgeShortage]: bác sĩ đã đồng ý để người khám tự mua phần kho không đủ.
  Future<void> issue(String id, {bool acknowledgeShortage = false}) => _send(
    () => _dio.patch<dynamic>(
      '/dashboard/prescriptions/${Uri.encodeComponent(id)}/issue',
      data: {if (acknowledgeShortage) 'acknowledgeShortage': true},
    ),
  );

  /// Tiền thuốc của đơn đã thu; lớn hơn 0 thì hủy đơn phải ghi lý do.
  Future<int> collected(String id) => guardApi(() async {
    final response = await _dio.get<dynamic>(
      '/dashboard/prescriptions/${Uri.encodeComponent(id)}/billing',
    );
    return jsonNullableInt(requireDataMap(response.data)['collected']) ?? 0;
  });

  Future<void> cancel(String id, {String? reason}) => _send(
    () => _dio.patch<dynamic>(
      '/dashboard/prescriptions/${Uri.encodeComponent(id)}/cancel',
      data: {'reason': ?_clean(reason)},
    ),
  );

  /// Đơn đã phát hành: đánh dấu dòng kho không cấp được là mua ngoài hoặc hết hàng.
  Future<void> resolveItem(
    String id,
    String itemId, {
    required bool outOfStock,
    String? note,
  }) => _send(
    () => _dio.patch<dynamic>(
      '/dashboard/prescriptions/${Uri.encodeComponent(id)}/items/${Uri.encodeComponent(itemId)}/fulfillment',
      data: {
        'status': outOfStock ? 'OUT_OF_STOCK' : 'OUTSIDE',
        'note': _clean(note),
      },
    ),
  );

  Future<void> _send(Future<Response<dynamic>> Function() call) =>
      guardApi(() async {
        await call();
      });
}
