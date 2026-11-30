import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/network/connection_status.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/core/widgets/app_connection_banner.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';

const _networkError = ApiException(
  kind: ApiErrorKind.network,
  message: 'Không thể kết nối máy chủ. Vui lòng kiểm tra mạng.',
);

Widget _host(Widget child) => ProviderScope(
  child: MaterialApp(
    theme: AppTheme.light,
    home: Scaffold(body: child),
  ),
);

void main() {
  test('mất rồi nối lại mạng thì tăng bộ đếm để các màn lỗi tự tải lại', () {
    final container = ProviderContainer();
    addTearDown(container.dispose);
    final notifier = container.read(connectionStatusProvider.notifier);
    expect(container.read(connectionStatusProvider).online, isTrue);

    notifier.reportUnreachable();
    expect(container.read(connectionStatusProvider).online, isFalse);

    notifier.reportReachable();
    final state = container.read(connectionStatusProvider);
    expect(state.online, isTrue);
    expect(state.restoredCount, 1);

    notifier.reportReachable();
    expect(container.read(connectionStatusProvider).restoredCount, 1);
  });

  testWidgets('dải mất kết nối hiện khi offline và tự mất khi nối lại', (
    tester,
  ) async {
    late ProviderContainer container;
    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          theme: AppTheme.light,
          home: Consumer(
            builder: (context, ref, _) {
              container = ProviderScope.containerOf(context);
              return const AppConnectionOverlay(child: Scaffold());
            },
          ),
        ),
      ),
    );
    expect(find.text('Mất kết nối. Đang thử lại...'), findsNothing);

    container.read(connectionStatusProvider.notifier).reportUnreachable();
    await tester.pumpAndSettle();
    expect(find.text('Mất kết nối. Đang thử lại...'), findsOneWidget);
    expect(find.text('Thử ngay'), findsOneWidget);

    container.read(connectionStatusProvider.notifier).reportReachable();
    await tester.pumpAndSettle();
    expect(find.text('Mất kết nối. Đang thử lại...'), findsNothing);
  });

  testWidgets('lỗi đường truyền trong màn tự ẩn khi mạng đã ổn', (
    tester,
  ) async {
    await tester.pumpWidget(
      _host(AppErrorBanner(error: _networkError, onRetry: () {})),
    );
    expect(find.textContaining('Không thể kết nối'), findsNothing);

    final container = ProviderScope.containerOf(
      tester.element(find.byType(AppErrorBanner)),
    );
    container.read(connectionStatusProvider.notifier).reportUnreachable();
    await tester.pump();
    expect(find.textContaining('Không thể kết nối'), findsOneWidget);
    expect(find.text('Thử lại'), findsOneWidget);

    container.read(connectionStatusProvider.notifier).reportReachable();
    await tester.pump();
    expect(find.textContaining('Không thể kết nối'), findsNothing);
  });

  testWidgets('lỗi nghiệp vụ vẫn hiện kèm nút đóng', (tester) async {
    await tester.pumpWidget(
      _host(
        AppErrorBanner(
          error: const ApiException(
            kind: ApiErrorKind.validation,
            message: 'Dữ liệu không hợp lệ',
          ),
          onDismiss: () {},
        ),
      ),
    );
    expect(find.text('Dữ liệu không hợp lệ'), findsOneWidget);
    expect(find.byTooltip('Đóng thông báo'), findsOneWidget);
  });
}
