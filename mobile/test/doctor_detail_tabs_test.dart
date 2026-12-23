import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/core/widgets/app_detail.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/features/booking/application/booking_flow_controller.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/doctor_detail_screen.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/widgets/doctor_detail_tabs.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/widgets/doctor_profile_sections.dart';
import 'package:hospital_booking_mobile/features/catalog/domain/catalog_entities.dart';

final _json = <String, dynamic>{
  'id': 'd1',
  'consultationFee': 350000,
  'user': {'fullName': 'Nguyễn Văn An'},
  'department': {'id': 'dep', 'name': 'Khoa tim mạch'},
  'reviewSummary': {'averageRating': 4.5, 'count': 2},
  'expertise': ['Tăng huyết áp', 'Rối loạn nhịp tim', ''],
  'schedules': [
    {
      'dayOfWeek': 0,
      'startTime': '08:00',
      'endTime': '11:30',
      'facility': {'id': 'f', 'name': 'Cơ sở chính', 'address': 'Hà Nội'},
    },
    {
      'dayOfWeek': 2,
      'startTime': '08:00',
      'endTime': '11:30',
      'facility': null,
    },
    {
      'dayOfWeek': 2,
      'startTime': '13:30',
      'endTime': '17:00',
      'facility': null,
    },
  ],
  'publicReviews': [
    {
      'id': 'r1',
      'rating': 5,
      'comment': 'Bác sĩ tận tình.',
      'createdAt': '2026-11-20T03:00:00.000Z',
    },
  ],
};

Widget _host(Widget child) => MaterialApp(
  theme: AppTheme.light,
  home: Scaffold(body: SingleChildScrollView(child: child)),
);

