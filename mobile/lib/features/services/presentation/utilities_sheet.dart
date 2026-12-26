import 'dart:async';

import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/app_sheet.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/config/app_brand.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_motion.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/core/widgets/kun_mark.dart';
import 'package:url_launcher/url_launcher.dart';

typedef _Utility = ({
  String label,
  Widget icon,
  void Function(BuildContext) open,
});

/// Mở trong app.
final List<_Utility> _utilities = <_Utility>[
  (
    label: 'Đặt lịch ngay',
    icon: const Icon(Icons.event_available_outlined),
    open: (c) => c.go('/booking'),
  ),
  (
    label: 'Kiến thức',
    icon: const Icon(Icons.menu_book_outlined),
    open: (c) => unawaited(c.push<void>('/articles')),
  ),
  (
    label: 'Hỏi Kun',
    icon: const KunMark(),
    open: (c) => unawaited(c.push<void>('/chatbot')),
  ),
  (
    label: 'Hỗ trợ',
    icon: const Icon(Icons.support_agent_outlined),
    open: (c) => unawaited(c.push<void>('/support')),
  ),
];

/// Mở trang web ngoài app.
const _webLinks = [
  ('Điều khoản sử dụng', Icons.description_outlined, '/dieu-khoan'),
  ('Chính sách bảo mật', Icons.privacy_tip_outlined, '/chinh-sach-bao-mat'),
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
          for (final (label, icon, path) in _webLinks) ...[
            const Divider(height: 1),
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: Icon(icon),
              title: Text(label),
              trailing: const Icon(
                Icons.open_in_new_outlined,
                size: 18,
                semanticLabel: 'Mở trên web',
              ),
              onTap: () => openFrom(
                sheet,
                () => unawaited(
                  launchUrl(
                    Uri.parse('${AppBrand.webUrl}$path'),
                    mode: LaunchMode.externalApplication,
                  ),
                ),
              ),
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
