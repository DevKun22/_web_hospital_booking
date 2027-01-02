import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/core/config/app_version.dart';
import 'package:hospital_booking_mobile/core/providers/app_providers.dart';
import 'package:hospital_booking_mobile/core/storage/app_preferences.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/features/app_update/app_update.dart';
import 'package:hospital_booking_mobile/features/app_update/app_update_sheet.dart';

final _next = AppRelease(
  version: '9.0.0',
  downloadUrl: Uri.parse('https://github.com/x/DevKunCare.apk'),
  sizeBytes: 67234143,
  notes: const ['Quên mật khẩu cho bác sĩ, nhận mã qua email'],
);

Future<void> _open(
  WidgetTester tester, {
  required AppRelease? release,
  required MemoryAppPreferences preferences,
  bool onFirstTab = true,
  List<Uri>? opened,
  double textScale = 1,
}) async {
  tester.view.physicalSize = const Size(1080, 2340);
  tester.view.devicePixelRatio = 3;
  tester.platformDispatcher.textScaleFactorTestValue = textScale;
  addTearDown(tester.view.reset);
  addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
  await tester.pumpWidget(
    ProviderScope(
      key: UniqueKey(),
      overrides: [
        appPreferencesProvider.overrideWithValue(preferences),
        latestReleaseProvider.overrideWith((_) async => release),
        releaseLauncherProvider.overrideWithValue((url) async {
          opened?.add(url);
          return true;
        }),
      ],
      child: MaterialApp(
        theme: AppTheme.light,
        home: AppUpdatePrompt(
          onFirstTab: onFirstTab,
          child: const Scaffold(body: AppVersionRow()),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  test('số phiên bản trong app khớp pubspec', () {
    final line = File(
      'pubspec.yaml',
    ).readAsLinesSync().firstWhere((line) => line.startsWith('version: '));
    expect(line.substring(9).split('+').first, appVersion);
  });

  test('so phiên bản theo từng phần số', () {
    expect(isNewerVersion('1.0.10', '1.0.9'), isTrue);
    expect(isNewerVersion('1.1.0', '1.0.9'), isTrue);
    expect(isNewerVersion('1.0.3', '1.0.3'), isFalse);
    expect(isNewerVersion('1.0.2', '1.0.3'), isFalse);
    expect(isNewerVersion('thử', '1.0.3'), isFalse);
  });

  test('máy chủ chưa biết bản mới hoặc địa chỉ lạ thì bỏ qua', () {
    expect(AppRelease.tryParse({'success': true, 'data': null}), isNull);
    expect(
      AppRelease.tryParse({
        'data': {'version': '1.0.4', 'downloadUrl': 'http://x/a.apk'},
      }),
      isNull,
    );
    expect(
      AppRelease.tryParse({
        'data': {
          'version': '1.0.4',
          'downloadUrl': 'https://x/a.apk',
          'sizeBytes': 5,
          'notes': ['Một'],
        },
      })?.notes,
      ['Một'],
    );
  });

  testWidgets('có bản mới: báo một lần, "Để sau" thì ba ngày sau mới nhắc', (
    tester,
  ) async {
    final preferences = MemoryAppPreferences();
    await _open(
      tester,
      release: _next,
      preferences: preferences,
      textScale: 1.5,
    );
    expect(find.text('Có bản mới 9.0.0'), findsWidgets);
    expect(find.textContaining('Khoảng 64 MB'), findsOneWidget);
    expect(find.textContaining('Quên mật khẩu cho bác sĩ'), findsOneWidget);
    await tester.tap(find.text('Để sau'));
    await tester.pumpAndSettle();
    expect(find.text('Tải bản mới'), findsNothing);
    expect(preferences.updatePromptDismissed, isNotNull);

    await _open(tester, release: _next, preferences: preferences);
    expect(find.text('Tải bản mới'), findsNothing);
    // Đang hẹn "Để sau" vẫn tải được từ dòng phiên bản ở Tài khoản.
    await tester.tap(find.byKey(const Key('app-version')));
    await tester.pumpAndSettle();
    expect(find.text('Tải bản mới'), findsOneWidget);
    await tester.tap(find.byKey(const Key('app-sheet-close')));
    await tester.pumpAndSettle();

    preferences.updatePromptDismissed = DateTime.now().subtract(
      const Duration(days: 4),
    );
    await _open(tester, release: _next, preferences: preferences);
    expect(find.text('Tải bản mới'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('bấm tải thì mở đúng địa chỉ và không tính là để sau', (
    tester,
  ) async {
    final preferences = MemoryAppPreferences();
    final opened = <Uri>[];
    await _open(
      tester,
      release: _next,
      preferences: preferences,
      opened: opened,
    );
    await tester.tap(find.text('Tải bản mới'));
    await tester.pumpAndSettle();
    expect(opened, [_next.downloadUrl]);
    expect(preferences.updatePromptDismissed, isNull);
  });

  testWidgets('không chen ngang ở tab khác, không báo khi đã là bản mới nhất', (
    tester,
  ) async {
    await _open(
      tester,
      release: _next,
      preferences: MemoryAppPreferences(),
      onFirstTab: false,
    );
    expect(find.text('Tải bản mới'), findsNothing);

    await _open(
      tester,
      release: AppRelease(version: appVersion, downloadUrl: _next.downloadUrl),
      preferences: MemoryAppPreferences(),
    );
    expect(find.text('Đang dùng bản mới nhất'), findsOneWidget);
    expect(find.text('Tải bản mới'), findsNothing);

    await _open(tester, release: null, preferences: MemoryAppPreferences());
    expect(find.text('Phiên bản $appVersion'), findsOneWidget);
    expect(find.text('Đang dùng bản mới nhất'), findsNothing);
  });

  for (final scale in [1.0, 2.0]) {
    testWidgets(
      'bấm dòng phiên bản khi đang dùng bản mới nhất, cỡ chữ $scale',
      (tester) async {
        await _open(
          tester,
          release: AppRelease(
            version: appVersion,
            downloadUrl: _next.downloadUrl,
            notes: const ['Màn chọn ngày giờ gọn hơn'],
          ),
          preferences: MemoryAppPreferences(),
          textScale: scale,
        );
        await tester.tap(find.byKey(const Key('app-version')));
        await tester.pumpAndSettle();
        expect(find.text('Bạn đang dùng bản mới nhất.'), findsOneWidget);
        expect(find.text('• Màn chọn ngày giờ gọn hơn'), findsOneWidget);
        expect(find.text('Tải bản mới'), findsNothing);
        expect(tester.takeException(), isNull);
      },
    );
  }

  testWidgets('bấm dòng phiên bản thì hỏi lại máy chủ: mất mạng thử lại được, '
      'bỏ qua bản mới thì không báo lại ngay', (tester) async {
    AppRelease? answer;
    final preferences = MemoryAppPreferences();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          appPreferencesProvider.overrideWithValue(preferences),
          latestReleaseProvider.overrideWith((_) async => answer),
        ],
        child: MaterialApp(
          theme: AppTheme.light,
          home: const Scaffold(body: AppVersionRow()),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('app-version')));
    await tester.pumpAndSettle();
    expect(find.textContaining('Chưa kiểm tra được bản mới'), findsOneWidget);

    answer = _next;
    await tester.tap(find.text('Thử lại'));
    await tester.pumpAndSettle();
    expect(find.text('Tải bản mới'), findsOneWidget);
    await tester.tap(find.text('Để sau'));
    await tester.pumpAndSettle();
    expect(preferences.updatePromptDismissed, isNotNull);
  });
}
