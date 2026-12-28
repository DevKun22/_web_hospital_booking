import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';

/// Chỉ báo tiến trình nhiều bước: vòng tròn đánh số nối nhau bằng vạch, nhãn bên dưới.
/// Bước đã qua hiện dấu tích, bước đang làm tô màu chính, bước sau viền nhạt.
/// Sang bước mới thì vạch chạy đầy tới bước đó, vòng tròn sáng lên và gợn sóng một lần; quay lại thì rút về.
/// [steps] chỉ gồm bước áp dụng cho luồng hiện tại (ví dụ ẩn OTP với người đã đăng nhập).
class AppStepIndicator extends StatelessWidget {
  const AppStepIndicator({
    required this.steps,
    required this.current,
    super.key,
  });

  final List<String> steps;

  /// Chỉ số bước đang làm trong [steps], bắt đầu từ 0.
  final int current;

  static const double _circle = 28;
  static const _duration = Duration(milliseconds: 500);

  @override
  Widget build(BuildContext context) {
    final active = current.clamp(0, steps.length - 1);
    final duration = AppMotion.responsive(context, _duration);
    // Mỗi bước đặt lịch là một màn riêng, nên lần dựng đầu cũng chạy từ bước liền trước tới bước hiện tại.
    final from = duration == Duration.zero || active == 0 ? active : active - 1;
    return Semantics(
      label: 'Bước ${active + 1} trên ${steps.length}: ${steps[active]}',
      child: ExcludeSemantics(
        child: TweenAnimationBuilder<double>(
          tween: Tween(begin: from.toDouble(), end: active.toDouble()),
          duration: duration,
          curve: AppMotion.emphasized,
          builder: (context, progress, _) => Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              for (var i = 0; i < steps.length; i++)
                Expanded(child: _step(context, i, active, progress)),
            ],
          ),
        ),
      ),
    );
  }

  Widget _step(BuildContext context, int i, int active, double progress) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    // Vạch giữa hai bước chia đôi cho hai cột: nửa phải của cột trước đầy trước, rồi tới nửa trái của cột sau.
    double line(double start) => ((progress - start) * 2).clamp(0.0, 1.0);
    return Column(
      children: [
        Row(
          children: [
            Expanded(child: i == 0 ? const SizedBox() : _Line(line(i - 0.5))),
            _StepWave(
              key: ValueKey(i == active),
              enabled: i == active && i > 0,
              child: _Dot(
                number: i + 1,
                reached: i == 0
                    ? 1
                    : ((progress - i + 0.25) * 4).clamp(0.0, 1.0),
                passed: ((progress - i) * 2).clamp(0.0, 1.0),
              ),
            ),
            Expanded(
              child: i == steps.length - 1
                  ? const SizedBox()
                  : _Line(line(i.toDouble())),
            ),
          ],
        ),
        const SizedBox(height: AppSpacing.xxs),
        Text(
          steps[i],
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          textAlign: TextAlign.center,
          style: text.labelMedium?.copyWith(
            color: i <= active ? colors.primaryDark : colors.muted,
            fontWeight: i == active
                ? AppFontWeight.strong
                : AppFontWeight.regular,
          ),
        ),
      ],
    );
  }
}

/// Nửa vạch nối, đầy dần từ trái sang theo [fill] (0 tới 1).
class _Line extends StatelessWidget {
  const _Line(this.fill);

  final double fill;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Container(
      height: 2,
      color: colors.border,
      alignment: Alignment.centerLeft,
      child: FractionallySizedBox(
        widthFactor: fill,
        heightFactor: 1,
        child: ColoredBox(color: colors.primary),
      ),
    );
  }
}

/// Hai vòng sóng lan ra một lần khi bước này vừa thành bước hiện tại, sau lúc vạch chạy tới nơi.
class _StepWave extends StatelessWidget {
  const _StepWave({required this.enabled, required this.child, super.key});

  static const _duration = Duration(milliseconds: 1500);

  final bool enabled;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    if (!enabled || MediaQuery.disableAnimationsOf(context)) return child;
    final color = context.colors.primary;
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: 1),
      duration: _duration,
      builder: (context, value, child) =>
          CustomPaint(painter: _WavePainter(value, color), child: child),
      child: child,
    );
  }
}

class _WavePainter extends CustomPainter {
  const _WavePainter(this.value, this.color);

  final double value;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    for (final start in const [0.25, 0.4]) {
      final t = Curves.easeOut.transform(
        ((value - start) / 0.6).clamp(0.0, 1.0),
      );
      if (t <= 0 || t >= 1) continue;
      canvas.drawCircle(
        size.center(Offset.zero),
        size.width / 2 * (1 + 0.8 * t),
        Paint()..color = color.withValues(alpha: 0.35 * (1 - t)),
      );
    }
  }

  @override
  bool shouldRepaint(_WavePainter oldDelegate) =>
      oldDelegate.value != value || oldDelegate.color != color;
}

/// Vòng tròn của một bước: [reached] là mức sáng lên khi vạch chạy tới, [passed] là mức hiện dấu tích khi đã qua.
class _Dot extends StatelessWidget {
  const _Dot({
    required this.number,
    required this.reached,
    required this.passed,
  });

  final int number;
  final double reached;
  final double passed;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Container(
      width: AppStepIndicator._circle,
      height: AppStepIndicator._circle,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: Color.lerp(colors.surface, colors.primary, reached),
        border: Border.all(
          color: Color.lerp(colors.border, colors.primary, reached)!,
        ),
      ),
      child: passed > 0
          ? Transform.scale(
              scale: 0.5 + passed / 2,
              child: Icon(
                Icons.check_outlined,
                size: 16,
                color: colors.onPrimary,
              ),
            )
          : Text(
              '$number',
              style: Theme.of(context).textTheme.labelMedium?.copyWith(
                color: Color.lerp(colors.muted, colors.onPrimary, reached),
                fontWeight: AppFontWeight.strong,
              ),
            ),
    );
  }
}
