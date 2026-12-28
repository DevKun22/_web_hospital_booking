import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/widgets/app_info_list.dart';
import 'package:hospital_booking_mobile/core/widgets/app_status.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:hospital_booking_mobile/features/app_update/app_update_sheet.dart';
import 'package:hospital_booking_mobile/features/security/application/app_lock_controller.dart';
import 'package:hospital_booking_mobile/features/notifications/application/push_notifications_controller.dart';
import 'package:hospital_booking_mobile/features/notifications/domain/push_permission_status.dart';
import 'package:hospital_booking_mobile/features/profile/domain/patient_profile.dart';

/// Các nhóm của tab Tài khoản: Sức khỏe, Ứng dụng, Trợ giúp.
class ProfileMenuGroups extends ConsumerWidget {
  const ProfileMenuGroups({
    super.key,
    required this.profile,
    required this.pushState,
  });

  final PatientProfile profile;
  final PushNotificationsState pushState;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final lock = ref.watch(appLockControllerProvider);
    final missing = [
      if (profile.hasBhyt && profile.healthInsuranceCode == null) 'mã thẻ',
      if (!profile.hasHealthInfo) 'dị ứng và tiền sử',
    ];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AppInfoSection(
          title: 'Sức khỏe',
          children: [
            ProfileMenuRow(
              key: const Key('profile-health'),
              icon: Icons.health_and_safety_outlined,
              title: 'Bảo hiểm và sức khỏe',
              warning: missing.isEmpty ? null : 'Thiếu ${missing.join(', ')}',
              onTap: () => context.push('/profile/health'),
            ),
            ProfileMenuRow(
              key: const Key('profile-dependents'),
              icon: Icons.family_restroom_outlined,
              title: 'Người thân',
              onTap: () => context.push('/dependents'),
            ),
          ],
        ),
        AppInfoSection(
          title: 'Ứng dụng',
          children: [
            ProfileMenuRow(
              key: const Key('profile-app-lock'),
              icon: Icons.fingerprint_outlined,
              title: 'Khóa bằng vân tay',
              switchValue: lock.enabled,
              switchBusy: lock.isChecking || lock.isAuthenticating,
              onSwitch: (enabled) async {
                final changed = await ref
                    .read(appLockControllerProvider.notifier)
                    .setEnabled(enabled);
                if (!context.mounted) return;
                showAppToast(
                  context,
                  changed
                      ? enabled
                            ? 'Đã bật khóa ứng dụng trên thiết bị này.'
                            : 'Đã tắt khóa ứng dụng trên thiết bị này.'
                      : ref.read(appLockControllerProvider).message ??
                            'Thiết bị chưa sẵn sàng. Hãy thiết lập khóa màn hình trong Cài đặt hệ thống.',
                  tone: changed ? AppStatusTone.success : AppStatusTone.warning,
                );
              },
            ),
            ProfileMenuRow(
              key: const Key('profile-notification-settings'),
              icon: Icons.notifications_none_outlined,
              title: 'Thông báo',
              trailingText: profileNotificationStatus(pushState),
              onTap: () => context.push('/notification-settings'),
            ),
            const AppVersionRow(),
          ],
        ),
        AppInfoSection(
          title: 'Trợ giúp',
          children: [
            ProfileMenuRow(
              key: const Key('profile-support-center'),
              icon: Icons.support_agent_outlined,
              title: 'Trung tâm hỗ trợ',
              onTap: () => context.push('/support'),
            ),
          ],
        ),
      ],
    );
  }
}

/// Một dòng của tab Tài khoản. Mũi tên hoặc công tắc luôn nằm sát phải; chữ dài thì phần trạng thái tự xuống dòng.
class ProfileMenuRow extends StatelessWidget {
  const ProfileMenuRow({
    super.key,
    required this.icon,
    required this.title,
    this.onTap,
    this.warning,
    this.trailingText,
    this.danger = false,
    this.busy = false,
    this.switchValue,
    this.switchBusy = false,
    this.onSwitch,
  });

  final IconData icon;
  final String title;

  /// Lời nhắc còn thiếu gì, hiện dưới tên mục.
  final String? warning;
  final VoidCallback? onTap;

  /// Dòng có công tắc thay cho mũi tên: bấm cả dòng cũng đổi công tắc.
  final bool? switchValue;
  final bool switchBusy;
  final ValueChanged<bool>? onSwitch;

  final String? trailingText;

  /// Việc rời đi như đăng xuất: chữ đỏ, không có mũi tên.
  final bool danger;
  final bool busy;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final toggle = switchValue;
    return InkWell(
      onTap: toggle == null
          ? onTap
          : switchBusy
          ? null
          : () => onSwitch?.call(!toggle),
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: AppSize.optionRowHeight),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
          child: Row(
            children: [
              if (busy)
                const SizedBox.square(
                  dimension: 22,
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
              else
                Icon(
                  icon,
                  size: 22,
                  color: danger ? colors.danger : colors.primary,
                ),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Wrap(
                  alignment: WrapAlignment.spaceBetween,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  spacing: AppSpacing.xs,
                  children: [
                    Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          title,
                          style: danger
                              ? text.bodyLarge?.copyWith(color: colors.danger)
                              : text.bodyLarge,
                        ),
                        if (warning != null)
                          Text(
                            warning!,
                            style: text.bodySmall?.copyWith(
                              color: colors.warning,
                            ),
                          ),
                      ],
                    ),
                    if (trailingText != null)
                      Text(
                        trailingText!,
                        style: text.labelMedium?.copyWith(color: colors.muted),
                      ),
                  ],
                ),
              ),
              if (toggle != null)
                Switch(
                  key: const Key('app-lock-switch'),
                  value: toggle,
                  onChanged: switchBusy ? null : onSwitch,
                )
              else if (!danger && onTap != null)
                Icon(Icons.chevron_right_outlined, color: colors.muted),
            ],
          ),
        ),
      ),
    );
  }
}

String profileNotificationStatus(PushNotificationsState state) {
  if (state.isCheckingPermission) return 'Đang kiểm tra';
  return switch (state.permission) {
    PushPermissionStatus.authorized =>
      state.isTokenRegistered ? 'Đang bật' : 'Đang đồng bộ',
    PushPermissionStatus.provisional => 'Tạm thời',
    PushPermissionStatus.denied => 'Đang tắt',
    PushPermissionStatus.notDetermined => 'Chưa thiết lập',
    PushPermissionStatus.unknown => 'Chưa xác định',
  };
}
