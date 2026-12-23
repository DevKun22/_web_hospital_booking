import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/app/navigation/swipe_between_tabs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_tab_pager.dart';

void main() {
  testWidgets('vuốt đổi tab, không vượt đầu cuối, dải ngang vẫn lướt', (
    tester,
  ) async {
    var index = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: StatefulBuilder(
          builder: (context, setState) => SwipeBetweenTabs(
            index: index,
            count: 3,
            onSelected: (next) => setState(() => index = next),
            child: Scaffold(
              body: Column(
                children: [
                  SizedBox(
                    height: 80,
                    child: ListView(
                      key: const Key('strip'),
                      scrollDirection: Axis.horizontal,
                      children: [
                        for (var i = 0; i < 20; i++)
                          SizedBox(width: 100, child: Text('thẻ $i')),
                      ],
                    ),
                  ),
                  const Expanded(child: SizedBox.expand(key: Key('body'))),
                ],
              ),
            ),
          ),
        ),
      ),
    );
    final body = find.byKey(const Key('body'));

    await tester.fling(body, const Offset(300, 0), 1000);
    await tester.pumpAndSettle();
    expect(index, 0);

    await tester.fling(body, const Offset(-300, 0), 1000);
    await tester.pumpAndSettle();
    expect(index, 1);

    await tester.fling(
      find.byKey(const Key('strip')),
      const Offset(-300, 0),
      1000,
    );
    await tester.pumpAndSettle();
    expect(index, 1);

    await tester.fling(body, const Offset(300, 0), 1000);
    await tester.pumpAndSettle();
    expect(index, 0);
  });

  testWidgets('vuốt quá tab cuối của trang tab thì sang tab lớn kế tiếp', (
    tester,
  ) async {
    var index = 0;
    var page = 1;
    final pager = AppTabPagerController(initialPage: 1);
    addTearDown(pager.dispose);
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(platform: TargetPlatform.android),
        home: StatefulBuilder(
          builder: (context, setState) => SwipeBetweenTabs(
            index: index,
            count: 3,
            onSelected: (next) => setState(() => index = next),
            child: AppTabPager<int>(
              controller: pager,
              items: const [0, 1],
              selected: page,
              onChanged: (next) => setState(() => page = next),
              pageBuilder: (_, item) => Center(child: Text('trang $item')),
            ),
          ),
        ),
      ),
    );

    await tester.drag(find.text('trang 1'), const Offset(-300, 0));
    await tester.pumpAndSettle();
    expect(index, 1);
  });
}
