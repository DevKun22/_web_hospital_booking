import 'package:hospital_booking_mobile/core/widgets/app_load_failure.dart';
import 'package:hospital_booking_mobile/core/widgets/app_filter_tabs.dart';
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/app_show_more.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/catalog/application/package_catalog_controller.dart';
import 'package:hospital_booking_mobile/features/catalog/presentation/widgets/package_catalog_card.dart';

class PackageListScreen extends ConsumerStatefulWidget {
  const PackageListScreen({
    super.key,
    this.initialSearch,
    this.embedded = false,
  });

  final String? initialSearch;

  /// Nhúng trong tab Dịch vụ: không có thanh tiêu đề riêng.
  final bool embedded;

  @override
  ConsumerState<PackageListScreen> createState() => _PackageListScreenState();
}

class _PackageListScreenState extends ConsumerState<PackageListScreen> {
  final _searchController = TextEditingController();
  Timer? _debounce;

  @override
  void initState() {
    super.initState();
    _searchController.text = widget.initialSearch?.trim() ?? '';
    Future<void>.microtask(
      () => ref
          .read(packageCatalogControllerProvider.notifier)
          .load(
            query: _searchController.text,
            filter: PackageCatalogFilter.all,
          ),
    );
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
      ref.read(packageCatalogControllerProvider.notifier).load(query: value);
    });
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(packageCatalogControllerProvider);
    final controller = ref.read(packageCatalogControllerProvider.notifier);
    return AppCatalogScaffold(
      embedded: widget.embedded,
      title: 'Gói khám sức khỏe',
      onRefresh: () => controller.load(),
      pageStorageKey: const PageStorageKey('package-catalog-list'),
      itemCount: state.items.length,
      itemBuilder: (context, index) => Padding(
        padding: const EdgeInsets.only(bottom: AppSpacing.sm),
        child: PackageCatalogCard(item: state.items[index]),
      ),
      footer: Padding(
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.page),
        child: AppShowMoreButton(
          remaining: state.remaining,
          pageSize: state.pageSize,
          noun: 'gói khám',
          loading: state.isLoadingMore,
          onPressed: controller.loadMore,
        ),
      ),
      children: [
        if (!widget.embedded) ...[
          AppPageIntro(
            title: 'Chăm sóc chủ động',
            subtitle:
                'So sánh quyền lợi, chi phí và chọn gói phù hợp với nhu cầu.',
            badge: state.total > 0 ? '${state.total} gói khám' : null,
          ),
          const SizedBox(height: AppSpacing.lg),
        ],
        AppSearchField(
          key: const Key('package-catalog-search'),
          controller: _searchController,
          hintText: 'Tìm tên gói khám',
          onChanged: _search,
          onClear: () {
            _searchController.clear();
            setState(() {});
            controller.load(query: '');
          },
        ),
        const SizedBox(height: AppSpacing.sm),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            AppFilterChip(
              label: 'Tất cả',
              selected: state.filter == PackageCatalogFilter.all,
              onTap: () => controller.load(filter: PackageCatalogFilter.all),
            ),
            AppFilterChip(
              label: 'Phổ biến',
              selected: state.filter == PackageCatalogFilter.popular,
              onTap: () =>
                  controller.load(filter: PackageCatalogFilter.popular),
            ),
            AppFilterChip(
              label: 'Hỗ trợ BHYT',
              selected: state.filter == PackageCatalogFilter.bhyt,
              onTap: () => controller.load(filter: PackageCatalogFilter.bhyt),
            ),
          ],
        ),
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
        const SizedBox(height: AppSpacing.lg),
        if (state.isLoading && state.items.isEmpty)
          ...List.generate(
            3,
            (_) => const Padding(
              padding: EdgeInsets.only(bottom: AppSpacing.sm),
              child: AppLoadingSkeleton(height: 220),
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
            icon: Icons.health_and_safety_outlined,
            title: 'Chưa tìm thấy gói khám',
            message: 'Thử từ khóa khác hoặc xem toàn bộ gói khám.',
            action: OutlinedButton.icon(
              onPressed: () {
                _searchController.clear();
                setState(() {});
                controller.load(query: '', filter: PackageCatalogFilter.all);
              },
              icon: const Icon(Icons.restart_alt_outlined),
              label: const Text('Đặt lại bộ lọc'),
            ),
          ),
      ],
    );
  }
}
