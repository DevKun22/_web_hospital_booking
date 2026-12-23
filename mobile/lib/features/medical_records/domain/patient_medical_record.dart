import 'package:hospital_booking_mobile/core/state/related_records.dart';
import 'dart:typed_data';

import 'package:hospital_booking_mobile/core/formatters/professional_name_formatter.dart';

import 'package:hospital_booking_mobile/core/network/json_readers.dart';
import 'package:hospital_booking_mobile/core/state/patient_list_page.dart';

class MedicalFileAvailability {
  const MedicalFileAvailability({required this.available});

  factory MedicalFileAvailability.fromJson(dynamic value) {
    final json = jsonMap(value);
    return MedicalFileAvailability(available: json['available'] == true);
  }

  final bool available;
}

class PatientLabResult {
  const PatientLabResult({
    required this.id,
    required this.testName,
    required this.file,
    this.resultValue,
    this.unit,
    this.referenceRange,
    this.conclusion,
    this.createdAt,
  });

  factory PatientLabResult.fromJson(Map<String, dynamic> json) =>
      PatientLabResult(
        id: jsonText(json['id']),
        testName: jsonText(json['testName'], fallback: 'Xét nghiệm'),
        resultValue: jsonNullableString(json['resultValue']),
        unit: jsonNullableString(json['unit']),
        referenceRange: jsonNullableString(json['referenceRange']),
        conclusion: jsonNullableString(json['conclusion']),
        createdAt: jsonDateTime(json['createdAt']),
        file: MedicalFileAvailability.fromJson(json['file']),
      );

  final String id;
  final String testName;
  final String? resultValue;
  final String? unit;
  final String? referenceRange;
  final String? conclusion;
  final DateTime? createdAt;
  final MedicalFileAvailability file;

  String? get displayResult {
    if (resultValue == null) return null;
    return unit == null ? resultValue : '$resultValue $unit';
  }
}

/// Đơn thuốc thuộc phiếu khám, kèm tiền của đơn (chỉ có ở màn chi tiết).
class RecordPrescription {
  const RecordPrescription({
    required this.id,
    required this.code,
    required this.cancelled,
    required this.medicines,
    required this.collected,
    required this.unpaid,
    required this.unpaidAtCounter,
    required this.refundPending,
    required this.refunded,
  });

  factory RecordPrescription.fromJson(Map<String, dynamic> json) {
    final billing = jsonMap(json['billing']);
    final rawItems = json['items'];
    return RecordPrescription(
      id: jsonText(json['id']),
      code: jsonText(json['prescriptionCode']),
      cancelled: json['status'] == 'CANCELLED',
      medicines: rawItems is List
          ? rawItems
                .whereType<Map>()
                .map((item) {
                  final line = Map<String, dynamic>.from(item);
                  final quantity = jsonInt(line['quantity']);
                  final unit = jsonNullableString(line['unit']) ?? '';
                  final name = jsonText(line['medicineName']);
                  return quantity > 0 ? '$name · $quantity $unit'.trim() : name;
                })
                .toList(growable: false)
          : const [],
      collected: jsonInt(billing['collected']),
      unpaid: jsonInt(billing['unpaid']),
      unpaidAtCounter: jsonInt(billing['unpaidAtCounter']),
      refundPending: jsonInt(billing['refundPending']),
      refunded: jsonInt(billing['refunded']),
    );
  }

  final String id;
  final String code;
  final bool cancelled;
  final List<String> medicines;
  final int collected;
  final int unpaid;
  final int unpaidAtCounter;
  final int refundPending;
  final int refunded;
}

class PatientMedicalRecord {
  const PatientMedicalRecord({
    this.related,
    required this.id,
    required this.recordCode,
    required this.status,
    required this.appointmentId,
    required this.bookingCode,
    required this.appointmentDate,
    required this.startTime,
    required this.endTime,
    required this.doctorName,
    required this.labResults,
    required this.resultFile,
    this.symptoms,
    this.diagnosis,
    this.treatment,
    this.prescription,
    this.doctorId,
    this.doctorAvatar,
    this.specialization,
    this.departmentName,
    this.publishedAt,
    this.createdAt,
    this.patientName,
    this.dependentProfileId,
    this.prescriptions = const [],
  });

