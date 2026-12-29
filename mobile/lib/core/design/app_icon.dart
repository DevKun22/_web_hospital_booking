import 'package:flutter/material.dart';

/// Shared rounded, 24-unit healthcare icon family. Other specialised Material
/// icons remain available through the same widget.
class AppIcon extends StatelessWidget {
  const AppIcon(
    this.icon, {
    super.key,
    this.size,
    this.color,
    this.semanticLabel,
  });

  final IconData? icon;
  final double? size;
  final Color? color;
  final String? semanticLabel;

  static final _kinds = <IconData, int>{
    Icons.home_outlined: 0,
    Icons.grid_view_outlined: 1,
    Icons.apps_outlined: 1,
    Icons.event_available_outlined: 2,
    Icons.calendar_month_outlined: 3,
    Icons.person_outline_outlined: 4,
    Icons.person_outlined: 4,
    Icons.medical_information_outlined: 5,
    Icons.groups_2_outlined: 11,
    Icons.medical_services_outlined: 6,
    Icons.local_hospital_outlined: 6,
    Icons.inventory_2_outlined: 7,
    Icons.folder_shared_outlined: 8,
    Icons.medication_outlined: 9,
    Icons.receipt_long_outlined: 10,
    Icons.family_restroom_outlined: 11,
    Icons.group_outlined: 11,
    Icons.notifications_none_outlined: 12,
    Icons.notifications_outlined: 12,
    Icons.verified_user_outlined: 13,
    Icons.health_and_safety_outlined: 13,
  };

  @override
  Widget build(BuildContext context) {
    final kind = _kinds[icon];
    if (kind == null) {
      return Icon(icon, size: size, color: color, semanticLabel: semanticLabel);
    }
    final theme = IconTheme.of(context);
    final extent = size ?? theme.size ?? 24;
    final foreground =
        color ?? theme.color ?? Theme.of(context).colorScheme.onSurface;
    final opacity = theme.opacity ?? 1.0;
    return Semantics(
      label: semanticLabel,
      child: Center(
        widthFactor: 1,
        heightFactor: 1,
        child: SizedBox.square(
          dimension: extent,
          child: CustomPaint(
            painter: _AppIconPainter(
              kind,
              foreground.withValues(alpha: foreground.a * opacity),
            ),
          ),
        ),
      ),
    );
  }
}

class _AppIconPainter extends CustomPainter {
  const _AppIconPainter(this.kind, this.color);

  final int kind;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.save();
    canvas.scale(size.width / 24, size.height / 24);
    final stroke = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.85
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    void line(List<double> points, {bool close = false}) {
      final path = Path()..moveTo(points[0], points[1]);
      for (var i = 2; i < points.length; i += 2) {
        path.lineTo(points[i], points[i + 1]);
      }
      if (close) path.close();
      canvas.drawPath(path, stroke);
    }

    void box(double x, double y, double w, double h, [double r = 2]) =>
        canvas.drawRRect(
          RRect.fromRectAndRadius(
            Rect.fromLTWH(x, y, w, h),
            Radius.circular(r),
          ),
          stroke,
        );
    void circle(double x, double y, double r) =>
        canvas.drawCircle(Offset(x, y), r, stroke);
    void path(Path p) => canvas.drawPath(p, stroke);
    void cross(double x, double y, double r) {
      line([x - r, y, x + r, y]);
      line([x, y - r, x, y + r]);
    }

    void calendar() {
      box(3, 5, 18, 16);
      line([7, 3, 7, 7]);
      line([17, 3, 17, 7]);
      line([3, 10, 21, 10]);
    }

