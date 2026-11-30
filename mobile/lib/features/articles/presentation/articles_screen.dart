import 'package:hospital_booking_mobile/core/widgets/app_load_failure.dart';
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/core/widgets/app_filter_tabs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/articles/application/article_providers.dart';
import 'package:hospital_booking_mobile/features/articles/presentation/widgets/article_row.dart';

/// Kiến thức sức khỏe: tìm theo từ khóa, lọc theo danh mục (kèm số bài), danh sách tải thêm khi cuộn; cùng dữ liệu với website.
class ArticlesScreen extends ConsumerStatefulWidget {
  const ArticlesScreen({super.key, this.initialCategory});

  final String? initialCategory;

  @override
  ConsumerState<ArticlesScreen> createState() => _ArticlesScreenState();
}

class _ArticlesScreenState extends ConsumerState<ArticlesScreen> {
  final _search = TextEditingController();
  Timer? _debounce;

  @override
  void initState() {
    super.initState();
    Future<void>.microtask(() {
      if (!mounted) return;
      unawaited(
        ref
            .read(articleCatalogControllerProvider.notifier)
            .load(
              query: '',
              filter: ArticleCatalogFilter(category: widget.initialCategory),
            ),
      );
    });
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  void _onSearch(String value) {
    setState(() {});
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () {
      if (!mounted) return;
      unawaited(
        ref.read(articleCatalogControllerProvider.notifier).load(query: value),
      );
    });
  }

  void _reset() {
    _search.clear();
    setState(() {});
    unawaited(
      ref
          .read(articleCatalogControllerProvider.notifier)
          .load(query: '', filter: const ArticleCatalogFilter()),
    );
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(articleCatalogControllerProvider);
    final controller = ref.read(articleCatalogControllerProvider.notifier);
    final categories = ref.watch(articleCategoriesProvider).value ?? const [];
    final totalAll = categories.fold<int>(0, (sum, item) => sum + item.count);
    final selected = state.filter.category;
    return AppCatalogScaffold(
      title: 'Kiến thức sức khỏe',
      onRefresh: () async {
        ref.invalidate(articleCategoriesProvider);
        await controller.load();
      },
      onLoadMore: controller.loadMore,
      pageStorageKey: const PageStorageKey('article-catalog-list'),
      itemCount: state.items.length,
      itemBuilder: (context, index) {
        final item = state.items[index];
        return Padding(
          padding: const EdgeInsets.only(bottom: AppSpacing.sm),
          child: ArticleRow(
            item: item,
            onTap: () => unawaited(context.push('/articles/${item.slug}')),
          ),
        );
      },
      footer: state.isLoadingMore
          ? const Padding(
              padding: EdgeInsets.symmetric(vertical: AppSpacing.lg),
              child: Center(child: CircularProgressIndicator()),
            )
          : null,
      children: [
        AppSearchField(
          key: const Key('article-search'),
          controller: _search,
          hintText: 'Tìm bài viết',
          onChanged: _onSearch,
          onClear: _reset,
        ),
        if (categories.isNotEmpty) ...[
          const SizedBox(height: AppSpacing.sm),
          SizedBox(
            height: 42,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: categories.length + 1,
              separatorBuilder: (_, _) => const SizedBox(width: AppSpacing.xs),
              itemBuilder: (context, index) {
                final category = index == 0 ? null : categories[index - 1];
                return AppFilterChip(
                  label: category == null
                      ? 'Tất cả ($totalAll)'
                      : '${category.name} (${category.count})',
                  selected: category?.name == selected,
                  onTap: () => unawaited(
                    controller.load(
                      filter: ArticleCatalogFilter(category: category?.name),
                    ),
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
            padding: const EdgeInsets.only(
              top: AppSpacing.md,
              bottom: AppSpacing.sm,
            ),
            child: Text(
              '${state.total} bài viết',
              style: Theme.of(
                context,
              ).textTheme.titleSmall?.copyWith(color: context.colors.textSoft),
            ),
          )
        else
          const SizedBox(height: AppSpacing.md),
        if (state.isLoading && state.items.isEmpty)
          ...List.generate(
            4,
            (_) => const Padding(
              padding: EdgeInsets.only(bottom: AppSpacing.sm),
              child: AppLoadingSkeleton(height: 84),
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
            icon: Icons.menu_book_outlined,
            title: 'Chưa có bài viết phù hợp',
            message: 'Thử từ khóa khác hoặc xem tất cả danh mục.',
            action: OutlinedButton.icon(
              onPressed: _reset,
              icon: const Icon(Icons.restart_alt_outlined),
              label: const Text('Đặt lại bộ lọc'),
            ),
          ),
      ],
    );
  }
}
