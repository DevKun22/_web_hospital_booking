import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/features/services/application/services_pane_request.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_motion.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/core/widgets/app_zone.dart';

/// Bốn lối vào dịch vụ: Bác sĩ, Chuyên khoa, Gói khám, Tiện ích. Đặt lịch đã có nút ở thanh dưới.
class HomeServiceCard extends ConsumerWidget {
  const HomeServiceCard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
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
            key: const Key('home-link-utilities'),
            glyph: const Icon(Icons.apps_outlined),
            label: 'Tiện ích',
            tint: colors.zone(AppZone.violet),
            onTap: () {
              ref.read(servicesUtilitiesRequestProvider.notifier).open();
              context.go('/services');
            },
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
      // Biểu tượng tròn, không khung thẻ.
      child: Semantics(
        button: true,
        label: badge > 0 ? '$label, $badge mục cần xem' : label,
        excludeSemantics: true,
        onTap: onTap,
        child: InkWell(
          borderRadius: BorderRadius.circular(AppRadius.card),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: AppSpacing.xs),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Badge(
                  isLabelVisible: badge > 0,
                  label: Text(badge > 9 ? '9+' : '$badge'),
                  child: AppIconTile(
                    glyph: glyph,
                    tint: tint,
                    size: AppTileSize.lg,
                    circle: true,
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
      ),
    ),
  );
}
