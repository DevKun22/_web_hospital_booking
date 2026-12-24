import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/features/appointments/application/appointments_controller.dart';
import 'package:hospital_booking_mobile/features/appointments/domain/patient_appointment.dart';
import 'package:hospital_booking_mobile/features/appointments/presentation/appointments_screen.dart';

PatientAppointment _appointment({
  required String id,
  required PatientAppointmentStatus status,
  String date = '2030-01-02',
}) => PatientAppointment(
  id: id,
  bookingCode: 'HB-$id',
  appointmentDate: date,
  startTime: '09:00:00',
  endTime: '09:30:00',
  status: status,
  doctorName: 'BS. CKI Trần Minh',
  departmentName: 'Tim mạch',
  finalAmount: 250000,
);

class _LoadedAppointmentsController extends AppointmentsController {
  @override
  AppointmentsState build() => AppointmentsState(
    items: [
      _appointment(id: 'UPCOMING', status: PatientAppointmentStatus.confirmed),
      _appointment(
        id: 'HISTORY',
        status: PatientAppointmentStatus.cancelledByPatient,
      ),
    ],
    total: 2,
  );
}

class _PagedAppointmentsController extends AppointmentsController {
  _PagedAppointmentsController(this.lastDate);

  final String lastDate;

  @override
  AppointmentsState build() => AppointmentsState(
    items: [
      _appointment(id: 'UPCOMING', status: PatientAppointmentStatus.confirmed),
      _appointment(
        id: 'LAST',
        status: PatientAppointmentStatus.cancelledByPatient,
        date: lastDate,
      ),
    ],
    total: 40,
    hasNextPage: true,
  );
}

Future<void> _pumpPaged(WidgetTester tester, String lastDate) async {
  await tester.binding.setSurfaceSize(const Size(900, 1400));
  addTearDown(() => tester.binding.setSurfaceSize(null));
  final router = GoRouter(
    initialLocation: '/appointments',
    routes: [
      GoRoute(
        path: '/appointments',
        builder: (_, _) => const AppointmentsScreen(),
      ),
    ],
  );
  addTearDown(router.dispose);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        appointmentsControllerProvider.overrideWith(
          () => _PagedAppointmentsController(lastDate),
        ),
      ],
      child: MaterialApp.router(routerConfig: router),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('Sắp tới không mời xem thêm khi trang sau chỉ còn lịch cũ', (
    tester,
  ) async {
    await _pumpPaged(tester, '2020-01-02');

    expect(find.text('Xem thêm lịch khám'), findsNothing);

    await tester.tap(find.text('Đã qua'));
    await tester.pumpAndSettle();
    expect(find.text('Xem thêm lịch khám'), findsOneWidget);
  });

  testWidgets('Sắp tới vẫn mời xem thêm khi còn thể có lịch sắp tới', (
    tester,
  ) async {
    await _pumpPaged(tester, '2030-01-02');

    expect(find.text('Xem thêm lịch khám'), findsOneWidget);
  });

  testWidgets('shows upcoming appointments and can switch to history', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(900, 1400));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final router = GoRouter(
      initialLocation: '/appointments',
      routes: [
        GoRoute(
          path: '/appointments',
          builder: (_, _) => const AppointmentsScreen(),
          routes: [
            GoRoute(
              path: ':id',
              builder: (_, state) => Scaffold(
                body: Text('Chi tiết ${state.pathParameters['id']}'),
              ),
            ),
          ],
        ),
        GoRoute(
          path: '/booking',
          builder: (_, _) => const Scaffold(body: Text('Đặt lịch')),
        ),
      ],
    );
    addTearDown(router.dispose);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          appointmentsControllerProvider.overrideWith(
            _LoadedAppointmentsController.new,
          ),
        ],
        child: MaterialApp.router(routerConfig: router),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Đã xác nhận'), findsOneWidget);
    expect(find.textContaining('09:00 – 09:30'), findsOneWidget);
    expect(find.byKey(const Key('appointment-next-qr')), findsOneWidget);
    expect(find.text('Bạn đã hủy'), findsNothing);

    // Lịch đã hủy không lẫn trong "Đã qua" (giống web) mà nằm ở phần riêng.
    await tester.tap(find.text('Đã qua'));
    await tester.pumpAndSettle();
    expect(find.text('Bạn đã hủy'), findsNothing);
    expect(find.text('Chưa có lịch đã qua'), findsOneWidget);
    // Thẻ lịch sắp tới không chen vào phần không chứa lịch đó.
    expect(find.byKey(const Key('appointment-next-qr')), findsNothing);

    await tester.tap(find.text('Đã hủy, đổi'));
    await tester.pumpAndSettle();
    expect(find.text('Bạn đã hủy'), findsOneWidget);
    expect(find.byKey(const Key('appointment-next-qr')), findsNothing);
    expect(find.text('Đã xác nhận'), findsNothing);

    // Vuốt ngang sang tab sau (Tất cả).
    await tester.fling(find.text('Bạn đã hủy'), const Offset(-400, 0), 1500);
    await tester.pumpAndSettle();
    expect(find.text('Đã xác nhận'), findsOneWidget);
    expect(find.text('Bạn đã hủy'), findsOneWidget);
  });

  testWidgets('mở từ Kun với phần đã hủy thì vào thẳng phần đó', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(900, 1400));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final router = GoRouter(
      initialLocation: '/appointment-list?tab=cancelled',
      routes: [
        GoRoute(
          path: '/appointment-list',
          builder: (_, state) =>
              AppointmentsScreen(initialTab: state.uri.queryParameters['tab']),
        ),
      ],
    );
    addTearDown(router.dispose);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          appointmentsControllerProvider.overrideWith(
            _LoadedAppointmentsController.new,
          ),
        ],
        child: MaterialApp.router(routerConfig: router),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Bạn đã hủy'), findsOneWidget);
    expect(find.text('Đã xác nhận'), findsNothing);
  });

  testWidgets('không vỡ bố cục ở cỡ chữ lớn trên màn hẹp', (tester) async {
    await tester.binding.setSurfaceSize(const Size(360, 800));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final router = GoRouter(
      initialLocation: '/appointments',
      routes: [
        GoRoute(
          path: '/appointments',
          builder: (_, _) => const AppointmentsScreen(),
          routes: [
            GoRoute(
              path: ':id',
              builder: (_, state) => Scaffold(
                body: Text('Chi tiết ${state.pathParameters['id']}'),
              ),
            ),
          ],
        ),
        GoRoute(
          path: '/booking',
          builder: (_, _) => const Scaffold(body: Text('Đặt lịch')),
        ),
      ],
    );
    addTearDown(router.dispose);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          appointmentsControllerProvider.overrideWith(
            _LoadedAppointmentsController.new,
          ),
        ],
        child: MaterialApp.router(
          routerConfig: router,
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(
              context,
            ).copyWith(textScaler: const TextScaler.linear(2.0)),
            child: child!,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(find.byKey(const Key('appointment-next-qr')), findsOneWidget);
  });
}
