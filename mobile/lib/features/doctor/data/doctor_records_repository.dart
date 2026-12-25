import 'package:dio/dio.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/network/api_contract.dart';
import 'package:hospital_booking_mobile/core/network/api_guard.dart';
import 'package:hospital_booking_mobile/core/network/json_readers.dart';
import 'package:hospital_booking_mobile/core/paging/catalog_page.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_attachment.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_record.dart';
import 'package:hospital_booking_mobile/features/medical_records/data/medical_records_repository.dart';
import 'package:hospital_booking_mobile/features/medical_records/domain/patient_medical_record.dart';

/// Cách xem danh sách hồ sơ khám của bác sĩ, ánh xạ sang tham số `status` của `/dashboard/medical-records`.
enum DoctorRecordView { unfinished, draft, published, archived }

/// Nội dung khám bác sĩ ghi vào hồ sơ. Trường rỗng được gửi là `null` để xóa nội dung cũ.
class DoctorRecordContent {
  const DoctorRecordContent({
    required this.before,
    required this.after,
    this.editStart = const {},
  });

  /// Bản đang lưu và bản vừa ghi, theo tên ô máy chủ dùng.
  final Map<String, String?> before;
  final Map<String, String?> after;

  /// Nội dung lúc bác sĩ bắt đầu sửa, của những ô máy chủ đã đổi trong lúc đang gõ.
  final Map<String, String?> editStart;

  /// Chỉ gửi ô đã sửa, kèm nội dung ô đó trước khi sửa để máy chủ không ghi đè nội dung nơi khác vừa sửa.
  Map<String, dynamic> toJson() {
    final changes = {
      for (final MapEntry(:key, :value) in after.entries)
        if (_clean(value) != _clean(before[key])) key: _clean(value),
    };
    return {
      ...changes,
      if (changes.isNotEmpty)
        'previous': {
          for (final key in changes.keys)
            key: _clean(
              editStart.containsKey(key) ? editStart[key] : before[key],
            ),
        },
    };
  }
}

/// Kết quả xét nghiệm bác sĩ nhập tay (tên, giá trị, đơn vị, khoảng tham chiếu, kết luận) và tệp đính kèm.
/// [changeFile] false là giữ nguyên tệp hiện có (không gửi `fileUrl`); true thì [fileUrl] là tệp mới, null là gỡ tệp.
class DoctorLabInput {
  const DoctorLabInput({
    required this.testName,
    this.resultValue,
    this.unit,
    this.referenceRange,
    this.conclusion,
    this.changeFile = false,
    this.fileUrl,
  });

  final String testName;
  final String? resultValue;
  final String? unit;
  final String? referenceRange;
  final String? conclusion;
  final bool changeFile;
  final String? fileUrl;

  Map<String, dynamic> toJson() => {
    'testName': testName.trim(),
    'resultValue': _clean(resultValue),
    'unit': _clean(unit),
    'referenceRange': _clean(referenceRange),
    'conclusion': _clean(conclusion),
    if (changeFile) 'fileUrl': fileUrl,
  };
}

String? _clean(String? value) {
  final text = value?.trim();
  return text == null || text.isEmpty ? null : text;
}

/// Hồ sơ khám và kết quả xét nghiệm qua `/dashboard/medical-records`. Mọi thay đổi trả về hồ sơ mới nhất.
class DoctorRecordsRepository {
  DoctorRecordsRepository(this._dio);

  final Dio _dio;

  Future<CatalogPage<DoctorRecord>> fetchPage({
    required DoctorRecordView view,
    String? search,
    int page = 1,
    int limit = 20,
    CancelToken? cancelToken,
  }) => guardApi(() async {
    final response = await _dio.get<dynamic>(
      '/dashboard/medical-records',
      queryParameters: {
        if (view == DoctorRecordView.unfinished) 'view': 'UNFINISHED',
        if (view == DoctorRecordView.draft) 'status': 'DRAFT',
        if (view == DoctorRecordView.published) 'status': 'PUBLISHED',
        if (view == DoctorRecordView.archived) 'status': 'ARCHIVED',
        if (search != null && search.trim().isNotEmpty) 'q': search.trim(),
        'page': page,
        'limit': limit,
      },
      cancelToken: cancelToken,
    );
    return _page(response.data, page: page, limit: limit);
  });

  /// Các lần khám trước của đúng người khám trong hồ sơ [recordId] (máy chủ lọc, không trộn hồ sơ người thân), mới nhất trước.
  /// Chỉ gồm hồ sơ do bác sĩ đang đăng nhập lập.
  Future<CatalogPage<DoctorRecord>> fetchPrevious(String recordId) =>
      guardApi(() async {
        final response = await _dio.get<dynamic>(
          '/dashboard/medical-records',
          queryParameters: {'previousOf': recordId, 'limit': previousLimit},
        );
        return _page(response.data, page: 1, limit: previousLimit);
      });

  /// Trần một trang của máy chủ; nhiều hơn thì màn danh sách ghi rõ chỉ hiện chừng này lần gần nhất.
  static const previousLimit = 100;

  CatalogPage<DoctorRecord> _page(
    dynamic body, {
    required int page,
    required int limit,
  }) {
    final data = requireDataMap(body);
    final meta = jsonMap(data['pagination']);
    return CatalogPage<DoctorRecord>(
      items: decodeJsonList(data['items'], DoctorRecord.fromJson),
      page: jsonInt(meta['page'], fallback: page),
      limit: jsonInt(meta['limit'], fallback: limit),
      total: jsonInt(meta['total']),
      totalPages: jsonInt(meta['totalPages']),
    );
  }

