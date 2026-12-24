import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/paging/catalog_page.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_notifications_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_notifications_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_notification.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_notifications_screen.dart';

DoctorNotification _item(
  String id, {
  bool read = false,
  String type = 'APPOINTMENT_CREATED',
  String entityType = 'APPOINTMENT',
}) => DoctorNotification(
  id: id,
  type: type,
  title: 'Có lịch hẹn mới $id',
  body: 'Lịch BK$id vừa được đặt.',
  publishedAt: DateTime.now(),
  isRead: read,
  entityType: entityType,
  entityId: 'e$id',
);

class _FakeRepository extends DoctorNotificationsRepository {
  _FakeRepository() : super(Dio());

  final read = <String>{};
  bool readAll = false;
  final unreadOnlyCalls = <bool>[];

  List<DoctorNotification> get _all => [
    _item('1', read: read.contains('1') || readAll),
    _item(
      '2',
      read: true,
      type: 'SCHEDULE_REQUEST_REVIEWED',
      entityType: 'SCHEDULE_CHANGE_REQUEST',
    ),
  ];

  @override
  Future<CatalogPage<DoctorNotification>> fetchPage({
    bool unreadOnly = false,
    int page = 1,
    int limit = 20,
    CancelToken? cancelToken,
  }) async {
    unreadOnlyCalls.add(unreadOnly);
    final items = unreadOnly
        ? _all.where((item) => !item.isRead).toList()
        : _all;
    return CatalogPage(
      items: items,
      page: 1,
      limit: 20,
      total: items.length,
      totalPages: 1,
    );
  }

  @override
  Future<int> unreadCount() async => _all.where((i) => !i.isRead).length;

  @override
  Future<void> markRead(String id) async => read.add(id);

  @override
  Future<void> markAllRead() async => readAll = true;
}

Widget _app(_FakeRepository repository) => ProviderScope(
  overrides: [
    doctorNotificationsRepositoryProvider.overrideWithValue(repository),
  ],
  child: MaterialApp.router(
    theme: AppTheme.light,
    routerConfig: GoRouter(
      routes: [
        GoRoute(
          path: '/',
          builder: (_, _) => const DoctorNotificationsScreen(),
        ),
        GoRoute(
          path: '/doctor/appointments/:id',
          builder: (_, state) => Text('Lịch ${state.pathParameters['id']}'),
        ),
        GoRoute(
          path: '/doctor/schedule/shifts',
          builder: (_, _) => const Text('Lịch làm việc'),
        ),
      ],
    ),
  ),
);

void main() {
  test('đích mở của thông báo theo loại thực thể', () {
    expect(_item('1').destination, '/doctor/appointments/e1');
    expect(
      _item('2', entityType: 'SCHEDULE_CHANGE_REQUEST').destination,
      '/doctor/schedule/shifts?tab=requests',
    );
    expect(_item('3', entityType: 'SYSTEM').destination, isNull);
    expect(_item('4').asRead().isRead, isTrue);
  });

  test('đọc thông báo từ phản hồi máy chủ', () {
    final item = DoctorNotification.fromJson({
      'id': 'n',
      'type': 'APPOINTMENT_CANCELLED',
      'title': 'Lịch đã hủy',
      'body': 'x',
      'entityType': 'APPOINTMENT',
      'entityId': 'a9',
      'publishedAt': '2026-11-30T03:00:00.000Z',
      'readAt': '2026-11-30T04:00:00.000Z',
    });
    expect(item.isRead, isTrue);
    expect(item.destination, '/doctor/appointments/a9');
  });

  testWidgets('chạm thông báo: đánh dấu đã đọc và mở lịch hẹn', (tester) async {
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    final repository = _FakeRepository();
    await tester.pumpWidget(_app(repository));
    await tester.pumpAndSettle();
    expect(find.text('Có lịch hẹn mới 1'), findsOneWidget);
    expect(find.text('Chưa đọc (1)'), findsOneWidget);

    await tester.tap(find.text('Có lịch hẹn mới 1'));
    await tester.pumpAndSettle();
    expect(repository.read, {'1'});
    expect(find.text('Lịch e1'), findsOneWidget);
  });

  testWidgets('lọc chưa đọc và đọc tất cả', (tester) async {
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    final repository = _FakeRepository();
    await tester.pumpWidget(_app(repository));
    await tester.pumpAndSettle();

    await tester.tap(find.textContaining('Chưa đọc ('));
    await tester.pumpAndSettle();
    expect(repository.unreadOnlyCalls.last, isTrue);
    expect(find.text('Có lịch hẹn mới 2'), findsNothing);

    await tester.tap(find.text('Đọc tất cả'));
    await tester.pumpAndSettle();
    expect(repository.readAll, isTrue);
    expect(find.text('Đọc tất cả'), findsNothing);
  });
}
