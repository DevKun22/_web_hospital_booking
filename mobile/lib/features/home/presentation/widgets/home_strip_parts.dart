import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/widgets/app_motion.dart';

/// Số thẻ tối đa mỗi dải ở Trang chủ; xem thêm thì bấm "Tất cả".
const homeStripMaxCards = 6;

/// Dải thẻ nhỏ vuốt ngang của Trang chủ (bác sĩ, gói khám); các thẻ cao bằng thẻ cao nhất.
class HomeCardStrip extends StatelessWidget {
  const HomeCardStrip({super.key, required this.cards});

  final List<Widget> cards;

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
    scrollDirection: Axis.horizontal,
    clipBehavior: Clip.none,
    child: IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final (index, card) in cards.indexed) ...[
            if (index > 0) const SizedBox(width: AppSpacing.xs),
            card,
          ],
        ],
      ),
    ),
  );
}

/// Khung thẻ nhỏ: viền mảnh, chạm được, bề rộng nới theo cỡ chữ.
class HomeSmallCard extends StatelessWidget {
  const HomeSmallCard({
    super.key,
    required this.width,
    required this.semanticLabel,
    required this.onTap,
    required this.child,
  });

  final double width;
  final String semanticLabel;
  final VoidCallback onTap;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final scale = MediaQuery.textScalerOf(context).scale(1).clamp(1.0, 1.5);
    return SizedBox(
      width: width * scale,
      child: PressScale(
        child: Semantics(
          button: true,
          label: semanticLabel,
          child: Material(
            color: colors.surface,
            clipBehavior: Clip.antiAlias,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(AppRadius.lg),
              side: BorderSide(color: colors.border, width: 0.5),
            ),
            child: InkWell(onTap: onTap, child: child),
          ),
        ),
      ),
    );
  }
}

String homeInitials(String name) {
  final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty);
  final list = parts.toList();
  if (list.isEmpty) return '?';
  if (list.length == 1) return list.first.characters.first.toUpperCase();
  return '${list[list.length - 2].characters.first}${list.last.characters.first}'
      .toUpperCase();
}
