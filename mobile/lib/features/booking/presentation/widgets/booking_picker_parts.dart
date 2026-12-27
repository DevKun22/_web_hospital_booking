import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/widgets/app_show_more.dart';

/// Danh sách dài mở kín màn hình: màn đặt lịch phía sau không phải vẽ lại theo từng nhịp cuộn.
/// Hiện ngay, không hiệu ứng chuyển màn: vừa trượt vừa dựng danh sách thì máy yếu bị khựng.
Future<void> showBookingPicker(
  BuildContext context,
  Widget Function(BuildContext, ScrollController) builder,
) => Navigator.of(context, rootNavigator: true).push<void>(
  PageRouteBuilder(
    fullscreenDialog: true,
    transitionDuration: Duration.zero,
    reverseTransitionDuration: Duration.zero,
    pageBuilder: (_, _, _) => _BookingPickerPage(builder: builder),
  ),
);

class _BookingPickerPage extends StatefulWidget {
  const _BookingPickerPage({required this.builder});

  final Widget Function(BuildContext, ScrollController) builder;

  @override
  State<_BookingPickerPage> createState() => _BookingPickerPageState();
}

class _BookingPickerPageState extends State<_BookingPickerPage> {
  final _scroll = ScrollController();

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: context.colors.canvas,
    body: SafeArea(
      child: Column(
        children: [
          Align(
            alignment: Alignment.centerRight,
            child: Padding(
              padding: const EdgeInsets.only(right: AppSpacing.xs),
              child: IconButton(
                key: const Key('booking-picker-close'),
                tooltip: 'Đóng',
                onPressed: () => Navigator.of(context).maybePop(),
                icon: const Icon(Icons.close_outlined),
              ),
            ),
          ),
          Expanded(child: widget.builder(context, _scroll)),
        ],
      ),
    ),
  );
}

class BookingSearchField extends StatelessWidget {
  const BookingSearchField({
    super.key,
    required this.hint,
    required this.onChanged,
  });

  final String hint;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) => TextField(
    key: const ValueKey('booking-picker-search'),
    onChanged: onChanged,
    textInputAction: TextInputAction.search,
    decoration: InputDecoration(
      hintText: hint,
      prefixIcon: const Icon(Icons.search_outlined),
    ),
  );
}

/// Danh sách hiện từng đợt [pageSize] mục, bấm "Xem thêm" thì nối tiếp bên dưới.
class BookingPagedList<T> extends StatefulWidget {
  const BookingPagedList({
    super.key,
    required this.items,
    required this.pageSize,
    required this.noun,
    required this.filterKey,
    required this.isSelected,
    required this.scrollController,
    required this.itemBuilder,
    required this.emptyMessage,
  });

  final List<T> items;
  final int pageSize;
  final String noun;

  /// Từ khóa và bộ lọc đang áp; đổi thì danh sách bắt đầu lại từ đợt đầu.
  final Object filterKey;
  final bool Function(T) isSelected;
  final ScrollController scrollController;
  final Widget Function(BuildContext, T) itemBuilder;
  final String emptyMessage;

  @override
  State<BookingPagedList<T>> createState() => _BookingPagedListState<T>();
}

class _BookingPagedListState<T> extends State<BookingPagedList<T>> {
  int _opened = 0;

  @override
  void didUpdateWidget(covariant BookingPagedList<T> oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.filterKey != widget.filterKey) _opened = 0;
  }

  /// Ít nhất đủ để mục đang chọn không bị ẩn.
  int get _shown {
    final size = widget.pageSize;
    final selected = widget.items.indexWhere(widget.isSelected);
    final needed = ((selected + size) ~/ size) * size;
    return math.min(
      widget.items.length,
      math.max(_opened, math.max(size, needed)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final items = widget.items;
    final text = Theme.of(context).textTheme;
    if (items.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.xl),
          child: Text(
            widget.emptyMessage,
            textAlign: TextAlign.center,
            style: text.bodyMedium?.copyWith(color: context.colors.muted),
          ),
        ),
      );
    }
    final shown = _shown;
    return ListView.separated(
      controller: widget.scrollController,
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.page,
        AppSpacing.xxs,
        AppSpacing.page,
        AppSpacing.xl,
      ),
      // Dòng đầu là số lượng, dòng cuối là nút Xem thêm.
      itemCount: shown + 2,
      separatorBuilder: (_, _) => const SizedBox(height: AppSpacing.xs),
      itemBuilder: (context, index) {
        if (index == 0) {
          return Text(
            shownLabel(shown, items.length, widget.noun),
            style: text.labelMedium?.copyWith(color: context.colors.muted),
          );
        }
        if (index <= shown) {
          return widget.itemBuilder(context, items[index - 1]);
        }
        return AppShowMoreButton(
          remaining: items.length - shown,
          pageSize: widget.pageSize,
          noun: widget.noun,
          onPressed: () => setState(() => _opened = shown + widget.pageSize),
        );
      },
    );
  }
}

class BookingMiniChip extends StatelessWidget {
  const BookingMiniChip({
    super.key,
    required this.label,
    required this.background,
    required this.foreground,
  });

  final String label;
  final Color background;
  final Color foreground;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(
      horizontal: AppSpacing.xs,
      vertical: AppSpacing.xxs,
    ),
    decoration: BoxDecoration(
      color: background,
      borderRadius: BorderRadius.circular(AppRadius.pill),
    ),
    child: Text(
      label,
      maxLines: 1,
      overflow: TextOverflow.ellipsis,
      style: Theme.of(context).textTheme.labelMedium?.copyWith(
        color: foreground,
        fontWeight: AppFontWeight.medium,
      ),
    ),
  );
}
