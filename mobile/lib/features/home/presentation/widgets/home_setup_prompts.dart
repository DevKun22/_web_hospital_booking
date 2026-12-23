import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/errors/swallowed_error.dart';
import 'package:hospital_booking_mobile/core/widgets/app_zone.dart';
import 'package:hospital_booking_mobile/features/home/application/setup_prompts_controller.dart';
import 'package:hospital_booking_mobile/features/notifications/application/push_notifications_controller.dart';
import 'package:hospital_booking_mobile/features/notifications/domain/push_permission_status.dart';
import 'package:hospital_booking_mobile/features/security/application/app_lock_controller.dart';

enum _SetupStep { notifications, lock }

/// Không vẽ gì trên Trang chủ: lần đầu người đã đăng nhập vào app thì mở bảng hỏi bật thông báo rồi khóa vân tay,
/// mỗi thứ một lần. Đã bật hoặc máy không hỗ trợ thì bỏ qua bước đó.
class HomeSetupPrompts extends ConsumerStatefulWidget {
  const HomeSetupPrompts({super.key});

  @override
  ConsumerState<HomeSetupPrompts> createState() => _HomeSetupPromptsState();
}

class _HomeSetupPromptsState extends ConsumerState<HomeSetupPrompts> {
  bool _started = false;

  Future<void> _open(bool needsNotifications, bool needsLock) async {
    var canLock = false;
    if (needsLock) {
      try {
        canLock = await ref
            .read(localAuthenticationGatewayProvider)
            .isSupported();
      } catch (error) {
        logSwallowedError('home_setup_prompts', error);
      }
    }
    final steps = [
      if (needsNotifications) _SetupStep.notifications,
      if (canLock) _SetupStep.lock,
    ];
    if (!mounted || steps.isEmpty) return;
    // Ghi ngay khi mở: đóng kiểu nào cũng không hỏi lại.
    unawaited(ref.read(setupPromptsControllerProvider.notifier).markDone());
    await showModalBottomSheet<void>(
      context: context,
      useRootNavigator: true,
      isScrollControlled: true,
      builder: (_) => _SetupSheet(steps: steps),
    );
  }

  @override
  Widget build(BuildContext context) {
    final setup = ref.watch(setupPromptsControllerProvider);
    final push = ref.watch(pushNotificationsControllerProvider);
    final lock = ref.watch(appLockControllerProvider);
    final ready =
        setup.isLoaded && !push.isCheckingPermission && !lock.isChecking;
    if (ready && !setup.isDone && !_started) {
      _started = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) unawaited(_open(!push.isAllowed, !lock.enabled));
      });
    }
    return const SizedBox.shrink();
  }
}

class _SetupSheet extends ConsumerStatefulWidget {
  const _SetupSheet({required this.steps});

  final List<_SetupStep> steps;

  @override
  ConsumerState<_SetupSheet> createState() => _SetupSheetState();
}

class _SetupSheetState extends ConsumerState<_SetupSheet> {
  int _index = 0;
  bool _busy = false;

  void _next() {
    if (_index + 1 < widget.steps.length) {
      setState(() {
        _index += 1;
        _busy = false;
      });
    } else {
      Navigator.of(context).pop();
    }
  }

  Future<void> _accept(_SetupStep step) async {
    setState(() => _busy = true);
    try {
      if (step == _SetupStep.lock) {
        await ref.read(appLockControllerProvider.notifier).setEnabled(true);
      } else {
        final controller = ref.read(
          pushNotificationsControllerProvider.notifier,
        );
        if (ref.read(pushNotificationsControllerProvider).permission ==
            PushPermissionStatus.denied) {
          await controller.openNotificationSettings();
        } else {
          await controller.requestPermission();
        }
      }
    } catch (error) {
      logSwallowedError('home_setup_prompts', error);
    }
    if (mounted) _next();
  }

  @override
  Widget build(BuildContext context) {
    final step = widget.steps[_index];
    final isLock = step == _SetupStep.lock;
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(AppSpacing.page),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Center(
              child: AppIconTile(
                icon: isLock
                    ? Icons.fingerprint_outlined
                    : Icons.notifications_active_outlined,
                tint: colors.zone(AppZone.primary),
                size: AppTileSize.lg,
                circle: true,
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            Text(
              isLock ? 'Mở app bằng vân tay' : 'Nhận nhắc lịch khám',
              textAlign: TextAlign.center,
              style: text.titleMedium,
            ),
            const SizedBox(height: AppSpacing.xxs),
            Text(
              isLock
                  ? 'Chỉ bạn xem được lịch khám và hồ sơ trên máy này.'
                  : 'Báo trước giờ khám, khi có kết quả, đơn thuốc và tiền hoàn.',
              textAlign: TextAlign.center,
              style: text.bodyMedium?.copyWith(color: colors.muted),
            ),
            const SizedBox(height: AppSpacing.md),
            FilledButton(
              key: const Key('setup-accept'),
              onPressed: _busy ? null : () => unawaited(_accept(step)),
              child: Text(isLock ? 'Bật khóa vân tay' : 'Bật thông báo'),
            ),
            TextButton(
              key: const Key('setup-later'),
              onPressed: _busy ? null : _next,
              child: const Text('Để sau'),
            ),
          ],
        ),
      ),
    );
  }
}
