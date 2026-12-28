import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/errors/swallowed_error.dart';
import 'package:hospital_booking_mobile/core/widgets/app_entity_mark.dart';
import 'package:hospital_booking_mobile/core/widgets/app_topic_mark.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/catalog/domain/catalog_entities.dart';
import 'package:hospital_booking_mobile/features/home/application/home_search_provider.dart';
import 'package:hospital_booking_mobile/features/home/data/home_search_history_store.dart';
import 'package:hospital_booking_mobile/features/home/domain/home_search_result.dart';
import 'package:hospital_booking_mobile/features/home/presentation/widgets/home_search_items.dart';

/// Mở màn tìm kiếm phủ cả thanh dưới; chọn một mục thì đóng màn tìm rồi mở mục đó.
void showHomeSearch(
  BuildContext context, {
  required List<CatalogDepartment> departments,
  required HomeSearchHistoryStore history,
}) {
  final navigator = Navigator.of(context, rootNavigator: true);
  navigator.push<void>(
    MaterialPageRoute(
      builder: (_) => HomeSearchScreen(
        departments: departments,
        history: history,
        onSelected: (location) {
          navigator.pop();
          WidgetsBinding.instance.addPostFrameCallback((_) {
            if (context.mounted) context.push(location);
          });
        },
      ),
    ),
  );
}

class HomeSearchScreen extends ConsumerStatefulWidget {
  const HomeSearchScreen({
    super.key,
    required this.departments,
    required this.history,
    required this.onSelected,
  });

  /// Các chuyên khoa đang có theo thứ tự ở trang chủ, bấm là mở.
  final List<CatalogDepartment> departments;
  final HomeSearchHistoryStore history;
  final ValueChanged<String> onSelected;

  @override
  ConsumerState<HomeSearchScreen> createState() => _HomeSearchScreenState();
}

class _HomeSearchScreenState extends ConsumerState<HomeSearchScreen> {
  static const _debounce = Duration(milliseconds: 300);
  static const _perKind = 3;
  static const _departments = 6;

  final _field = TextEditingController();
  Timer? _timer;

  /// Từ đang gõ và từ đã gửi lên máy chủ (chờ ngừng gõ một chút mới gửi).
  String _query = '';
  String _sent = '';

  /// Loại đang lọc (null là tất cả) và đã bấm xem hết hay chưa.
  HomeSearchKind? _kind;
  bool _expanded = false;

  /// Kết quả gần nhất, giữ trên màn trong lúc chờ kết quả của từ mới.
  HomeSearchResults? _all;
  HomeSearchResults? _ofKind;
  List<String> _recent = const [];

