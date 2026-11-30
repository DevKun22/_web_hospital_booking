import 'dart:async';

import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/widgets/app_motion.dart';

/// Số thẻ tối đa mỗi dải ở Trang chủ; xem thêm thì bấm "Tất cả".
const homeCarouselMaxCards = 6;

/// Dải thẻ vuốt ngang của Trang chủ (bác sĩ, gói khám, bài viết): mỗi lần vuốt dừng đúng một thẻ, thẻ kế bên ló ra
/// để người dùng biết còn nữa. Tự chuyển sang thẻ kế sau mỗi vài giây (hết thẻ thì quay lại đầu); chạm hoặc vuốt thì tạm
/// dừng, và tắt hẳn khi người dùng đã tắt hoạt ảnh. Chiều cao thẻ theo bề rộng và cỡ chữ.
class HomeCardCarousel extends StatefulWidget {
  const HomeCardCarousel({
    super.key,
    required this.cards,
    this.mediaRatio = AppMediaRatio.wide,
  });

  final List<Widget> cards;

  /// Tỉ lệ ảnh của mọi thẻ trong dải (cùng [HomeMediaCard.mediaRatio]) để chiều cao thẻ đều nhau.
  final double mediaRatio;

  @override
  State<HomeCardCarousel> createState() => _HomeCardCarouselState();
}

class _HomeCardCarouselState extends State<HomeCardCarousel> {
  static const _interval = Duration(seconds: 5);
  static const _pauseAfterTouch = Duration(seconds: 10);

  final _controller = PageController(viewportFraction: 0.8);
  Timer? _timer;
  DateTime _pausedUntil = DateTime.fromMillisecondsSinceEpoch(0);

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(_interval, (_) => _advance());
  }

  @override
  void dispose() {
    _timer?.cancel();
    _controller.dispose();
    super.dispose();
  }

  void _advance() {
    if (!mounted || !_controller.hasClients || widget.cards.length < 2) return;
    if (MediaQuery.disableAnimationsOf(context) ||
        DateTime.now().isBefore(_pausedUntil)) {
      return;
    }
    final next = ((_controller.page ?? 0).round() + 1) % widget.cards.length;
    unawaited(
      _controller.animateToPage(
        next,
        duration: AppMotion.deliberate,
        curve: AppMotion.emphasized,
      ),
    );
  }

  void _pause() => _pausedUntil = DateTime.now().add(_pauseAfterTouch);

  @override
  Widget build(BuildContext context) {
    final scale = MediaQuery.textScalerOf(context).scale(1).clamp(1.0, 2.0);
    return LayoutBuilder(
      builder: (context, box) {
        final cardWidth = box.maxWidth * 0.8;
        final height = cardWidth / widget.mediaRatio + 148 * scale - 24;
        return SizedBox(
          height: height,
          child: Listener(
            onPointerDown: (_) => _pause(),
            child: PageView.builder(
              controller: _controller,
              padEnds: false,
              clipBehavior: Clip.none,
              itemCount: widget.cards.length,
              itemBuilder: (context, index) => Padding(
                padding: const EdgeInsets.only(right: AppSpacing.sm),
                child: widget.cards[index],
              ),
            ),
          ),
        );
      },
    );
  }
}

/// Thẻ ảnh lớn của dải Trang chủ: ảnh trên, tiêu đề hai dòng, dòng phụ, và "Xem chi tiết" ở cuối.
class HomeMediaCard extends StatelessWidget {
  const HomeMediaCard({
    super.key,
    required this.image,
    required this.title,
    required this.onTap,
    this.lines = const [],
    this.semanticLabel,
    this.mediaRatio = AppMediaRatio.wide,
  });

  /// Ảnh phủ phần trên của thẻ (đã gồm cả trường hợp không có ảnh).
  final Widget image;
  final String title;
  final VoidCallback onTap;

  /// Các dòng phụ dưới tiêu đề (khoa, giá, ngày...).
  final List<Widget> lines;
  final String? semanticLabel;
  final double mediaRatio;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    return PressScale(
      child: Semantics(
        button: true,
        label: semanticLabel ?? title,
        child: Material(
          color: colors.surface,
          clipBehavior: Clip.antiAlias,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AppRadius.lg),
            side: BorderSide(color: colors.border, width: 0.5),
          ),
          child: InkWell(
            onTap: onTap,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                AspectRatio(
                  aspectRatio: mediaRatio,
                  child: SizedBox.expand(child: image),
                ),
                Padding(
                  padding: const EdgeInsets.all(AppSpacing.sm),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: text.titleSmall?.copyWith(color: colors.ink),
                      ),
                      for (final line in lines) ...[
                        const SizedBox(height: AppSpacing.xxs),
                        line,
                      ],
                      const SizedBox(height: AppSpacing.xs),
                      Row(
                        children: [
                          Flexible(
                            child: Text(
                              'Xem chi tiết',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: text.labelLarge?.copyWith(
                                color: colors.primary,
                              ),
                            ),
                          ),
                          Icon(
                            Icons.chevron_right_outlined,
                            size: AppIconSize.sm,
                            color: colors.primary,
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ],
            ),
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
