import 'package:hospital_booking_mobile/core/widgets/app_dialogs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_controller.dart';
import 'package:hospital_booking_mobile/features/booking/application/booking_flow_controller.dart';
import 'package:hospital_booking_mobile/features/booking/application/booking_submission_controller.dart';
import 'package:hospital_booking_mobile/features/notifications/application/push_notifications_controller.dart';
import 'package:hospital_booking_mobile/features/profile/application/patient_profile_controller.dart';
import 'package:hospital_booking_mobile/features/profile/presentation/widgets/profile_menu_widgets.dart';
import 'package:hospital_booking_mobile/features/profile/presentation/widgets/profile_summary_widgets.dart';

class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(patientProfileControllerProvider);
    final isLoggingOut = ref.watch(
      authControllerProvider.select((state) => state.isLoggingOut),
    );
    final controller = ref.read(patientProfileControllerProvider.notifier);
    final pushState = ref.watch(pushNotificationsControllerProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Tài khoản'),
        actions: const [
          Padding(
            padding: EdgeInsets.only(right: AppSpacing.md),
            child: AppBrandMark(size: 28),
          ),
        ],
      ),
      body: SafeArea(
        child: state.isInitialLoading && state.profile == null
            ? const ProfileLoading()
            : RefreshIndicator(
                onRefresh: controller.refresh,
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.md,
                    AppSpacing.xs,
                    AppSpacing.md,
                    appMainContentBottomInset,
                  ),
                  children: [
                    if (state.error != null) ...[
                      AppErrorBanner(
                        error: state.error!,
                        onDismiss: controller.dismissError,
                      ),
                      const SizedBox(height: AppSpacing.md),
                    ],
                    if (state.profile == null)
                      AppEmptyState(
                        icon: Icons.person_off_outlined,
                        title: 'Không tải được hồ sơ',
                        message:
                            'Kiểm tra kết nối mạng rồi thử đồng bộ lại hồ sơ người khám.',
                        action: FilledButton.icon(
                          onPressed: controller.refresh,
                          icon: const Icon(Icons.refresh_outlined),
                          label: const Text('Thử lại'),
                        ),
                      )
                    else ...[
                      if (state.isRefreshing)
                        const LinearProgressIndicator(minHeight: 2),
                      if (state.isRefreshing)
                        const SizedBox(height: AppSpacing.sm),
                      ProfileHeader(
                        profile: state.profile!,
                        onComplete: () => context.push('/profile/personal'),
                      ),
                      const SizedBox(height: AppSpacing.sm),
                      Padding(
                        padding: const EdgeInsets.only(
                          left: AppSpacing.xxs,
                          bottom: AppSpacing.xs,
                        ),
                        child: Text(
                          'Y tế của tôi',
                          style: Theme.of(context).textTheme.labelLarge
                              ?.copyWith(color: context.colors.muted),
                        ),
                      ),
                      const ProfileQuickTiles(),
                      ProfileMenuGroups(
                        profile: state.profile!,
                        pushState: pushState,
                      ),
                    ],
                    const SizedBox(height: AppSpacing.xs),
                    TextButton.icon(
                      style: TextButton.styleFrom(
                        foregroundColor: Theme.of(context).colorScheme.error,
                      ),
                      onPressed: isLoggingOut
                          ? null
                          : () => _requestLogout(context, ref),
                      icon: isLoggingOut
                          ? const SizedBox.square(
                              dimension: 20,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Icon(Icons.logout_outlined),
                      label: Text(
                        isLoggingOut
                            ? 'Đang đăng xuất…'
                            : 'Đăng xuất thiết bị này',
                      ),
                    ),
                    TextButton(
                      key: const Key('profile-delete-account'),
                      style: TextButton.styleFrom(
                        foregroundColor: context.colors.muted,
                      ),
                      onPressed: isLoggingOut
                          ? null
                          : () => context.push('/profile/delete-account'),
                      child: const Text('Xóa tài khoản'),
                    ),
                  ],
                ),
              ),
      ),
    );
  }

  Future<void> _requestLogout(BuildContext context, WidgetRef ref) async {
    final submissionController = ref.read(
      bookingSubmissionControllerProvider.notifier,
    );
    await submissionController.waitUntilRestored();
    if (!context.mounted) return;
    final submission = ref.read(bookingSubmissionControllerProvider);
    final pending = submission.pending;
    final bool? confirmed;
    if (pending == null) {
      confirmed = await _showStandardConfirmation(context);
    } else {
      confirmed = await _showPendingBookingConfirmation(
        context,
        bookingCode: pending.bookingCode,
      );
    }
    if (confirmed != true || !context.mounted) return;

    if (pending != null) {
      final discarded = await submissionController.discardPending();
      if (!context.mounted) return;
      if (!discarded) {
        final error = ref.read(bookingSubmissionControllerProvider).error;
        showAppToast(
          context,
          error?.message ??
              'Chưa thể giải phóng lịch đang giữ. Vui lòng thử lại.',
          tone: AppStatusTone.danger,
        );
        return;
      }
      await ref.read(bookingFlowControllerProvider.notifier).clearSelection();
    }
    final loggedOut = await ref.read(authControllerProvider.notifier).logout();
    if (!context.mounted || !loggedOut) return;

    // Toast trước khi rời màn: context còn dùng được để lấy màu theo giao diện, còn thông báo vẫn hiện sau khi chuyển trang.
    showAppToast(
      context,
      'Đã đăng xuất khỏi thiết bị này.',
      tone: AppStatusTone.success,
    );
    context.go('/home');
    // `loggedOut` is a transition state used by the route guard to leave the
    // protected profile without immediately opening login again. Once the
    // guest home is selected, restore the normal guest state so a later tap on
    // a protected feature opens login and preserves that destination.
    ref.read(authControllerProvider.notifier).restartLogin();
  }

  Future<bool> _showStandardConfirmation(
    BuildContext context,
  ) => showAppConfirmDialog(
    context,
    title: 'Đăng xuất khỏi thiết bị?',
    message:
        'Bạn sẽ cần xác thực OTP khi đăng nhập lại. Các lịch khám đã đặt trên hệ thống không bị xóa.',
    confirmLabel: 'Đăng xuất',
    cancelLabel: 'Ở lại',
  );

  Future<bool?> _showPendingBookingConfirmation(
    BuildContext context, {
    required String bookingCode,
  }) => showDialog<bool>(
    context: context,
    builder: (dialogContext) => AlertDialog(
      icon: const Icon(Icons.warning_amber_outlined),
      title: const Text('Bạn còn lịch chờ xác thực'),
      content: Text(
        'Lịch $bookingCode vẫn đang được giữ và chờ OTP. Nếu tiếp tục đăng xuất, ứng dụng sẽ hủy giữ lịch trên máy chủ và giải phóng khung giờ ngay.',
      ),
      actions: [
        TextButton(
          onPressed: () {
            Navigator.pop(dialogContext, false);
            context.go('/booking/verify');
          },
          child: const Text('Tiếp tục xác thực'),
        ),
        FilledButton(
          style: FilledButton.styleFrom(
            backgroundColor: Theme.of(context).colorScheme.error,
            foregroundColor: Theme.of(context).colorScheme.onError,
          ),
          onPressed: () => Navigator.pop(dialogContext, true),
          child: const Text('Bỏ lịch và đăng xuất'),
        ),
      ],
    ),
  );
}
