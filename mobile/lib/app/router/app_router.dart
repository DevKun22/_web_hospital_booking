import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/app/router/support_routes.dart';
import 'package:hospital_booking_mobile/app/navigation/main_navigation_shell.dart';
import 'package:hospital_booking_mobile/app/router/route_guard.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:hospital_booking_mobile/features/appointments/presentation/appointment_detail_screen.dart';
import 'package:hospital_booking_mobile/features/appointments/presentation/appointments_screen.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/booking_start_screen.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/booking_patient_screen.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/booking_success_screen.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/booking_verify_otp_screen.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/department_detail_screen.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/department_list_screen.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/doctor_detail_screen.dart';
import 'package:hospital_booking_mobile/features/chatbot/presentation/chatbot_screen.dart';
import 'package:hospital_booking_mobile/features/catalog/presentation/doctor_list_screen.dart';
import 'package:hospital_booking_mobile/features/catalog/presentation/package_list_screen.dart';
import 'package:hospital_booking_mobile/features/dependents/presentation/dependent_detail_screen.dart';
import 'package:hospital_booking_mobile/features/dependents/presentation/dependent_add_screen.dart';
import 'package:hospital_booking_mobile/features/dependents/presentation/dependents_screen.dart';
import 'package:hospital_booking_mobile/features/articles/presentation/article_detail_screen.dart';
import 'package:hospital_booking_mobile/features/articles/presentation/articles_screen.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_controller.dart';
import 'package:hospital_booking_mobile/features/auth/presentation/login_screen.dart';
import 'package:hospital_booking_mobile/features/auth/presentation/auth_gate.dart';
import 'package:hospital_booking_mobile/features/home/presentation/home_screen.dart';
import 'package:hospital_booking_mobile/features/invoices/presentation/invoice_detail_screen.dart';
import 'package:hospital_booking_mobile/features/invoices/presentation/invoices_screen.dart';
import 'package:hospital_booking_mobile/features/medical_records/presentation/medical_document_screen.dart';
import 'package:hospital_booking_mobile/features/medical_records/presentation/medical_record_detail_screen.dart';
import 'package:hospital_booking_mobile/features/medical_records/presentation/medical_records_screen.dart';
import 'package:hospital_booking_mobile/features/notifications/presentation/notifications_screen.dart';
import 'package:hospital_booking_mobile/features/notifications/presentation/notification_preferences_screen.dart';
import 'package:hospital_booking_mobile/features/notifications/domain/patient_notification.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_auth_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_account_screen.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_appointment_detail_screen.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_appointments_screen.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_schedule.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_change_password_screen.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_change_request_screen.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_gate.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_notifications_screen.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_schedule_screen.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_forgot_password_screen.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_login_screen.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_record.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_lab_file_screen.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_lab_form_screen.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_prescription_item_screen.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_prescription_screen.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_previous_records_screen.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_record_edit_screen.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_records_screen.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_shell.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_shifts_screen.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/doctor_time_off_screen.dart';
import 'package:hospital_booking_mobile/features/onboarding/presentation/first_run_gate.dart';
import 'package:hospital_booking_mobile/features/packages/presentation/package_detail_screen.dart';
import 'package:hospital_booking_mobile/features/profile/presentation/account_deletion_screen.dart';
import 'package:hospital_booking_mobile/features/profile/presentation/profile_screen.dart';
import 'package:hospital_booking_mobile/features/profile/presentation/profile_health_screen.dart';
import 'package:hospital_booking_mobile/features/profile/presentation/profile_personal_screen.dart';
import 'package:hospital_booking_mobile/features/prescriptions/presentation/prescription_detail_screen.dart';
import 'package:hospital_booking_mobile/features/prescriptions/presentation/prescriptions_screen.dart';
import 'package:hospital_booking_mobile/features/services/presentation/services_hub_screen.dart';

