import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_bell_action.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_slots_page.dart';

/// Tab Lịch làm việc: khung giờ từng ngày. Báo nghỉ, ca cố định và yêu cầu đổi ca mở từ hai nút dưới dải ngày.
class DoctorScheduleScreen extends StatelessWidget {
  const DoctorScheduleScreen({super.key});

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Lịch làm việc'),
      actions: const [DoctorBellAction()],
    ),
    body: const SafeArea(child: DoctorSlotsPage()),
  );
}
