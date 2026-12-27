import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/formatters/search_text.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/home/domain/home_search_history_entry.dart';
import 'package:hospital_booking_mobile/features/home/domain/home_search_result.dart';

String homeSearchKindLabel(HomeSearchHistoryKind kind) => switch (kind) {
  HomeSearchHistoryKind.department => 'Chuyên khoa',
  HomeSearchHistoryKind.doctor => 'Bác sĩ',
  HomeSearchHistoryKind.medicalPackage => 'Gói khám',
  HomeSearchHistoryKind.article => 'Bài viết',
};

IconData _iconOf(HomeSearchHistoryKind kind) => switch (kind) {
  HomeSearchHistoryKind.department => Icons.local_hospital_outlined,
  HomeSearchHistoryKind.doctor => Icons.person_search_outlined,
  HomeSearchHistoryKind.medicalPackage => Icons.health_and_safety_outlined,
  HomeSearchHistoryKind.article => Icons.article_outlined,
};

/// Một dòng ở màn tìm: kết quả, gợi ý hoặc mục vừa tìm.
class HomeSearchItem {
  const HomeSearchItem({
    required this.title,
    required this.subtitle,
    required this.kind,
    required this.location,
    this.price,
  });

  factory HomeSearchItem.fromHistory(HomeSearchHistoryEntry entry) =>
      HomeSearchItem(
        title: entry.title,
        subtitle: entry.subtitle,
        kind: entry.kind,
        location: entry.location,
      );

  factory HomeSearchItem.fromHit(HomeSearchHit hit) => HomeSearchItem(
    title: hit.title,
    subtitle:
        (hit.kind == HomeSearchHistoryKind.doctor
                ? hit.departmentName
                : hit.description)
            ?.trim() ??
        '',
    kind: hit.kind,
    location: hit.location,
    price: hit.price,
  );

  final String title;
  final String subtitle;
  final HomeSearchHistoryKind kind;
  final String location;
  final int? price;

  HomeSearchHistoryEntry toHistoryEntry() => HomeSearchHistoryEntry(
    title: title,
    subtitle: subtitle.isEmpty ? homeSearchKindLabel(kind) : subtitle,
    location: location,
    kind: kind,
  );
}

class HomeSearchGroupHeader extends StatelessWidget {
  const HomeSearchGroupHeader({
    super.key,
    required this.title,
    required this.total,
    this.onSeeAll,
  });

  final String title;
  final int total;
  final VoidCallback? onSeeAll;

  @override
  Widget build(BuildContext context) => ConstrainedBox(
    constraints: const BoxConstraints(minHeight: AppSpacing.xxl),
    child: Row(
      children: [
        Expanded(
          child: Text(
            title,
            style: Theme.of(context).textTheme.titleSmall?.copyWith(
              color: context.colors.ink,
              fontWeight: AppFontWeight.strong,
            ),
          ),
        ),
        if (onSeeAll != null)
          TextButton(onPressed: onSeeAll, child: Text('Xem cả $total')),
      ],
    ),
  );
}

class HomeSearchItemTile extends StatelessWidget {
  const HomeSearchItemTile({
    super.key,
    required this.item,
    required this.onTap,
    this.query = '',
    this.isRecent = false,
  });

  final HomeSearchItem item;
  final ValueChanged<HomeSearchItem> onTap;
  final String query;
  final bool isRecent;

  @override
  Widget build(BuildContext context) => Column(
    children: [
      ListTile(
        key: ValueKey(
          '${isRecent ? 'home-search-recent' : 'home-search-result'}-${item.location}',
        ),
        contentPadding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.xxs,
          vertical: AppSpacing.xxs,
        ),
        onTap: () => onTap(item),
        leading: Container(
          width: 42,
          height: 42,
          decoration: BoxDecoration(
            color: context.colors.primarySoft,
            borderRadius: BorderRadius.circular(AppRadius.md),
          ),
          child: Icon(
            isRecent ? Icons.history_outlined : _iconOf(item.kind),
            color: context.colors.primary,
          ),
        ),
        title: HighlightedText(
          item.title,
          query: query,
          style: const TextStyle(fontWeight: AppFontWeight.strong),
        ),
        subtitle: item.subtitle.isEmpty
            ? null
            : HighlightedText(item.subtitle, query: query),
        trailing: item.price == null
            ? Icon(Icons.chevron_right_outlined, color: context.colors.primary)
            : Text(
                formatVnd(item.price!),
                style: Theme.of(
                  context,
                ).textTheme.labelLarge?.copyWith(color: context.colors.primary),
              ),
      ),
      const Divider(height: 1),
    ],
  );
}

/// Kết quả ít hoặc chưa khớp đủ: hỏi Kun bằng đúng câu vừa gõ.
class HomeSearchAskKun extends StatelessWidget {
  const HomeSearchAskKun({super.key, required this.query, required this.onTap});

  final String query;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: AppSpacing.md),
    child: ListTile(
      key: const Key('home-search-ask-kun'),
      tileColor: context.colors.primarySoft,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppRadius.md),
      ),
      onTap: onTap,
      leading: Icon(Icons.auto_awesome_outlined, color: context.colors.primary),
      title: Text(
        'Hỏi Kun về “$query”',
        style: TextStyle(
          color: context.colors.primary,
          fontWeight: AppFontWeight.strong,
        ),
      ),
    ),
  );
}

/// Một dòng chữ có tô nổi phần khớp từ đang tìm, không phân biệt dấu.
class HighlightedText extends StatelessWidget {
  const HighlightedText(
    this.text, {
    super.key,
    required this.query,
    this.style,
  });

  final String text;
  final String query;
  final TextStyle? style;

  @override
  Widget build(BuildContext context) {
    final mark = TextStyle(
      color: context.colors.warning,
      backgroundColor: context.colors.warningContainer,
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
      maxLines: 1,
      overflow: TextOverflow.ellipsis,
      style: style,
    );
  }
}
