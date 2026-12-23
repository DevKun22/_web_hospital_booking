import 'package:hospital_booking_mobile/core/widgets/app_status.dart';
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/network/connection_status.dart';

/// Dải thông báo mất kết nối duy nhất của cả ứng dụng: hiện khi một yêu cầu không tới được máy chủ,
/// tự thử lại theo lịch lùi dần và tự biến mất khi nối lại. Đặt trong `MaterialApp.builder`.
class AppConnectionOverlay extends ConsumerStatefulWidget {
  const AppConnectionOverlay({required this.child, super.key});

  final Widget child;

  @override
  ConsumerState<AppConnectionOverlay> createState() =>
      _AppConnectionOverlayState();
}

class _AppConnectionOverlayState extends ConsumerState<AppConnectionOverlay>
    with WidgetsBindingObserver {
  /// Đang hiện dòng "Đã kết nối lại" trong vài giây.
  Timer? _restored;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    _restored?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  /// Quay lại ứng dụng khi đang báo mất kết nối: kiểm tra ngay thay vì chờ lượt thăm dò kế tiếp.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed &&
        !ref.read(connectionStatusProvider).online) {
      unawaited(ref.read(connectionStatusProvider.notifier).probe());
    }
  }

  @override
  Widget build(BuildContext context) {
    final online = ref.watch(connectionStatusProvider.select((s) => s.online));
    ref.listen(connectionStatusProvider.select((s) => s.restoredCount), (_, _) {
      _restored?.cancel();
      setState(() {
        _restored = Timer(const Duration(seconds: 3), () {
          setState(() => _restored = null);
        });
      });
    });
    return Stack(
      children: [
        Positioned.fill(child: widget.child),
        Positioned(
          left: AppSpacing.md,
          right: AppSpacing.md,
          top: 0,
          child: SafeArea(
            bottom: false,
            child: AnimatedSwitcher(
              duration: AppMotion.responsive(context, AppMotion.standard),
              transitionBuilder: (child, animation) => FadeTransition(
                opacity: animation,
                child: SlideTransition(
                  position: Tween(
                    begin: const Offset(0, -0.4),
                    end: Offset.zero,
                  ).animate(animation),
                  child: child,
                ),
              ),
              child: online && _restored != null
                  ? const _RestoredPill(key: ValueKey('connection-restored'))
                  : online
                  ? const SizedBox.shrink(key: ValueKey('connection-online'))
                  : _ConnectionPill(
                      key: const ValueKey('connection-offline'),
                      onRetry: ref
                          .read(connectionStatusProvider.notifier)
                          .probe,
                    ),
            ),
          ),
        ),
      ],
    );
  }
}

class _RestoredPill extends StatelessWidget {
  const _RestoredPill({super.key});

  @override
  Widget build(BuildContext context) {
    final (:foreground, :background) = AppStatusTone.success.colorsOf(context);
    return Padding(
      padding: const EdgeInsets.only(top: AppSpacing.xs),
      child: Material(
        color: background,
        borderRadius: BorderRadius.circular(AppRadius.md),
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.sm),
          child: Row(
            children: [
              Icon(Icons.wifi_outlined, color: foreground),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Text(
                  'Đã kết nối lại.',
                  style: Theme.of(
                    context,
                  ).textTheme.bodyMedium?.copyWith(color: foreground),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ConnectionPill extends StatelessWidget {
  const _ConnectionPill({required this.onRetry, super.key});

  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.only(top: AppSpacing.xs),
      child: Material(
        color: colors.warningContainer,
        elevation: 2,
        borderRadius: BorderRadius.circular(AppRadius.md),
        child: Padding(
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.md,
            vertical: AppSpacing.xs,
          ),
          child: Row(
            children: [
              Icon(Icons.wifi_off_outlined, size: 20, color: colors.warning),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Text(
                  'Mất kết nối. Đang thử lại...',
                  style: text.bodyMedium?.copyWith(color: colors.warning),
                ),
              ),
              TextButton(
                onPressed: onRetry,
                style: TextButton.styleFrom(
                  foregroundColor: colors.warning,
                  visualDensity: VisualDensity.compact,
                ),
                child: const Text('Thử ngay'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
