import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/features/home/application/home_search_provider.dart';
import 'package:hospital_booking_mobile/features/home/data/home_search_history_store.dart';
import 'package:hospital_booking_mobile/features/home/domain/home_search_result.dart';
import 'package:hospital_booking_mobile/features/home/presentation/home_search_screen.dart';

void main() {
  testWidgets('màn tìm không vỡ khi chữ lớn, xem hết tại chỗ và nhớ từ khóa', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(360, 1600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final history = MemoryHomeSearchHistoryStore(const ['da liễu']);
    final opened = <String>[];

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          homeSearchProvider.overrideWith(
            (ref, query) async => HomeSearchResults.fromJson({
              'items': [
                for (var i = 1; i <= 5; i++)
                  {
                    'id': 'd$i',
                    'type': 'doctor',
                    'title': 'BS.CKII Trần Thị Mai $i',
                    'departmentName': 'Khoa tim mạch',
                    'price': 300000,
                  },
              ],
              'totals': {'doctor': 5},
            }),
          ),
        ],
        child: MaterialApp(
          theme: AppTheme.light,
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(
              context,
            ).copyWith(textScaler: const TextScaler.linear(1.8)),
            child: child!,
          ),
          home: HomeSearchScreen(
            departments: const ['Khoa nhi', 'Khoa tim mạch'],
            history: history,
            onSelected: opened.add,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('da liễu'), findsOneWidget);

    await tester.tap(find.text('Khoa tim mạch'));
    await tester.pumpAndSettle();
    expect(find.text('BS.CKII Trần Thị Mai 4'), findsNothing);
    await tester.tap(find.byKey(const Key('home-search-see-all')));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.byKey(const Key('home-search-see-all')), findsNothing);

    await tester.tap(find.text('BS.CKII Trần Thị Mai 5'));
    await tester.pumpAndSettle();
    expect(opened, ['/doctors/d5']);
    expect(await history.read(), ['Khoa tim mạch', 'da liễu']);
  });
}