final appRouterProvider = Provider<GoRouter>((ref) {
  final refresh = ValueNotifier<int>(0);
  final mainNavigationHistory = MainNavigationHistoryController();
  ref.listen(
    authControllerProvider.select(
      (state) => (state.status, state.challenge != null),
    ),
    (_, _) => refresh.value += 1,
  );
  ref.listen(
    doctorAuthControllerProvider.select((state) => state.status),
    (_, _) => refresh.value += 1,
  );

  final router = GoRouter(
    initialLocation: '/home',
    refreshListenable: refresh,
    redirect: (context, routeState) {
      final auth = ref.read(authControllerProvider);
      final location = routeState.matchedLocation;
      final doctorRedirect = resolveDoctorRedirect(
        doctorStatus: ref.read(doctorAuthControllerProvider).status,
        patientStatus: auth.status,
        location: location,
      );
      if (doctorRedirect != null) return doctorRedirect;
      if (isDoctorAreaLocation(location)) return null;
      final returnTo = routeState.uri.queryParameters['from'] ?? auth.returnTo;
      return resolveAppRedirect(
        authStatus: auth.status,
        location: location,
        returnTo: returnTo,
      );
    },
    routes: [
      GoRoute(
        path: '/login',
        builder: (_, state) => LoginScreen(
          returnTo: safeReturnLocation(state.uri.queryParameters['from']),
        ),
      ),
      GoRoute(
        path: '/doctor/schedule/request',
        builder: (_, state) => DoctorGate(
          child: DoctorChangeRequestScreen(
            shiftId: state.uri.queryParameters['shift'],
            initialType: ScheduleChangeType.values
                .where((t) => t.name == state.uri.queryParameters['type'])
                .firstOrNull,
          ),
        ),
      ),
      GoRoute(
        path: '/doctor/schedule/shifts',
        builder: (_, state) => DoctorGate(
          child: DoctorShiftsScreen(
            initialPage: state.uri.queryParameters['tab'] == 'requests'
                ? DoctorSchedulePage.requests
                : DoctorSchedulePage.shifts,
          ),
        ),
      ),
      GoRoute(
        path: '/doctor/schedule/time-off',
        builder: (_, _) => const DoctorGate(child: DoctorTimeOffScreen()),
      ),
      GoRoute(
        path: '/doctor/account/password',
        builder: (_, _) =>
            const DoctorGate(child: DoctorChangePasswordScreen()),
      ),
      GoRoute(
        path: '/doctor/appointments/:id',
        builder: (_, state) => DoctorGate(
          child: DoctorAppointmentDetailScreen(
            appointmentId: state.pathParameters['id']!,
          ),
        ),
      ),
      GoRoute(
        path: '/doctor/records/:id/history',
        builder: (_, state) => DoctorGate(
          child: DoctorPreviousRecordsScreen(
            recordId: state.pathParameters['id']!,
          ),
        ),
      ),
      GoRoute(
        path: '/doctor/records/:id/edit',
        builder: (_, state) => DoctorGate(
          child: DoctorRecordEditScreen(recordId: state.pathParameters['id']!),
        ),
      ),
      GoRoute(
        path: '/doctor/records/:id/lab',
        builder: (_, state) => DoctorGate(
          child: DoctorLabFormScreen(
            recordId: state.pathParameters['id']!,
            lab: state.extra as DoctorLabResult?,
          ),
        ),
      ),
      GoRoute(
        path: '/doctor/records/:id/file',
        builder: (_, state) => DoctorGate(
          child: DoctorLabFileScreen(recordId: state.pathParameters['id']!),
        ),
      ),
      GoRoute(
        path: '/doctor/records/:id/lab/:labId/file',
        builder: (_, state) => DoctorGate(
          child: DoctorLabFileScreen(
            recordId: state.pathParameters['id']!,
            labId: state.pathParameters['labId']!,
            version: state.extra as String?,
          ),
        ),
      ),
      GoRoute(
        path: '/doctor/records/:id/prescriptions/:pid',
        builder: (_, state) => DoctorGate(
          child: DoctorPrescriptionScreen(
            recordId: state.pathParameters['id']!,
            prescriptionId: state.pathParameters['pid']!,
          ),
        ),
      ),
      GoRoute(
        path: '/doctor/records/:id/prescriptions/:pid/item',
        builder: (_, state) => DoctorGate(
          child: DoctorPrescriptionItemScreen(
            recordId: state.pathParameters['id']!,
            prescriptionId: state.pathParameters['pid']!,
            item: state.extra as DoctorPrescriptionItem?,
          ),
        ),
      ),
      GoRoute(
        path: '/doctor/notifications',
        builder: (_, _) => const DoctorGate(child: DoctorNotificationsScreen()),
      ),
      GoRoute(
        path: '/doctor/login',
        builder: (_, _) => const DoctorLoginScreen(),
      ),
      GoRoute(
        path: '/doctor/forgot-password',
        builder: (_, _) => const DoctorForgotPasswordScreen(),
      ),
      StatefulShellRoute.indexedStack(
        builder: (_, _, navigationShell) =>
            DoctorShell(navigationShell: navigationShell),
        branches: [
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/doctor',
                builder: (_, _) =>
                    const DoctorGate(child: DoctorAppointmentsScreen()),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/doctor/records',
                builder: (_, _) =>
                    const DoctorGate(child: DoctorRecordsScreen()),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/doctor/schedule',
                builder: (_, _) =>
                    const DoctorGate(child: DoctorScheduleScreen()),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/doctor/account',
                builder: (_, _) =>
                    const DoctorGate(child: DoctorAccountScreen()),
              ),
            ],
          ),
        ],
      ),
      StatefulShellRoute.indexedStack(
        builder: (_, _, navigationShell) => MainNavigationShell(
          navigationShell: navigationShell,
          historyController: mainNavigationHistory,
        ),
        branches: [
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/home',
                builder: (_, _) => MainBranchBackScope(
                  controller: mainNavigationHistory,
                  child: const FirstRunGate(child: HomeScreen()),
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/services',
                builder: (_, _) => MainBranchBackScope(
                  controller: mainNavigationHistory,
                  child: const ServicesHubScreen(),
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/booking',
                pageBuilder: (_, state) => NoTransitionPage<void>(
                  // Query parameters describe an explicit booking intent.
                  // Include them in the page identity so an already-mounted
                  // StatefulShell branch cannot retain an older draft.
                  key: ValueKey(state.uri.toString()),
                  child: MainBranchBackScope(
                    controller: mainNavigationHistory,
                    child: BookingStartScreen(
                      packageId: state.uri.queryParameters['packageId'],
                      departmentId: state.uri.queryParameters['departmentId'],
                      doctorId: state.uri.queryParameters['doctorId'],
                      date: state.uri.queryParameters['date'],
                      timeSlotId: state.uri.queryParameters['timeSlotId'],
                      timePeriod: state.uri.queryParameters['timePeriod'],
                      dependentId: state.uri.queryParameters['dependentId'],
                      browseSlots:
                          state.uri.queryParameters['browseSlots'] == '1',
                      continueKun:
                          state.uri.queryParameters['continueKun'] == '1',
                      returnTo:
                          safeReturnLocation(
                            state.uri.queryParameters['returnTo'],
                          ) ??
                          (state.uri.queryParameters['origin'] == 'chatbot'
                              ? '/chatbot'
                              : null),
                    ),
                  ),
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/appointments',
                builder: (_, _) => MainBranchBackScope(
                  controller: mainNavigationHistory,
                  child: const AuthGate(
                    title: 'lịch hẹn',
                    child: AppointmentsScreen(),
                  ),
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/profile',
                builder: (_, _) => MainBranchBackScope(
                  controller: mainNavigationHistory,
                  child: const AuthGate(
                    title: 'tài khoản',
                    child: ProfileScreen(),
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
      GoRoute(
        path: '/notification-settings',
        builder: (_, _) => const AuthGate(
          title: 'tùy chọn thông báo',
          child: NotificationPreferencesScreen(),
        ),
      ),
      GoRoute(
        path: '/notifications',
        builder: (_, _) => const AppRouteBackScope(
          fallbackLocation: '/home',
          child: AuthGate(title: 'thông báo', child: NotificationsScreen()),
        ),
      ),
      ...supportRoutes,
      GoRoute(
        path: '/departments',
        builder: (_, _) => const DepartmentListScreen(),
      ),
      GoRoute(
        path: '/articles',
        builder: (_, state) => ArticlesScreen(
          initialCategory: state.uri.queryParameters['category'],
        ),
      ),
      GoRoute(
        path: '/articles/:slug',
        builder: (_, state) =>
            ArticleDetailScreen(slug: state.pathParameters['slug']!),
      ),
      GoRoute(
        path: '/doctors',
        builder: (_, state) => DoctorListScreen(
          initialDepartmentId: state.uri.queryParameters['departmentId'],
          initialSearch: state.uri.queryParameters['search'],
        ),
      ),
      GoRoute(
        path: '/packages',
        builder: (_, state) => PackageListScreen(
          initialSearch: state.uri.queryParameters['search'],
        ),
      ),
      GoRoute(
        path: '/departments/:departmentId',
        builder: (_, state) => DepartmentDetailScreen(
          departmentId: state.pathParameters['departmentId']!,
        ),
      ),
      GoRoute(
        path: '/doctors/:doctorId',
        builder: (_, state) =>
            DoctorDetailScreen(doctorId: state.pathParameters['doctorId']!),
      ),
      GoRoute(
        path: '/packages/:slug',
        builder: (_, state) =>
            PackageDetailScreen(slug: state.pathParameters['slug']!),
      ),
      GoRoute(
        path: '/booking/patient',
        builder: (_, state) => BookingPatientScreen(
          dependentId: state.uri.queryParameters['dependentId'],
        ),
      ),
      GoRoute(
        path: '/booking/verify',
        builder: (_, _) => const BookingVerifyOtpScreen(),
      ),
      GoRoute(
        path: '/booking/success',
        builder: (_, _) => const BookingSuccessScreen(),
      ),
      GoRoute(
        path: '/chatbot',
        builder: (_, state) => ChatbotScreen(
          initialPrompt: state.uri.queryParameters['prompt'],
          summarizeSlug: state.uri.queryParameters['article'],
        ),
      ),
      GoRoute(
        // Danh sách lịch hẹn mở chồng lên màn đang xem (từ thông báo, từ Kun), khác tab Lịch hẹn ở thanh dưới.
        path: '/appointment-list',
        builder: (_, state) => AppRouteBackScope(
          fallbackLocation: '/home',
          child: AuthGate(
            title: 'lịch hẹn',
            child: AppointmentsScreen(
              initialTab: state.uri.queryParameters['tab'],
            ),
          ),
        ),
      ),
      GoRoute(
        path: '/appointments/:appointmentId',
        builder: (_, state) => AuthGate(
          title: 'lịch hẹn',
          child: AppointmentDetailScreen(
            appointmentId: state.pathParameters['appointmentId']!,
            notificationType:
                state.uri.queryParameters['origin'] == 'notification'
                ? PatientNotificationType.fromApi(
                    state.uri.queryParameters['notificationType'],
                  )
                : null,
            notificationPublishedAt:
                state.uri.queryParameters['origin'] == 'notification'
                ? DateTime.tryParse(
                    state.uri.queryParameters['notificationAt'] ?? '',
                  )?.toLocal()
                : null,
          ),
        ),
      ),
      GoRoute(
        path: '/medical-records',
        builder: (_, _) => const AuthGate(
          title: 'kết quả khám',
          child: MedicalRecordsScreen(),
        ),
        routes: [
          GoRoute(
            path: ':recordId',
            builder: (_, state) => AuthGate(
              title: 'kết quả khám',
              child: MedicalRecordDetailScreen(
                recordId: state.pathParameters['recordId']!,
              ),
            ),
            routes: [
              GoRoute(
                path: 'file',
                builder: (_, state) => AuthGate(
                  title: 'tệp kết quả',
                  child: MedicalDocumentScreen(
                    recordId: state.pathParameters['recordId']!,
                  ),
                ),
              ),
              GoRoute(
                path: 'lab-results/:labResultId/file',
                builder: (_, state) => AuthGate(
                  title: 'tệp kết quả',
                  child: MedicalDocumentScreen(
                    recordId: state.pathParameters['recordId']!,
                    labResultId: state.pathParameters['labResultId']!,
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
      GoRoute(
        path: '/prescriptions',
        builder: (_, state) => AuthGate(
          title: 'đơn thuốc',
          child: PrescriptionsScreen(
            visitId: state.uri.queryParameters['visit'],
          ),
        ),
        routes: [
          GoRoute(
            path: ':prescriptionId',
            builder: (_, state) => AuthGate(
              title: 'đơn thuốc',
              child: PrescriptionDetailScreen(
                prescriptionId: state.pathParameters['prescriptionId']!,
              ),
            ),
          ),
        ],
      ),
      GoRoute(
        path: '/invoices',
        builder: (_, state) => AuthGate(
          title: 'hóa đơn',
          child: InvoicesScreen(initialTab: state.uri.queryParameters['tab']),
        ),
        routes: [
          GoRoute(
            path: ':invoiceId',
            builder: (_, state) => AuthGate(
              title: 'hóa đơn',
              child: InvoiceDetailScreen(
                invoiceId: state.pathParameters['invoiceId']!,
              ),
            ),
          ),
        ],
      ),
      GoRoute(
        path: '/profile/personal',
        builder: (_, _) => const AuthGate(
          title: 'thông tin cá nhân',
          child: ProfilePersonalScreen(),
        ),
      ),
      GoRoute(
        path: '/profile/delete-account',
        builder: (_, _) => const AuthGate(
          title: 'xóa tài khoản',
          child: AccountDeletionScreen(),
        ),
      ),
      GoRoute(
        path: '/profile/health',
        builder: (_, _) => const AuthGate(
          title: 'bảo hiểm và sức khỏe',
          child: ProfileHealthScreen(),
        ),
      ),
      GoRoute(
        path: '/dependents',
        builder: (_, _) => const AuthGate(
          title: 'hồ sơ người thân',
          child: DependentsScreen(),
        ),
        routes: [
          GoRoute(
            path: 'new',
            builder: (_, _) => const AuthGate(
              title: 'hồ sơ người thân',
              child: DependentAddScreen(),
            ),
          ),
          GoRoute(
            path: ':dependentId',
            builder: (_, state) => AuthGate(
              title: 'hồ sơ người thân',
              child: DependentDetailScreen(
                dependentId: state.pathParameters['dependentId']!,
              ),
            ),
          ),
        ],
      ),
    ],
  );
  ref.onDispose(() {
    router.dispose();
    mainNavigationHistory.dispose();
    refresh.dispose();
  });
  return router;
});
