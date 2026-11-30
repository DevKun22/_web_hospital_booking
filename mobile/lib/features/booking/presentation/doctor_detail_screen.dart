import 'dart:math' as math;

import 'package:hospital_booking_mobile/features/catalog/domain/catalog_entities.dart';
import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/widgets/doctor_profile_sections.dart';
import 'package:hospital_booking_mobile/core/widgets/app_tab_pager.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/widgets/doctor_detail_tabs.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/app/navigation/booking_navigation.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:hospital_booking_mobile/core/widgets/app_detail.dart';
import 'package:hospital_booking_mobile/core/widgets/app_entity_row.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/core/widgets/resized_network_image.dart';
import 'package:hospital_booking_mobile/features/booking/application/booking_flow_controller.dart';
import 'package:hospital_booking_mobile/features/chatbot/domain/chatbot_entry_context.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';

class DoctorDetailScreen extends ConsumerWidget {
  const DoctorDetailScreen({required this.doctorId, super.key});

  final String doctorId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final doctor = ref.watch(doctorDetailProvider(doctorId));
    return AppRouteBackScope(
      fallbackLocation: '/home',
      child: Scaffold(
        appBar: doctor.hasValue
            ? null
            : AppBar(
                leading: const AppRouteBackButton(fallbackLocation: '/home'),
                title: const Text('Hồ sơ bác sĩ'),
              ),
        body: SafeArea(
          top: !doctor.hasValue,
          child: doctor.when(
            loading: () => const Padding(
              padding: EdgeInsets.all(AppSpacing.lg),
              child: Column(
                children: [
                  AppLoadingSkeleton(height: 220),
                  SizedBox(height: AppSpacing.sm),
                  AppLoadingSkeleton(height: 150),
                ],
              ),
            ),
            error: (error, _) {
              final message = error is ApiException
                  ? error.message
                  : 'Không tải được hồ sơ bác sĩ.';
              return AppEmptyState(
                icon: Icons.cloud_off_outlined,
                title: 'Chưa tải được hồ sơ',
                message: message,
                action: FilledButton.icon(
                  onPressed: () =>
                      ref.invalidate(doctorDetailProvider(doctorId)),
                  icon: const Icon(Icons.refresh_outlined),
                  label: const Text('Thử lại'),
                ),
              );
            },
            data: (doctor) => _DoctorDetailContent(
              doctor: doctor,
              onAssistant: () => context.push(
                chatbotLocationForContext(
                  kind: ChatbotEntryKind.doctor,
                  displayName: doctor.displayName,
                ),
              ),
            ),
          ),
        ),
        bottomNavigationBar: doctor.when(
          loading: () => null,
          error: (_, _) => null,
          data: (doctor) => AppDetailBar(
            primaryLabel: 'Đặt lịch khám',
            primaryIcon: Icons.calendar_today_outlined,
            onPrimary: () =>
                openBookingFromCurrentRoute(context, _bookingLocation(doctor)),
          ),
        ),
      ),
    );
  }
}

class _DoctorDetailContent extends StatefulWidget {
  const _DoctorDetailContent({required this.doctor, required this.onAssistant});

  final CatalogDoctor doctor;
  final VoidCallback onAssistant;

  @override
  State<_DoctorDetailContent> createState() => _DoctorDetailContentState();
}

class _DoctorDetailContentState extends State<_DoctorDetailContent> {
  DoctorDetailTab _tab = DoctorDetailTab.info;
  final _pager = AppTabPagerController();

  @override
  void dispose() {
    _pager.dispose();
    super.dispose();
  }

  static const _side = EdgeInsets.symmetric(horizontal: AppSpacing.md);
  static const _tabBarHeight = 48.0;

  /// Chỗ tối thiểu phía trên thanh tab cho dòng sao đánh giá (khi ghim thì chỗ này nhường cho thanh trạng thái).
  static const _ratingRoom = 32.0;

