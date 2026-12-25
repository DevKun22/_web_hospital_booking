import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/errors/swallowed_error.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/home/application/home_search_provider.dart';
import 'package:hospital_booking_mobile/features/home/data/home_search_history_store.dart';
import 'package:hospital_booking_mobile/features/home/domain/home_content.dart';
import 'package:hospital_booking_mobile/features/home/domain/home_search_history_entry.dart';
import 'package:hospital_booking_mobile/features/home/domain/home_search_result.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';

void showHomeSearch(
  BuildContext context,
  HomeContent content,
  HomeSearchHistoryStore historyStore,
) {
  showModalBottomSheet<void>(
    context: context,
    useRootNavigator: true,
    useSafeArea: true,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    builder: (sheetContext) => FractionallySizedBox(
      heightFactor: 0.88,
      child: _HomeSearchSheet(
        content: content,
        historyStore: historyStore,
        onSelected: (location) {
          Navigator.of(sheetContext).pop();
          WidgetsBinding.instance.addPostFrameCallback((_) {
            if (context.mounted) context.push(location);
          });
        },
      ),
    ),
  );
}

class _HomeSearchSheet extends ConsumerStatefulWidget {
  const _HomeSearchSheet({
    required this.content,
    required this.historyStore,
    required this.onSelected,
  });

  final HomeContent content;
  final HomeSearchHistoryStore historyStore;
  final ValueChanged<String> onSelected;

  @override
  ConsumerState<_HomeSearchSheet> createState() => _HomeSearchSheetState();
}

class _HomeSearchSheetState extends ConsumerState<_HomeSearchSheet> {
  static const _debounce = Duration(milliseconds: 300);
  static const _perKind = 4;

  final _field = TextEditingController();
  Timer? _timer;

  /// Từ đang gõ và từ đã gửi lên máy chủ (chờ ngừng gõ một chút mới gửi).
  String _query = '';
  String _sent = '';

  /// Kết quả gần nhất, giữ trên màn trong lúc chờ kết quả của từ mới.
  HomeSearchResults? _shown;
  List<HomeSearchHistoryEntry> _recent = const [];

  @override
  void initState() {
    super.initState();
    unawaited(_loadRecent());
  }

  @override
  void dispose() {
    _timer?.cancel();
    _field.dispose();
    super.dispose();
  }

  void _onChanged(String value) {
    _timer?.cancel();
    final query = value.trim();
    setState(() {
      _query = query;
      if (query.length < 2) {
        _sent = '';
        _shown = null;
      }
    });
    if (query.length < 2 || query == _sent) return;
    _timer = Timer(_debounce, () => setState(() => _sent = query));
  }

  /// Chưa gõ: gợi ý từ nội dung trang chủ đã tải sẵn.
  List<_HomeSearchResult> get _suggestions => <_HomeSearchResult>[
    for (final item in widget.content.departments)
      _HomeSearchResult(
        title: item.name,
        subtitle: 'Chuyên khoa',
        icon: Icons.local_hospital_outlined,
        kind: HomeSearchHistoryKind.department,
        location: '/departments/${Uri.encodeComponent(item.id)}',
      ),
    for (final item in widget.content.doctors)
      _HomeSearchResult(
        title: item.displayName,
        subtitle:
            distinctSpecialization(item.specialization, item.departmentName) ??
            item.departmentName,
        icon: Icons.person_search_outlined,
        kind: HomeSearchHistoryKind.doctor,
        location: '/doctors/${Uri.encodeComponent(item.id)}',
      ),
    for (final item in widget.content.packages)
      _HomeSearchResult(
        title: item.name,
        subtitle: 'Gói khám • ${formatVnd(item.finalPrice)}',
        icon: Icons.health_and_safety_outlined,
        kind: HomeSearchHistoryKind.medicalPackage,
        location: item.slug == null
            ? '/booking?packageId=${Uri.encodeQueryComponent(item.id)}'
            : '/packages/${Uri.encodeComponent(item.slug!)}',
      ),
  ].take(10).toList(growable: false);

  /// Vài mục đầu mỗi loại, kèm lối mở toàn bộ danh sách khi còn nhiều hơn.
  List<_HomeSearchResult> _resultsOf(HomeSearchResults data) {
    final rows = <_HomeSearchResult>[];
    for (final kind in HomeSearchHistoryKind.values) {
      final hits = data.hits.where((item) => item.kind == kind);
      // Danh sách chuyên khoa không nhận từ khóa nên hiện hết ngay tại đây.
      final all = switch (kind) {
        HomeSearchHistoryKind.department => null,
        HomeSearchHistoryKind.doctor => ('/doctors', 'bác sĩ'),
        HomeSearchHistoryKind.medicalPackage => ('/packages', 'gói khám'),
      };
      rows.addAll(
        (all == null ? hits : hits.take(_perKind)).map(
          _HomeSearchResult.fromHit,
        ),
      );
      final total = data.totals[kind] ?? 0;
      if (all != null && total > _perKind) {
        rows.add(
          _HomeSearchResult(
            title: 'Xem cả $total ${all.$2}',
            subtitle: 'Kết quả cho “$_sent”',
            icon: Icons.manage_search_outlined,
            kind: kind,
            location: '${all.$1}?search=${Uri.encodeQueryComponent(_sent)}',
          ),
        );
      }
    }
    return rows;
  }