void main() {
  test('đọc thế mạnh, ca khám theo tuần và đánh giá từ hồ sơ bác sĩ', () {
    final doctor = CatalogDoctor.fromJson(_json);
    expect(doctor.expertise, ['Tăng huyết áp', 'Rối loạn nhịp tim']);
    expect(doctor.schedules, hasLength(3));
    expect(doctor.schedules.first.facilityName, 'Cơ sở chính');
    expect(doctor.reviews.single.rating, 5);
    expect(doctor.reviews.single.comment, 'Bác sĩ tận tình.');
  });

  test('thiếu các trường mở rộng thì là danh sách rỗng', () {
    final doctor = CatalogDoctor.fromJson({
      'id': 'd2',
      'user': {'fullName': 'A'},
      'department': {'id': 'x', 'name': 'Khoa nhi'},
    });
    expect(doctor.expertise, isEmpty);
    expect(doctor.schedules, isEmpty);
    expect(doctor.reviews, isEmpty);
  });

  testWidgets(
    'lịch làm việc xếp Thứ 2 trước Chủ nhật và gộp các ca cùng ngày',
    (tester) async {
      final doctor = CatalogDoctor.fromJson(_json);
      await tester.pumpWidget(
        _host(DoctorScheduleTab(shifts: doctor.schedules)),
      );
      expect(find.text('Thứ 3'), findsOneWidget);
      expect(find.text('Chủ nhật'), findsOneWidget);
      expect(
        tester.getTopLeft(find.text('Thứ 3')).dy <
            tester.getTopLeft(find.text('Chủ nhật')).dy,
        isTrue,
      );
      expect(find.text('Cơ sở chính'), findsOneWidget);
    },
  );

  testWidgets('chưa có lịch hoặc đánh giá thì hiện lời giải thích', (
    tester,
  ) async {
    await tester.pumpWidget(_host(const DoctorScheduleTab(shifts: [])));
    expect(find.textContaining('chưa có lịch làm việc'), findsOneWidget);
    await tester.pumpWidget(
      _host(
        const DoctorReviewsTab(
          doctor: CatalogDoctor(
            id: 'd',
            fullName: 'A',
            departmentName: 'K',
            consultationFee: 0,
          ),
        ),
      ),
    );
    expect(find.textContaining('chưa có đánh giá'), findsOneWidget);
  });

  testWidgets('đánh giá hiện điểm trung bình, số lượt và nhận xét', (
    tester,
  ) async {
    final doctor = CatalogDoctor.fromJson(_json);
    await tester.pumpWidget(_host(DoctorReviewsTab(doctor: doctor)));
    expect(find.text('4,5'), findsOneWidget);
    expect(find.text('2 đánh giá'), findsOneWidget);
    expect(find.text('Bác sĩ tận tình.'), findsOneWidget);
  });

  testWidgets('thanh tab đổi tab khi chạm và không vỡ ở chữ 2.0', (
    tester,
  ) async {
    var selected = 0;
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light,
        builder: (context, home) => MediaQuery(
          data: MediaQuery.of(
            context,
          ).copyWith(textScaler: const TextScaler.linear(2)),
          child: home!,
        ),
        home: Scaffold(
          body: StatefulBuilder(
            builder: (context, setState) => AppDetailTabStrip(
              labels: const ['Thông tin', 'Lịch làm việc', 'Đánh giá'],
              keys: const [
                ValueKey('doctor-tab-info'),
                ValueKey('doctor-tab-schedule'),
                ValueKey('doctor-tab-reviews'),
              ],
              selected: selected,
              onChanged: (tab) => setState(() => selected = tab),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.byKey(const ValueKey('doctor-tab-reviews')));
    await tester.pump();
    expect(selected, 2);
    expect(tester.takeException(), isNull);
  });

  testWidgets('thế mạnh chuyên môn ẩn khi rỗng', (tester) async {
    await tester.pumpWidget(_host(const DoctorExpertiseList(items: [])));
    expect(find.text('Thế mạnh chuyên môn'), findsNothing);
    await tester.pumpWidget(
      _host(const DoctorExpertiseList(items: ['Tăng huyết áp'])),
    );
    expect(find.text('Thế mạnh chuyên môn'), findsOneWidget);
    expect(find.text('Tăng huyết áp'), findsOneWidget);
  });

  testWidgets('vuốt ngang trên hồ sơ bác sĩ để đổi tab', (tester) async {
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    final doctor = CatalogDoctor.fromJson(_json);
    final router = GoRouter(
      routes: [
        GoRoute(
          path: '/',
          builder: (_, _) => const DoctorDetailScreen(doctorId: 'd1'),
        ),
      ],
    );
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          doctorDetailProvider('d1').overrideWith((ref) async => doctor),
        ],
        child: MaterialApp.router(theme: AppTheme.light, routerConfig: router),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Giới thiệu'), findsOneWidget);

    await tester.fling(find.text('Giới thiệu'), const Offset(-300, 0), 1500);
    await tester.pumpAndSettle();
    expect(find.text('Thứ 3'), findsOneWidget);
    expect(find.text('Giới thiệu'), findsNothing);

    await tester.fling(find.text('Thứ 3'), const Offset(-300, 0), 1500);
    await tester.pumpAndSettle();
    expect(find.text('Bác sĩ tận tình.'), findsOneWidget);

    await tester.fling(
      find.text('Bác sĩ tận tình.'),
      const Offset(300, 0),
      1500,
    );
    await tester.pumpAndSettle();
    expect(find.text('Thứ 3'), findsOneWidget);
  });

  test('đọc tâm niệm, quá trình công tác, hiệp hội và người duyệt', () {
    final doctor = CatalogDoctor.fromJson({
      ..._json,
      'motto': 'Lắng nghe trong từng buổi khám.',
      'careerTimeline': [
        {'period': '2009 - nay', 'place': 'Bệnh viện A', 'role': 'Trưởng khoa'},
        {'period': '', 'place': 'bỏ qua'},
      ],
      'memberships': ['Hội Tim mạch', ''],
      'profileReviewerName': 'Quản trị',
      'profileUpdatedAt': '2026-11-20T03:00:00.000Z',
    });
    expect(doctor.motto, 'Lắng nghe trong từng buổi khám.');
    expect(doctor.career, hasLength(1));
    expect(doctor.career.single.role, 'Trưởng khoa');
    expect(doctor.memberships, ['Hội Tim mạch']);
    expect(doctor.profileReviewerName, 'Quản trị');
  });

  testWidgets('các khối giới thiệu hiện đủ khi có dữ liệu và ẩn khi trống', (
    tester,
  ) async {
    await tester.pumpWidget(
      _host(
        Column(
          children: [
            const DoctorMottoCard(motto: 'Lắng nghe trong từng buổi khám.'),
            const DoctorCareerSection(
              entries: [
                DoctorCareerEntry(
                  period: '2009 - nay',
                  place: 'Bệnh viện A',
                  role: 'Trưởng khoa',
                ),
              ],
            ),
            const DoctorMembershipsSection(items: ['Hội Tim mạch']),
            DoctorReviewedNote(
              reviewerName: 'Quản trị',
              updatedAt: DateTime(2026, 11, 20),
            ),
          ],
        ),
      ),
    );
    expect(find.text('Tâm niệm nghề nghiệp'), findsOneWidget);
    expect(find.text('Quá trình công tác'), findsOneWidget);
    expect(find.text('Bệnh viện A'), findsOneWidget);
    expect(find.text('Hội Tim mạch'), findsOneWidget);
    expect(
      find.text('Giới thiệu đã được Quản trị duyệt ngày 20/11/2026.'),
      findsOneWidget,
    );

    await tester.pumpWidget(
      _host(
        const Column(
          children: [
            DoctorMottoCard(motto: null),
            DoctorCareerSection(entries: []),
            DoctorMembershipsSection(items: []),
            DoctorReviewedNote(reviewerName: null, updatedAt: null),
          ],
        ),
      ),
    );
    expect(find.text('Quá trình công tác'), findsNothing);
    expect(find.text('Tâm niệm nghề nghiệp'), findsNothing);
  });
}
