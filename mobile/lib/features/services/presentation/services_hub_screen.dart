import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/app_filter_tabs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_tab_pager.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/department_list_screen.dart';
import 'package:hospital_booking_mobile/features/catalog/presentation/doctor_list_screen.dart';
import 'package:hospital_booking_mobile/features/catalog/presentation/package_list_screen.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';

enum _ServicesPane {
  departments('Chuyên khoa'),
  doctors('Bác sĩ'),
  packages('Gói khám');

  const _ServicesPane(this.label);

  final String label;
}

/// Tab Dịch vụ: bộ chọn Chuyên khoa, Bác sĩ, Gói khám nhúng sẵn danh mục (tìm, lọc, đặt khám ngay).
/// Các route /departments, /doctors, /packages vẫn dùng riêng cho liên kết sâu và nút xem tất cả.
class ServicesHubScreen extends StatefulWidget {
  const ServicesHubScreen({super.key});

  @override
  State<ServicesHubScreen> createState() => _ServicesHubScreenState();
}

class _ServicesHubScreenState extends State<ServicesHubScreen> {
  _ServicesPane _pane = _ServicesPane.departments;
  final _pager = AppTabPagerController();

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
            },
          ),
        ),
      ],
    ),
  );
}
