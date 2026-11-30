import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/core/widgets/app_dialogs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_filter_tabs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_tab_pager.dart';
import 'package:hospital_booking_mobile/core/widgets/app_entity_row.dart';
import 'package:hospital_booking_mobile/core/widgets/app_entity_mark.dart';
import 'package:hospital_booking_mobile/core/widgets/app_record_card.dart';
import 'package:hospital_booking_mobile/core/widgets/app_result_view.dart';
import 'package:hospital_booking_mobile/core/widgets/app_step_indicator.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';

const _longText =
    'Khám tổng quát và tầm soát chuyên sâu cho người trưởng thành tại cơ sở khám';

Widget _host(ThemeData theme, double scale, Widget child) => MaterialApp(
  theme: theme,
  builder: (context, home) => MediaQuery(
    data: MediaQuery.of(context).copyWith(textScaler: TextScaler.linear(scale)),
    child: home!,
  ),
  home: Scaffold(body: child),
);

Widget _gallery() => SingleChildScrollView(
  padding: const EdgeInsets.all(16),
  child: Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      AppRecordCard(
        title: _longText,
        subtitles: const [_longText],
        code: 'HS-2026-0001',
        badge: const AppStatusBadge(
          label: 'Đang chờ xác nhận lịch khám',
          tone: AppStatusTone.warning,
          icon: Icons.schedule_outlined,
        ),
        meta: const [
          AppRecordMeta(Icons.event_outlined, _longText),
          AppRecordMeta(Icons.place_outlined, _longText),
        ],
        footer: const AppRecordFooter(
          icon: Icons.calendar_today_outlined,
          label: _longText,
          trailing: Icon(Icons.attach_file_outlined),
        ),
        extra: const Text(_longText),
        onTap: () {},
      ),
      const SizedBox(height: 12),
      AppEntityRow(
        leading: const AppEntityMark(name: 'Khoa Nhi'),
        title: _longText,
        subtitle: _longText,
        meta: const AppRatingLine(rating: 4.9, count: 128, extra: _longText),
        onTap: () {},
      ),
      const SizedBox(height: 12),
      const AppStepIndicator(
        steps: ['Dịch vụ', 'Thời gian', 'Thông tin', 'Xác nhận'],
        current: 2,
      ),
      const SizedBox(height: 12),
      const SizedBox(height: 12),
      const AppSurfaceCard(level: AppSurfaceLevel.flat, child: Text('Phẳng')),
      const SizedBox(height: 12),
      const AppSurfaceCard(level: AppSurfaceLevel.raised, child: Text('Nổi')),
      const SizedBox(height: 12),
      AppPrimaryButton(label: _longText, onPressed: () {}),
      const SizedBox(height: 8),
      AppPrimaryButton(
        label: 'Hủy lịch',
        variant: AppButtonVariant.secondary,
        onPressed: () {},
      ),
      const SizedBox(height: 8),
      AppPrimaryButton(
        label: 'Xóa tài khoản',
        variant: AppButtonVariant.danger,
        onPressed: () {},
      ),
    ],
  ),
);

