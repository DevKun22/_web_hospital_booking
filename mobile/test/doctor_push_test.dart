import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/paging/catalog_page.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_appointments_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_auth_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_notifications_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_push_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_workspace_provider.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_appointments_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_notifications_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_push_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_workspace_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_appointment.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_notification.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_session.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_workspace.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_shell.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_push_card.dart';
import 'package:hospital_booking_mobile/features/notifications/data/push_messaging_gateway.dart';
import 'package:hospital_booking_mobile/features/notifications/domain/push_message.dart';
import 'package:hospital_booking_mobile/features/notifications/domain/push_permission_status.dart';

class _Gateway implements PushMessagingGateway {
  final tokens = StreamController<String>.broadcast();
  final foreground = StreamController<PushMessage>.broadcast();
  final opened = StreamController<PushMessage>.broadcast();

  PushPermissionStatus permission = PushPermissionStatus.notDetermined;
  PushPermissionStatus afterRequest = PushPermissionStatus.authorized;
  int requests = 0;
  int settingsOpened = 0;
  String? token = 'fcm-doctor-token-00000001';
  PushMessage? initial;

  @override
  Future<PushPermissionStatus> permissionStatus() async => permission;

  @override
  Future<PushPermissionStatus> requestPermission() async {
    requests += 1;
    return permission = afterRequest;
  }

  @override
  Future<String?> getToken() async => token;

  @override
  Future<void> deleteToken() async => token = null;

  @override
  Future<bool> openNotificationSettings() async {
    settingsOpened += 1;
    return true;
  }

  @override
  Future<PushMessage?> getInitialMessage() async => initial;

  @override
  Stream<String> get tokenRefreshes => tokens.stream;

  @override
  Stream<PushMessage> get foregroundMessages => foreground.stream;

  @override
  Stream<PushMessage> get openedMessages => opened.stream;
}

class _PushRepository extends DoctorPushRepository {
  _PushRepository() : super(Dio());

  final registered = <String>[];

  @override
  Future<void> register({
    required String token,
    required String platform,
    String? appVersion,
  }) async => registered.add(token);
}

class _Auth extends DoctorAuthController {
  @override
  DoctorAuthState build() => const DoctorAuthState(
    status: DoctorAuthStatus.authenticated,
    user: DoctorUser(id: 'd1', fullName: 'Bác sĩ'),
  );
}

class _Appointments extends DoctorAppointmentsRepository {
  _Appointments() : super(Dio());

  int loads = 0;

  @override
  Future<CatalogPage<DoctorAppointment>> fetchPage({
    required DoctorAppointmentView view,
    String? search,
    int page = 1,
    int limit = 20,
    CancelToken? cancelToken,
  }) async {
    loads += 1;
    return const CatalogPage(
      items: [],
      page: 1,
      limit: 20,
      total: 0,
      totalPages: 0,
    );
  }
}

class _Notifications extends DoctorNotificationsRepository {
  _Notifications() : super(Dio());

  int unreadReads = 0;

  @override
  Future<int> unreadCount() async {
    unreadReads += 1;
    return 0;
  }

  @override
  Future<CatalogPage<DoctorNotification>> fetchPage({
    bool unreadOnly = false,
    int page = 1,
    int limit = 20,
    CancelToken? cancelToken,
  }) async =>
      const CatalogPage(items: [], page: 1, limit: 20, total: 0, totalPages: 0);
}

class _Workspace extends DoctorWorkspaceRepository {
  _Workspace() : super(Dio());

  @override
  Future<DoctorWorkspace> fetch(String date) async =>
      const DoctorWorkspace(today: [], overdueCount: 0, draftRecordCount: 0);
}

class _Setup {
  _Setup() {
    container = ProviderContainer(
      overrides: [
        pushMessagingGatewayProvider.overrideWithValue(gateway),
        doctorPushRepositoryProvider.overrideWithValue(repository),
        doctorAuthControllerProvider.overrideWith(_Auth.new),
        doctorAppointmentsRepositoryProvider.overrideWithValue(appointments),
        doctorNotificationsRepositoryProvider.overrideWithValue(notifications),
        doctorWorkspaceRepositoryProvider.overrideWithValue(_Workspace()),
      ],
    );
    addTearDown(container.dispose);
  }

