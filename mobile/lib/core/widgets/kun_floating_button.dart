import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/widgets/app_motion.dart';
import 'package:hospital_booking_mobile/core/widgets/kun_mark.dart';

/// Nút trợ lý Kun nổi ở góc Trang chủ và các màn chi tiết. Thỉnh thoảng một dòng chữ nhắc nổi lên bên cạnh rồi tự ẩn; đang cuộn xem
/// nội dung ([quiet]) thì không nhắc. Quanh nút có vòng sóng tỏa ra theo nhịp.
class KunFloatingButton extends StatefulWidget {
  const KunFloatingButton({
    super.key,
    required this.onTap,
    this.quiet = false,
    this.docked = false,
  });

  final VoidCallback onTap;
  final bool quiet;

  /// Nép vào mép phải để không che nội dung; lúc nhắc thì trượt ra kèm chữ rồi thu lại. Vòng sóng thay bằng biểu tượng nhịp nhẹ.
  final bool docked;

  static const hint = 'Cần giúp gì? Hỏi Kun nhé';
  static const firstDelay = Duration(seconds: 2);
  static const visibleFor = Duration(seconds: 5);
  static const repeatEvery = Duration(seconds: 30);
  static const waveEvery = Duration(seconds: 3);
  static const waveDuration = Duration(milliseconds: 2400);

  @override
  State<KunFloatingButton> createState() => _KunFloatingButtonState();
}

class _KunFloatingButtonState extends State<KunFloatingButton>
    with SingleTickerProviderStateMixin {
  late final AnimationController _wave = AnimationController(
    vsync: this,
    duration: KunFloatingButton.waveDuration,
  );
  // Phát từng đợt thay vì lặp liền, giữa hai đợt màn hình được nghỉ vẽ.
  Timer? _waveTimer;
  Timer? _timer;
  bool _showHint = false;

  @override
  void initState() {
    super.initState();
    _schedule(KunFloatingButton.firstDelay);
    _waveTimer = Timer.periodic(KunFloatingButton.waveEvery, (_) {
      if (!MediaQuery.disableAnimationsOf(context)) {
        unawaited(_wave.forward(from: 0));
      }
    });
  }

  void _schedule(Duration wait) {
    _timer?.cancel();
    _timer = Timer(wait, () {
      setState(() => _showHint = !_showHint);
      _schedule(
        _showHint
            ? KunFloatingButton.visibleFor
            : KunFloatingButton.repeatEvery,
      );
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _waveTimer?.cancel();
    _wave.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final tint = colors.zone(AppZone.care);
    final visible = _showHint && !widget.quiet;
    final duration = AppMotion.responsive(context, AppMotion.deliberate);
    if (widget.docked) {
      return _docked(context, tint.foreground, visible, duration);
    }
    return Semantics(
      button: true,
      label: 'Hỏi Kun',
      excludeSemantics: true,
      onTap: widget.onTap,
      child: GestureDetector(
        behavior: HitTestBehavior.deferToChild,
        onTap: widget.onTap,
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Flexible(
              child: IgnorePointer(
                ignoring: !visible,
                child: AnimatedSlide(
                  duration: duration,
                  curve: AppMotion.emphasized,
                  offset: visible ? Offset.zero : const Offset(0.15, 0),
                  child: AnimatedOpacity(
                    duration: duration,
                    opacity: visible ? 1 : 0,
                    child: DecoratedBox(
                      decoration: BoxDecoration(
                        color: colors.surface,
                        borderRadius: BorderRadius.circular(AppRadius.lg),
                        border: Border.all(color: colors.border),
                        boxShadow: AppShadow.floating,
                      ),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: AppSpacing.sm,
                          vertical: AppSpacing.xs,
                        ),
                        child: Text(
                          KunFloatingButton.hint,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: Theme.of(
                            context,
                          ).textTheme.labelMedium?.copyWith(color: colors.ink),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
            const SizedBox(width: AppSpacing.xs),
            Stack(
              alignment: Alignment.center,
              clipBehavior: Clip.none,
              children: [
                for (final delay in const [0.0, 0.3])
                  IgnorePointer(
                    child: AnimatedBuilder(
                      animation: _wave,
                      builder: (context, _) {
                        final t = ((_wave.value - delay) / 0.7).clamp(0.0, 1.0);
                        return Transform.scale(
                          scale: 1 + 0.9 * Curves.easeOut.transform(t),
                          child: Container(
                            width: 52,
                            height: 52,
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              border: Border.all(
                                width: 2,
                                color: tint.foreground.withValues(
                                  alpha: t == 0 ? 0 : 0.7 * (1 - t),
                                ),
                              ),
                            ),
                          ),
                        );
                      },
                    ),
                  ),
                PressScale(
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      color: tint.foreground,
                      shape: BoxShape.circle,
                      boxShadow: AppShadow.floating,
                    ),
                    child: SizedBox.square(
                      dimension: 52,
                      child: Center(
                        child: KunMark(
                          size: 26,
                          color: colors.surface,
                          twoTone: false,
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _docked(
    BuildContext context,
    Color fill,
    bool visible,
    Duration duration,
  ) {
    final surface = context.colors.surface;
    return Semantics(
      button: true,
      label: 'Hỏi Kun',
      excludeSemantics: true,
      onTap: widget.onTap,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: widget.onTap,
        child: DecoratedBox(
          decoration: BoxDecoration(
            color: fill,
            borderRadius: const BorderRadius.horizontal(
              left: Radius.circular(AppRadius.lg),
            ),
            boxShadow: AppShadow.floating,
          ),
          child: AnimatedSize(
            duration: duration,
            curve: AppMotion.emphasized,
            alignment: Alignment.centerRight,
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 52),
              child: Padding(
                padding: EdgeInsets.symmetric(
                  horizontal: visible ? AppSpacing.sm : AppSpacing.xxs,
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    AnimatedBuilder(
                      animation: _wave,
                      builder: (context, child) => Transform.scale(
                        scale: 1 + 0.2 * math.sin(_wave.value * math.pi),
                        child: child,
                      ),
                      child: KunMark(size: 20, color: surface, twoTone: false),
                    ),
                    if (visible) ...[
                      const SizedBox(width: AppSpacing.xs),
                      Flexible(
                        child: Text(
                          KunFloatingButton.hint,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: Theme.of(
                            context,
                          ).textTheme.labelMedium?.copyWith(color: surface),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
