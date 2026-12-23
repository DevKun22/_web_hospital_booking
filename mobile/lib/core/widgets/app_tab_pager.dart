import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';

/// Các trang của tab vuốt ngang như PageView: nội dung đi theo ngón tay, buông tay thì trượt về trang gần nhất (có quán tính),
/// trang kế bên hiện ra ngay khi kéo. Mỗi trang là một danh sách cuộn riêng và giữ nguyên vị trí cuộn khi chuyển.
///
/// Dùng cùng [AppFilterTabs]: truyền [AppTabPagerController.scroll] và [AppTabPagerController.position] vào thanh tab để viên chọn trượt theo trang.
class AppTabPager<T> extends StatefulWidget {
  const AppTabPager({
    super.key,
    required this.items,
    required this.selected,
    required this.onChanged,
    required this.pageBuilder,
    required this.controller,
  });

  final List<T> items;
  final T selected;
  final ValueChanged<T> onChanged;
  final Widget Function(BuildContext context, T item) pageBuilder;
  final AppTabPagerController controller;

  @override
  State<AppTabPager<T>> createState() => _AppTabPagerState<T>();
}

/// Báo lên trên khi người dùng vuốt quá tab đầu (-1) hoặc tab cuối (1) của [AppTabPager].
class TabPagerEdgeSwipe extends Notification {
  const TabPagerEdgeSwipe(this.step);

  final int step;
}

/// Bộ điều khiển để thanh tab đọc vị trí trang đang cuộn.
class AppTabPagerController {
  AppTabPagerController({int initialPage = 0})
    : pages = PageController(initialPage: initialPage);

  final PageController pages;

  Listenable get scroll => pages;

  double position() {
    if (!pages.hasClients || !pages.position.hasContentDimensions) {
      return pages.initialPage.toDouble();
    }
    return pages.page ?? pages.initialPage.toDouble();
  }

  void dispose() => pages.dispose();
}

class _AppTabPagerState<T> extends State<AppTabPager<T>> {
  /// Đang tự cuộn tới một trang do bấm thanh tab: bỏ qua các lần báo trang trung gian.
  bool _animating = false;

  /// Quãng kéo quá mép trong lần vuốt hiện tại.
  double _overscroll = 0;

  bool _onScroll(ScrollNotification notification) {
    if (notification.depth != 0) return false;
    if (notification is ScrollStartNotification) {
      _overscroll = 0;
    } else if (notification is OverscrollNotification) {
      _overscroll += notification.overscroll;
    } else if (notification is ScrollEndNotification &&
        _overscroll.abs() >= 60) {
      TabPagerEdgeSwipe(_overscroll > 0 ? 1 : -1).dispatch(context);
      _overscroll = 0;
    }
    return false;
  }

  int get _selectedIndex =>
      widget.items.indexOf(widget.selected).clamp(0, widget.items.length - 1);

  @override
  void didUpdateWidget(covariant AppTabPager<T> oldWidget) {
    super.didUpdateWidget(oldWidget);
    final pages = widget.controller.pages;
    if (!pages.hasClients) return;
    final current = pages.page?.round() ?? 0;
    if (current == _selectedIndex) return;
    if (MediaQuery.disableAnimationsOf(context)) {
      pages.jumpToPage(_selectedIndex);
      return;
    }
    _animating = true;
    pages
        .animateToPage(
          _selectedIndex,
          duration: AppMotion.responsive(context, AppMotion.deliberate),
          curve: AppMotion.emphasized,
        )
        .whenComplete(() => _animating = false);
  }

  @override
  Widget build(BuildContext context) =>
      NotificationListener<ScrollNotification>(
        onNotification: _onScroll,
        child: PageView.builder(
          controller: widget.controller.pages,
          itemCount: widget.items.length,
          onPageChanged: (index) {
            if (_animating) return;
            if (index != _selectedIndex) widget.onChanged(widget.items[index]);
          },
          itemBuilder: (context, index) => _KeepAlive(
            child: widget.pageBuilder(context, widget.items[index]),
          ),
        ),
      );
}

class _KeepAlive extends StatefulWidget {
  const _KeepAlive({required this.child});

  final Widget child;

  @override
  State<_KeepAlive> createState() => _KeepAliveState();
}

class _KeepAliveState extends State<_KeepAlive>
    with AutomaticKeepAliveClientMixin {
  @override
  bool get wantKeepAlive => true;

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return widget.child;
  }
}
