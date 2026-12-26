import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:hospital_booking_mobile/core/widgets/app_sheet.dart';

/// Tab gốc ở thanh dưới không có nút quay lại; màn chờ đăng nhập chỉ hiện thanh khi có màn trước.
const _rootTabs = {
  'doctor_account_screen.dart',
  'doctor_appointments_screen.dart',
  'doctor_records_screen.dart',
  'doctor_schedule_screen.dart',
  'profile_screen.dart',
  'services_hub_screen.dart',
  'auth_gate.dart',
};

/// Bảng tìm kiếm tự vẽ khung và đã có nút đóng riêng.
const _ownSheets = {'app_sheet.dart', 'home_search_sheet.dart'};

void main() {
  final sources = Directory('lib')
      .listSync(recursive: true)
      .whereType<File>()
      .where((file) => file.path.endsWith('.dart'));
  String name(File file) => file.uri.pathSegments.last;

  test('mọi màn không phải tab gốc có nút quay lại trên thanh tiêu đề', () {
    final missing = [
      for (final file in sources)
        if (!_rootTabs.contains(name(file)))
          for (final match in RegExp(
            r'(?<![A-Za-z])AppBar\(',
          ).allMatches(file.readAsStringSync()))
            if (!file
                .readAsStringSync()
                .substring(match.end)
                .split('title:')
                .first
                .contains('leading:'))
              file.path,
    ];
    expect(missing, isEmpty, reason: missing.join('\n'));
  });

  test('bảng trượt đều mở qua showAppSheet để luôn có nút đóng', () {
    final raw = [
      for (final file in sources)
        if (!_ownSheets.contains(name(file)) &&
            file.readAsStringSync().contains('showModalBottomSheet'))
          file.path,
    ];
    expect(raw, isEmpty, reason: raw.join('\n'));
  });

  test('bảng trượt không vẽ gạch kéo, chỉ dùng nút đóng', () {
    final bars = [
      for (final file in sources)
        if (RegExp(
          r'showDragHandle: true|width: (?:3|4)\d,\s+height: [45],',
        ).hasMatch(file.readAsStringSync()))
          file.path,
    ];
    expect(bars, isEmpty, reason: bars.join('\n'));
  });

  testWidgets('nút đóng của bảng trượt đóng bảng và không vỡ khi bảng dài', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(360, 800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light,
        home: Builder(
          builder: (context) => TextButton(
            onPressed: () => showAppSheet<void>(
              context: context,
              isScrollControlled: true,
              builder: (_) => ListView(
                children: [for (var i = 0; i < 60; i++) Text('Dòng $i')],
              ),
            ),
            child: const Text('mở'),
          ),
        ),
      ),
    );
    await tester.tap(find.text('mở'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.text('Dòng 0'), findsOneWidget);
    // Bảng hẹp hơn màn hình vẫn phải thấy trọn nút ở góc phải.
    final close = tester.getRect(find.byKey(const Key('app-sheet-close')));
    final sheet = tester.getRect(find.byType(BottomSheet));
    expect(close.width, greaterThanOrEqualTo(48));
    expect(sheet.right - close.right, inInclusiveRange(0, 16));
    await tester.tap(find.byKey(const Key('app-sheet-close')));
    await tester.pumpAndSettle();
    expect(find.text('Dòng 0'), findsNothing);
  });

  testWidgets('nút quay lại về màn trước, mở thẳng thì về màn dự phòng, '
      'màn chặn rời thì được hỏi trước', (tester) async {
    var asked = 0;
    Widget screen(String title, {bool block = false}) => PopScope<void>(
      canPop: !block,
      onPopInvokedWithResult: (didPop, _) => asked += didPop ? 0 : 1,
      child: Scaffold(
        appBar: AppBar(
          leading: const AppRouteBackButton(fallbackLocation: '/home'),
          title: Text(title),
        ),
      ),
    );
    final router = GoRouter(
      initialLocation: '/a',
      routes: [
        GoRoute(path: '/home', builder: (_, _) => const Text('Trang chủ')),
        GoRoute(path: '/a', builder: (_, _) => screen('A')),
        GoRoute(path: '/b', builder: (_, _) => screen('B')),
        GoRoute(path: '/c', builder: (_, _) => screen('C', block: true)),
      ],
    );
    addTearDown(router.dispose);
    await tester.pumpWidget(MaterialApp.router(routerConfig: router));

    unawaited(router.push('/c'));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Quay lại'));
    await tester.pumpAndSettle();
    expect(find.text('C'), findsOneWidget);
    expect(asked, 1);

    router.go('/a');
    await tester.pumpAndSettle();
    unawaited(router.push('/b'));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Quay lại'));
    await tester.pumpAndSettle();
    expect(find.text('A'), findsOneWidget);
    await tester.tap(find.byTooltip('Quay lại'));
    await tester.pumpAndSettle();
    expect(find.text('Trang chủ'), findsOneWidget);
  });
}