  final RelatedRecords? related;

  factory PatientMedicalRecord.fromJson(Map<String, dynamic> json) {
    final appointment = jsonMap(json['appointment']);
    final doctor = jsonMap(json['doctor']);
    final doctorUser = jsonMap(doctor['user']);
    final department = jsonMap(doctor['department']);
    final rawLabs = json['labResults'];
    final rawPrescriptions = json['prescriptions'];
    return PatientMedicalRecord(
      related: RelatedRecords.fromJson(json['related']),
      id: jsonText(json['id']),
      recordCode: jsonText(json['recordCode']),
      symptoms: jsonNullableString(json['symptoms']),
      diagnosis: jsonNullableString(json['diagnosis']),
      treatment: jsonNullableString(json['treatment']),
      prescription: jsonNullableString(json['prescription']),
      status: jsonText(json['status']),
      publishedAt: jsonDateTime(json['publishedAt']),
      createdAt: jsonDateTime(json['createdAt']),
      appointmentId: jsonText(appointment['id']),
      bookingCode: jsonText(appointment['bookingCode']),
      patientName: jsonNullableString(appointment['patientName']),
      dependentProfileId: jsonNullableString(appointment['dependentProfileId']),
      appointmentDate: jsonDateOnly(appointment['appointmentDate']),
      startTime: jsonText(appointment['startTime']),
      endTime: jsonText(appointment['endTime']),
      doctorId: jsonNullableString(doctor['id']),
      doctorName: formatProfessionalName(
        title: jsonNullableString(doctor['title']),
        fullName: jsonText(doctorUser['fullName']),
      ),
      doctorAvatar: jsonNullableString(doctorUser['avatar']),
      specialization: jsonNullableString(doctor['specialization']),
      departmentName: jsonNullableString(department['name']),
      labResults: rawLabs is List
          ? rawLabs
                .whereType<Map>()
                .map(
                  (item) => PatientLabResult.fromJson(
                    Map<String, dynamic>.from(item),
                  ),
                )
                .toList(growable: false)
          : const [],
      resultFile: MedicalFileAvailability.fromJson(json['resultFile']),
      prescriptions: rawPrescriptions is List
          ? rawPrescriptions
                .whereType<Map>()
                .map(
                  (item) => RecordPrescription.fromJson(
                    Map<String, dynamic>.from(item),
                  ),
                )
                .toList(growable: false)
          : const [],
    );
  }

  final String id;
  final String recordCode;
  final String? symptoms;
  final String? diagnosis;
  final String? treatment;
  final String? prescription;
  final String status;
  final DateTime? publishedAt;
  final DateTime? createdAt;
  final String appointmentId;
  final String bookingCode;
  final String? patientName;
  final String? dependentProfileId;
  final String appointmentDate;
  final String startTime;
  final String endTime;
  final String? doctorId;
  final String doctorName;
  final String? doctorAvatar;
  final String? specialization;
  final String? departmentName;
  final List<PatientLabResult> labResults;
  final MedicalFileAvailability resultFile;
  final List<RecordPrescription> prescriptions;

  String get careUnit => departmentName ?? specialization ?? '';
  bool get isDependentRecord => dependentProfileId != null;
}

typedef MedicalRecordPage = PatientListPage<PatientMedicalRecord>;

class MedicalDocument {
  const MedicalDocument({
    required this.bytes,
    required this.contentType,
    required this.fileName,
  });

  final Uint8List bytes;
  final String contentType;
  final String fileName;

  bool get isPdf =>
      contentType.toLowerCase().contains('pdf') ||
      (bytes.length >= 4 &&
          bytes[0] == 0x25 &&
          bytes[1] == 0x50 &&
          bytes[2] == 0x44 &&
          bytes[3] == 0x46);

  bool get isImage => contentType.toLowerCase().startsWith('image/');
}

class MedicalDocumentRequest {
  const MedicalDocumentRequest({required this.recordId, this.labResultId});

  final String recordId;
  final String? labResultId;

  @override
  bool operator ==(Object other) =>
      other is MedicalDocumentRequest &&
      other.recordId == recordId &&
      other.labResultId == labResultId;

  @override
  int get hashCode => Object.hash(recordId, labResultId);
}
