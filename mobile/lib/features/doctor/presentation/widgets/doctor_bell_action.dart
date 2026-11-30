import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_notifications_controller.dart';

/// Chuông Thông báo ở thanh trên của các tab bác sĩ, kèm huy hiệu số chưa đọc; chạm mở hộp thư.
class DoctorBellAction extends ConsumerWidget {
  const DoctorBellAction({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final unread = ref.watch(doctorUnreadCountProvider).value ?? 0;
    return IconButton(
      key: const Key('doctor-bell'),
      tooltip: unread > 0 ? 'Thông báo, $unread chưa đọc' : 'Thông báo',
      onPressed: () => context.push('/doctor/notifications'),
      icon: Badge(
        isLabelVisible: unread > 0,
        label: Text(unread > 99 ? '99+' : '$unread'),
        child: const Icon(Icons.notifications_none_outlined),
      ),
    );
  }
}
