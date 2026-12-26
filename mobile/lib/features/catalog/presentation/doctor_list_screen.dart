import 'package:hospital_booking_mobile/core/widgets/app_load_failure.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/app_show_more.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/core/widgets/app_filter_tabs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/catalog/application/doctor_catalog_controller.dart';
import 'package:hospital_booking_mobile/features/catalog/presentation/widgets/doctor_catalog_card.dart';

class DoctorListScreen extends ConsumerStatefulWidget {
  const DoctorListScreen({
    super.key,
    this.initialDepartmentId,
    this.initialSearch,
    this.embedded = false,
  });

  final String? initialDepartmentId;
  final String? initialSearch;

  /// Nhúng trong tab Dịch vụ: không có thanh tiêu đề riêng.
  final bool embedded;

  @override
  ConsumerState<DoctorListScreen> createState() => _DoctorListScreenState();
}

class _DoctorListScreenState extends ConsumerState<DoctorListScreen> {
  final _searchController = TextEditingController();
  Timer? _debounce;

  @override
  void initState() {
    super.initState();
    _searchController.text = widget.initialSearch?.trim() ?? '';
    Future<void>.microtask(() {
      if (!mounted) return;
      ref
          .read(doctorCatalogControllerProvider.notifier)
          .load(
            query: _searchController.text,
            filter: DoctorCatalogFilter(
              departmentId: widget.initialDepartmentId,
            ),
          );
    });
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _searchController.dispose();
    super.dispose();
  }

  void _search(String value) {
    setState(() {});
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () {
      if (!mounted) return;
      ref.read(doctorCatalogControllerProvider.notifier).load(query: value);
    });
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(doctorCatalogControllerProvider);
    final departments =
        ref.watch(doctorFilterDepartmentsProvider).value ?? const [];
    final controller = ref.read(doctorCatalogControllerProvider.notifier);
    return AppCatalogScaffold(
      embedded: widget.embedded,
      title: 'Đội ngũ bác sĩ',
      onRefresh: () => controller.load(),
      pageStorageKey: const PageStorageKey('doctor-catalog-list'),
      itemCount: state.items.length,
      itemBuilder: (context, index) => Padding(
        padding: const EdgeInsets.only(bottom: AppSpacing.sm),
        child: DoctorCatalogCard(doctor: state.items[index]),
      ),
      footer: Padding(
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.page),
        child: AppShowMoreButton(
          remaining: state.remaining,
          pageSize: state.pageSize,
          noun: 'bác sĩ',
          loading: state.isLoadingMore,
          onPressed: controller.loadMore,
        ),
      ),
      children: [
        if (!widget.embedded) ...[
          AppPageIntro(
            title: 'Chọn bác sĩ phù hợp',
            subtitle: 'Tìm theo tên, chuyên môn hoặc lọc theo chuyên khoa.',
            badge: state.total > 0 ? '${state.total} bác sĩ' : null,
          ),
          const SizedBox(height: AppSpacing.lg),
        ],
        AppSearchField(
          key: const Key('doctor-catalog-search'),
          controller: _searchController,
          hintText: 'Tên bác sĩ hoặc chuyên môn',
          onChanged: _search,
          onClear: () {
            _searchController.clear();
            setState(() {});
            controller.load(query: '');
          },
        ),
        if (departments.isNotEmpty) ...[
          const SizedBox(height: AppSpacing.sm),
          SizedBox(
            height: 42,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: departments.length + 1,
              separatorBuilder: (_, _) => const SizedBox(width: AppSpacing.xs),
              itemBuilder: (context, index) {
                final department = index == 0 ? null : departments[index - 1];
                final selected =
                    department?.id == state.filter.departmentId ||
                    (department == null && state.filter.departmentId == null);
                return AppFilterChip(
                  label: department?.name ?? 'Tất cả',
                  selected: selected,
                  onTap: () => controller.load(
                    filter: DoctorCatalogFilter(departmentId: department?.id),
                  ),
                );
              },
            ),
          ),
        ],
        if (state.error != null && state.items.isNotEmpty) ...[
          const SizedBox(height: AppSpacing.md),
          AppErrorBanner(
            error: state.error!,
            onDismiss: controller.dismissError,
            onRetry: controller.load,
          ),
        ],
        if (state.isLoading && state.items.isNotEmpty) ...[
          const SizedBox(height: AppSpacing.sm),
          const LinearProgressIndicator(minHeight: 2),
        ],
        if (state.total > 0)
          Padding(
            padding: const EdgeInsets.only(top: AppSpacing.md),
            child: Text(
              shownLabel(state.items.length, state.total, 'bác sĩ'),
              style: Theme.of(
                context,
              ).textTheme.titleSmall?.copyWith(color: context.colors.textSoft),
            ),
          ),
        const SizedBox(height: AppSpacing.sm),
        if (state.isLoading && state.items.isEmpty)
          ...List.generate(
            3,
            (_) => const Padding(
              padding: EdgeInsets.only(bottom: AppSpacing.sm),
              child: AppLoadingSkeleton(height: 230),
            ),
          )
        else if (state.items.isEmpty && state.error != null)
          AppLoadFailure(
            inline: true,
            error: state.error!,
            onRetry: controller.load,
          )
        else if (state.items.isEmpty)
          AppEmptyState(
            icon: Icons.person_search_outlined,
            title: 'Chưa tìm thấy bác sĩ',
            message: 'Thử từ khóa khác hoặc chọn tất cả chuyên khoa.',
            action: OutlinedButton.icon(
              onPressed: () {
                _searchController.clear();
                setState(() {});
                controller.load(query: '', filter: const DoctorCatalogFilter());
              },
              icon: const Icon(Icons.restart_alt_outlined),
              label: const Text('Đặt lại bộ lọc'),
            ),
          ),
      ],
    );
  }
}
