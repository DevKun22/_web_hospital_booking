import 'package:hospital_booking_mobile/core/widgets/kun_mark.dart';
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_motion.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/core/widgets/app_zone.dart';

/// Bốn lối vào chính ngay dưới dải đầu: Đặt lịch khám, Bác sĩ, Gói khám, Hỏi Kun. Mỗi lối là một thẻ riêng, cùng cỡ.
class HomeServiceCard extends StatelessWidget {
  const HomeServiceCard({super.key});

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _QuickAction(
            key: const Key('home-link-booking'),
            glyph: const Icon(Icons.event_available_outlined),
            label: 'Đặt lịch khám',
            tint: colors.zone(AppZone.primary),
            onTap: () => context.go('/booking'),
          ),
          const SizedBox(width: AppSpacing.xs),
          _QuickAction(
            key: const Key('home-link-doctors'),
            glyph: const Icon(Icons.groups_2_outlined),
            label: 'Bác sĩ',
            tint: colors.zone(AppZone.care),
            onTap: () => unawaited(context.push<void>('/doctors')),
          ),
          const SizedBox(width: AppSpacing.xs),
          _QuickAction(
            key: const Key('home-link-packages'),
            glyph: const Icon(Icons.inventory_2_outlined),
            label: 'Gói khám',
            tint: colors.zone(AppZone.warning),
            onTap: () => unawaited(context.push<void>('/packages')),
          ),
          const SizedBox(width: AppSpacing.xs),
          _QuickAction(
            key: const Key('home-link-kun'),
            glyph: const KunMark(twoTone: false),
            label: 'Hỏi Kun',
            tint: colors.zone(AppZone.violet),
            onTap: () => unawaited(context.push<void>('/chatbot')),
          ),
        ],
      ),
    );
  }
}

class _QuickAction extends StatelessWidget {
  const _QuickAction({
    super.key,
    required this.glyph,
    required this.label,
    required this.tint,
    required this.onTap,
  });

  final Widget glyph;
  final ({Color background, Color foreground}) tint;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Expanded(
    child: PressScale(
      child: AppSurfaceCard(
        onTap: onTap,
        semanticLabel: label,
        padding: const EdgeInsets.symmetric(
          vertical: AppSpacing.sm,
          horizontal: AppSpacing.xxs,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            AppIconTile(glyph: glyph, tint: tint, size: AppTileSize.md),
            const SizedBox(height: AppSpacing.xs),
            Text(
              label,
              maxLines: 2,
              textAlign: TextAlign.center,
              overflow: TextOverflow.ellipsis,
              style: Theme.of(context).textTheme.labelMedium?.copyWith(
                color: context.colors.ink,
                height: 1.2,
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

/// Dải mời hỏi trợ lý Kun: nền tông tím nhạt, mở màn trò chuyện.
class HomeAskKunBanner extends StatelessWidget {
  const HomeAskKunBanner({super.key});

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final tint = colors.zone(AppZone.violet);
    return Material(
      color: tint.background,
      borderRadius: BorderRadius.circular(AppRadius.card),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        key: const Key('home-ask-kun-banner'),
        onTap: () => unawaited(context.push<void>('/chatbot')),
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.md),
          child: Row(
            children: [
              AppIconTile(
                glyph: const KunMark(twoTone: false),
                tint: (background: colors.surface, foreground: tint.foreground),
                size: AppTileSize.lg,
                circle: true,
              ),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Hỏi Kun',
                      style: text.titleMedium?.copyWith(color: colors.ink),
                    ),
                    Text(
                      'Trợ lý sức khỏe: hỏi đáp, gợi ý chuyên khoa và đặt lịch nhanh.',
                      style: text.bodySmall?.copyWith(color: colors.textSoft),
                    ),
                  ],
                ),
              ),
              Icon(Icons.chevron_right_outlined, color: tint.foreground),
            ],
          ),
        ),
      ),
    );
  }
}
