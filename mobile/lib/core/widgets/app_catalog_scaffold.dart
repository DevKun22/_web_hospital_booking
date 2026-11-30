import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';

/// Shared frame for searchable/paginated catalogs.
///
/// Feature screens still own state and API calls; this widget only standardizes
/// navigation, pull-to-refresh, spacing and infinite-scroll notification.
class AppCatalogScaffold extends StatelessWidget {
  const AppCatalogScaffold({
    required this.title,
    required this.onRefresh,
    required this.children,
    super.key,
    this.itemCount = 0,
    this.itemBuilder,
    this.footer,
    this.pageStorageKey,
    this.onLoadMore,
    this.fallbackLocation = '/home',
    this.embedded = false,
  });

  final String title;
  final Future<void> Function() onRefresh;

  /// Phần đầu (giới thiệu, tìm kiếm, bộ lọc, trạng thái rỗng hoặc khung xương).
  final List<Widget> children;

  /// Các mục của danh mục: chỉ dựng những mục đang nằm trong hoặc gần vùng nhìn, không dựng cả danh sách đã tải.
  final int itemCount;
  final IndexedWidgetBuilder? itemBuilder;

  /// Dưới cùng danh sách (vòng tải thêm).
  final Widget? footer;
  final PageStorageKey<String>? pageStorageKey;
  final VoidCallback? onLoadMore;
  final String fallbackLocation;

  /// Nhúng trong màn khác (tab Dịch vụ): chỉ dựng danh sách cuộn, không có Scaffold, thanh tiêu đề hay nút quay lại.
  final bool embedded;

  Widget _list() => RefreshIndicator(
    onRefresh: onRefresh,
    child: NotificationListener<ScrollNotification>(
      onNotification: (notification) {
        if (onLoadMore != null && notification.metrics.extentAfter < 360) {
          onLoadMore!();
        }
        return false;
      },
      child: CustomScrollView(
        key: pageStorageKey,
        physics: const AlwaysScrollableScrollPhysics(),
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        slivers: [
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(
              AppSpacing.page,
              AppSpacing.sm,
              AppSpacing.page,
              0,
            ),
            sliver: SliverList(delegate: SliverChildListDelegate(children)),
          ),
          if (itemBuilder != null && itemCount > 0)
            SliverPadding(
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.page),
              sliver: SliverList.builder(
                itemCount: itemCount,
                itemBuilder: itemBuilder!,
              ),
            ),
          if (footer != null) SliverToBoxAdapter(child: footer),
          const SliverToBoxAdapter(child: SizedBox(height: AppSpacing.xl)),
        ],
      ),
    ),
  );

  @override
  Widget build(BuildContext context) => embedded
      ? _list()
      : AppRouteBackScope(
          fallbackLocation: fallbackLocation,
          child: Scaffold(
            appBar: AppBar(
              leading: AppRouteBackButton(fallbackLocation: fallbackLocation),
              title: Text(title),
            ),
            body: SafeArea(child: _list()),
          ),
        );
}
