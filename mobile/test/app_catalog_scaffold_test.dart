import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/core/widgets/app_catalog_scaffold.dart';

void main() {
  testWidgets('danh mục 500 mục chỉ dựng các mục đang gần vùng nhìn', (
    tester,
  ) async {
    var built = 0;
    var loadMoreCalls = 0;
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light,
        home: AppCatalogScaffold(
          embedded: true,
          title: 'Danh mục',
          onRefresh: () async {},
          onLoadMore: () => loadMoreCalls++,
          itemCount: 500,
          itemBuilder: (context, index) {
            built++;
            return SizedBox(height: 120, child: Text('Mục $index'));
          },
          children: const [Text('Đầu danh sách')],
        ),
      ),
    );
    expect(find.text('Đầu danh sách'), findsOneWidget);
    expect(find.text('Mục 0'), findsOneWidget);
    expect(built, lessThan(30));

    await tester.drag(find.byType(CustomScrollView), const Offset(0, -2000));
    await tester.pump();
    expect(built, lessThan(80));
    expect(loadMoreCalls, 0);

    final position = tester
        .state<ScrollableState>(find.byType(Scrollable))
        .position;
    position.jumpTo(position.maxScrollExtent - 50);
    await tester.pump();
    await tester.drag(find.byType(CustomScrollView), const Offset(0, -20));
    await tester.pump();
    expect(loadMoreCalls, greaterThan(0));
  });
}
