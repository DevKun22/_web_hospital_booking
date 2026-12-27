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
import 'package:hospital_booking_mobile/features/home/presentation/widgets/home_search_items.dart';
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
  List<HomeSearchItem> get _suggestions => <HomeSearchItem>[
    for (final item in widget.content.departments)
      HomeSearchItem(
        title: item.name,
        subtitle: 'Chuyên khoa',
        kind: HomeSearchHistoryKind.department,
        location: '/departments/${Uri.encodeComponent(item.id)}',
      ),
    for (final item in widget.content.doctors)
      HomeSearchItem(
        title: item.displayName,
        subtitle:
            distinctSpecialization(item.specialization, item.departmentName) ??
            item.departmentName,
        kind: HomeSearchHistoryKind.doctor,
        location: '/doctors/${Uri.encodeComponent(item.id)}',
      ),
    for (final item in widget.content.packages)
      HomeSearchItem(
        title: item.name,
        subtitle: 'Gói khám • ${formatVnd(item.finalPrice)}',
        kind: HomeSearchHistoryKind.medicalPackage,
        location: item.slug == null
            ? '/booking?packageId=${Uri.encodeQueryComponent(item.id)}'
            : '/packages/${Uri.encodeComponent(item.slug!)}',
      ),
  ].take(10).toList(growable: false);

  /// Mỗi loại một nhóm, vài mục đầu kèm lối mở toàn bộ khi còn nhiều hơn.
  List<Widget> _groupsOf(HomeSearchResults data) {
    final rows = <Widget>[];
    for (final kind in HomeSearchHistoryKind.values) {
      final hits = data.hits.where((item) => item.kind == kind);
      if (hits.isEmpty) continue;
      // Danh sách chuyên khoa và bài viết không nhận từ khóa nên hiện hết ngay tại đây.
      final all = switch (kind) {
        HomeSearchHistoryKind.doctor => ('/doctors', 'bác sĩ'),
        HomeSearchHistoryKind.medicalPackage => ('/packages', 'gói khám'),
        _ => null,
      };
      final total = data.totals[kind] ?? 0;
      rows.add(
        HomeSearchGroupHeader(
          title: homeSearchKindLabel(kind),
          total: total,
          onSeeAll: all == null || total <= _perKind
              ? null
              : () => _select(
                  HomeSearchItem(
                    title: 'Xem cả $total ${all.$2}',
                    subtitle: 'Kết quả cho “$_sent”',
                    kind: kind,
                    location:
                        '${all.$1}?search=${Uri.encodeQueryComponent(_sent)}',
                  ),
                ),
        ),
      );
      rows.addAll(
        (all == null ? hits : hits.take(_perKind)).map(
          (hit) => HomeSearchItemTile(
            item: HomeSearchItem.fromHit(hit),
            query: _sent,
            onTap: _select,
          ),
        ),
      );
    }
    return rows;
  }

  void _askKun() => widget.onSelected(
    Uri(path: '/chatbot', queryParameters: {'prompt': _query}).toString(),
  );

  Future<void> _loadRecent() async {
    try {
      final items = await widget.historyStore.read();
      if (mounted) setState(() => _recent = items);
    } catch (error) {
      logSwallowedError('home_search_sheet', error);
      // Search remains fully usable when local preferences are unavailable.
    }
  }

  Future<void> _select(HomeSearchItem item) async {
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
        ? [
            for (final item in _suggestions)
              HomeSearchItemTile(item: item, onTap: _select),
          ]
        : shown == null
        ? const <Widget>[]
        : _groupsOf(shown);
    return Material(
      color: context.colors.surface,
      borderRadius: const BorderRadius.vertical(
        top: Radius.circular(AppRadius.xl),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        children: [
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
                      onPressed: _askKun,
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
                          HomeSearchItemTile(
                            item: HomeSearchItem.fromHistory(item),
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
                      if (searching && shown!.near)
                        Text(
                          'Không có mục khớp đủ, đây là các mục gần nhất.',
                          style: Theme.of(context).textTheme.bodySmall,
                        ),
                      ...results,
                      if (searching && !waiting && shown!.offerKun)
                        HomeSearchAskKun(query: _query, onTap: _askKun),
                    ],
                  ),
          ),
        ],
      ),
    );
  }
}
