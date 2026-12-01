import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_dialogs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_auth_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_session.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_push_card.dart';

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
                        Text(
                          'Bác sĩ',
                          style: text.bodySmall?.copyWith(
                            color: colors.primary,
                          ),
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
            const SizedBox(height: AppSpacing.md),
            const DoctorPushCard(),
            if (user != null) ...[
              const SizedBox(height: AppSpacing.md),
              _Capabilities(user: user),
            ],
            const SizedBox(height: AppSpacing.md),
            AppSurfaceCard(
              key: const Key('doctor-change-password'),
              onTap: () => context.push('/doctor/account/password'),
              child: Row(
                children: [
                  Icon(Icons.lock_outline, color: colors.primary),
                  const SizedBox(width: AppSpacing.sm),
                  Expanded(child: Text('Đổi mật khẩu', style: text.titleSmall)),
                  Icon(Icons.chevron_right_outlined, color: colors.muted),
                ],
              ),
            ),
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

/// Những việc tài khoản này được làm, suy từ quyền của vai: bác sĩ biết vì sao một nút hiện hay ẩn.
class _Capabilities extends StatelessWidget {
  const _Capabilities({required this.user});

  final DoctorUser user;

  static const _items = <(String, String)>[
    ('appointment.exam_start', 'Bắt đầu khám'),
    ('appointment.exam_finish', 'Hoàn tất khám'),
    ('appointment.cancel', 'Hủy lịch'),
    ('schedule.lock', 'Khóa khung giờ'),
    ('schedule.request', 'Đổi lịch làm việc'),
    ('record.view', 'Xem hồ sơ khám'),
    ('record.edit', 'Ghi hồ sơ khám'),
    ('prescription.write', 'Kê đơn thuốc'),
  ];

  @override
  Widget build(BuildContext context) {
    final granted = [
      for (final (permission, label) in _items)
        if (user.can(permission)) label,
    ];
    if (granted.isEmpty) return const SizedBox.shrink();
    final text = Theme.of(context).textTheme;
    return AppSurfaceCard(
      key: const Key('doctor-capabilities'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Quyền của tài khoản', style: text.titleSmall),
          const SizedBox(height: AppSpacing.xs),
          Wrap(
            spacing: AppSpacing.xs,
            runSpacing: AppSpacing.xs,
            children: [
              for (final label in granted)
                AppStatusBadge(label: label, tone: AppStatusTone.info),
            ],
          ),
        ],
      ),
    );
  }
}