  final gateway = _Gateway();
  final repository = _PushRepository();
  final appointments = _Appointments();
  final notifications = _Notifications();
  late final ProviderContainer container;

  DoctorPushState get state => container.read(doctorPushControllerProvider);

  /// Tạo bộ điều khiển rồi đợi khởi tạo chạy xong.
  Future<void> start() async {
    container.listen(doctorPushControllerProvider, (_, _) {});
    await Future<void>.delayed(const Duration(milliseconds: 20));
  }
}

PushMessage _message({
  String audience = 'staff',
  String entityType = 'APPOINTMENT',
  String entityId = 'a1',
}) => PushMessage(
  messageId: 'm',
  data: {'audience': audience, 'entityType': entityType, 'entityId': entityId},
);

void main() {
  test(
    'đích mở của thông báo theo loại thực thể, dùng chung hộp thư và push',
    () {
      expect(
        DoctorNotification.destinationOf(
          entityType: 'appointment',
          entityId: 'a 1',
        ),
        '/doctor/appointments/a%201',
      );
      expect(
        DoctorNotification.destinationOf(
          entityType: 'SCHEDULE_CHANGE_REQUEST',
          entityId: 'r1',
        ),
        '/doctor/schedule/shifts?tab=requests',
      );
      expect(
        DoctorNotification.destinationOf(entityType: 'SYSTEM', entityId: 'x'),
        isNull,
      );
      expect(
        DoctorNotification.destinationOf(
          entityType: 'APPOINTMENT',
          entityId: ' ',
        ),
        isNull,
      );
    },
  );

  test('push nội bộ được nhận diện theo audience', () {
    expect(_message().isStaffAudience, isTrue);
    expect(_message(audience: 'patient').isStaffAudience, isFalse);
    expect(const PushMessage(messageId: 'm').isStaffAudience, isFalse);
  });

  test(
    'chưa hỏi quyền thì hỏi một lần rồi đăng ký token vào phiên bác sĩ',
    () async {
      final setup = _Setup();
      await setup.start();
      expect(setup.gateway.requests, 1);
      expect(setup.state.isAllowed, isTrue);
      expect(setup.state.isRegistered, isTrue);
      expect(setup.repository.registered, ['fcm-doctor-token-00000001']);

      setup.gateway.tokens.add('fcm-doctor-token-00000002');
      await Future<void>.delayed(const Duration(milliseconds: 20));
      expect(setup.repository.registered.last, 'fcm-doctor-token-00000002');
    },
  );

  test('đã từ chối quyền thì không hỏi lại và không đăng ký', () async {
    final setup = _Setup();
    setup.gateway.permission = PushPermissionStatus.denied;
    await setup.start();
    expect(setup.gateway.requests, 0);
    expect(setup.state.isRegistered, isFalse);
    expect(setup.repository.registered, isEmpty);
  });

  test(
    'push nội bộ lúc app mở làm mới dữ liệu, push của người khám bị bỏ qua',
    () async {
      final setup = _Setup();
      await setup.start();
      // Mồi các bộ điều khiển để thấy số lần nạp.
      await setup.container.read(doctorUnreadCountProvider.future);
      await setup.container
          .read(doctorAppointmentsControllerProvider.notifier)
          .load();
      final before = setup.notifications.unreadReads;
      final loadsBefore = setup.appointments.loads;

      setup.gateway.foreground.add(_message(audience: 'patient'));
      await Future<void>.delayed(const Duration(milliseconds: 20));
      expect(setup.appointments.loads, loadsBefore);

      setup.gateway.foreground.add(_message());
      await Future<void>.delayed(const Duration(milliseconds: 50));
      expect(setup.appointments.loads, greaterThan(loadsBefore));
      await setup.container.read(doctorUnreadCountProvider.future);
      expect(setup.notifications.unreadReads, greaterThan(before));
    },
  );

  test(
    'chạm vào push mở đúng lịch hẹn, push không rõ thì mở hộp thư',
    () async {
      final setup = _Setup();
      await setup.start();
      setup.gateway.opened.add(_message());
      await Future<void>.delayed(const Duration(milliseconds: 20));
      expect(setup.state.navigationDestination, '/doctor/appointments/a1');
      final event = setup.state.messageEvent;

      setup.container
          .read(doctorPushControllerProvider.notifier)
          .acknowledgeNavigation();
      expect(setup.state.navigationDestination, isNull);

      setup.gateway.opened.add(_message(entityType: 'OTHER'));
      await Future<void>.delayed(const Duration(milliseconds: 20));
      expect(setup.state.navigationDestination, '/doctor/notifications');
      expect(setup.state.messageEvent, greaterThan(event));

      setup.gateway.opened.add(_message(audience: 'patient'));
      await Future<void>.delayed(const Duration(milliseconds: 20));
      expect(setup.state.messageEvent, greaterThan(event));
    },
  );

  testWidgets('mở lại app: rời lâu thì tải lại, rời chốc lát thì không', (
    tester,
  ) async {
    final setup = _Setup();
    final router = GoRouter(
      initialLocation: '/0',
      routes: [
        StatefulShellRoute.indexedStack(
          builder: (_, _, shell) => DoctorShell(navigationShell: shell),
          branches: [
            for (var i = 0; i < 4; i++)
              StatefulShellBranch(
                routes: [
                  GoRoute(path: '/$i', builder: (_, _) => const SizedBox()),
                ],
              ),
          ],
        ),
      ],
    );
    addTearDown(router.dispose);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: setup.container,
        child: MaterialApp.router(routerConfig: router),
      ),
    );
    await setup.container
        .read(doctorAppointmentsControllerProvider.notifier)
        .load();
    final loads = setup.appointments.loads;

    Future<void> leave(Duration away) async {
      tester.binding
        ..handleAppLifecycleStateChanged(AppLifecycleState.inactive)
        ..handleAppLifecycleStateChanged(AppLifecycleState.hidden);
      final shell = tester.state<DoctorShellState>(find.byType(DoctorShell));
      shell.hiddenAt = DateTime.now().subtract(away);
      tester.binding
        ..handleAppLifecycleStateChanged(AppLifecycleState.inactive)
        ..handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pump(const Duration(milliseconds: 50));
    }

    await leave(const Duration(seconds: 5));
    expect(setup.appointments.loads, loads);
    await leave(const Duration(minutes: 5));
    expect(setup.appointments.loads, loads + 1);
    await tester.pumpWidget(const SizedBox());
  });

  test('app mở từ push khi đã đóng: mở đúng màn của push nội bộ', () async {
    final setup = _Setup();
    setup.gateway.initial = _message(entityId: 'a9');
    await setup.start();
    expect(setup.state.navigationDestination, '/doctor/appointments/a9');
  });

  testWidgets('thẻ thông báo đẩy: đang tắt thì mở Cài đặt, chưa hỏi thì bật', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    final setup = _Setup();
    setup.gateway.permission = PushPermissionStatus.denied;
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: setup.container,
        child: MaterialApp(
          theme: AppTheme.light,
          home: const Scaffold(body: DoctorPushCard()),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Mở Cài đặt'), findsOneWidget);
    await tester.tap(find.byKey(const Key('doctor-push-action')));
    await tester.pumpAndSettle();
    expect(setup.gateway.settingsOpened, 1);

    // Bác sĩ bật quyền trong Cài đặt rồi quay lại: thẻ kiểm tra lại và đăng ký.
    setup.gateway.permission = PushPermissionStatus.authorized;
    await setup.container
        .read(doctorPushControllerProvider.notifier)
        .refreshPermission();
    await tester.pumpAndSettle();
    expect(find.textContaining('Đang bật'), findsOneWidget);
    expect(setup.repository.registered, isNotEmpty);
  });
}
