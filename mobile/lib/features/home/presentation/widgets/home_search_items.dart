import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/formatters/search_text.dart';
import 'package:hospital_booking_mobile/core/widgets/app_entity_mark.dart';
import 'package:hospital_booking_mobile/core/widgets/app_filter_tabs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/home/domain/home_search_result.dart';

IconData _iconOf(HomeSearchKind kind) => switch (kind) {
  HomeSearchKind.department => Icons.local_hospital_outlined,
  HomeSearchKind.doctor => Icons.person_search_outlined,
  HomeSearchKind.medicalPackage => Icons.health_and_safety_outlined,
  HomeSearchKind.article => Icons.article_outlined,
};

/// Hàng lọc theo loại kèm số kết quả; loại không có kết quả thì không hiện.
class HomeSearchKindChips extends StatelessWidget {
  const HomeSearchKindChips({
    super.key,
    required this.results,
    required this.selected,
    required this.onChanged,
  });

  final HomeSearchResults results;
  final HomeSearchKind? selected;
  final ValueChanged<HomeSearchKind?> onChanged;

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
    scrollDirection: Axis.horizontal,
    padding: const EdgeInsets.symmetric(
      horizontal: AppSpacing.md,
      vertical: AppSpacing.xs,
    ),
    child: Row(
      spacing: AppSpacing.xs,
      children: [
        for (final kind in [
          null,
          ...HomeSearchKind.values.where((kind) => results.totalOf(kind) > 0),
        ])
          AppFilterChip(
            label: '${kind?.label ?? 'Tất cả'} ${results.totalOf(kind)}',
            selected: selected == kind,
            onTap: () => onChanged(kind),
          ),
      ],
    ),
  );
}

/// Một dòng kết quả: dấu nhận diện, tên, loại kèm khoa hoặc mô tả ngắn, giá nằm dưới.
class HomeSearchHitTile extends StatelessWidget {
  const HomeSearchHitTile({
    super.key,
    required this.hit,
    required this.query,
    required this.onTap,
  });

  final HomeSearchHit hit;
  final String query;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final detail = hit.detail;
    return ListTile(
      key: ValueKey('home-search-result-${hit.location}'),
      onTap: onTap,
      leading: hit.kind == HomeSearchKind.doctor
          ? AppEntityMark(name: hit.title, size: AppTileSize.md, circle: true)
          : CircleAvatar(
              radius: AppTileSize.md.box / 2,
              backgroundColor: colors.primarySoft,
              child: Icon(_iconOf(hit.kind), color: colors.primary),
            ),
      title: HighlightedText(
        hit.title,
        query: query,
        maxLines: 2,
        style: text.titleSmall?.copyWith(color: colors.ink),
      ),
      subtitle: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          HighlightedText(
            [hit.kind.label, if (detail.isNotEmpty) detail].join(' · '),
            query: query,
            style: text.bodySmall?.copyWith(color: colors.muted),
          ),
          if (hit.price != null && hit.price! > 0)
            Text(
              formatVnd(hit.price!),
              style: text.labelLarge?.copyWith(color: colors.primaryDark),
            ),
        ],
      ),
    );
  }
}

/// Dòng mời hỏi Kun.
class HomeSearchAskKun extends StatelessWidget {
  const HomeSearchAskKun({
    super.key,
    required this.label,
    required this.onTap,
    this.note,
  });

  final String label;
  final String? note;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(
      horizontal: AppSpacing.md,
      vertical: AppSpacing.xs,
    ),
    child: ListTile(
      key: const Key('home-search-ask-kun'),
      tileColor: context.colors.primarySoft,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppRadius.md),
      ),
      onTap: onTap,
      leading: Icon(Icons.auto_awesome_outlined, color: context.colors.primary),
      title: Text(
        label,
        style: TextStyle(
          color: context.colors.primary,
          fontWeight: AppFontWeight.strong,
        ),
      ),
      subtitle: note == null ? null : Text(note!),
    ),
  );
}

/// Chữ có tô nổi phần khớp từ đang tìm, không phân biệt dấu.
class HighlightedText extends StatelessWidget {
  const HighlightedText(
    this.text, {
    super.key,
    required this.query,
    this.style,
    this.maxLines = 1,
  });

  final String text;
  final String query;
  final TextStyle? style;
  final int maxLines;

  @override
  Widget build(BuildContext context) {
    final mark = TextStyle(
      color: context.colors.care,
      backgroundColor: context.colors.careSoft,
      fontWeight: AppFontWeight.strong,
    );
    var cursor = 0;
    final spans = <TextSpan>[];
    for (final (start, end) in searchMatches(text, query)) {
      spans
        ..add(TextSpan(text: text.substring(cursor, start)))
        ..add(TextSpan(text: text.substring(start, end), style: mark));
      cursor = end;
    }
    spans.add(TextSpan(text: text.substring(cursor)));
    return Text.rich(
      TextSpan(children: spans),
      maxLines: maxLines,
      overflow: TextOverflow.ellipsis,
      style: style,
    );
  }
}
