import 'package:hospital_booking_mobile/core/network/json_readers.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_appointment.dart';

/// Một kết quả xét nghiệm hoặc cận lâm sàng của hồ sơ khám.
class DoctorLabResult {
  const DoctorLabResult({
    required this.id,
    required this.testName,
    this.resultValue,
    this.unit,
    this.referenceRange,
    this.conclusion,
    this.fileUrl,
  });

  factory DoctorLabResult.fromJson(Map<String, dynamic> json) =>
      DoctorLabResult(
        id: jsonString(json['id']),
        testName: jsonString(json['testName']),
        resultValue: jsonNullableString(json['resultValue']),
        unit: jsonNullableString(json['unit']),
        referenceRange: jsonNullableString(json['referenceRange']),
        conclusion: jsonNullableString(json['conclusion']),
        fileUrl: jsonNullableString(json['fileUrl']),
      );

  final String id;
  final String testName;
  final String? resultValue;
  final String? unit;
  final String? referenceRange;
  final String? conclusion;

  /// Địa chỉ tệp đính kèm trên kho riêng tư. Chỉ dùng để biết tệp có đổi hay không; xem tệp phải qua máy chủ.
  final String? fileUrl;

  bool get hasFile => fileUrl != null;

  /// Giá trị kèm đơn vị, hoặc chỉ giá trị khi không có đơn vị; null khi chưa có giá trị.
  String? get valueLabel {
    final value = resultValue;
    if (value == null) return null;
    return unit == null ? value : '$value $unit';
  }
}

/// Một dòng thuốc trong đơn. [fulfillmentStatus]: PENDING chờ dược sĩ cấp, DISPENSED đã cấp, OUTSIDE người khám tự mua,
/// OUT_OF_STOCK kho hết hàng.
class DoctorPrescriptionItem {
  const DoctorPrescriptionItem({
    required this.id,
    required this.medicineName,
    required this.fulfillmentStatus,
    this.medicineId,
    this.dosage,
    this.frequency,
    this.duration,
    this.quantity,
    this.unit,
    this.instruction,
    this.fulfillmentNote,
  });

  factory DoctorPrescriptionItem.fromJson(Map<String, dynamic> json) =>
      DoctorPrescriptionItem(
        id: jsonString(json['id']),
        medicineId: jsonNullableString(json['medicineId']),
        medicineName: jsonString(json['medicineName']),
        dosage: jsonNullableString(json['dosage']),
        frequency: jsonNullableString(json['frequency']),
        duration: jsonNullableString(json['duration']),
        quantity: jsonNullableInt(json['quantity']),
        unit: jsonNullableString(json['unit']),
        instruction: jsonNullableString(json['instruction']),
        fulfillmentStatus: jsonString(json['fulfillmentStatus']).isEmpty
            ? 'PENDING'
            : jsonString(json['fulfillmentStatus']),
        fulfillmentNote: jsonNullableString(json['fulfillmentNote']),
      );

  final String id;
  final String? medicineId;
  final String medicineName;
  final String? dosage;
  final String? frequency;
  final String? duration;
  final int? quantity;
  final String? unit;
  final String? instruction;
  final String fulfillmentStatus;
  final String? fulfillmentNote;

  /// Thuốc mua ngoài: không đi qua kho, không trừ kho và không tính tiền.
  bool get isOutside => fulfillmentStatus == 'OUTSIDE';

  /// Dòng kho chờ cấp: bác sĩ đánh dấu được "mua ngoài" hoặc "hết hàng" khi đơn đã phát hành.
  bool get canResolve => medicineId != null && fulfillmentStatus == 'PENDING';

  String get fulfillmentLabel => switch (fulfillmentStatus) {
    'DISPENSED' => 'Đã cấp',
    'OUTSIDE' => 'Mua ngoài',
    'OUT_OF_STOCK' => 'Hết hàng',
    _ => 'Chờ cấp',
  };

  DoctorStatusTone get fulfillmentTone => switch (fulfillmentStatus) {
    'DISPENSED' => DoctorStatusTone.success,
    'OUTSIDE' => DoctorStatusTone.info,
    'OUT_OF_STOCK' => DoctorStatusTone.danger,
    _ => DoctorStatusTone.warning,
  };

  /// Liều, tần suất, thời gian dùng nối bằng dấu chấm giữa; bỏ phần trống.
  String get usage => [?dosage, ?frequency, ?duration].join(' · ');
}