  Future<void> _loadRecent() async {
    try {
      final items = await widget.historyStore.read();
      if (mounted) setState(() => _recent = items);
    } catch (error) {
      logSwallowedError('home_search_sheet', error);
      // Search remains fully usable when local preferences are unavailable.
    }
  }

  Future<void> _select(_HomeSearchResult item) async {
    try {
      await widget.historyStore.remember(item.toHistoryEntry());
    } catch (error) {
      logSwallowedError('home_search_sheet', error);
      // Local history is optional and must never block navigation.
    }
    if (mounted) widget.onSelected(item.location);
  }

  Future<void> _clearRecent() async {
    try {
      await widget.historyStore.clear();
    } catch (error) {
      logSwallowedError('home_search_sheet', error);
      // Still clear the in-memory view for the current search session.
    }
    if (mounted) setState(() => _recent = const []);
  }

  @override
  Widget build(BuildContext context) {
    final searching = _query.length >= 2;
    final search = _sent.isEmpty ? null : ref.watch(homeSearchProvider(_sent));
    if (search != null && search.hasValue && !search.isLoading) {
      _shown = search.value;
    }
    final waiting =
        searching && (_query != _sent || (search?.isLoading ?? true));
    final failed = searching && !waiting && (search?.hasError ?? false);
    final shown = _shown;
    final results = !searching
        ? _suggestions
        : shown == null
        ? const <_HomeSearchResult>[]
        : _resultsOf(shown);
    return Material(
      color: context.colors.surface,
      borderRadius: const BorderRadius.vertical(
        top: Radius.circular(AppRadius.xl),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        children: [
          const SizedBox(height: AppSpacing.sm),
          Container(
            width: 42,
            height: 4,
            decoration: BoxDecoration(
              color: Theme.of(context).colorScheme.outlineVariant,
              borderRadius: BorderRadius.circular(AppRadius.pill),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(
              AppSpacing.md,
              AppSpacing.md,
              AppSpacing.xs,
              AppSpacing.sm,
            ),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    'Tìm dịch vụ chăm sóc',
                    style: Theme.of(context).textTheme.titleLarge?.copyWith(
                      color: context.colors.ink,
                      fontWeight: AppFontWeight.strong,
                    ),
                  ),
                ),
                IconButton(
                  onPressed: () => Navigator.of(context).pop(),
                  tooltip: 'Đóng',
                  icon: const Icon(Icons.close_outlined),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
            child: TextField(
              key: const Key('home-search-field'),
              autofocus: true,
              controller: _field,
              textInputAction: TextInputAction.search,
              onChanged: _onChanged,
              cursorColor: context.colors.primary,
              decoration: InputDecoration(
                hintText: 'Tên bác sĩ, chuyên khoa hoặc gói khám',
                filled: true,
                fillColor: context.colors.surfaceMuted,
                prefixIcon: Icon(
                  Icons.search_outlined,
                  color: context.colors.primary,
                ),
                suffixIcon: _field.text.isEmpty
                    ? null
                    : IconButton(
                        key: const Key('home-search-clear'),
                        tooltip: 'Xóa từ khóa',
                        onPressed: () {
                          _field.clear();
                          _onChanged('');
                        },
                        icon: const Icon(Icons.cancel_outlined),
                      ),
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(AppRadius.md),
                  borderSide: BorderSide(color: context.colors.border),
                ),
                focusedBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(AppRadius.md),
                  borderSide: BorderSide(
                    color: context.colors.primary,
                    width: 1.8,
                  ),
                ),
              ),
            ),
          ),
          SizedBox(
            height: AppSpacing.sm,
            child: waiting
                ? const Align(child: LinearProgressIndicator(minHeight: 2))
                : null,
          ),
          Expanded(
            child: failed
                ? AppEmptyState(
                    icon: Icons.cloud_off_outlined,
                    title: 'Chưa tìm được',
                    message: 'Kiểm tra kết nối rồi thử lại.',
                    action: OutlinedButton(
                      onPressed: () =>
                          ref.invalidate(homeSearchProvider(_sent)),
                      child: const Text('Thử lại'),
                    ),
                  )
                : waiting && results.isEmpty
                ? const SizedBox.shrink()
                : results.isEmpty
                ? AppEmptyState(
                    icon: Icons.search_off_outlined,
                    title: 'Không tìm thấy “$_query”',
                    message: 'Thử từ khóa ngắn hơn, hoặc hỏi Kun.',
                    action: OutlinedButton.icon(
                      key: const Key('home-search-ask-kun'),
                      onPressed: () => widget.onSelected(
                        Uri(
                          path: '/chatbot',
                          queryParameters: {'prompt': _query},
                        ).toString(),
                      ),
                      icon: const Icon(Icons.auto_awesome_outlined),
                      label: const Text('Hỏi Kun'),
                    ),
                  )
                : ListView(
                    keyboardDismissBehavior:
                        ScrollViewKeyboardDismissBehavior.onDrag,
                    padding: const EdgeInsets.fromLTRB(
                      AppSpacing.md,
                      AppSpacing.xxs,
                      AppSpacing.md,
                      AppSpacing.xl,
                    ),
                    children: [
                      if (!searching && _recent.isNotEmpty) ...[
                        Row(
                          children: [
                            Expanded(
                              child: Text(
                                'Tìm gần đây',
                                style: Theme.of(context).textTheme.titleSmall
                                    ?.copyWith(
                                      fontWeight: AppFontWeight.strong,
                                    ),
                              ),
                            ),
                            TextButton(
                              key: const Key('home-search-clear-recent'),
                              onPressed: _clearRecent,
                              child: const Text('Xóa'),
                            ),
                          ],
                        ),
                        for (final item in _recent)
                          _HomeSearchResultTile(
                            item: _HomeSearchResult.fromHistory(item),
                            isRecent: true,
                            onTap: _select,
                          ),
                        const Padding(
                          padding: EdgeInsets.only(
                            top: AppSpacing.sm,
                            bottom: AppSpacing.xs,
                          ),
                          child: Text(
                            'Gợi ý dịch vụ',
                            style: TextStyle(fontWeight: AppFontWeight.strong),
                          ),
                        ),
                      ],
                      for (final item in results)
                        _HomeSearchResultTile(item: item, onTap: _select),
                    ],
                  ),
          ),
        ],
      ),
    );
  }
}

