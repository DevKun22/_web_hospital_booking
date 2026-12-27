import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/core/formatters/search_text.dart';
import 'package:hospital_booking_mobile/features/home/domain/home_search_result.dart';
import 'package:hospital_booking_mobile/features/home/presentation/widgets/home_search_items.dart';

void main() {
  List<String> marked(String text, String query) => [
    for (final (start, end) in searchMatches(text, query))
      text.substring(start, end),
  ];

  test('tô cả cụm khi có, không thì tô từng từ đứng riêng, không cần dấu', () {
    expect(marked('Khoa Tim mạch', 'tim mach'), ['Tim mạch']);
    expect(marked('Đo huyết áp tại nhà', 'huyết áp cao'), ['huyết áp']);
    expect(marked('Khoa nhiễm', 'khoa nhi'), ['Khoa nhi']);
    expect(marked('Nội tiết', 'tim mach'), isEmpty);
    expect(marked('Nội tiết', '(.*'), isEmpty);
    expect(marked('Tim mạch', 't'), isEmpty);
  });

  testWidgets('dòng kết quả không vỡ khi chữ lớn trên máy hẹp', (tester) async {
    tester.view.physicalSize = const Size(320, 640);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        home: MediaQuery(
          data: const MediaQueryData(textScaler: TextScaler.linear(1.6)),
          child: Scaffold(
            body: ListView(
              children: [
                HomeSearchKindChips(
                  results: const HomeSearchResults(
                    hits: [],
                    totals: {
                      HomeSearchKind.doctor: 12,
                      HomeSearchKind.medicalPackage: 3,
                    },
                  ),
                  selected: HomeSearchKind.doctor,
                  onChanged: (_) {},
                ),
                HomeSearchHitTile(
                  hit: const HomeSearchHit(
                    title: 'Gói khám sức khỏe tổng quát nâng cao cho gia đình',
                    description: 'Kiểm tra toàn diện nhiều hạng mục',
                    kind: HomeSearchKind.medicalPackage,
                    location: '/packages/a',
                    price: 12550000,
                  ),
                  query: 'gói khám',
                  onTap: () {},
                ),
                HomeSearchAskKun(
                  label: 'Hỏi Kun về “khám tổng quát giá bao nhiêu”',
                  onTap: () {},
                ),
              ],
            ),
          ),
        ),
      ),
    );
    expect(tester.takeException(), isNull);
    expect(find.text('Tất cả 15'), findsOneWidget);
    expect(find.text('Chuyên khoa 0'), findsNothing);
  });
}
