import 'dart:async';

import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/app_sheet.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/features/support/presentation/support_actions.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_motion.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';

typedef _Utility = ({
  String label,
  Widget icon,
  void Function(BuildContext) open,
});

/// Chỉ những việc trang chủ và thanh dưới chưa có lối vào.
final List<_Utility> _utilities = <_Utility>[
  (
    label: 'Chỉ đường',
    icon: const Icon(Icons.place_outlined),
    open: (c) => unawaited(openHospitalMap(c)),
  ),
  (
    label: 'Gọi tổng đài',
    icon: const Icon(Icons.phone_in_talk_outlined),
    open: (c) => unawaited(callHospitalHotline(c)),
  ),
  (
    label: 'Câu hỏi thường gặp',
    icon: const Icon(Icons.help_outline_outlined),
    open: (c) => unawaited(c.push<void>('/faq')),
  ),
  (
    label: 'Bảo hiểm và sức khỏe',
    icon: const Icon(Icons.health_and_safety_outlined),
    open: (c) => unawaited(c.push<void>('/profile/health')),
  ),
];

const _documents = [
  ('Điều khoản sử dụng', Icons.description_outlined, '/terms'),
  ('Chính sách bảo mật', Icons.privacy_tip_outlined, '/privacy'),
];

/// Bảng Tiện ích trượt lên ngay trên trang chủ. Mục cá nhân (lịch hẹn, kết quả, đơn thuốc, hóa đơn) nằm ở tab Tài khoản.
Future<void> showUtilitiesSheet(BuildContext context) {
  void openFrom(BuildContext sheet, VoidCallback open) {
    Navigator.of(sheet).pop();
    open();
  }

  return showAppSheet<void>(
    context: context,
    useRootNavigator: true,
    useSafeArea: true,
    isScrollControlled: true,
    backgroundColor: context.colors.surface,
    builder: (sheet) => SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.md,
        0,
        AppSpacing.md,
        AppSpacing.lg,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Tiện ích', style: Theme.of(sheet).textTheme.titleMedium),
          const SizedBox(height: AppSpacing.xs),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              for (final item in _utilities)
                Expanded(
                  child: _UtilityTile(
                    item: item,
                    onTap: () => openFrom(sheet, () => item.open(context)),
                  ),
                ),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          for (final (label, icon, path) in _documents) ...[
            const Divider(height: 1),
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: Icon(icon),
              title: Text(label),
              trailing: const Icon(Icons.chevron_right_outlined),
              onTap: () =>
                  openFrom(sheet, () => unawaited(context.push<void>(path))),
            ),
          ],
        ],
      ),
    ),
  );
}

class _UtilityTile extends StatelessWidget {
  const _UtilityTile({required this.item, required this.onTap});

  final _Utility item;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: item.label,
    excludeSemantics: true,
    child: PressScale(
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(AppRadius.md),
        child: Padding(
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.hair,
            vertical: AppSpacing.hair,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: context.colors.primarySoft,
                  borderRadius: BorderRadius.circular(AppRadius.md),
                ),
                child: Center(
                  child: IconTheme.merge(
                    data: IconThemeData(
                      color: context.colors.primary,
                      size: 24,
                    ),
                    child: item.icon,
                  ),
                ),
              ),
              const SizedBox(height: AppSpacing.xs),
              Text(
                item.label,
                maxLines: 2,
                textAlign: TextAlign.center,
                overflow: TextOverflow.ellipsis,
                style: Theme.of(context).textTheme.labelMedium?.copyWith(
                  color: context.colors.textSoft,
                  height: 1.2,
                ),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}