/// Đơn thuốc của một hồ sơ khám: DRAFT sửa được, ISSUED đã phát hành, CANCELLED đã hủy.
class DoctorPrescription {
  const DoctorPrescription({
    required this.id,
    required this.code,
    required this.status,
    this.note,
    this.items = const [],
  });

  factory DoctorPrescription.fromJson(Map<String, dynamic> json) =>
      DoctorPrescription(
        id: jsonString(json['id']),
        code: jsonString(json['prescriptionCode']),
        status: jsonString(json['status']),
        note: jsonNullableString(json['note']),
        items: decodeJsonList(json['items'], DoctorPrescriptionItem.fromJson),
      );

  final String id;
  final String code;
  final String status;
  final String? note;
  final List<DoctorPrescriptionItem> items;

  bool get isDraft => status == 'DRAFT';
  bool get isIssued => status == 'ISSUED';

  String get statusLabel => switch (status) {
    'ISSUED' => 'Đã phát hành',
    'CANCELLED' => 'Đã hủy',
    _ => 'Nháp',
  };

  DoctorStatusTone get statusTone => switch (status) {
    'ISSUED' => DoctorStatusTone.success,
    'CANCELLED' => DoctorStatusTone.danger,
    _ => DoctorStatusTone.warning,
  };
}

/// Hồ sơ khám của một lịch hẹn: nội dung khám, kết quả xét nghiệm và các đơn thuốc.
class DoctorRecord {
  const DoctorRecord({
    required this.id,
    required this.recordCode,
    required this.status,
    required this.patientName,
    required this.appointmentId,
    required this.bookingCode,
    this.appointmentStatus = '',
    this.appointmentDate,
    this.startTime,
    this.endTime,
    this.symptoms,
    this.diagnosis,
    this.treatment,
    this.doctorNotes,
    this.followUpDate,
    this.followUpNote,
    this.followUpOf,
    this.publishedAt,
    this.hasResultFile = false,
    this.labResults = const [],
    this.prescriptions = const [],
    this.gaps = const [],
    this.prescriptionAccess = true,
  });

  factory DoctorRecord.fromJson(Map<String, dynamic> json) {
    final appointment = jsonMap(json['appointment']);
    final patient = jsonMap(json['patient']);
    final previous = jsonMap(appointment['followUpRecord']);
    return DoctorRecord(
      id: jsonString(json['id']),
      recordCode: jsonString(json['recordCode']),
      status: jsonString(json['status']),
      patientName: jsonString(appointment['patientName']).isEmpty
          ? jsonString(patient['fullName'])
          : jsonString(appointment['patientName']),
      appointmentId: jsonString(appointment['id']),
      bookingCode: jsonString(appointment['bookingCode']),
      appointmentStatus: jsonString(appointment['status']),
      appointmentDate: jsonDateTime(appointment['appointmentDate']),
      startTime: jsonNullableString(appointment['startTime']),
      endTime: jsonNullableString(appointment['endTime']),
      symptoms: jsonNullableString(json['symptoms']),
      diagnosis: jsonNullableString(json['diagnosis']),
      treatment: jsonNullableString(json['treatment']),
      doctorNotes: jsonNullableString(json['doctorNotes']),
      followUpDate: jsonNullableDateOnly(json['followUpDate']),
      followUpNote: jsonNullableString(json['followUpNote']),
      followUpOf: previous.isEmpty
          ? null
          : (
              id: jsonString(previous['id']),
              recordCode: jsonString(previous['recordCode']),
              date: jsonDateOnly(
                jsonMap(previous['appointment'])['appointmentDate'],
              ),
              diagnosis: jsonNullableString(previous['diagnosis']),
            ),
      publishedAt: jsonDateTime(json['publishedAt']),
      hasResultFile: jsonNullableString(json['resultPdfUrl']) != null,
      labResults: decodeJsonList(json['labResults'], DoctorLabResult.fromJson),
      prescriptions: decodeJsonList(
        json['prescriptions'],
        DoctorPrescription.fromJson,
      ),
      gaps: [
        for (final gap in (json['gaps'] as List?) ?? const []) jsonString(gap),
      ],
      prescriptionAccess: json['prescriptionAccess'] != false,
    );
  }

  final String id;
  final String recordCode;

  /// DRAFT nháp, PUBLISHED đã công bố cho người khám, ARCHIVED đã lưu trữ.
  final String status;
  final String patientName;
  final String appointmentId;
  final String bookingCode;
  final String appointmentStatus;
  final DateTime? appointmentDate;
  final String? startTime;
  final String? endTime;
  final String? symptoms;
  final String? diagnosis;
  final String? treatment;
  final String? doctorNotes;

