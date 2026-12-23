import 'package:hospital_booking_mobile/core/widgets/kun_mark.dart';
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_motion.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/core/widgets/app_zone.dart';

/// Bốn lối vào dịch vụ: Bác sĩ, Chuyên khoa, Gói khám, Hỏi Kun. Đặt lịch đã có nút ở thanh dưới.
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
            key: const Key('home-link-doctors'),
            glyph: const Icon(Icons.groups_2_outlined),
            label: 'Bác sĩ',
            tint: colors.zone(AppZone.care),
            onTap: () => unawaited(context.push<void>('/doctors')),
          ),
          const SizedBox(width: AppSpacing.xs),
          _QuickAction(
            key: const Key('home-link-departments'),
            glyph: const Icon(Icons.medical_services_outlined),
            label: 'Chuyên khoa',
            tint: colors.zone(AppZone.primary),
            onTap: () => unawaited(context.push<void>('/departments')),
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

/// "Y tế của tôi": lối vào dữ liệu cá nhân; số đỏ là việc chưa xong hoặc mục mới chưa xem.
class HomeCareRow extends StatelessWidget {
  const HomeCareRow({
    required this.dueInvoices,
    required this.newRecords,
    required this.newPrescriptions,
    required this.onOpenRecords,
    required this.onOpenPrescriptions,
    super.key,
  });

  final int dueInvoices;
  final int newRecords;
  final int newPrescriptions;
  final VoidCallback onOpenRecords;
  final VoidCallback onOpenPrescriptions;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _QuickAction(
            key: const Key('home-care-invoices'),
            glyph: const Icon(Icons.receipt_long_outlined),
            label: 'Hóa đơn',
            badge: dueInvoices,
            tint: colors.zone(AppZone.warning),
            onTap: () => unawaited(context.push<void>('/invoices')),
          ),
          const SizedBox(width: AppSpacing.xs),
          _QuickAction(
            key: const Key('home-care-records'),
            glyph: const Icon(Icons.folder_shared_outlined),
            label: 'Kết quả',
            badge: newRecords,
            tint: colors.zone(AppZone.primary),
            onTap: onOpenRecords,
          ),
          const SizedBox(width: AppSpacing.xs),
          _QuickAction(
            key: const Key('home-care-prescriptions'),
            glyph: const Icon(Icons.medication_outlined),
            label: 'Đơn thuốc',
            badge: newPrescriptions,
            tint: colors.zone(AppZone.violet),
            onTap: onOpenPrescriptions,
          ),
          const SizedBox(width: AppSpacing.xs),
          _QuickAction(
            key: const Key('home-care-dependents'),
            glyph: const Icon(Icons.family_restroom_outlined),
            label: 'Người thân',
            tint: colors.zone(AppZone.care),
            onTap: () => unawaited(context.push<void>('/dependents')),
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
    this.badge = 0,
  });

  final int badge;
  final Widget glyph;
  final ({Color background, Color foreground}) tint;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Expanded(
    child: PressScale(
      child: AppSurfaceCard(
        onTap: onTap,
        semanticLabel: badge > 0 ? '$label, $badge mục cần xem' : label,
        padding: const EdgeInsets.symmetric(
          vertical: AppSpacing.sm,
          horizontal: AppSpacing.xxs,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Badge(
              isLabelVisible: badge > 0,
              label: Text(badge > 9 ? '9+' : '$badge'),
              child: AppIconTile(
                glyph: glyph,
                tint: tint,
                size: AppTileSize.md,
              ),
            ),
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