  @override
  void initState() {
    super.initState();
    unawaited(_updateRecent(() async {}));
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
        _all = null;
        _kind = null;
      }
    });
    if (query.length < 2 || query == _sent) return;
    _timer = Timer(_debounce, () => _send(query));
  }

  void _send(String query) => setState(() {
    _sent = query;
    _expanded = false;
  });

  void _pick(String keyword) {
    _timer?.cancel();
    _field.value = TextEditingValue(
      text: keyword,
      selection: TextSelection.collapsed(offset: keyword.length),
    );
    _query = keyword;
    _send(keyword);
  }

  void _pickKind(HomeSearchKind? kind) => setState(() {
    _kind = kind;
    _ofKind = null;
  });

  /// Lịch sử chỉ là tiện ích trên máy: lỗi đọc ghi không được chặn việc tìm.
  Future<void> _updateRecent(Future<void> Function() change) async {
    try {
      await change();
      final items = await widget.history.read();
      if (mounted) setState(() => _recent = items);
    } catch (error) {
      logSwallowedError('home_search_screen', error);
    }
  }

  void _open(String location) {
    unawaited(_updateRecent(() => widget.history.remember(_sent)));
    widget.onSelected(location);
  }

  void _askKun() => widget.onSelected(
    Uri(path: '/chatbot', queryParameters: {'prompt': _query}).toString(),
  );

  /// Giữ kết quả cũ khi đang chờ, chỉ thay khi kết quả mới đã về.
  HomeSearchResults? _latest(
    AsyncValue<HomeSearchResults>? search,
    HomeSearchResults? shown,
  ) => search != null && search.hasValue && !search.isLoading
      ? search.value
      : shown;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final searching = _query.length >= 2;
    final all = _sent.isEmpty
        ? null
        : ref.watch(homeSearchProvider((_sent, null)));
    _all = _latest(all, _all);
    // Từ mới không còn loại đang lọc thì trở về Tất cả.
    if (_kind != null && (_all?.totalOf(_kind) ?? 0) == 0) _kind = null;
    final kind = _kind;
    final search = kind == null || _sent.isEmpty
        ? all
        : ref.watch(homeSearchProvider((_sent, kind)));
    if (kind != null) _ofKind = _latest(search, _ofKind);
    final waiting =
        searching && (_query != _sent || (search?.isLoading ?? true));
    final failed = searching && !waiting && (search?.hasError ?? false);

    return Scaffold(
      backgroundColor: colors.surface,
      appBar: AppBar(
        backgroundColor: colors.surface,
        toolbarHeight: 76,
        titleSpacing: 0,
        leading: IconButton(
          key: const Key('home-search-back'),
          tooltip: 'Quay lại',
          onPressed: () => Navigator.of(context).pop(),
          icon: const Icon(Icons.arrow_back_outlined),
        ),
        title: Padding(
          padding: const EdgeInsets.only(right: AppSpacing.md),
          child: TextField(
            key: const Key('home-search-field'),
            autofocus: true,
            controller: _field,
            textInputAction: TextInputAction.search,
            onChanged: _onChanged,
            decoration: InputDecoration(
              hintText: 'Bác sĩ, khoa, gói khám',
              prefixIcon: const Icon(Icons.search_outlined),
              suffixIcon: _field.text.isEmpty
                  ? null
                  : IconButton(
                      key: const Key('home-search-clear'),
                      tooltip: 'Xóa từ khóa',
                      onPressed: () {
                        _field.clear();
                        _onChanged('');
                      },
                      icon: const Icon(Icons.close_outlined),
                    ),
            ),
          ),
        ),
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(2),
          child: SizedBox(
            height: 2,
            child: waiting ? const LinearProgressIndicator(minHeight: 2) : null,
          ),
        ),
      ),
      body: ListView(
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        padding: EdgeInsets.only(
          bottom: AppSpacing.xl + MediaQuery.paddingOf(context).bottom,
        ),
        children: !searching
            ? _start(context)
            : failed
            ? [
                AppEmptyState(
                  icon: Icons.cloud_off_outlined,
                  title: 'Chưa tìm được',
                  message: 'Kiểm tra kết nối rồi thử lại.',
                  action: OutlinedButton(
                    onPressed: () => ref.invalidate(homeSearchProvider),
                    child: const Text('Thử lại'),
                  ),
                ),
              ]
            : _results(context, waiting: waiting),
      ),
    );
  }

  Widget _heading(String text, Widget action) => Padding(
    padding: const EdgeInsets.only(left: AppSpacing.md, right: AppSpacing.xs),
    child: Row(
      children: [
        Expanded(
          child: Text(
            text,
            style: Theme.of(context).textTheme.titleSmall?.copyWith(
              color: context.colors.muted,
              fontWeight: AppFontWeight.strong,
            ),
          ),
        ),
        action,
      ],
    ),
  );

  /// Khi chưa gõ: từ khóa vừa tìm, các chuyên khoa và lối hỏi Kun, cùng cách sắp xếp với web.
  List<Widget> _start(BuildContext context) => [
    if (_recent.isNotEmpty)
      _heading(
        'Tìm gần đây',
        TextButton(
          key: const Key('home-search-clear-recent'),
          onPressed: () => _updateRecent(widget.history.clear),
          child: const Text('Xóa hết'),
        ),
      ),
    for (final keyword in _recent)
      ListTile(
        key: ValueKey('home-search-recent-$keyword'),
        contentPadding: const EdgeInsets.only(
          left: AppSpacing.md,
          right: AppSpacing.xs,
        ),
        leading: Icon(Icons.history_outlined, color: context.colors.muted),
        title: Text(keyword, maxLines: 1, overflow: TextOverflow.ellipsis),
        trailing: IconButton(
          tooltip: 'Xóa “$keyword” khỏi tìm gần đây',
          onPressed: () => _updateRecent(() => widget.history.forget(keyword)),
          icon: const Icon(Icons.close_outlined),
        ),
        onTap: () => _pick(keyword),
      ),
    if (widget.departments.isNotEmpty) ...[
      _heading(
        'Chuyên khoa',
        TextButton(
          onPressed: () => widget.onSelected('/departments'),
          child: const Text('Xem tất cả'),
        ),
      ),
      for (final item in widget.departments.take(_departments))
        ListTile(
          leading: AppEntityMark(
            name: item.name,
            icon: packageIcon(item.name),
            size: AppTileSize.sm,
          ),
          title: Text(item.name, maxLines: 1, overflow: TextOverflow.ellipsis),
          subtitle: item.signs.isEmpty
              ? null
              : Text(item.signs, maxLines: 1, overflow: TextOverflow.ellipsis),
          onTap: () =>
              widget.onSelected('/departments/${Uri.encodeComponent(item.id)}'),
        ),
    ],
    HomeSearchAskKun(
      label: 'Chưa biết khám khoa nào? Hỏi Kun',
      note: 'Mô tả dấu hiệu, Kun gợi ý khoa phù hợp',
      onTap: () => widget.onSelected('/chatbot'),
    ),
  ];

  List<Widget> _results(BuildContext context, {required bool waiting}) {
    final all = _all;
    if (all == null) return const [];
    // Kết quả riêng của loại đang tải thì hiện tạm phần đã có, danh sách không bị trống.
    final data = _kind == null ? all : _ofKind ?? all;
    final found = [
      for (final hit in data.inOrder)
        if (_kind == null || hit.kind == _kind) hit,
    ];
    if (found.isEmpty) return waiting ? const [] : _nothing(context);
    final hits = _kind == null && !_expanded
        ? [
            for (final kind in HomeSearchKind.values)
              ...found.where((hit) => hit.kind == kind).take(_perKind),
          ]
        : found;
    final total = all.totalOf(_kind);
    return [
      HomeSearchKindChips(results: all, selected: _kind, onChanged: _pickKind),
      if (data.near)
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
          child: Text(
            'Không có mục khớp đủ, đây là các mục gần nhất.',
            style: Theme.of(context).textTheme.bodySmall,
          ),
        ),
      for (final hit in hits) ...[
        HomeSearchHitTile(
          hit: hit,
          query: _sent,
          onTap: () => _open(hit.location),
        ),
        const Divider(height: 1),
      ],
      ?_seeAll(total: total, shown: hits.length, found: found.length),
      if (!waiting && data.offerKun)
        HomeSearchAskKun(label: 'Hỏi Kun về “$_query”', onTap: _askKun),
    ];
  }

  /// Còn mục đã tải thì mở ngay tại chỗ; nhiều hơn nữa thì sang danh sách nhận từ khóa (bác sĩ, gói khám).
  Widget? _seeAll({
    required int total,
    required int shown,
    required int found,
  }) {
    final list = switch (_kind) {
      HomeSearchKind.doctor => '/doctors',
      HomeSearchKind.medicalPackage => '/packages',
      _ => null,
    };
    final VoidCallback? onPressed = shown < found
        ? () => setState(() => _expanded = true)
        : list != null && total > shown
        ? () => _open('$list?search=${Uri.encodeQueryComponent(_sent)}')
        : null;
    if (onPressed == null) return null;
    return Center(
      child: TextButton(
        key: const Key('home-search-see-all'),
        onPressed: onPressed,
        child: Text('Xem tất cả $total kết quả'),
      ),
    );
  }

  List<Widget> _nothing(BuildContext context) => [
    Padding(
      padding: const EdgeInsets.all(AppSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Không tìm thấy “$_query”',
            style: Theme.of(context).textTheme.titleMedium,
          ),
          Text(
            'Thử từ ngắn hơn, hoặc hỏi Kun.',
            style: Theme.of(
              context,
            ).textTheme.bodyMedium?.copyWith(color: context.colors.muted),
          ),
        ],
      ),
    ),
    HomeSearchAskKun(label: 'Hỏi Kun về “$_query”', onTap: _askKun),
    Padding(
      padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
      child: ListTile(
        key: const Key('home-search-departments'),
        leading: Icon(
          Icons.local_hospital_outlined,
          color: context.colors.primary,
        ),
        title: const Text('Xem các chuyên khoa'),
        onTap: () => widget.onSelected('/departments'),
      ),
    ),
  ];
}
