import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/features/appointments/application/appointments_controller.dart';
import 'package:hospital_booking_mobile/features/appointments/presentation/appointments_screen.dart';
import 'package:hospital_booking_mobile/features/invoices/application/invoices_controller.dart';
import 'package:hospital_booking_mobile/features/invoices/presentation/invoices_screen.dart';
import 'package:hospital_booking_mobile/features/medical_records/application/medical_records_controller.dart';
import 'package:hospital_booking_mobile/features/medical_records/presentation/medical_records_screen.dart';
import 'package:hospital_booking_mobile/features/prescriptions/application/prescriptions_controller.dart';
import 'package:hospital_booking_mobile/features/prescriptions/presentation/prescriptions_screen.dart';

const _error = ApiException(
  kind: ApiErrorKind.server,
  message: 'Dịch vụ tạm thời gián đoạn',
);

class _Appointments extends AppointmentsController {
  @override
  AppointmentsState build() => const AppointmentsState(error: _error);
  @override
  Future<void> refresh() async {
    state = const AppointmentsState();
  }
}

class _Invoices extends InvoicesController {
  @override
  InvoicesState build() => const InvoicesState(error: _error);
  @override
  Future<void> refresh() async {
    state = const InvoicesState();
  }
}

class _Records extends MedicalRecordsController {
  @override
  MedicalRecordsState build() => const MedicalRecordsState(error: _error);
  @override
  Future<void> refresh() async {
    state = const MedicalRecordsState();
  }
}

class _Prescriptions extends PrescriptionsController {
  @override
  PrescriptionsState build() => const PrescriptionsState(error: _error);
  @override
  Future<void> refresh() async {
    state = const PrescriptionsState();
  }
}

void main() {
  final pages = [
    (
      path: '/appointments',
      screen: const AppointmentsScreen(),
      title: 'lịch hẹn',
      override: appointmentsControllerProvider.overrideWith(_Appointments.new),
    ),
    (
      path: '/invoices',
      screen: const InvoicesScreen(),
      title: 'hóa đơn',
      override: invoicesControllerProvider.overrideWith(_Invoices.new),
    ),
    (
      path: '/medical-records',
      screen: const MedicalRecordsScreen(),
      title: 'kết quả khám',
      override: medicalRecordsControllerProvider.overrideWith(_Records.new),
    ),
    (
      path: '/prescriptions',
      screen: const PrescriptionsScreen(),
      title: 'đơn thuốc',
      override: prescriptionsControllerProvider.overrideWith(
        _Prescriptions.new,
      ),
    ),
  ];
  for (final page in pages) {
    testWidgets(
      '${page.title}: tải lỗi có thể thử lại thay vì báo dữ liệu trống',
      (tester) async {
        await tester.binding.setSurfaceSize(const Size(390, 844));
        addTearDown(() => tester.binding.setSurfaceSize(null));
        final router = GoRouter(
          initialLocation: page.path,
          routes: [GoRoute(path: page.path, builder: (_, _) => page.screen)],
        );
        addTearDown(router.dispose);
        await tester.pumpWidget(
          ProviderScope(
            overrides: [page.override],
            child: MaterialApp.router(routerConfig: router),
          ),
        );
        await tester.pumpAndSettle();
        expect(find.text('Chưa tải được ${page.title}'), findsOneWidget);
        expect(find.text('Dịch vụ tạm thời gián đoạn'), findsOneWidget);
        expect(find.textContaining('Chưa có'), findsNothing);
        await tester.tap(find.text('Thử lại'));
        await tester.pumpAndSettle();
        expect(find.text('Chưa tải được ${page.title}'), findsNothing);
        expect(find.text('Dịch vụ tạm thời gián đoạn'), findsNothing);
        expect(tester.takeException(), isNull);
        await tester.pumpWidget(const SizedBox.shrink());
      },
    );
  }

  testWidgets('lỗi máy chủ có hành động thử lại ngay trên dải lỗi', (
    tester,
  ) async {
    var retries = 0;
    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          home: Scaffold(
            body: AppErrorBanner(error: _error, onRetry: () => retries += 1),
          ),
        ),
      ),
    );
    await tester.tap(find.text('Thử lại'));
    expect(retries, 1);
  });
}
