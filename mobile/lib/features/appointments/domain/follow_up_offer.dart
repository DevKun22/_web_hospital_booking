import 'package:hospital_booking_mobile/core/network/json_readers.dart';

/// Lời hẹn tái khám của bác sĩ trong một hồ sơ khám đã công bố.
class FollowUpOffer {
  const FollowUpOffer({
    required this.recordId,
    required this.date,
    required this.doctorId,
    required this.doctorName,
    required this.departmentId,
    required this.patientName,
    required this.canBook,
    this.note,
    this.dependentProfileId,
    this.appointment,
  });

  static FollowUpOffer? fromJson(dynamic value) {
    if (value is! Map) return null;
    final json = jsonMap(value);
    final doctor = jsonMap(json['doctor']);
    final booked = jsonMap(json['appointment']);
    return FollowUpOffer(
      recordId: jsonString(json['recordId']),
      date: jsonDateOnly(json['date']),
      note: jsonNullableString(json['note']),
      doctorId: jsonString(doctor['id']),
      doctorName: jsonString(doctor['fullName']),
      departmentId: jsonString(doctor['departmentId']),
      patientName: jsonString(json['patientName']),
      dependentProfileId: jsonNullableString(json['dependentProfileId']),
      appointment: booked.isEmpty
          ? null
          : (
              id: jsonString(booked['id']),
              date: jsonDateOnly(booked['date']),
              startTime: jsonString(booked['startTime']),
            ),
      canBook: json['canBook'] == true,
    );
  }

  final String recordId;

  /// Ngày hẹn dạng yyyy-MM-dd.
  final String date;
  final String? note;
  final String doctorId;
  final String doctorName;
  final String departmentId;
  final String patientName;
  final String? dependentProfileId;

  /// Lịch tái khám đã đặt theo lời hẹn này.
  final ({String id, String date, String startTime})? appointment;
  final bool canBook;

  /// Màn đặt lịch đã điền sẵn bác sĩ, người được khám và ngày hẹn; ngày đã qua thì mở từ [today].
  String bookingLocation(String today) => Uri(
    path: '/booking',
    queryParameters: {
      'departmentId': departmentId,
      'doctorId': doctorId,
      'date': date.compareTo(today) < 0 ? today : date,
      'browseSlots': '1',
      'followUpRecordId': recordId,
      'dependentId': ?dependentProfileId,
    },
  ).toString();
}