  /// Ngày hẹn tái khám dạng yyyy-MM-dd và lời dặn người khám đọc được.
  final String? followUpDate;
  final String? followUpNote;

  /// Hồ sơ lần trước đã hẹn lần khám này; null khi không phải tái khám theo hẹn.
  final ({String id, String recordCode, String date, String? diagnosis})?
  followUpOf;
  final DateTime? publishedAt;

  /// Có tệp kết quả chung của hồ sơ (tải lên trên web).
  final bool hasResultFile;
  final List<DoctorLabResult> labResults;
  final List<DoctorPrescription> prescriptions;

  /// Phần còn thiếu do máy chủ xét: CONCLUSION, DRAFT_PRESCRIPTION. Chỉ để nhắc.
  final List<String> gaps;

  /// Máy chủ ẩn đơn thuốc khi vai không có quyền xem đơn.
  final bool prescriptionAccess;

  bool get isDraft => status == 'DRAFT';
  bool get isPublished => status == 'PUBLISHED';

  /// Đang khám và hồ sơ còn nháp thì nội dung tự lưu, giống web. Hồ sơ khác phải bấm Lưu để tránh sửa nhầm.
  bool get autoSaves => isDraft && appointmentStatus == 'IN_PROGRESS';

  /// Công bố được khi hồ sơ còn nháp và buổi khám đã bắt đầu (máy chủ cũng kiểm tra lại).
  bool get canPublish =>
      isDraft && const {'IN_PROGRESS', 'COMPLETED'}.contains(appointmentStatus);

  /// Phần còn thiếu viết thành lời, ví dụ "phát hành đơn thuốc nháp"; null khi đã đủ.
  String? get missingLabel {
    final parts = [
      if (gaps.contains('CONCLUSION')) 'chẩn đoán hoặc hướng điều trị',
      if (gaps.contains('DRAFT_PRESCRIPTION')) 'phát hành đơn thuốc nháp',
    ];
    return parts.isEmpty ? null : parts.join(', ');
  }

  String get statusLabel => switch (status) {
    'PUBLISHED' => 'Đã công bố',
    'ARCHIVED' => 'Đã lưu trữ',
    _ => 'Chưa công bố',
  };

  DoctorStatusTone get statusTone => switch (status) {
    'PUBLISHED' => DoctorStatusTone.success,
    'ARCHIVED' => DoctorStatusTone.info,
    _ => DoctorStatusTone.warning,
  };

  /// Đã ghi ít nhất một phần nội dung khám.
  bool get hasContent =>
      symptoms != null ||
      diagnosis != null ||
      treatment != null ||
      doctorNotes != null ||
      followUpDate != null;
}

/// Thuốc trong danh mục để chọn khi kê đơn. [availability]: IN_STOCK còn, LOW sắp hết, OUT hết.
class DoctorMedicineOption {
  const DoctorMedicineOption({
    required this.id,
    required this.name,
    required this.unit,
    required this.availability,
    this.activeIngredient,
    this.strength,
    this.dosageForm,
  });

  factory DoctorMedicineOption.fromJson(Map<String, dynamic> json) =>
      DoctorMedicineOption(
        id: jsonString(json['id']),
        name: jsonString(json['name']),
        unit: jsonString(json['unit']),
        availability: jsonString(json['availability']),
        activeIngredient: jsonNullableString(json['activeIngredient']),
        strength: jsonNullableString(json['strength']),
        dosageForm: jsonNullableString(json['dosageForm']),
      );

  final String id;
  final String name;
  final String unit;
  final String availability;
  final String? activeIngredient;
  final String? strength;
  final String? dosageForm;

  bool get isOut => availability == 'OUT';

  String get availabilityLabel => switch (availability) {
    'OUT' => 'Hết hàng',
    'LOW' => 'Sắp hết',
    _ => 'Còn hàng',
  };

  DoctorStatusTone get availabilityTone => switch (availability) {
    'OUT' => DoctorStatusTone.danger,
    'LOW' => DoctorStatusTone.warning,
    _ => DoctorStatusTone.success,
  };

  /// Hoạt chất, hàm lượng, dạng bào chế nối bằng dấu chấm giữa; bỏ phần trống.
  String get detail => [?activeIngredient, ?strength, ?dosageForm].join(' · ');
}