void main() {
  for (final entry in {'sáng': AppTheme.light, 'tối': AppTheme.dark}.entries) {
    for (final scale in [1.0, 2.0]) {
      testWidgets('thành phần lõi V2 không vỡ: ${entry.key}, chữ x$scale', (
        tester,
      ) async {
        tester.view.physicalSize = const Size(360 * 3, 800 * 3);
        tester.view.devicePixelRatio = 3;
        addTearDown(tester.view.reset);
        await tester.pumpWidget(_host(entry.value, scale, _gallery()));
        await tester.pump();
        expect(tester.takeException(), isNull);
      });

      testWidgets(
        'màn kết quả: ${entry.key}, chữ x$scale, mọi tông trạng thái',
        (tester) async {
          tester.view.physicalSize = const Size(360 * 3, 640 * 3);
          tester.view.devicePixelRatio = 3;
          addTearDown(tester.view.reset);
          for (final tone in AppStatusTone.values) {
            await tester.pumpWidget(
              _host(
                entry.value,
                scale,
                AppResultView(
                  tone: tone,
                  title: _longText,
                  message: _longText,
                  actions: [
                    AppPrimaryButton(label: 'Tiếp tục', onPressed: () {}),
                  ],
                ),
              ),
            );
            await tester.pump();
            expect(tester.takeException(), isNull, reason: '$tone');
          }
        },
      );
    }
  }

  testWidgets('nút có trạng thái đang xử lý thì không bấm được', (
    tester,
  ) async {
    var taps = 0;
    await tester.pumpWidget(
      _host(
        AppTheme.light,
        1,
        AppPrimaryButton(label: 'Gửi', loading: true, onPressed: () => taps++),
      ),
    );
    await tester.tap(find.byType(FilledButton));
    expect(taps, 0);
  });

  testWidgets('chỉ báo bước đọc được bằng trình đọc màn hình', (tester) async {
    await tester.pumpWidget(
      _host(
        AppTheme.light,
        1,
        const AppStepIndicator(steps: ['A', 'B', 'C'], current: 1),
      ),
    );
    expect(find.bySemanticsLabel('Bước 2 trên 3: B'), findsOneWidget);
  });

  testWidgets('hộp thoại xác nhận trả về true khi đồng ý, false khi hủy', (
    tester,
  ) async {
    bool? result;
    await tester.pumpWidget(
      _host(
        AppTheme.light,
        1,
        Builder(
          builder: (context) => TextButton(
            onPressed: () async => result = await showAppConfirmDialog(
              context,
              title: 'Đăng xuất',
              message: 'Bạn muốn đăng xuất?',
              confirmLabel: 'Đăng xuất',
              danger: true,
            ),
            child: const Text('mở'),
          ),
        ),
      ),
    );
    await tester.tap(find.text('mở'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Hủy'));
    await tester.pumpAndSettle();
    expect(result, isFalse);
    await tester.tap(find.text('mở'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Đăng xuất'));
    await tester.pumpAndSettle();
    expect(result, isTrue);
  });

  testWidgets('toast hiển thị nội dung', (tester) async {
    await tester.pumpWidget(
      _host(
        AppTheme.light,
        1,
        Builder(
          builder: (context) => TextButton(
            onPressed: () =>
                showAppToast(context, 'Đã lưu', tone: AppStatusTone.success),
            child: const Text('toast'),
          ),
        ),
      ),
    );
    await tester.tap(find.text('toast'));
    await tester.pump();
    expect(find.text('Đã lưu'), findsOneWidget);
  });

  group('vuốt đổi tab', () {
    Future<List<int>> pumpSwipe(
      WidgetTester tester,
      Future<void> Function(Finder body) gesture,
    ) async {
      final changes = <int>[];
      var selected = 1;
      await tester.pumpWidget(
        _host(
          AppTheme.light,
          1,
          StatefulBuilder(
            builder: (context, setState) => AppSwipeTabs<int>(
              items: const [0, 1, 2],
              selected: selected,
              onChanged: (value) => setState(() {
                selected = value;
                changes.add(value);
              }),
              child: SizedBox.expand(
                child: Center(
                  child: Text('tab $selected', key: const Key('body')),
                ),
              ),
            ),
          ),
        ),
      );
      await gesture(find.byKey(const Key('body')));
      await tester.pumpAndSettle();
      return changes;
    }

    testWidgets('kéo chậm nhưng đủ xa vẫn đổi tab (không cần hất nhanh)', (
      tester,
    ) async {
      final changes = await pumpSwipe(
        tester,
        (body) => tester.drag(body, const Offset(-90, 0)),
      );
      expect(changes, [2]);
      expect(find.text('tab 2'), findsOneWidget);
    });

    testWidgets('kéo ngắn thì không đổi tab và nội dung về chỗ cũ', (
      tester,
    ) async {
      final changes = await pumpSwipe(
        tester,
        (body) => tester.drag(body, const Offset(30, 0)),
      );
      expect(changes, isEmpty);
      expect(find.text('tab 1'), findsOneWidget);
    });

    testWidgets('hất nhanh đổi tab, vuốt phải về tab trước', (tester) async {
      final changes = await pumpSwipe(
        tester,
        (body) => tester.fling(body, const Offset(200, 0), 1200),
      );
      expect(changes, [0]);
    });

    testWidgets('ở tab cuối vuốt tiếp không đổi', (tester) async {
      final changes = <int>[];
      await tester.pumpWidget(
        _host(
          AppTheme.light,
          1,
          AppSwipeTabs<int>(
            items: const [0, 1],
            selected: 1,
            onChanged: changes.add,
            child: const SizedBox.expand(child: Center(child: Text('cuối'))),
          ),
        ),
      );
      await tester.fling(find.text('cuối'), const Offset(-300, 0), 1500);
      await tester.pumpAndSettle();
      expect(changes, isEmpty);
    });
  });

  group('bộ trang vuốt (AppTabPager)', () {
    Future<void> pump(
      WidgetTester tester,
      List<int> changes, {
      int start = 0,
    }) async {
      var selected = start;
      final controller = AppTabPagerController(initialPage: start);
      addTearDown(controller.dispose);
      await tester.pumpWidget(
        _host(
          AppTheme.light,
          1,
          StatefulBuilder(
            builder: (context, setState) => Column(
              children: [
                AppFilterTabs<int>(
                  items: const [0, 1, 2],
                  selected: selected,
                  labelOf: (i) => 'Tab $i',
                  onChanged: (v) => setState(() {
                    selected = v;
                    changes.add(v);
                  }),
                  scroll: controller.scroll,
                  position: controller.position,
                ),
                Expanded(
                  child: AppTabPager<int>(
                    controller: controller,
                    items: const [0, 1, 2],
                    selected: selected,
                    onChanged: (v) => setState(() {
                      selected = v;
                      changes.add(v);
                    }),
                    pageBuilder: (context, item) =>
                        Center(child: Text('Trang $item')),
                  ),
                ),
              ],
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('kéo ngang đổi trang và báo tab mới', (tester) async {
      final changes = <int>[];
      await pump(tester, changes);
      expect(find.text('Trang 0'), findsOneWidget);
      await tester.fling(find.text('Trang 0'), const Offset(-400, 0), 1500);
      await tester.pumpAndSettle();
      expect(find.text('Trang 1'), findsOneWidget);
      expect(changes, [1]);
    });

    testWidgets('trang kế bên hiện ra ngay khi đang kéo (đi theo ngón tay)', (
      tester,
    ) async {
      await pump(tester, <int>[]);
      final gesture = await tester.startGesture(
        tester.getCenter(find.text('Trang 0')),
      );
      await gesture.moveBy(const Offset(-120, 0));
      await tester.pump();
      expect(find.text('Trang 1'), findsOneWidget);
      await gesture.up();
      await tester.pumpAndSettle();
    });

    testWidgets('bấm thanh tab thì trang trượt tới và giữ nguyên các trang', (
      tester,
    ) async {
      final changes = <int>[];
      await pump(tester, changes);
      await tester.tap(find.text('Tab 2'));
      await tester.pumpAndSettle();
      expect(find.text('Trang 2'), findsOneWidget);
      expect(changes, [2]);
    });

    testWidgets('trang đầu vuốt tiếp sang phải thì không đổi', (tester) async {
      final changes = <int>[];
      await pump(tester, changes);
      await tester.fling(find.text('Trang 0'), const Offset(400, 0), 1500);
      await tester.pumpAndSettle();
      expect(changes, isEmpty);
      expect(find.text('Trang 0'), findsOneWidget);
    });
  });
}