  /// Lưu trữ hồ sơ: người khám không còn thấy kết quả.
  Future<DoctorRecord> archive(String id) => _record(
    () => _dio.patch<dynamic>(
      '/dashboard/medical-records/${Uri.encodeComponent(id)}/archive',
    ),
    id,
  );

  Future<DoctorRecord> getById(String id) => guardApi(() async {
    final response = await _dio.get<dynamic>(
      '/dashboard/medical-records/${Uri.encodeComponent(id)}',
    );
    return DoctorRecord.fromJson(requireDataMap(response.data));
  });

  /// Hồ sơ của một lịch hẹn, hoặc null khi lịch chưa bắt đầu khám nên chưa có hồ sơ. Máy chủ chưa lọc theo mã lịch,
  /// nên tìm theo mã đặt lịch rồi chọn đúng hồ sơ của lịch này.
  Future<DoctorRecord?> findByAppointment({
    required String appointmentId,
    required String bookingCode,
  }) => guardApi(() async {
    final response = await _dio.get<dynamic>(
      '/dashboard/medical-records',
      queryParameters: {'q': bookingCode, 'limit': 5},
    );
    final items = decodeJsonList(
      requireDataMap(response.data)['items'],
      DoctorRecord.fromJson,
    );
    for (final item in items) {
      if (item.appointmentId == appointmentId) return item;
    }
    return null;
  });

  Future<DoctorRecord> updateContent(String id, DoctorRecordContent content) =>
      _record(
        () => _dio.patch<dynamic>(
          '/dashboard/medical-records/${Uri.encodeComponent(id)}',
          data: content.toJson(),
        ),
        id,
      );

  /// Công bố hồ sơ cho người khám xem; người khám nhận thông báo.
  Future<DoctorRecord> publish(String id) => _record(
    () => _dio.patch<dynamic>(
      '/dashboard/medical-records/${Uri.encodeComponent(id)}/publish',
    ),
    id,
  );

  Future<DoctorRecord> addLab(String id, DoctorLabInput input) => _record(
    () => _dio.post<dynamic>(
      '/dashboard/medical-records/${Uri.encodeComponent(id)}/lab-results',
      data: input.toJson(),
    ),
    id,
  );

  Future<DoctorRecord> updateLab(
    String id,
    String labId,
    DoctorLabInput input,
  ) => _record(
    () => _dio.patch<dynamic>(
      '/dashboard/medical-records/${Uri.encodeComponent(id)}/lab-results/${Uri.encodeComponent(labId)}',
      data: input.toJson(),
    ),
    id,
  );

  /// Tải tệp PDF hoặc ảnh lên kho tệp bệnh án, trả địa chỉ để gắn vào kết quả xét nghiệm. Máy chủ kiểm tra lại loại tệp
  /// theo nội dung và dung lượng (tối đa 10 MB).
  Future<String> uploadMedicalFile(
    DoctorAttachment file, {
    CancelToken? cancelToken,
  }) => guardApi(() async {
    final response = await _dio.post<dynamic>(
      '/uploads/medical-files',
      data: FormData.fromMap({
        'file': MultipartFile.fromBytes(
          file.bytes,
          filename: file.name,
          contentType: DioMediaType.parse(
            file.mimeType ?? 'application/octet-stream',
          ),
        ),
      }),
      cancelToken: cancelToken,
    );
    final item = jsonMap(requireDataMap(response.data)['item']);
    final url = jsonNullableString(item['url']);
    if (url == null) {
      throw const ApiException(
        kind: ApiErrorKind.unknown,
        message: 'Máy chủ chưa trả địa chỉ tệp. Vui lòng thử lại.',
      );
    }
    return url;
  });

  /// Tải tệp của hồ sơ để xem trong app (cần quyền xem hồ sơ): tệp của kết quả xét nghiệm [labId], hoặc tệp kết quả chung.
  Future<MedicalDocument> fetchFile(String id, {String? labId}) =>
      guardApi(() async {
        final lab = labId == null
            ? ''
            : '/lab-results/${Uri.encodeComponent(labId)}';
        final response = await _dio.get<List<int>>(
          '/dashboard/medical-records/${Uri.encodeComponent(id)}$lab/file',
          options: Options(responseType: ResponseType.bytes),
        );
        return medicalDocumentFromResponse(response);
      });

  Future<DoctorRecord> deleteLab(String id, String labId) => _record(
    () => _dio.delete<dynamic>(
      '/dashboard/medical-records/${Uri.encodeComponent(id)}/lab-results/${Uri.encodeComponent(labId)}',
    ),
    id,
  );

  /// Chạy một thay đổi rồi đọc lại hồ sơ, để màn hình luôn hiện đúng dữ liệu máy chủ (kể cả đơn và kết quả nhúng).
  Future<DoctorRecord> _record(
    Future<Response<dynamic>> Function() change,
    String id,
  ) => guardApi(() async {
    await change();
    final response = await _dio.get<dynamic>(
      '/dashboard/medical-records/${Uri.encodeComponent(id)}',
    );
    return DoctorRecord.fromJson(requireDataMap(response.data));
  });
}
