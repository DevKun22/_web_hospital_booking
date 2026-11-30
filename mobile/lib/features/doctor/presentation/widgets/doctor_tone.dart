import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_appointment.dart';

/// Tông màu của nhãn trạng thái: miền bác sĩ dùng [DoctorStatusTone] (Dart thuần), giao diện đổi sang tông chung.
AppStatusTone appTone(DoctorStatusTone tone) => switch (tone) {
  DoctorStatusTone.success => AppStatusTone.success,
  DoctorStatusTone.info => AppStatusTone.info,
  DoctorStatusTone.warning => AppStatusTone.warning,
  DoctorStatusTone.danger => AppStatusTone.danger,
};