  /// Đầu trang cuộn đi cùng nội dung: ảnh, tên, chuyên khoa, sao và kinh nghiệm.
  Widget _header(BuildContext context) {
    final doctor = widget.doctor;
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final specialization = distinctSpecialization(
      doctor.specialization,
      doctor.departmentName,
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        AppDetailHero(
          aspectRatio: AppMediaRatio.person,
          onAssistant: widget.onAssistant,
          onBack: () => AppDetailHero.popOrGo(context, '/home'),
          image: resizedNetworkImage(
            context,
            doctor.avatar,
            logicalWidth: 360,
            logicalHeight: 260,
          ),
        ),
        Padding(
          padding: _side,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const SizedBox(height: AppSpacing.md),
              Text(doctor.displayName, style: text.headlineSmall),
              const SizedBox(height: AppSpacing.xxs),
              Text(
                'Chuyên khoa ${doctor.departmentName.replaceFirst(RegExp(r'^[Kk]hoa\s+'), '')}',
                style: text.bodyMedium?.copyWith(color: colors.textSoft),
              ),
              if (specialization != null)
                Padding(
                  padding: const EdgeInsets.only(top: AppSpacing.xxs),
                  child: Text(
                    specialization,
                    style: text.bodySmall?.copyWith(color: colors.muted),
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }

  /// Nội dung một tab: danh sách cuộn riêng, nối với cuộn của đầu trang.
  Widget _page(BuildContext context, DoctorDetailTab tab) {
    final doctor = widget.doctor;
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final facts = <(String, String)>[
      (formatVnd(doctor.consultationFee), 'Phí khám'),
    ];
    final children = switch (tab) {
      DoctorDetailTab.info => <Widget>[
        Text('Giới thiệu', style: text.titleMedium),
        const SizedBox(height: AppSpacing.xs),
        Text(
          doctor.bio ??
              'Bác sĩ đang công tác tại chuyên khoa ${doctor.departmentName}.',
          style: text.bodyMedium?.copyWith(color: colors.textSoft),
        ),
        const SizedBox(height: AppSpacing.md),
        DoctorMottoCard(motto: doctor.motto),
        if (doctor.motto?.trim().isNotEmpty ?? false)
          const SizedBox(height: AppSpacing.md),
        DoctorExpertiseList(items: doctor.expertise),
        if (doctor.expertise.isNotEmpty) const SizedBox(height: AppSpacing.md),
        AppDetailFacts(facts: facts),
        const SizedBox(height: AppSpacing.sm),
        if (doctor.career.isNotEmpty) ...[
          DoctorCareerSection(entries: doctor.career),
          const SizedBox(height: AppSpacing.sm),
        ],
        if (doctor.memberships.isNotEmpty) ...[
          DoctorMembershipsSection(items: doctor.memberships),
          const SizedBox(height: AppSpacing.sm),
        ],
        AppSurfaceCard(
          onTap: () => context.push(
            '/departments/${Uri.encodeComponent(doctor.departmentId)}',
          ),
          child: Row(
            children: [
              Expanded(
                child: Text(
                  doctor.departmentName.toLowerCase().startsWith('khoa')
                      ? 'Xem ${doctor.departmentName}'
                      : 'Xem chuyên khoa ${doctor.departmentName}',
                  style: text.labelLarge,
                ),
              ),
              Icon(Icons.chevron_right_outlined, color: colors.muted),
            ],
          ),
        ),
        if (doctor.profileReviewerName != null) ...[
          const SizedBox(height: AppSpacing.sm),
          DoctorReviewedNote(
            reviewerName: doctor.profileReviewerName,
            updatedAt: doctor.profileUpdatedAt,
          ),
        ],
      ],
      DoctorDetailTab.schedule => <Widget>[
        DoctorScheduleTab(shifts: doctor.schedules),
      ],
      DoctorDetailTab.reviews => <Widget>[DoctorReviewsTab(doctor: doctor)],
    };
    return ListView(
      key: PageStorageKey('doctor-page-${tab.name}'),
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.md,
        AppSpacing.xs,
        AppSpacing.md,
        AppSpacing.xl,
      ),
      children: children,
    );
  }

  @override
  Widget build(BuildContext context) {
    final inset = MediaQuery.paddingOf(context).top;
    return NestedScrollView(
      headerSliverBuilder: (context, innerScrolled) => [
        SliverToBoxAdapter(child: _header(context)),
        SliverPersistentHeader(
          pinned: true,
          delegate: _PinnedTabBar(
            height: _tabBarHeight + math.max(inset, _ratingRoom),
            inset: inset,
            lead: AppRatingLine(
              rating: widget.doctor.averageRating,
              count: widget.doctor.reviewCount,
              extra: widget.doctor.experience != null
                  ? '${widget.doctor.experience} năm kinh nghiệm'
                  : null,
            ),
            child: DoctorTabStrip(
              selected: _tab,
              onChanged: (tab) => setState(() => _tab = tab),
              scroll: _pager.scroll,
              position: _pager.position,
            ),
          ),
        ),
      ],
      // Vuốt ngang trên nội dung của tab: nội dung đi theo ngón tay, vạch dưới thanh tab trượt theo.
      body: AppTabPager<DoctorDetailTab>(
        controller: _pager,
        items: DoctorDetailTab.values,
        selected: _tab,
        onChanged: (tab) => setState(() => _tab = tab),
        pageBuilder: _page,
      ),
    );
  }
}

/// Thanh tab ghim dưới thanh trạng thái khi cuộn qua ảnh và tên.
class _PinnedTabBar extends SliverPersistentHeaderDelegate {
  _PinnedTabBar({
    required this.height,
    required this.inset,
    required this.lead,
    required this.child,
  });

  final double height;
  final double inset;

  /// Dòng đặt ngay trên thanh tab, chỉ hiện khi chưa ghim (khoảng đó là chỗ của thanh trạng thái khi ghim).
  final Widget lead;
  final Widget child;

  @override
  double get minExtent => height;

  @override
  double get maxExtent => height;

  @override
  Widget build(
    BuildContext context,
    double shrinkOffset,
    bool overlapsContent,
  ) => ColoredBox(
    color: context.colors.canvas,
    child: Padding(
      padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.end,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // shrinkOffset > 0: thanh đã chạm đỉnh màn hình (đã ghim), chỗ này thuộc về thanh trạng thái.
          if (!overlapsContent && shrinkOffset <= 0)
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.xs),
              child: lead,
            ),
          child,
        ],
      ),
    ),
  );

  @override
  bool shouldRebuild(covariant _PinnedTabBar oldDelegate) => true;
}

String _bookingLocation(CatalogDoctor doctor) => Uri(
  path: '/booking',
  queryParameters: {'departmentId': doctor.departmentId, 'doctorId': doctor.id},
).toString();
