import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/widgets/app_filter_tabs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:hospital_booking_mobile/core/widgets/app_tab_pager.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_requests_page.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_shifts_page.dart';

enum DoctorSchedulePage {
  shifts('Ca cố định'),
  requests('Yêu cầu đổi');

  const DoctorSchedulePage(this.label);

  final String label;
}

/// Ca cố định theo tuần và các yêu cầu đổi ca đã gửi, mở từ tab Lịch làm việc.
class DoctorShiftsScreen extends ConsumerStatefulWidget {
  const DoctorShiftsScreen({
    this.initialPage = DoctorSchedulePage.shifts,
    super.key,
  });

  final DoctorSchedulePage initialPage;

  @override
  ConsumerState<DoctorShiftsScreen> createState() => _DoctorShiftsScreenState();
}

class _DoctorShiftsScreenState extends ConsumerState<DoctorShiftsScreen> {
  late DoctorSchedulePage _page = widget.initialPage;
  final _pager = AppTabPagerController();

  @override
  void dispose() {
    _pager.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AppRouteBackScope(
    fallbackLocation: '/doctor/schedule',
    child: Scaffold(
      appBar: AppBar(
        leading: const AppRouteBackButton(fallbackLocation: '/doctor/schedule'),
        title: const Text('Ca cố định và yêu cầu đổi'),
      ),
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.page,
                AppSpacing.xs,
                AppSpacing.page,
                AppSpacing.xs,
              ),
              child: AppFilterTabs<DoctorSchedulePage>(
                items: DoctorSchedulePage.values,
                selected: _page,
                labelOf: (item) => item.label,
                onChanged: (value) => setState(() => _page = value),
                scroll: _pager.scroll,
                position: _pager.position,
              ),
            ),
            Expanded(
              child: AppTabPager<DoctorSchedulePage>(
                controller: _pager,
                items: DoctorSchedulePage.values,
                selected: _page,
                onChanged: (value) => setState(() => _page = value),
                pageBuilder: (context, page) => switch (page) {
                  DoctorSchedulePage.shifts => const DoctorShiftsPage(),
                  DoctorSchedulePage.requests => const DoctorRequestsPage(),
                },
              ),
            ),
          ],
        ),
      ),
    ),
  );
}
