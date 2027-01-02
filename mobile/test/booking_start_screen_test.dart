import 'package:hospital_booking_mobile/features/catalog/domain/catalog_entities.dart';
import 'dart:ui' show Tristate;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/features/booking/application/booking_flow_controller.dart';
import 'package:hospital_booking_mobile/features/booking/application/booking_submission_controller.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_controller.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_state.dart';
import 'package:hospital_booking_mobile/features/booking/domain/booking_catalog.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/booking_start_screen.dart';
import 'package:hospital_booking_mobile/features/packages/domain/medical_package.dart';

String _tomorrowInVietnam() {
  final now = DateTime.now().toUtc().add(const Duration(hours: 7));
  final date = DateTime(
    now.year,
    now.month,
    now.day,
  ).add(const Duration(days: 1));
  return '${date.year.toString().padLeft(4, '0')}-'
      '${date.month.toString().padLeft(2, '0')}-'
      '${date.day.toString().padLeft(2, '0')}';
}

class _LoadedBookingFlowController extends BookingFlowController {
  @override
  BookingFlowState build() {
    final date = _tomorrowInVietnam();
    return BookingFlowState(
      departments: const [
        CatalogDepartment(id: 'department-1', name: 'Tim mạch'),
      ],
      doctors: const [
        CatalogDoctor(
          id: 'doctor-1',
          fullName: 'Nguyễn Văn An',
          departmentId: 'department-1',
          departmentName: 'Tim mạch',
          consultationFee: 250000,
          title: 'BS. CKI',
          experience: 12,
        ),
      ],
      slots: [
        BookingSlot(
          id: 'slot-1',
          date: date,
          startTime: '09:00',
          endTime: '09:30',
        ),
      ],
      selection: BookingSelection(
        departmentId: 'department-1',
        doctorId: 'doctor-1',
        date: date,
        slotId: 'slot-1',
      ),
    );
  }
}

class _PackageBookingFlowController extends BookingFlowController {
  @override
  BookingFlowState build() {
    final date = _tomorrowInVietnam();
    return BookingFlowState(
      departments: const [
        CatalogDepartment(id: 'department-1', name: 'Tim mạch'),
      ],
      doctors: const [
        CatalogDoctor(
          id: 'doctor-1',
          fullName: 'Nguyễn Văn An',
          departmentId: 'department-1',
          departmentName: 'Tim mạch',
          consultationFee: 250000,
        ),
      ],
      packages: const [
        MedicalPackage(
          id: 'package-1',
          name: 'Gói tim mạch',
          slug: 'goi-tim-mach',
          departmentId: 'department-1',
          departmentName: 'Tim mạch',
          basePrice: 800000,
          serviceFee: 50000,
          includedItemsTotal: 800000,
          finalPrice: 850000,
          isPopular: true,
          isBhytSupport: true,
        ),
      ],
      slots: [
        BookingSlot(
          id: 'slot-1',
          date: date,
          startTime: '09:00',
          endTime: '09:30',
        ),
      ],
      selection: BookingSelection(
        serviceMode: BookingServiceMode.package,
        packageId: 'package-1',
        departmentId: 'department-1',
        doctorId: 'doctor-1',
        date: date,
        slotId: 'slot-1',
      ),
    );
  }
}

class _RecordingBookingFlowController extends BookingFlowController {
  _RecordingBookingFlowController({this.kunResult});

  final SelectedSlotValidation? kunResult;
  final appliedDepartments = <String?>[];

  @override
  BookingFlowState build() => const BookingFlowState(
    departments: [
      CatalogDepartment(id: 'department-1', name: 'Tim mạch'),
      CatalogDepartment(id: 'department-2', name: 'Khoa nhi'),
    ],
  );

  @override
  Future<void> applyPreset({
    String? packageId,
    String? departmentId,
    String? doctorId,
    String? date,
    String? timeSlotId,
    bool browseSlots = false,
    void Function(SelectedSlotValidation)? onKunSlotChecked,
  }) async {
    appliedDepartments.add(departmentId);
    if (kunResult case final result?) onKunSlotChecked?.call(result);
  }
}

class _GuestAuthController extends AuthController {
  @override
  AuthState build() => const AuthState.unauthenticated();
}

class _ReadyBookingSubmissionController extends BookingSubmissionController {
  @override
  BookingSubmissionState build() => const BookingSubmissionState.idle();
}