class _HomeSearchResult {
  const _HomeSearchResult({
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.kind,
    required this.location,
  });

  factory _HomeSearchResult.fromHistory(HomeSearchHistoryEntry entry) =>
      _HomeSearchResult(
        title: entry.title,
        subtitle: entry.subtitle,
        icon: _iconOf(entry.kind),
        kind: entry.kind,
        location: entry.location,
      );

  factory _HomeSearchResult.fromHit(HomeSearchHit hit) => _HomeSearchResult(
    title: hit.title,
    subtitle: switch (hit.kind) {
      HomeSearchHistoryKind.department => 'Chuyên khoa',
      HomeSearchHistoryKind.doctor => hit.departmentName ?? 'Bác sĩ',
      HomeSearchHistoryKind.medicalPackage =>
        hit.price == null ? 'Gói khám' : 'Gói khám • ${formatVnd(hit.price!)}',
    },
    icon: _iconOf(hit.kind),
    kind: hit.kind,
    location: hit.location,
  );

  static IconData _iconOf(HomeSearchHistoryKind kind) => switch (kind) {
    HomeSearchHistoryKind.department => Icons.local_hospital_outlined,
    HomeSearchHistoryKind.doctor => Icons.person_search_outlined,
    HomeSearchHistoryKind.medicalPackage => Icons.health_and_safety_outlined,
  };

  final String title;
  final String subtitle;
  final IconData icon;
  final HomeSearchHistoryKind kind;
  final String location;

  HomeSearchHistoryEntry toHistoryEntry() => HomeSearchHistoryEntry(
    title: title,
    subtitle: subtitle,
    location: location,
    kind: kind,
  );
}

class _HomeSearchResultTile extends StatelessWidget {
  const _HomeSearchResultTile({
    required this.item,
    required this.onTap,
    this.isRecent = false,
  });

  final _HomeSearchResult item;
  final ValueChanged<_HomeSearchResult> onTap;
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
            isRecent ? Icons.history_outlined : item.icon,
            color: context.colors.primary,
          ),
        ),
        title: Text(
          item.title,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(fontWeight: AppFontWeight.strong),
        ),
        subtitle: Text(
          item.subtitle,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
        ),
        trailing: Icon(
          Icons.chevron_right_outlined,
          color: context.colors.primary,
        ),
      ),
      const Divider(height: 1),
    ],
  );
}
