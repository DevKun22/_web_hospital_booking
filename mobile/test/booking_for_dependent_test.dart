import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/core/config/app_config.dart';
import 'package:hospital_booking_mobile/core/providers/app_providers.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_controller.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_state.dart';
import 'package:hospital_booking_mobile/features/auth/domain/patient_user.dart';
import 'package:hospital_booking_mobile/features/booking/application/booking_flow_controller.dart';
import 'package:hospital_booking_mobile/features/booking/application/booking_submission_controller.dart';
import 'package:hospital_booking_mobile/features/booking/data/pending_booking_store.dart';
import 'package:hospital_booking_mobile/features/booking/domain/booking_catalog.dart';
import 'package:hospital_booking_mobile/features/booking/domain/booking_submission.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/booking_patient_screen.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/widgets/booking_for_person.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/widgets/booking_person_picker.dart';
import 'package:hospital_booking_mobile/features/catalog/domain/catalog_entities.dart';
import 'package:hospital_booking_mobile/features/dependents/application/dependent_profiles_controller.dart';
import 'package:hospital_booking_mobile/features/dependents/domain/dependent_profile.dart';

const _child = DependentProfile(
  id: 'd2',
  fullName: 'Nguyễn Bé Mẫu',
  relationship: DependentRelationship.child,
  hasBhyt: false,
);

class _Auth extends AuthController {
  @override
  AuthState build() => const AuthState(
    status: AuthStatus.authenticated,
    user: PatientUser(
      id: 'p1',
      fullName: 'Nguyễn Thử Nghiệm',
      isEmailVerified: true,
    ),
  );
}

class _Dependents extends DependentProfilesController {
  @override
  DependentProfilesState build() =>
      const DependentProfilesState(items: [_child], loaded: true);

  @override
  Future<void> load({bool force = false}) async {}
}

class _NoPending implements PendingBookingStore {
  @override
  Future<PendingBooking?> read() async => null;
  @override
  Future<void> write(PendingBooking pending) async {}
  @override
  Future<void> clear() async {}
}

class _Flow extends BookingFlowController {
  @override
  BookingFlowState build() => const BookingFlowState(
    departments: [CatalogDepartment(id: 'k1', name: 'Nội')],
    doctors: [
      CatalogDoctor(
        id: 'b1',
        fullName: 'Bác sĩ Mẫu',
        departmentId: 'k1',
        departmentName: 'Nội',
        consultationFee: 200000,
      ),
    ],
    slots: [
      BookingSlot(
        id: 's1',
        date: '2030-01-02',
        startTime: '08:00',
        endTime: '08:30',
      ),
    ],
    selection: BookingSelection(
      departmentId: 'k1',
      doctorId: 'b1',
      date: '2030-01-02',
      slotId: 's1',
    ),
  );
}

Future<void> _pump(WidgetTester tester, Widget home) async {
  tester.view.physicalSize = const Size(1080, 6000);
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        appConfigProvider.overrideWithValue(
          AppConfig(
            environment: AppEnvironment.development,
            apiBaseUrl: 'https://example.test/api/v1',
            connectTimeout: const Duration(seconds: 1),
            receiveTimeout: const Duration(seconds: 1),
            enableNetworkLogs: false,
          ),
        ),
        pendingBookingStoreProvider.overrideWithValue(_NoPending()),
        authControllerProvider.overrideWith(_Auth.new),
        dependentProfilesControllerProvider.overrideWith(_Dependents.new),
        bookingFlowControllerProvider.overrideWith(_Flow.new),
      ],
      child: MaterialApp(home: home),
    ),
  );
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 50));
}

String? _selected(WidgetTester tester) => tester
    .widget<BookingPersonPicker>(find.byType(BookingPersonPicker))
    .selectedId;

void main() {
  testWidgets('mở từ người thân thì phiếu chọn sẵn đúng người đó', (
    tester,
  ) async {
    await _pump(tester, const BookingPatientScreen(dependentId: 'd2'));
    expect(_selected(tester), 'd2');
  });

  testWidgets('đặt lịch bình thường, hoặc người đã bị gỡ, thì là bản thân', (
    tester,
  ) async {
    await _pump(tester, const BookingPatientScreen());
    expect(_selected(tester), isNull);
    await _pump(
      tester,
      const BookingPatientScreen(key: ValueKey('gone'), dependentId: 'khac'),
    );
    expect(_selected(tester), isNull);
  });

  testWidgets('bước đầu nói rõ đang đặt cho ai và cho bỏ chọn', (tester) async {
    var cleared = false;
    await _pump(
      tester,
      Scaffold(
        body: BookingForPerson(
          dependentId: 'd2',
          onClear: () => cleared = true,
        ),
      ),
    );
    expect(find.text('Đặt lịch cho Nguyễn Bé Mẫu'), findsOneWidget);
    await tester.tap(find.byTooltip('Không đặt cho người này'));
    expect(cleared, isTrue);
  });
}
