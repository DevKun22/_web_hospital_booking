import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/core/widgets/app_dialogs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_entity_card.dart';
import 'package:hospital_booking_mobile/core/widgets/app_entity_mark.dart';
import 'package:hospital_booking_mobile/core/widgets/app_menu_group.dart';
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
        subtitle: _longText,
        leading: const AppEntityMark(name: 'Khoa Tim mạch'),
        badge: const AppStatusBadge(
          label: 'Đang chờ xác nhận lịch khám',
          tone: AppStatusTone.warning,
          icon: Icons.schedule_outlined,
        ),
        meta: const [
          AppRecordMeta(Icons.event_outlined, _longText),
          AppRecordMeta(Icons.place_outlined, _longText),
        ],
        onTap: () {},
      ),
      const SizedBox(height: 12),
      AppEntityCard(
        leading: const AppEntityMark(name: 'Khoa Nhi'),
        title: _longText,
        subtitle: _longText,
        chips: const [
          AppStatusBadge(
            label: 'Còn lịch hôm nay',
            tone: AppStatusTone.success,
          ),
          AppStatusBadge(label: 'Có bảo hiểm y tế', tone: AppStatusTone.info),
        ],
        actionLabel: 'Đặt khám',
        onAction: () {},
      ),
      const SizedBox(height: 12),
      const AppStepIndicator(
        steps: ['Dịch vụ', 'Thời gian', 'Thông tin', 'Xác nhận'],
        current: 2,
      ),
      const SizedBox(height: 12),
      AppMenuGroup(
        title: 'Y tế của tôi',
        items: [
          AppMenuItem(
            icon: Icons.event_outlined,
            label: _longText,
            value: 'Giá trị dài của mục',
            onTap: () {},
          ),
          AppMenuItem(
            icon: Icons.notifications_outlined,
            label: 'Nhận thông báo',
            switchValue: true,
            onSwitch: (_) {},
          ),
          AppMenuItem(
            icon: Icons.logout,
            label: 'Đăng xuất',
            danger: true,
            onTap: () {},
          ),
        ],
      ),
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

  testWidgets('bảng dưới và toast hiển thị nội dung', (tester) async {
    await tester.pumpWidget(
      _host(
        AppTheme.light,
        1,
        Builder(
          builder: (context) => Column(
            children: [
              TextButton(
                onPressed: () => showAppSheet<void>(
                  context,
                  title: 'Chọn giá trị',
                  builder: (_) => const Text('Nội dung bảng'),
                ),
                child: const Text('sheet'),
              ),
              TextButton(
                onPressed: () => showAppToast(
                  context,
                  'Đã lưu',
                  tone: AppStatusTone.success,
                ),
                child: const Text('toast'),
              ),
            ],
          ),
        ),
      ),
    );
    await tester.tap(find.text('toast'));
    await tester.pump();
    expect(find.text('Đã lưu'), findsOneWidget);
    await tester.tap(find.text('sheet'));
    await tester.pumpAndSettle();
    expect(find.text('Chọn giá trị'), findsOneWidget);
    expect(find.text('Nội dung bảng'), findsOneWidget);
  });
}
