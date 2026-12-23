import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/features/services/application/services_pane_request.dart';
import 'package:hospital_booking_mobile/core/widgets/kun_mark.dart';
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/app_filter_tabs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_tab_pager.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/department_list_screen.dart';
import 'package:hospital_booking_mobile/features/catalog/presentation/doctor_list_screen.dart';
import 'package:hospital_booking_mobile/features/catalog/presentation/package_list_screen.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/config/app_brand.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_motion.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:url_launcher/url_launcher.dart';

typedef _Service = ({
  String label,
  Widget icon,
  void Function(BuildContext) open,
});

void _web(String path) => unawaited(
  launchUrl(
    Uri.parse('${AppBrand.webUrl}$path'),
    mode: LaunchMode.externalApplication,
  ),
);

/// Tiện ích của tab Dịch vụ. Lịch hẹn, kết quả, đơn thuốc, hóa đơn, và người thân nằm ở tab Tài khoản.
final List<_Service> _utilities = <_Service>[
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
  (
    label: 'Điều khoản',
    icon: const Icon(Icons.description_outlined),
    open: (_) => _web('/dieu-khoan'),
  ),
  (
    label: 'Bảo mật',
    icon: const Icon(Icons.privacy_tip_outlined),
    open: (_) => _web('/chinh-sach-bao-mat'),
  ),
];

enum _ServicesPane {
  departments('Chuyên khoa'),
  doctors('Bác sĩ'),
  packages('Gói khám'),
  utilities('Tiện ích');

  const _ServicesPane(this.label);

  final String label;
}

/// Tab Dịch vụ: bộ chọn Chuyên khoa, Bác sĩ, Gói khám nhúng sẵn danh mục (tìm, lọc, đặt khám ngay) và mục Tiện ích giữ các lối tắt cũ.
/// Các route /departments, /doctors, /packages vẫn dùng riêng cho liên kết sâu và nút xem tất cả.
class ServicesHubScreen extends ConsumerStatefulWidget {
  const ServicesHubScreen({super.key});

  @override
  ConsumerState<ServicesHubScreen> createState() => _ServicesHubScreenState();
}

class _ServicesHubScreenState extends ConsumerState<ServicesHubScreen> {
  _ServicesPane _pane = _ServicesPane.departments;
  final _pager = AppTabPagerController();

  @override
  void initState() {
    super.initState();
    ref.listenManual(servicesUtilitiesRequestProvider, (_, wanted) {
      if (!wanted) return;
      // Đợi dựng xong mới đổi trang và xóa cờ, vì provider không cho sửa trong lúc dựng.
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        setState(() => _pane = _ServicesPane.utilities);
        ref.read(servicesUtilitiesRequestProvider.notifier).done();
      });
      WidgetsBinding.instance.scheduleFrame();
    }, fireImmediately: true);
  }

  @override
  void dispose() {
    _pager.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: context.colors.canvas,
    appBar: AppBar(
      title: const Text('Dịch vụ'),
      automaticallyImplyLeading: false,
    ),
    body: Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(
            AppSpacing.md,
            AppSpacing.xxs,
            AppSpacing.md,
            AppSpacing.xs,
          ),
          child: AppFilterTabs<_ServicesPane>(
            items: _ServicesPane.values,
            selected: _pane,
            labelOf: (pane) => pane.label,
            onChanged: (pane) => setState(() => _pane = pane),
            scroll: _pager.scroll,
            position: _pager.position,
          ),
        ),
        Expanded(
          // Vuốt ngang để chuyển trang: nội dung đi theo ngón tay, viên chọn phía trên trượt theo.
          child: AppTabPager<_ServicesPane>(
            controller: _pager,
            items: _ServicesPane.values,
            selected: _pane,
            onChanged: (pane) => setState(() => _pane = pane),
            pageBuilder: (context, pane) => switch (pane) {
              _ServicesPane.departments => const DepartmentListScreen(
                key: ValueKey('services-departments'),
                embedded: true,
              ),
              _ServicesPane.doctors => const DoctorListScreen(
                key: ValueKey('services-doctors'),
                embedded: true,
              ),
              _ServicesPane.packages => const PackageListScreen(
                key: ValueKey('services-packages'),
                embedded: true,
              ),
              _ServicesPane.utilities => const _UtilitiesPane(),
            },
          ),
        ),
      ],
    ),
  );
}

/// Tiện ích: ô tìm và lưới biểu tượng. Gõ vào ô tìm thì lọc theo tên.
class _UtilitiesPane extends StatefulWidget {
  const _UtilitiesPane();

  @override
  State<_UtilitiesPane> createState() => _UtilitiesPaneState();
}

class _UtilitiesPaneState extends State<_UtilitiesPane> {
  String _query = '';

  List<_Service> get _matches {
    final q = _query.trim().toLowerCase();
    return [
      for (final item in _utilities)
        if (item.label.toLowerCase().contains(q)) item,
    ];
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(
            AppSpacing.md,
            AppSpacing.xxs,
            AppSpacing.md,
            AppSpacing.xs,
          ),
          child: TextField(
            key: const Key('services-search'),
            onChanged: (value) => setState(() => _query = value),
            decoration: InputDecoration(
              hintText: 'Tìm tiện ích',
              prefixIcon: const Icon(Icons.search_outlined, size: 20),
              isDense: true,
              contentPadding: const EdgeInsets.symmetric(
                vertical: AppSpacing.sm,
              ),
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(AppRadius.pill),
                borderSide: BorderSide.none,
              ),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(AppRadius.pill),
                borderSide: BorderSide(color: colors.border, width: 0.5),
              ),
            ),
          ),
        ),
        Expanded(
          child: _ServiceGrid(
            items: _matches,
            emptyText: 'Không có tiện ích phù hợp',
          ),
        ),
      ],
    );
  }
}

class _ServiceGrid extends StatelessWidget {
  const _ServiceGrid({required this.items, this.emptyText});

  final List<_Service> items;
  final String? emptyText;

  @override
  Widget build(BuildContext context) {
    if (items.isEmpty) {
      return Center(
        child: Text(
          emptyText ?? '',
          style: Theme.of(
            context,
          ).textTheme.bodyMedium?.copyWith(color: context.colors.muted),
        ),
      );
    }
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.md,
        AppSpacing.sm,
        AppSpacing.md,
        appMainContentBottomInset,
      ),
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: context.colors.surface,
          borderRadius: BorderRadius.circular(AppRadius.lg),
          border: Border.all(color: context.colors.border, width: 0.5),
        ),
        child: Padding(
          padding: const EdgeInsets.symmetric(
            vertical: AppSpacing.sm,
            horizontal: AppSpacing.xs,
          ),
          child: Wrap(
            runSpacing: 14,
            children: [
              for (final (index, item) in items.indexed)
                FractionallySizedBox(
                  widthFactor: 0.25,
                  child: FadeSlideIn(
                    order: index,
                    child: _ServiceTile(item: item),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ServiceTile extends StatelessWidget {
  const _ServiceTile({required this.item});

  final _Service item;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: item.label,
    excludeSemantics: true,
    child: PressScale(
      child: InkWell(
        onTap: () => item.open(context),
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
