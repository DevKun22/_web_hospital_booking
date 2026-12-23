import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/widgets/app_retry_button.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_result_view.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_controller.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_state.dart';
import 'package:hospital_booking_mobile/features/auth/presentation/login_panel.dart';

/// Bao quanh màn hình cần tài khoản. Đã đăng nhập thì hiện màn hình; chưa thì hiện thẳng khối đăng nhập tại màn đó
/// (email rồi mã), đăng nhập xong nội dung hiện ra luôn, không chuyển hướng. Đang khôi phục phiên thì chờ, mất mạng thì cho thử lại.
class AuthGate extends ConsumerWidget {
  const AuthGate({super.key, required this.title, required this.child});

  /// Tên mục, dùng trong lời mời ("Lịch của tôi").
  final String title;
  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final auth = ref.watch(authControllerProvider);
    if (auth.isAuthenticated || auth.status == AuthStatus.loggingOut) {
      return child;
    }
    if (auth.status == AuthStatus.bootstrapping) {
      return const _GateScaffold(
        child: Padding(
          padding: EdgeInsets.all(AppSpacing.md),
          child: AppLoadingSkeleton(height: 160),
        ),
      );
    }
    if (auth.status == AuthStatus.offline ||
        auth.status == AuthStatus.offlineBrowsing) {
      final kind = auth.error?.kind;
      final limited = kind == ApiErrorKind.rateLimited;
      final busy = kind == ApiErrorKind.server;
      return _GateScaffold(
        child: AppResultView(
          tone: AppStatusTone.warning,
          icon: limited || busy
              ? Icons.hourglass_empty_outlined
              : Icons.cloud_off_outlined,
          title: limited
              ? 'Bạn thao tác quá nhanh'
              : busy
              ? 'Hệ thống đang bận'
              : 'Chưa kết nối được máy chủ',
          message: limited || busy
              ? 'Bạn vẫn đang đăng nhập. Ứng dụng sẽ tự thử lại để mở $title.'
              : 'Kiểm tra mạng. Có mạng lại thì $title tự hiện.',
          actions: [
            AppRetryButton(
              waitSeconds: limited ? auth.error?.retryAfterSeconds : null,
              onPressed: ref
                  .read(authControllerProvider.notifier)
                  .bootstrapSession,
            ),
          ],
        ),
      );
    }
    return _GateScaffold(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.xl),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 420),
          child: LoginPanel(
            reason:
                'Đăng nhập để xem $title. Mã gửi về email, không cần mật khẩu.',
          ),
        ),
      ),
    );
  }
}

class _GateScaffold extends StatelessWidget {
  const _GateScaffold({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: context.colors.canvas,
    appBar: Navigator.of(context).canPop() ? AppBar() : null,
    body: SafeArea(
      child: Center(child: SingleChildScrollView(child: child)),
    ),
  );
}
