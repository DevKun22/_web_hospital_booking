import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';

/// Biểu tượng trợ lý Kun: một tia sáng lớn kèm một tia nhỏ, cùng đường nét với bản web (`kun-avatar.tsx`).
/// Dùng như [Icon]: cỡ và màu lấy theo [IconTheme] nếu không truyền. Tia nhỏ mang màu chăm sóc của thương hiệu;
/// trên ô đã có tông màu riêng thì đặt [twoTone] là false để cả hai cùng một màu.
class KunMark extends StatelessWidget {
  const KunMark({super.key, this.size, this.color, this.twoTone = true});

  final double? size;
  final Color? color;
  final bool twoTone;

  @override
  Widget build(BuildContext context) {
    final theme = IconTheme.of(context);
    final extent = size ?? theme.size ?? 24;
    final main =
        color ??
        (twoTone ? context.colors.care : theme.color ?? context.colors.care);
    return CustomPaint(
      size: Size.square(extent),
      painter: _KunPainter(
        main: main,
        spark: twoTone ? context.colors.care : main,
      ),
    );
  }
}

class _KunPainter extends CustomPainter {
  const _KunPainter({required this.main, required this.spark});

  final Color main;
  final Color spark;

  /// Hệ tọa độ gốc của hình vẽ là ô vuông 64.
  static const _unit = 64.0;

  static final Path _star = Path()
    ..moveTo(28, 10)
    ..relativeCubicTo(2.6, 15.6, 9.4, 22.4, 25, 25)
    ..relativeCubicTo(-15.6, 2.6, -22.4, 9.4, -25, 25)
    ..relativeCubicTo(-2.6, -15.6, -9.4, -22.4, -25, -25)
    ..relativeCubicTo(15.6, -2.6, 22.4, -9.4, 25, -25)
    ..close();

  static final Path _spark = Path()
    ..moveTo(49, 3)
    ..relativeCubicTo(1.2, 7, 4.3, 10.1, 11.3, 11.3)
    ..relativeCubicTo(-7, 1.2, -10.1, 4.3, -11.3, 11.3)
    ..relativeCubicTo(-1.2, -7, -4.3, -10.1, -11.3, -11.3)
    ..relativeCubicTo(7, -1.2, 10.1, -4.3, 11.3, -11.3)
    ..close();

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / _unit, size.height / _unit);
    canvas.drawPath(_star, Paint()..color = main);
    canvas.drawPath(_spark, Paint()..color = spark);
  }

  @override
  bool shouldRepaint(_KunPainter old) => old.main != main || old.spark != spark;
}
