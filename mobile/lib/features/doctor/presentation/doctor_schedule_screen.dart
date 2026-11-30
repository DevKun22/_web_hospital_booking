import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/widgets/app_filter_tabs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_tab_pager.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_requests_page.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_shifts_page.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_slots_page.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_bell_action.dart';

enum _SchedulePage {
  slots('Khung giờ'),
  shifts('Ca làm việc'),
  requests('Yêu cầu đổi');

  const _SchedulePage(this.label);

  final String label;
}

/// Tab Lịch làm việc: khung giờ từng ngày (khóa, mở khóa), ca làm việc theo tuần và các yêu cầu đổi lịch đã gửi.
/// Ba trang vuốt ngang như các màn có tab khác.
class DoctorScheduleScreen extends ConsumerStatefulWidget {
  const DoctorScheduleScreen({super.key});

  @override
  ConsumerState<DoctorScheduleScreen> createState() =>
      _DoctorScheduleScreenState();
}

class _DoctorScheduleScreenState extends ConsumerState<DoctorScheduleScreen> {
  _SchedulePage _page = _SchedulePage.slots;
  final _pager = AppTabPagerController();

  @override
  void dispose() {
    _pager.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Lịch làm việc'),
      actions: const [DoctorBellAction()],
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
            child: AppFilterTabs<_SchedulePage>(
              items: _SchedulePage.values,
              selected: _page,
              labelOf: (item) => item.label,
              onChanged: (value) => setState(() => _page = value),
              scroll: _pager.scroll,
              position: _pager.position,
            ),
          ),
          Expanded(
            child: AppTabPager<_SchedulePage>(
              controller: _pager,
              items: _SchedulePage.values,
              selected: _page,
              onChanged: (value) => setState(() => _page = value),
              pageBuilder: (context, page) => switch (page) {
                _SchedulePage.slots => const DoctorSlotsPage(),
                _SchedulePage.shifts => const DoctorShiftsPage(),
                _SchedulePage.requests => const DoctorRequestsPage(),
              },
            ),
          ),
        ],
      ),
    ),
  );
}