    switch (kind) {
      case 0:
        line([
          3,
          10.5,
          12,
          3,
          21,
          10.5,
          19.5,
          10.5,
          19.5,
          21,
          4.5,
          21,
          4.5,
          10.5,
        ]);
        line([9, 21, 9, 14, 15, 14, 15, 21]);
        break;
      case 1:
        for (final x in [3.0, 13.0]) {
          for (final y in [3.0, 13.0]) {
            box(x, y, 8, 8, 2);
          }
        }
        break;
      case 2:
        calendar();
        line([8, 15.5, 11, 18, 16, 13]);
        break;
      case 3:
        calendar();
        for (final x in [7.0, 12.0, 17.0]) {
          line([x - .4, 14, x + .4, 14]);
          line([x - .4, 17.5, x + .4, 17.5]);
        }
        break;
      case 4:
        circle(12, 7, 3.5);
        path(
          Path()
            ..moveTo(4.5, 20)
            ..lineTo(4.5, 18)
            ..cubicTo(4.5, 11.5, 19.5, 11.5, 19.5, 18)
            ..lineTo(19.5, 20),
        );
        break;
      case 5:
        path(
          Path()
            ..moveTo(5, 3)
            ..lineTo(3, 3)
            ..lineTo(3, 8)
            ..cubicTo(3, 15, 13, 15, 13, 8)
            ..lineTo(13, 3)
            ..lineTo(11, 3),
        );
        path(
          Path()
            ..moveTo(8, 13)
            ..lineTo(8, 16)
            ..cubicTo(8, 24, 19, 24, 19, 16)
            ..lineTo(19, 13),
        );
        circle(19, 10.5, 2.5);
        break;
      case 6:
        box(3, 7, 18, 14);
        path(
          Path()
            ..moveTo(8, 7)
            ..lineTo(8, 5)
            ..quadraticBezierTo(8, 3, 10, 3)
            ..lineTo(14, 3)
            ..quadraticBezierTo(16, 3, 16, 5)
            ..lineTo(16, 7),
        );
        cross(12, 14, 3);
        break;
      case 7:
        box(5, 5, 14, 16);
        box(9, 3, 6, 4, 1.5);
        line([8.5, 12, 10, 13.5, 12.5, 10.5]);
        line([14.5, 12, 16, 12]);
        line([8.5, 17, 15.5, 17]);
        break;
      case 8:
        path(
          Path()
            ..moveTo(3, 7)
            ..quadraticBezierTo(3, 5, 5, 5)
            ..lineTo(10, 5)
            ..lineTo(12, 8)
            ..lineTo(19, 8)
            ..quadraticBezierTo(21, 8, 21, 10)
            ..lineTo(21, 18)
            ..quadraticBezierTo(21, 20, 19, 20)
            ..lineTo(5, 20)
            ..quadraticBezierTo(3, 20, 3, 18)
            ..close(),
        );
        cross(12, 14, 3);
        break;
      case 9:
        canvas.save();
        canvas.translate(12, 12);
        canvas.rotate(.785398);
        box(-4.5, -10, 9, 20, 4.5);
        line([-4.5, 0, 4.5, 0]);
        canvas.restore();
        break;
      case 10:
        line([
          5,
          3,
          8,
          5,
          12,
          3,
          16,
          5,
          19,
          3,
          19,
          21,
          16,
          19,
          12,
          21,
          8,
          19,
          5,
          21,
        ], close: true);
        line([9, 9, 15, 9]);
        line([9, 13, 15, 13]);
        line([9, 17, 12, 17]);
        break;
      case 11:
        circle(9, 7, 3);
        circle(17, 8, 2.5);
        path(
          Path()
            ..moveTo(2.5, 20)
            ..lineTo(2.5, 18)
            ..cubicTo(2.5, 12, 15.5, 12, 15.5, 18)
            ..lineTo(15.5, 20),
        );
        path(
          Path()
            ..moveTo(17, 13)
            ..quadraticBezierTo(21.5, 13.5, 21.5, 18)
            ..lineTo(21.5, 20),
        );
        break;
      case 12:
        path(
          Path()
            ..moveTo(4, 17)
            ..lineTo(6, 14)
            ..lineTo(6, 9)
            ..cubicTo(6, 1.5, 18, 1.5, 18, 9)
            ..lineTo(18, 14)
            ..lineTo(20, 17)
            ..close(),
        );
        path(
          Path()
            ..moveTo(9, 20)
            ..quadraticBezierTo(12, 23, 15, 20),
        );
        break;
      case 13:
        path(
          Path()
            ..moveTo(12, 3)
            ..lineTo(20, 6)
            ..lineTo(20, 12)
            ..quadraticBezierTo(20, 18, 12, 21)
            ..quadraticBezierTo(4, 18, 4, 12)
            ..lineTo(4, 6)
            ..close(),
        );
        line([8, 12, 11, 15, 16, 9]);
        break;
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(_AppIconPainter old) =>
      old.kind != kind || old.color != color;
}
