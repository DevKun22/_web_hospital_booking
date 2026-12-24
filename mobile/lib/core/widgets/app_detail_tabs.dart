import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_tab_pager.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';

/// Thanh tab gạch chân: vạch dưới trượt theo trang khi vuốt, trượt êm khi bấm tab; chữ đổi màu dần theo độ phủ của vạch.
class AppDetailTabStrip extends StatelessWidget {
  const AppDetailTabStrip({
    required this.labels,
    required this.keys,
    required this.selected,
    required this.onChanged,
    super.key,
    this.scroll,
    this.position,
  });

  final List<String> labels;

  /// Khóa của từng tab, cùng thứ tự với [labels].
  final List<Key> keys;
  final int selected;
  final ValueChanged<int> onChanged;
  final Listenable? scroll;
  final double Function()? position;

  @override
  Widget build(BuildContext context) {
    if (scroll != null && position != null) {
      return AnimatedBuilder(
        animation: scroll!,
        builder: (context, _) => _build(context, position!()),
      );
    }
    return TweenAnimationBuilder<double>(
      tween: Tween(end: selected.toDouble()),
      duration: AppMotion.responsive(context, AppMotion.standard),
      curve: AppMotion.emphasized,
      builder: (context, pos, _) => _build(context, pos),
    );
  }

  Widget _build(BuildContext context, double pos) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final n = labels.length;
    final x = n <= 1 ? 0.0 : -1 + 2 * pos.clamp(0, n - 1) / (n - 1);
    return DecoratedBox(
      decoration: BoxDecoration(
        border: Border(bottom: BorderSide(color: colors.border)),
      ),
      child: Stack(
        children: [
          Row(
            children: [
              for (var i = 0; i < n; i++)
                Expanded(
                  child: Semantics(
                    button: true,
                    selected: i == selected,
                    label: labels[i],
                    child: ExcludeSemantics(
                      child: InkWell(
                        key: keys[i],
                        onTap: () => onChanged(i),
                        child: Padding(
                          padding: const EdgeInsets.symmetric(
                            vertical: AppSpacing.sm,
                          ),
                          child: Text(
                            labels[i],
                            textAlign: TextAlign.center,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: text.labelLarge?.copyWith(
                              color: Color.lerp(
                                colors.muted,
                                colors.primary,
                                (1 - (pos - i).abs() * 2).clamp(0.0, 1.0),
                              ),
                              fontWeight: i == pos.round()
                                  ? AppFontWeight.strong
                                  : AppFontWeight.medium,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
            ],
          ),
          Positioned(
            left: 0,
            right: 0,
            bottom: 0,
            child: Align(
              alignment: Alignment(x, 0),
              child: FractionallySizedBox(
                widthFactor: 1 / n,
                child: Container(height: 2, color: colors.primary),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Một tab của màn chi tiết: tên trên thanh và nội dung của nó.
class AppDetailTab {
  const AppDetailTab({
    required this.id,
    required this.label,
    required this.children,
  });

  final String id;
  final String label;
  final List<Widget> children;
}

/// Thân màn chi tiết chia tab: đầu trang cuộn đi, thanh tab ghim lại, vuốt ngang để sang tab khác.
class AppDetailTabbedBody extends StatefulWidget {
  const AppDetailTabbedBody({
    required this.header,
    required this.tabs,
    required this.keyPrefix,
    super.key,
    this.lead,
  });

  final Widget header;
  final List<AppDetailTab> tabs;
  final String keyPrefix;

  /// Dòng ngay trên thanh tab (vd sao đánh giá), ẩn khi thanh đã ghim.
  final Widget? lead;

  @override
  State<AppDetailTabbedBody> createState() => _AppDetailTabbedBodyState();
}

class _AppDetailTabbedBodyState extends State<AppDetailTabbedBody> {
  /// Chỗ tối thiểu phía trên thanh tab cho dòng [AppDetailTabbedBody.lead].
  static const _leadRoom = 32.0;

  int _index = 0;
  final _pager = AppTabPagerController();

  @override
  void dispose() {
    _pager.dispose();
    super.dispose();
  }

  void _select(int index) => setState(() => _index = index);

  @override
  Widget build(BuildContext context) {
    final inset = MediaQuery.paddingOf(context).top;
    final tabs = widget.tabs;
    // Cao theo cỡ chữ người dùng chọn để tên tab không bị cắt.
    final barHeight = math.max(
      48.0,
      MediaQuery.textScalerOf(context).scale(20) + AppSpacing.sm * 2 + 4,
    );
    final selected = _index.clamp(0, tabs.length - 1);
    return NestedScrollView(
      headerSliverBuilder: (context, innerScrolled) => [
        SliverToBoxAdapter(child: widget.header),
        // Phần thanh tab chiếm chỗ được trả lại ở đầu mỗi trang, nếu không trang mới mở sẽ bị thanh ghim che mất phần đầu.
        SliverOverlapAbsorber(
          handle: NestedScrollView.sliverOverlapAbsorberHandleFor(context),
          sliver: SliverPersistentHeader(
            pinned: true,
            delegate: _PinnedTabBar(
              height:
                  barHeight +
                  math.max(inset, widget.lead == null ? 0 : _leadRoom),
              lead: widget.lead,
              child: AppDetailTabStrip(
                labels: [for (final tab in tabs) tab.label],
                keys: [
                  for (final tab in tabs)
                    ValueKey('${widget.keyPrefix}-tab-${tab.id}'),
                ],
                selected: selected,
                onChanged: _select,
                scroll: _pager.scroll,
                position: _pager.position,
              ),
            ),
          ),
        ),
      ],
      body: AppTabPager<int>(
        controller: _pager,
        items: [for (var i = 0; i < tabs.length; i++) i],
        selected: selected,
        onChanged: _select,
        pageBuilder: (context, index) => CustomScrollView(
          key: PageStorageKey('${widget.keyPrefix}-page-${tabs[index].id}'),
          slivers: [
            SliverOverlapInjector(
              handle: NestedScrollView.sliverOverlapAbsorberHandleFor(context),
            ),
            SliverPadding(
              // Chừa đáy để nút Kun nổi không che nội dung cuối.
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.md,
                AppSpacing.sm,
                AppSpacing.md,
                AppSpacing.xxl * 3,
              ),
              sliver: SliverList.list(children: tabs[index].children),
            ),
          ],
        ),
      ),
    );
  }
}

class _PinnedTabBar extends SliverPersistentHeaderDelegate {
  _PinnedTabBar({required this.height, required this.child, this.lead});

  final double height;
  final Widget child;
  final Widget? lead;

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
          // shrinkOffset > 0: thanh đã chạm đỉnh màn hình, chỗ này thuộc về thanh trạng thái.
          if (lead != null && !overlapsContent && shrinkOffset <= 0)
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
