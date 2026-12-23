import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/widgets/app_info_list.dart';
import 'package:hospital_booking_mobile/core/widgets/app_status.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:hospital_booking_mobile/features/security/application/app_lock_controller.dart';
import 'package:hospital_booking_mobile/features/notifications/application/push_notifications_controller.dart';
import 'package:hospital_booking_mobile/features/notifications/domain/push_permission_status.dart';
import 'package:hospital_booking_mobile/features/profile/domain/patient_profile.dart';

/// Hai khối danh sách của tab Tài khoản: "Hồ sơ" (cá nhân, bảo hiểm và sức khỏe kèm chip trạng thái) và "Ứng dụng"
/// (khóa ứng dụng bằng vân tay, thông báo, hỗ trợ).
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
    final colors = context.colors;
    final lock = ref.watch(appLockControllerProvider);
    final missing = [
      if (profile.hasBhyt && profile.healthInsuranceCode == null) 'mã thẻ',
      if (!profile.hasHealthInfo) 'chỉ số sức khỏe',
    ];
    final health = missing.isEmpty
        ? ('Đã có', colors.success, colors.successContainer)
        : ('Cần bổ sung', colors.warning, colors.warningContainer);
    final healthNote = missing.isNotEmpty
        ? 'Thiếu ${missing.join(', ')}'
        : (profile.hasBhyt ? null : 'Không dùng BHYT');
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AppInfoSection(
          title: 'Hồ sơ',
          children: [
            _MenuRow(
              key: const Key('profile-personal'),
              icon: Icons.person_outline_outlined,
              title: 'Thông tin cá nhân',
              onTap: () => context.push('/profile/personal'),
            ),
            _MenuRow(
              key: const Key('profile-health'),
              icon: Icons.health_and_safety_outlined,
              title: 'Bảo hiểm và sức khỏe',
              subtitle: healthNote,
              chip: health,
              onTap: () => context.push('/profile/health'),
            ),
          ],
        ),
        AppInfoSection(
          title: 'Ứng dụng',
          children: [
            _MenuRow(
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
            _MenuRow(
              key: const Key('profile-notification-settings'),
              icon: Icons.notifications_none_outlined,
              title: 'Thông báo',
              trailingText: profileNotificationStatus(pushState),
              highlight: pushState.isAllowed,
              onTap: () => context.push('/notification-settings'),
            ),
            _MenuRow(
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

class _MenuRow extends StatelessWidget {
  const _MenuRow({
    super.key,
    required this.icon,
    required this.title,
    this.onTap,
    this.subtitle,
    this.chip,
    this.trailingText,
    this.highlight = false,
    this.switchValue,
    this.switchBusy = false,
    this.onSwitch,
  });

  final IconData icon;
  final String title;
  final String? subtitle;
  final VoidCallback? onTap;

  /// Dòng có công tắc thay cho mũi tên: bấm cả dòng cũng đổi công tắc.
  final bool? switchValue;
  final bool switchBusy;
  final ValueChanged<bool>? onSwitch;

  /// Chip trạng thái (nhãn, màu chữ, màu nền).
  final (String, Color, Color)? chip;
  final String? trailingText;
  final bool highlight;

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
              Icon(icon, size: 22, color: colors.primary),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(title, style: text.bodyLarge),
                    if (subtitle != null)
                      Text(
                        subtitle!,
                        style: text.bodySmall?.copyWith(color: colors.muted),
                      ),
                  ],
                ),
              ),
              if (chip != null)
                Flexible(
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: AppSpacing.sm,
                      vertical: AppSpacing.xxs,
                    ),
                    decoration: BoxDecoration(
                      color: chip!.$3,
                      borderRadius: BorderRadius.circular(AppRadius.pill),
                    ),
                    child: Text(
                      chip!.$1,
                      style: text.labelMedium?.copyWith(
                        color: chip!.$2,
                        fontWeight: AppFontWeight.strong,
                      ),
                    ),
                  ),
                ),
              if (trailingText != null)
                Flexible(
                  child: Text(
                    trailingText!,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: text.labelMedium?.copyWith(
                      color: highlight ? colors.primary : colors.muted,
                      fontWeight: AppFontWeight.strong,
                    ),
                  ),
                ),
              if (toggle != null)
                Switch(
                  key: const Key('app-lock-switch'),
                  value: toggle,
                  onChanged: switchBusy ? null : onSwitch,
                )
              else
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
