import 'dart:async';

import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/app_sheet.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/errors/swallowed_error.dart';
import 'package:hospital_booking_mobile/core/widgets/app_zone.dart';
import 'package:hospital_booking_mobile/features/home/application/setup_prompts_controller.dart';
import 'package:hospital_booking_mobile/features/notifications/application/push_notifications_controller.dart';
import 'package:hospital_booking_mobile/features/notifications/domain/push_permission_status.dart';
import 'package:hospital_booking_mobile/features/security/application/app_lock_controller.dart';

/// Không vẽ gì trên Trang chủ: khi người đã đăng nhập mở app hoặc quay lại app mà thông báo hay khóa vân tay còn tắt
/// thì hỏi bật một thứ, theo lịch trong [setupPromptsControllerProvider]. Đang ở màn khác Trang chủ thì không chen ngang.
class HomeSetupPrompts extends ConsumerStatefulWidget {
  const HomeSetupPrompts({super.key});

  @override
  ConsumerState<HomeSetupPrompts> createState() => _HomeSetupPromptsState();
}

class _HomeSetupPromptsState extends ConsumerState<HomeSetupPrompts>
    with WidgetsBindingObserver {
  /// Đã xét cho lần mở app này chưa; quay lại app thì xét lại.
  bool _checked = false;
  bool _open = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) setState(() => _checked = false);
  }

  Future<void> _ask(List<SetupStep> missing) async {
    if (_open ||
        !TickerMode.of(context) ||
        !(ModalRoute.of(context)?.isCurrent ?? true)) {
      return;
    }
    if (missing.contains(SetupStep.lock)) {
      var canLock = false;
      try {
        canLock = await ref
            .read(localAuthenticationGatewayProvider)
            .isSupported();
      } catch (error) {
        logSwallowedError('home_setup_prompts', error);
      }
      if (!canLock) missing.remove(SetupStep.lock);
    }
    if (!mounted) return;
    final step = ref
        .read(setupPromptsControllerProvider)
        .due(missing, ref.read(setupClockProvider)());
    if (step == null) return;
    _open = true;
    unawaited(
      ref.read(setupPromptsControllerProvider.notifier).markAsked(step),
    );
    await showAppSheet<void>(
      context: context,
      useRootNavigator: true,
      isScrollControlled: true,
      builder: (_) => _SetupSheet(step: step),
    );
    _open = false;
  }

  @override
  Widget build(BuildContext context) {
    final setup = ref.watch(setupPromptsControllerProvider);
    final push = ref.watch(pushNotificationsControllerProvider);
    final lock = ref.watch(appLockControllerProvider);
    final ready =
        setup.isLoaded && !push.isCheckingPermission && !lock.isChecking;
    // Đang khóa thì chờ mở khóa xong mới hỏi.
    if (ready && !lock.locked && !_checked) {
      _checked = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        unawaited(
          _ask([
            if (!push.isAllowed) SetupStep.notifications,
            if (!lock.enabled) SetupStep.lock,
          ]),
        );
      });
    }
    return const SizedBox.shrink();
  }
}

class _SetupSheet extends ConsumerStatefulWidget {
  const _SetupSheet({required this.step});

  final SetupStep step;

  @override
  ConsumerState<_SetupSheet> createState() => _SetupSheetState();
}

class _SetupSheetState extends ConsumerState<_SetupSheet> {
  bool _busy = false;

  Future<void> _accept() async {
    setState(() => _busy = true);
    try {
      if (widget.step == SetupStep.lock) {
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
    if (mounted) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final isLock = widget.step == SetupStep.lock;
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
              onPressed: _busy ? null : () => unawaited(_accept()),
              child: Text(isLock ? 'Bật khóa vân tay' : 'Bật thông báo'),
            ),
            TextButton(
              key: const Key('setup-later'),
              onPressed: _busy ? null : () => Navigator.of(context).pop(),
              child: const Text('Để sau'),
            ),
          ],
        ),
      ),
    );
  }
}
