import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/features/appointments/application/appointment_device_actions.dart';
import 'package:hospital_booking_mobile/features/appointments/domain/patient_appointment.dart';

void main() {
  const actions = AppointmentDeviceActions();
  final appointment = PatientAppointment(
    id: 'appointment with spaces',
    bookingCode: 'HB 1001/2026',
    appointmentDate: '2030-04-05',
    startTime: '09:15:00',
    endTime: '09:45:00',
    status: PatientAppointmentStatus.confirmed,
    patientName: 'Nguyễn Văn An',
    doctorName: 'BS. Trần Minh',
    departmentName: 'Tim mạch',
    finalAmount: 250000,
  );

  test('builds calendar timestamps from Vietnam time', () {
    // 09:15 giờ Việt Nam là 02:15 UTC, không phụ thuộc múi giờ của máy chạy.
    expect(
      appointment.scheduledStart?.toUtc(),
      DateTime.utc(2030, 4, 5, 2, 15),
    );
    expect(appointment.scheduledEnd?.toUtc(), DateTime.utc(2030, 4, 5, 2, 45));
  });

  test('QR payload is only the booking code staff search for at the desk', () {
    final payload = actions.qrPayload(appointment);
    expect(payload, appointment.bookingCode);
    expect(payload, isNot(contains(appointment.id)));
    expect(payload, isNot(contains(appointment.patientName)));
  });
}
