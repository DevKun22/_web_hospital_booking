import 'dart:math' as math;

import 'package:hospital_booking_mobile/core/widgets/app_tab_pager.dart';
import 'package:go_router/go_router.dart';
import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';

/// Khung chung của các màn chi tiết (bác sĩ, chuyên khoa, gói khám): đầu trang màu vùng, thông tin chính,
/// các khối nội dung và thanh đặt lịch dính đáy. Đổi kiểu một nơi là đổi cả ba màn.

/// Khối tên của màn chi tiết, đặt dưới ảnh trải kín: tên, một dòng mô tả và vài nhãn. Dùng chung bác sĩ, chuyên khoa, gói khám.
class AppDetailOverview extends StatelessWidget {
  const AppDetailOverview({
    super.key,
    required this.title,
    this.subtitle,
    this.chips = const [],
  });

  final String title;
  final String? subtitle;
  final List<Widget> chips;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(title, style: text.headlineSmall?.copyWith(color: colors.ink)),
        if (subtitle != null) ...[
          const SizedBox(height: AppSpacing.xxs),
          Text(
            subtitle!,
            style: text.bodyMedium?.copyWith(color: colors.textSoft),
          ),
        ],
        if (chips.isNotEmpty) ...[
          const SizedBox(height: AppSpacing.sm),
          Wrap(
            spacing: AppSpacing.xs,
            runSpacing: AppSpacing.xs,
            children: chips,
          ),
        ],
      ],
    );
  }
}

/// Ảnh trải kín đầu trang chi tiết bác sĩ, sát mép màn hình, đáy bo góc; nút quay lại tròn đè lên ảnh.
/// Thiếu ảnh thì nền nhạt với biểu tượng người.
class AppDetailHero extends StatelessWidget {
  const AppDetailHero({
    super.key,
    required this.image,
    required this.onBack,
    this.aspectRatio = AppMediaRatio.wide,
    this.placeholderIcon = Icons.person_outlined,
  });

  /// Quay lại nếu còn trang trước, không thì về [fallback]: dùng cho nút quay lại trên ảnh.
  static void popOrGo(BuildContext context, String fallback) {
    if (context.canPop()) {
      context.pop();
    } else {
      context.go(fallback);
    }
  }

  final ImageProvider? image;
  final VoidCallback onBack;

  final double aspectRatio;
  final IconData placeholderIcon;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final top = MediaQuery.paddingOf(context).top;
    Widget placeholder() => ColoredBox(
      color: colors.primarySoft,
      child: Icon(placeholderIcon, size: 120, color: colors.primary),
    );
    return Stack(
      children: [
        ClipRRect(
          borderRadius: const BorderRadius.vertical(
            bottom: Radius.circular(AppRadius.xl),
          ),
          child: AspectRatio(
            aspectRatio: aspectRatio,
            child: image == null
                ? placeholder()
                : Image(
                    image: image!,
                    fit: BoxFit.cover,
                    alignment: Alignment.topCenter,
                    errorBuilder: (_, _, _) => placeholder(),
                  ),
          ),
        ),
        Positioned(
          left: AppSpacing.md,
          top: top + AppSpacing.xs,
          child: Material(
            color: colors.surface.withValues(alpha: 0.92),
            shape: const CircleBorder(),
            child: IconButton(
              tooltip: 'Quay lại',
              onPressed: onBack,
              icon: Icon(Icons.arrow_back_outlined, color: colors.ink),
            ),
          ),
        ),
      ],
    );
  }
}

/// Nhãn trắng viền mảnh trong đầu trang (kinh nghiệm, điểm sao, số bác sĩ).
class AppDetailChip extends StatelessWidget {
  const AppDetailChip({super.key, required this.label, this.icon});

