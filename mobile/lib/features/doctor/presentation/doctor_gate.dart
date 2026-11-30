import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/widgets/app_load_failure.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_auth_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_change_password_screen.dart';

/// Cổng của các màn bác sĩ: đang khôi phục phiên thì chờ, chưa nối được máy chủ thì báo và cho thử lại
/// (tự thử lại khi có mạng), còn lại mới hiện màn hình. Chưa đăng nhập đã được router chuyển về màn đăng nhập.
class DoctorGate extends ConsumerWidget {
  const DoctorGate({required this.child, super.key});

  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final auth = ref.watch(doctorAuthControllerProvider);
    return switch (auth.status) {
      // Tài khoản phải đổi mật khẩu thì chưa dùng được chức năng nào khác (máy chủ cũng chặn).
      DoctorAuthStatus.authenticated =>
        (auth.user?.mustChangePassword ?? false)
            ? const DoctorChangePasswordScreen(forced: true)
            : child,
      DoctorAuthStatus.offline => Scaffold(
        body: AppLoadFailure(
          error: auth.error!,
          title: 'Chưa khôi phục được phiên đăng nhập',
          onRetry: () =>
              ref.read(doctorAuthControllerProvider.notifier).bootstrap(),
        ),
      ),
      _ => const Scaffold(body: Center(child: CircularProgressIndicator())),
    };
  }
}
