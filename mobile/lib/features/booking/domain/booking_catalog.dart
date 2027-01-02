import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/network/json_readers.dart';

enum BookingServiceMode { doctor, package }

extension BookingServiceModeValue on BookingServiceMode {
  String get apiValue =>
      this == BookingServiceMode.package ? 'PACKAGE' : 'DOCTOR_ONLY';
}

class BookingSlot {
  const BookingSlot({
    required this.id,
    required this.date,
    required this.startTime,
    required this.endTime,
    this.facilityName,
    this.facilityAddress,
    this.capacity = 1,
    this.remaining = 1,
    this.nextQueueNumber,
    this.nextStartTime,
  });

  factory BookingSlot.fromJson(Map<String, dynamic> json) {
    final facility = jsonMap(json['facility']);
    final nextSeat = jsonMap(json['nextSeat']);
    return BookingSlot(
      id: json['id']?.toString() ?? '',
      date: jsonDateOnly(json['date']?.toString() ?? ''),
      startTime: json['startTime']?.toString() ?? '',
      endTime: json['endTime']?.toString() ?? '',
      facilityName: jsonNullableString(facility['name']),
      facilityAddress: jsonNullableString(facility['address']),
      capacity: jsonInt(json['capacity'], fallback: 1),
      remaining: jsonInt(json['remaining'], fallback: 1),
      nextQueueNumber: nextSeat.isEmpty
          ? null
          : jsonInt(nextSeat['queueNumber']),
      nextStartTime: jsonNullableString(nextSeat['startTime']),
    );
  }

  final String id;
  final String date;
  final String startTime;
  final String endTime;

  /// Nơi khám của khung giờ (thiếu: cơ sở mặc định).
  final String? facilityName;
  final String? facilityAddress;

  /// Số người khung giờ nhận và số chỗ còn lại.
  final int capacity;
  final int remaining;

  /// Số thứ tự và giờ dự kiến sẽ nhận nếu đặt ngay; null với khung một người.
  final int? nextQueueNumber;
  final String? nextStartTime;

  bool get isShared => capacity > 1;

  /// Dòng nhỏ dưới giờ trong ô chọn.
  String get seatsLeftLabel => isShared ? 'Còn $remaining chỗ' : '1 người';

  int get minutes => _minuteOf(endTime) - _minuteOf(startTime);

  /// Câu nói rõ chỗ sẽ nhận, đặt ở thanh dưới khi đã chọn giờ.
  String get seatLine => nextSeatLabel == null
      ? 'Khung riêng cho một người'
      : 'Bạn nhận $nextSeatLabel';

  String? get nextSeatLabel => nextQueueNumber == null || nextStartTime == null
      ? null
      : 'số $nextQueueNumber, khám khoảng ${formatTimeShort(nextStartTime!)}';
}

int _minuteOf(String time) {
  final parts = time.split(':');
  if (parts.length < 2) return 0;
  return (int.tryParse(parts[0]) ?? 0) * 60 + (int.tryParse(parts[1]) ?? 0);
}

class BookingSelection {
  const BookingSelection({
    this.serviceMode = BookingServiceMode.doctor,
    this.packageId,
    this.departmentId,
    this.doctorId,
    this.date,
    this.slotId,
  });

  factory BookingSelection.fromJson(Map<String, dynamic> json) =>
      BookingSelection(
        serviceMode:
            json['serviceMode']?.toString().toUpperCase() == 'PACKAGE' ||
                jsonNullableString(json['packageId']) != null
            ? BookingServiceMode.package
            : BookingServiceMode.doctor,
        packageId: jsonNullableString(json['packageId']),
        departmentId: jsonNullableString(json['departmentId']),
        doctorId: jsonNullableString(json['doctorId']),
        date: jsonNullableString(json['date']),
        slotId: jsonNullableString(json['slotId']),
      );

  final BookingServiceMode serviceMode;
  final String? packageId;
  final String? departmentId;
  final String? doctorId;
  final String? date;
  final String? slotId;

  bool get isComplete =>
      (serviceMode != BookingServiceMode.package || packageId != null) &&
      departmentId != null &&
      doctorId != null &&
      date != null &&
      slotId != null;

  Map<String, dynamic> toJson() => {
    'serviceMode': serviceMode.apiValue,
    'packageId': packageId,
    'departmentId': departmentId,
    'doctorId': doctorId,
    'date': date,
    'slotId': slotId,
  };
}