  final String label;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return DecoratedBox(
      decoration: BoxDecoration(
        color: colors.surface,
        borderRadius: BorderRadius.circular(AppRadius.pill),
        border: Border.all(color: colors.border),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.sm,
          vertical: AppSpacing.xxs,
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (icon != null) ...[
              Icon(icon, size: AppIconSize.sm, color: colors.primary),
              const SizedBox(width: AppSpacing.xxs),
            ],
            Flexible(
              child: Text(
                label,
                style: Theme.of(
                  context,
                ).textTheme.labelMedium?.copyWith(color: colors.ink),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Hàng ô thông tin chính (giá, kinh nghiệm...): mỗi ô một giá trị và một nhãn, tự xuống dòng khi chữ lớn.
class AppDetailFacts extends StatelessWidget {
  const AppDetailFacts({super.key, required this.facts});

  /// Mỗi phần tử: (giá trị, nhãn).
  final List<(String, String)> facts;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    return Wrap(
      spacing: AppSpacing.xs,
      runSpacing: AppSpacing.xs,
      children: [
        for (final (value, label) in facts)
          ConstrainedBox(
            constraints: const BoxConstraints(minWidth: 96),
            child: DecoratedBox(
              decoration: BoxDecoration(
                color: colors.surface,
                borderRadius: BorderRadius.circular(AppRadius.md),
                border: Border.all(color: colors.border),
              ),
              child: Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: AppSpacing.sm,
                  vertical: AppSpacing.xs,
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(value, style: text.titleSmall),
                    Text(
                      label,
                      style: text.labelSmall?.copyWith(color: colors.muted),
                    ),
                  ],
                ),
              ),
            ),
          ),
      ],
    );
  }
}

/// Khối nội dung: thẻ phẳng có tiêu đề nhỏ (và nút phụ bên phải nếu cần).
class AppDetailSection extends StatelessWidget {
  const AppDetailSection({
    super.key,
    required this.title,
    required this.child,
    this.actionLabel,
    this.onAction,
  });

  final String title;
  final Widget child;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: colors.surface,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        border: Border.all(color: colors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(flex: 3, child: Text(title, style: text.titleSmall)),
              // Nút phụ co lại và xuống dòng khi cỡ chữ lớn, không đẩy tiêu đề ra ngoài thẻ.
              if (actionLabel != null)
                Flexible(
                  flex: 2,
                  child: Align(
                    alignment: Alignment.centerRight,
                    child: TextButton(
                      onPressed: onAction,
                      style: TextButton.styleFrom(
                        padding: EdgeInsets.zero,
                        minimumSize: const Size(0, 32),
                        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                      ),
                      child: Text(actionLabel!, textAlign: TextAlign.end),
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: AppSpacing.xs),
          child,
        ],
      ),
    );
  }
}

/// Thanh dính đáy: giá (nếu có) bên trái và một nút chính bên phải; có đường kẻ trên để tách khỏi nội dung.
class AppDetailBar extends StatelessWidget {
  const AppDetailBar({
    super.key,
    required this.primaryLabel,
    required this.onPrimary,
    this.priceLabel,
    this.price,
    this.primaryIcon,
  });

  final IconData? primaryIcon;
  final String primaryLabel;
  final VoidCallback onPrimary;
  final String? priceLabel;
  final String? price;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    return DecoratedBox(
      decoration: BoxDecoration(
        color: colors.surface,
        border: Border(top: BorderSide(color: colors.divider)),
      ),
      child: SafeArea(
        top: false,
        minimum: const EdgeInsets.fromLTRB(
          AppSpacing.md,
          AppSpacing.sm,
          AppSpacing.md,
          AppSpacing.sm,
        ),
        child: LayoutBuilder(
          builder: (context, box) => Row(
            children: [
              if (price != null) ...[
                // Giá sát trái, nút chính sát phải; khoảng giữa để trống cho thoáng.
                ConstrainedBox(
                  constraints: BoxConstraints(maxWidth: box.maxWidth * 0.4),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (priceLabel != null)
                        Text(
                          priceLabel!,
                          style: text.labelSmall?.copyWith(color: colors.muted),
                        ),
                      Text(
                        price!,
                        style: text.titleMedium?.copyWith(
                          color: colors.primaryDark,
                        ),
                      ),
                    ],
                  ),
                ),
                const Spacer(),
              ],
              SizedBox(
                width: price == null
                    ? box.maxWidth
                    : (box.maxWidth * 0.5).clamp(160.0, 260.0),
                child: AppPrimaryButton(
                  label: primaryLabel,
                  icon: primaryIcon,
                  onPressed: onPrimary,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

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
  static const _tabBarHeight = 48.0;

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
    final selected = _index.clamp(0, tabs.length - 1);
    return NestedScrollView(
      headerSliverBuilder: (context, innerScrolled) => [
        SliverToBoxAdapter(child: widget.header),
        SliverPersistentHeader(
          pinned: true,
          delegate: _PinnedTabBar(
            height:
                _tabBarHeight +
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
      ],
      body: AppTabPager<int>(
        controller: _pager,
        items: [for (var i = 0; i < tabs.length; i++) i],
        selected: selected,
        onChanged: _select,
        pageBuilder: (context, index) => ListView(
          key: PageStorageKey('${widget.keyPrefix}-page-${tabs[index].id}'),
          // Chừa đáy để nút Kun nổi không che nội dung cuối.
          padding: const EdgeInsets.fromLTRB(
            AppSpacing.md,
            AppSpacing.sm,
            AppSpacing.md,
            AppSpacing.xxl * 3,
          ),
          children: tabs[index].children,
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
