import 'package:hospital_booking_mobile/features/catalog/domain/catalog_entities.dart';
import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/app_filter_tabs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_visit_cost.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/core/formatters/vietnam_time.dart';
import 'package:hospital_booking_mobile/features/booking/application/booking_flow_controller.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/widgets/booking_calendar_dialog.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/widgets/booking_doctor_picker.dart';

CatalogDoctor _doctor(String id, String name, String departmentId) =>
    CatalogDoctor(
      id: id,
      fullName: name,
      departmentId: departmentId,
      departmentName: departmentId == 'd1' ? 'Da liễu' : 'Tim mạch',
      consultationFee: 250000,
    );

void main() {
  testWidgets('chọn bác sĩ trong gói: ghi đã gồm, không hiện phí riêng', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => TextButton(
            onPressed: () => showBookingDoctorPicker(
              context,
              doctors: [_doctor('a', 'Đỗ Quang Huy', 'd1')],
              departments: const [CatalogDepartment(id: 'd1', name: 'Da liễu')],
              pageSize: 8,
              lockedDepartmentId: 'd1',
              inPackage: true,
              onSelected: (_) {},
            ),
            child: const Text('mở'),
          ),
        ),
      ),
    );
    await tester.tap(find.text('mở'));
    await tester.pumpAndSettle();
    expect(find.text('Đã gồm trong gói'), findsOneWidget);
    expect(find.textContaining('250.000'), findsNothing);
  });

  testWidgets('bảng chi phí tách từng khoản theo gói và theo bác sĩ', (
    tester,
  ) async {
    Future<void> show(Widget child) =>
        tester.pumpWidget(MaterialApp(home: Scaffold(body: child)));
    await show(
      const AppVisitCost(
        packageName: 'Gói tim mạch',
        doctorName: 'BS An',
        price: 780000,
        serviceFee: 30000,
        total: 810000,
      ),
    );
    expect(find.text('Gói tim mạch'), findsOneWidget);
    expect(find.text('Khám với BS An'), findsOneWidget);
    expect(find.text('Đã gồm'), findsOneWidget);
    expect(find.textContaining('810.000'), findsOneWidget);

    await show(
      const AppVisitCost(doctorName: 'BS An', price: 330000, total: 330000),
    );
    expect(find.text('Đã gồm'), findsNothing);
    expect(find.textContaining('330.000'), findsNWidgets(2));
  });

  testWidgets('bảng chọn bác sĩ tìm không dấu và lọc theo chuyên khoa', (
    tester,
  ) async {
    String? picked;
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => TextButton(
            onPressed: () => showBookingDoctorPicker(
              context,
              doctors: [
                _doctor('a', 'Đỗ Quang Huy', 'd1'),
                _doctor('b', 'Lê Thu An', 'd2'),
              ],
              pageSize: 8,
              departments: const [
                CatalogDepartment(id: 'd1', name: 'Da liễu'),
                CatalogDepartment(id: 'd2', name: 'Tim mạch'),
              ],
              onSelected: (id) => picked = id,
            ),
            child: const Text('mở'),
          ),
        ),
      ),
    );
    await tester.tap(find.text('mở'));
    await tester.pumpAndSettle();

    expect(find.byKey(const ValueKey('booking-doctor-a')), findsOneWidget);
    expect(find.byKey(const ValueKey('booking-doctor-b')), findsOneWidget);

    await tester.enterText(
      find.byKey(const ValueKey('booking-picker-search')),
      'do quang',
    );
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('booking-doctor-a')), findsOneWidget);
    expect(find.byKey(const ValueKey('booking-doctor-b')), findsNothing);

    await tester.tap(find.byKey(const ValueKey('booking-doctor-a')));
    await tester.pumpAndSettle();
    expect(picked, 'a');
  });

  testWidgets('vuốt ngang danh sách bác sĩ sang chip chuyên khoa kế tiếp', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => TextButton(
            onPressed: () => showBookingDoctorPicker(
              context,
              doctors: [
                _doctor('a', 'Đỗ Quang Huy', 'd1'),
                _doctor('b', 'Lê Thu An', 'd2'),
              ],
              pageSize: 8,
              departments: const [
                CatalogDepartment(id: 'd1', name: 'Da liễu'),
                CatalogDepartment(id: 'd2', name: 'Tim mạch'),
              ],
              onSelected: (_) {},
            ),
            child: const Text('mở'),
          ),
        ),
      ),
    );
    await tester.tap(find.text('mở'));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('booking-doctor-b')), findsOneWidget);

    await tester.fling(
      find.byKey(const ValueKey('booking-doctor-a')),
      const Offset(-400, 0),
      1500,
    );
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('booking-doctor-a')), findsOneWidget);
    expect(find.byKey(const ValueKey('booking-doctor-b')), findsNothing);

    await tester.fling(
      find.byKey(const ValueKey('booking-doctor-a')),
      const Offset(400, 0),
      1500,
    );
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('booking-doctor-b')), findsOneWidget);
  });

  testWidgets(
    'bảng chọn hiện từng đợt, giữ mục đang chọn, đổi khoa thì bắt đầu lại',
    (tester) async {
      tester.view.physicalSize = const Size(500, 4000);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      Future<void> open({String? selectedId}) async {
        await tester.pumpWidget(
          MaterialApp(
            key: UniqueKey(),
            home: Builder(
              builder: (context) => TextButton(
                onPressed: () => showBookingDoctorPicker(
                  context,
                  doctors: [
                    for (var i = 0; i < 14; i++)
                      _doctor('$i', 'Bác sĩ số $i', i < 7 ? 'd1' : 'd2'),
                  ],
                  pageSize: 4,
                  departments: const [
                    CatalogDepartment(id: 'd1', name: 'Da liễu'),
                    CatalogDepartment(id: 'd2', name: 'Tim mạch'),
                  ],
                  selectedId: selectedId,
                  onSelected: (_) {},
                ),
                child: const Text('mở'),
              ),
            ),
          ),
        );
        await tester.tap(find.text('mở'));
        await tester.pumpAndSettle();
      }

      await open();
      expect(find.text('Đang hiện 4 trong 14 bác sĩ'), findsOneWidget);
      await tester.tap(find.text('Xem thêm 4 trong 10 còn lại'));
      await tester.pumpAndSettle();
      expect(find.text('Đang hiện 8 trong 14 bác sĩ'), findsOneWidget);

      // Hai khoa cùng 7 bác sĩ: đổi khoa vẫn phải về đợt đầu.
      await tester.tap(find.widgetWithText(AppFilterChip, 'Da liễu'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Xem thêm 3 bác sĩ'));
      await tester.pumpAndSettle();
      expect(find.text('7 bác sĩ'), findsOneWidget);
      expect(find.byKey(const Key('show-more')), findsNothing);
      await tester.tap(find.widgetWithText(AppFilterChip, 'Tim mạch'));
      await tester.pumpAndSettle();
      expect(find.text('Đang hiện 4 trong 7 bác sĩ'), findsOneWidget);

      await open(selectedId: '9');
      expect(find.byKey(const ValueKey('booking-doctor-9')), findsOneWidget);
      expect(find.text('Đang hiện 12 trong 14 bác sĩ'), findsOneWidget);
    },
  );

  testWidgets('lịch tháng chỉ cho chọn ngày còn giờ trống', (tester) async {
    final today = vietnamToday();
    final from = DateTime(today.year, today.month, today.day);
    final open = formatApiDate(from.add(const Duration(days: 1)));
    final closed = formatApiDate(from.add(const Duration(days: 2)));
    String? result;
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          doctorAvailableDatesProvider(
            'a',
          ).overrideWith((ref) async => {open: 3}),
        ],
        child: MaterialApp(
          home: Builder(
            builder: (context) => TextButton(
              onPressed: () async =>
                  result = await showBookingCalendar(context, doctorId: 'a'),
              child: const Text('mở'),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('mở'));
    await tester.pumpAndSettle();

    final closedFinder = find.byKey(ValueKey('booking-date-$closed'));
    if (closedFinder.evaluate().isNotEmpty) {
      await tester.tap(closedFinder, warnIfMissed: false);
      await tester.pumpAndSettle();
      expect(result, isNull);
    }
    final openFinder = find.byKey(ValueKey('booking-date-$open'));
    if (openFinder.evaluate().isEmpty) {
      await tester.tap(find.byTooltip('Tháng sau'));
      await tester.pumpAndSettle();
    }
    await tester.tap(find.byKey(ValueKey('booking-date-$open')));
    await tester.pumpAndSettle();
    expect(result, open);
  });
}