void main() {
  for (final result in [
    SelectedSlotValidation.available,
    SelectedSlotValidation.unavailable,
  ]) {
    testWidgets('tiếp tục từ Kun đến đúng bước khi giờ ${result.name}', (
      tester,
    ) async {
      final router = GoRouter(
        initialLocation: '/booking',
        routes: [
          GoRoute(
            path: '/booking',
            builder: (_, _) => const BookingStartScreen(continueKun: true),
          ),
          GoRoute(
            path: '/booking/patient',
            builder: (_, _) =>
                const Scaffold(body: Text('Nhập thông tin khám')),
          ),
        ],
      );
      addTearDown(router.dispose);
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authControllerProvider.overrideWith(_GuestAuthController.new),
            bookingSubmissionControllerProvider.overrideWith(
              _ReadyBookingSubmissionController.new,
            ),
            bookingFlowControllerProvider.overrideWith(
              () => _RecordingBookingFlowController(kunResult: result),
            ),
          ],
          child: MaterialApp.router(routerConfig: router),
        ),
      );
      await tester.pumpAndSettle();
      if (result == SelectedSlotValidation.available) {
        expect(find.text('Nhập thông tin khám'), findsOneWidget);
      } else {
        expect(find.text('Nhập thông tin khám'), findsNothing);
        expect(
          find.textContaining('Giờ đã chọn trong Kun không còn khả dụng'),
          findsOneWidget,
        );
      }
    });
  }

  testWidgets('renders a complete server-backed booking selection', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(800, 2400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authControllerProvider.overrideWith(_GuestAuthController.new),
          bookingFlowControllerProvider.overrideWith(
            _LoadedBookingFlowController.new,
          ),
        ],
        child: const MaterialApp(home: BookingStartScreen()),
      ),
    );

    expect(find.byKey(const ValueKey('booking-choice')), findsOneWidget);
    expect(find.byKey(const ValueKey('booking-pick-doctor')), findsNothing);
    expect(find.byKey(const ValueKey('booking-pick-date')), findsOneWidget);
    expect(find.textContaining('Giờ trống ngày'), findsOneWidget);
    expect(find.byKey(const Key('booking-seat-line')), findsOneWidget);
    expect(
      find.byKey(ValueKey('booking-day-${_tomorrowInVietnam()}')),
      findsOneWidget,
    );
    expect(find.text('BS. CKI Nguyễn Văn An'), findsWidgets);
    expect(find.text('09:00'), findsWidgets);
    expect(find.byKey(const Key('booking-sticky-continue')), findsOneWidget);

    final slotSemantics = tester.getSemantics(
      find.byKey(const ValueKey('booking-slot-slot-1')),
    );
    expect(
      slotSemantics.getSemanticsData().flagsCollection.isSelected,
      Tristate.isTrue,
    );

    await tester.tap(find.text('Đổi'));
    await tester.pump();
    expect(find.byKey(const ValueKey('booking-pick-doctor')), findsOneWidget);
    expect(find.byKey(const ValueKey('booking-choice')), findsNothing);
  });

  testWidgets('renders package mode with locked department and package price', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(800, 3200);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authControllerProvider.overrideWith(_GuestAuthController.new),
          bookingFlowControllerProvider.overrideWith(
            _PackageBookingFlowController.new,
          ),
        ],
        child: const MaterialApp(home: BookingStartScreen()),
      ),
    );

    expect(find.text('Gói tim mạch'), findsWidgets);
    expect(find.text('850.000 đ'), findsWidgets);
    await tester.tap(find.text('Đổi'));
    await tester.pump();
    expect(find.text('Khám theo gói'), findsOneWidget);
    expect(find.byKey(const ValueKey('booking-pick-package')), findsOneWidget);
    expect(find.byKey(const Key('booking-sticky-continue')), findsOneWidget);
  });

  testWidgets('reapplies route preset when booking query changes', (
    tester,
  ) async {
    final container = ProviderContainer(
      overrides: [
        authControllerProvider.overrideWith(_GuestAuthController.new),
        bookingFlowControllerProvider.overrideWith(
          _RecordingBookingFlowController.new,
        ),
      ],
    );
    addTearDown(container.dispose);

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: const MaterialApp(
          home: BookingStartScreen(
            key: ValueKey('booking'),
            departmentId: 'department-1',
          ),
        ),
      ),
    );
    await tester.pump();

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: const MaterialApp(
          home: BookingStartScreen(
            key: ValueKey('booking'),
            departmentId: 'department-2',
          ),
        ),
      ),
    );
    await tester.pump();

    final controller =
        container.read(bookingFlowControllerProvider.notifier)
            as _RecordingBookingFlowController;
    expect(controller.appliedDepartments, ['department-1', 'department-2']);
  });
}
