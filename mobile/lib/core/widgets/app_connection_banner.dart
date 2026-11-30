import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/network/connection_status.dart';

/// Dải thông báo mất kết nối duy nhất của cả ứng dụng: hiện khi một yêu cầu không tới được máy chủ,
/// tự thử lại theo lịch lùi dần và tự biến mất khi nối lại. Đặt trong `MaterialApp.builder`.
class AppConnectionOverlay extends ConsumerWidget {
  const AppConnectionOverlay({required this.child, super.key});

  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final online = ref.watch(connectionStatusProvider.select((s) => s.online));
    return Stack(
      children: [
        Positioned.fill(child: child),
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
              child: online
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
