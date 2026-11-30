import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_dialogs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_auth_controller.dart';

/// Tab Tài khoản của bác sĩ: thông tin đăng nhập và đăng xuất. Khóa vân tay dùng chung với phần người khám.
class DoctorAccountScreen extends ConsumerWidget {
  const DoctorAccountScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(doctorAuthControllerProvider).user;
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    return Scaffold(
      appBar: AppBar(title: const Text('Tài khoản')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(AppSpacing.page),
          children: [
            AppSurfaceCard(
              child: Row(
                children: [
                  CircleAvatar(
                    radius: 28,
                    backgroundColor: colors.primarySoft,
                    child: Icon(Icons.person_outlined, color: colors.primary),
                  ),
                  const SizedBox(width: AppSpacing.md),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          user?.fullName ?? 'Bác sĩ',
                          style: text.titleMedium,
                        ),
                        if (user?.email != null)
                          Text(
                            user!.email!,
                            style: text.bodySmall?.copyWith(
                              color: colors.muted,
                            ),
                          ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            if (user?.mustChangePassword ?? false) ...[
              const SizedBox(height: AppSpacing.md),
              Container(
                padding: const EdgeInsets.all(AppSpacing.md),
                decoration: BoxDecoration(
                  color: colors.warningContainer,
                  borderRadius: BorderRadius.circular(AppRadius.md),
                ),
                child: Text(
                  'Tài khoản cần đổi mật khẩu trước khi dùng các chức năng khác. Hãy đăng nhập trang quản trị trên web để đổi.',
                  style: text.bodyMedium?.copyWith(color: colors.warning),
                ),
              ),
            ],
            const SizedBox(height: AppSpacing.lg),
            AppPrimaryButton(
              label: 'Đăng xuất',
              icon: Icons.logout_outlined,
              variant: AppButtonVariant.secondary,
              onPressed: () async {
                final ok = await showAppConfirmDialog(
                  context,
                  title: 'Đăng xuất?',
                  message:
                      'Bạn sẽ cần mật khẩu và mã xác thực để đăng nhập lại.',
                  confirmLabel: 'Đăng xuất',
                );
                if (ok != true || !context.mounted) return;
                await ref.read(doctorAuthControllerProvider.notifier).logout();
                if (context.mounted) context.go('/doctor/login');
              },
            ),
          ],
        ),
      ),
    );
  }
}
