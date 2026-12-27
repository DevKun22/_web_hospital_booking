import 'package:hospital_booking_mobile/features/home/presentation/widgets/home_due_card.dart';
import 'package:hospital_booking_mobile/features/home/presentation/widgets/home_quick_links.dart';
import 'package:hospital_booking_mobile/features/invoices/application/invoices_controller.dart';
import 'package:hospital_booking_mobile/features/invoices/domain/patient_invoice.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/features/catalog/domain/catalog_entities.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/features/appointments/application/appointments_controller.dart';
import 'package:hospital_booking_mobile/features/appointments/domain/patient_appointment.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_controller.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_state.dart';
import 'package:hospital_booking_mobile/features/auth/domain/patient_user.dart';
import 'package:hospital_booking_mobile/features/home/application/home_content_controller.dart';
import 'package:hospital_booking_mobile/features/home/application/home_search_history_provider.dart';
import 'package:hospital_booking_mobile/features/home/application/home_search_provider.dart';
import 'package:hospital_booking_mobile/features/home/domain/home_search_result.dart';
import 'package:hospital_booking_mobile/features/home/data/home_search_history_store.dart';
import 'package:hospital_booking_mobile/features/home/domain/home_content.dart';
import 'package:hospital_booking_mobile/features/home/presentation/home_screen.dart';
import 'package:hospital_booking_mobile/features/home/presentation/widgets/home_department_grid.dart';
import 'package:hospital_booking_mobile/features/notifications/application/notifications_controller.dart';

class _OtpErrorAuthController extends AuthController {
  @override
  AuthState build() => const AuthState.unauthenticated(
    error: ApiException(
      kind: ApiErrorKind.rateLimited,
      message: 'Vui lòng đợi trước khi gửi lại OTP.',
    ),
    errorOrigin: AuthErrorOrigin.requestOtp,
  );
}

class _OfflineBrowsingAuthController extends AuthController {
  @override
  AuthState build() => const AuthState(
    status: AuthStatus.offlineBrowsing,
    error: ApiException(
      kind: ApiErrorKind.network,
      message: 'Không thể kết nối máy chủ. Vui lòng kiểm tra mạng.',
    ),
    errorOrigin: AuthErrorOrigin.sessionRestore,
  );
}

class _AuthenticatedHomeController extends AuthController {
  @override
  AuthState build() => const AuthState(
    status: AuthStatus.authenticated,
    user: PatientUser(
      id: 'patient-1',
      fullName: 'Nguyễn Văn An',
      isEmailVerified: true,
    ),
  );
}

class _BadgeNotificationsController extends NotificationsController {
  @override
  NotificationsState build() => const NotificationsState(unreadCount: 3);
}

class _IdleAppointmentsController extends AppointmentsController {
  @override
  AppointmentsState build() => const AppointmentsState();
}

class _UpcomingAppointmentsController extends AppointmentsController {
  @override
  AppointmentsState build() => const AppointmentsState(
    items: [
      PatientAppointment(
        id: 'appointment-1',
        bookingCode: 'HB-1001',
        appointmentDate: '2030-01-02',
        startTime: '09:00',
        endTime: '09:30',
        status: PatientAppointmentStatus.confirmed,
        doctorName: 'BS. CKI Nguyễn Văn An',
        departmentName: 'Tim mạch',
        finalAmount: 250000,
      ),
    ],
  );
}

class _DueInvoicesController extends InvoicesController {
  @override
  InvoicesState build() => const InvoicesState(
    items: [
      PatientInvoice(
        id: 'invoice-1',
        invoiceCode: 'INV-1',
        totalAmount: 651000,
        bhytDiscount: 0,
        finalAmount: 651000,
        insuranceEligibleAmount: 0,
        insuranceCoverageRate: 0,
        items: [],
        appointmentId: 'appointment-1',
        bookingCode: 'HB-1001',
        appointmentDate: '2030-01-02',
        startTime: '09:00',
        endTime: '09:30',
        status: PatientInvoiceStatus.unpaid,
        doctorName: 'BS. Nguyễn Văn An',
        departmentName: 'Tim mạch',
      ),
    ],
  );
}

class _IdleHomeContentController extends HomeContentController {
  @override
  HomeContentState build() => const HomeContentState();
}

class _LoadedHomeContentController extends HomeContentController {
  @override
  HomeContentState build() => HomeContentState(
    content: HomeContent(
      banners: const [
        HomeBanner(
          id: 'banner-1',
          title: 'Chăm sóc từ trái tim',
          linkUrl: '/goi-kham',
          linkLabel: 'Xem gói khám',
        ),
        HomeBanner(id: 'banner-2', title: 'Khám đúng lúc, an tâm hơn'),
      ],
      departments: const [
        CatalogDepartment(id: 'department-1', name: 'Tim mạch'),
      ],
      doctors: const [
        CatalogDoctor(
          id: 'doctor-1',
          fullName: 'Nguyễn Văn An',
          departmentName: 'Tim mạch',
          consultationFee: 250000,
          title: 'BS. CKI',
          averageRating: 4.9,
          reviewCount: 120,
          todayAvailableSlots: [
            CatalogDoctorSlot(startTime: '14:30', endTime: '15:00'),
            CatalogDoctorSlot(startTime: '15:00', endTime: '15:30'),
            CatalogDoctorSlot(startTime: '15:30', endTime: '16:00'),
          ],
        ),
      ],
      packages: const [
        CatalogMedicalPackage(
          id: 'package-1',
          name: 'Khám tổng quát',
          finalPrice: 1850000,
          isPopular: true,
          isBhytSupport: false,
        ),
      ],
      faqs: const [
        HomeFaq(
          id: 'faq-1',
          question: 'Cần chuẩn bị gì khi đi khám?',
          answer: 'Mang theo giấy tờ tùy thân.',
        ),
      ],
      siteSettings: const HomeSiteSettings(hospitalName: 'Cơ sở khám kiểm thử'),
      fetchedAt: DateTime(2030),
    ),
  );
}

class _ManyDepartmentsController extends _LoadedHomeContentController {
  @override
  HomeContentState build() {
    final base = super.build().content!;
    return HomeContentState(
      content: HomeContent(
        banners: base.banners,
        departments: [
          for (var i = 0; i < 8; i++)
            CatalogDepartment(id: 'department-$i', name: 'Khoa $i'),
        ],
        doctors: base.doctors,
        packages: base.packages,
        faqs: base.faqs,
        siteSettings: base.siteSettings,
        fetchedAt: base.fetchedAt,
      ),
    );
  }
}

void main() {
  testWidgets('trang chủ hiện đủ số khoa máy chủ trả theo cấu hình', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(800, 2400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authControllerProvider.overrideWith(_OtpErrorAuthController.new),
          homeContentControllerProvider.overrideWith(
            _ManyDepartmentsController.new,
          ),
        ],
        child: const MaterialApp(home: HomeScreen()),
      ),
    );
    final grid = tester.widget<HomeDepartmentGrid>(
      find.byType(HomeDepartmentGrid),
    );
    expect(grid.items, hasLength(8));
  });

  testWidgets('home never renders an OTP request error', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authControllerProvider.overrideWith(_OtpErrorAuthController.new),
          homeContentControllerProvider.overrideWith(
            _IdleHomeContentController.new,
          ),
        ],
        child: const MaterialApp(home: HomeScreen()),
      ),
    );

    expect(find.text('Đặt lịch khám trực tuyến'), findsOneWidget);
    expect(find.text('Vui lòng đợi trước khi gửi lại OTP.'), findsNothing);
  });

  testWidgets('home renders synchronized public content', (tester) async {
    tester.view.physicalSize = const Size(800, 2400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authControllerProvider.overrideWith(_OtpErrorAuthController.new),
          homeContentControllerProvider.overrideWith(
            _LoadedHomeContentController.new,
          ),
        ],
        child: const MaterialApp(home: HomeScreen()),
      ),
    );

    expect(find.text('Chăm sóc từ trái tim'), findsOneWidget);
    expect(find.text('Tim mạch'), findsWidgets);
    expect(find.text('BS. CKI Nguyễn Văn An'), findsOneWidget);
    // Dòng bác sĩ gọn: sao hiện số điểm, không còn chip giờ trống.
    expect(find.textContaining('4,9'), findsOneWidget);
    expect(find.text('Khám tổng quát'), findsOneWidget);
    for (final key in [
      'home-link-departments',
      'home-link-doctors',
      'home-link-packages',
      'home-link-utilities',
    ]) {
      expect(find.byKey(Key(key)), findsOneWidget, reason: key);
    }
    expect(find.text('Xem gói khám'), findsOneWidget);
  });

  testWidgets('authenticated home shows the unread notification badge', (
    tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authControllerProvider.overrideWith(_AuthenticatedHomeController.new),
          homeContentControllerProvider.overrideWith(
            _LoadedHomeContentController.new,
          ),
          notificationsControllerProvider.overrideWith(
            _BadgeNotificationsController.new,
          ),
          invoicesControllerProvider.overrideWith(_DueInvoicesController.new),
          appointmentsControllerProvider.overrideWith(
            _IdleAppointmentsController.new,
          ),
        ],
        child: const MaterialApp(home: HomeScreen()),
      ),
    );

    expect(find.byTooltip('3 thông báo chưa đọc'), findsOneWidget);
    expect(find.text('3'), findsOneWidget);
  });

  testWidgets('authenticated home prioritizes appointment actions and QR', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(800, 1800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authControllerProvider.overrideWith(_AuthenticatedHomeController.new),
          homeContentControllerProvider.overrideWith(
            _LoadedHomeContentController.new,
          ),
          notificationsControllerProvider.overrideWith(
            _BadgeNotificationsController.new,
          ),
          invoicesControllerProvider.overrideWith(_DueInvoicesController.new),
          appointmentsControllerProvider.overrideWith(
            _UpcomingAppointmentsController.new,
          ),
        ],
        child: const MaterialApp(home: HomeScreen()),
      ),
    );

    expect(find.text('Lịch khám sắp tới'), findsOneWidget);
    expect(find.byKey(const Key('home-appointment-qr')), findsOneWidget);

    await tester.tap(find.byKey(const Key('home-appointment-qr')));
    await tester.pumpAndSettle();
    expect(find.text('Mã khám'), findsWidgets);
    expect(find.text('HB-1001'), findsWidgets);
  });

  testWidgets('home search asks the server and handles no result', (
    tester,
  ) async {
    final asked = <String>[];
    tester.view.physicalSize = const Size(800, 1800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authControllerProvider.overrideWith(_OtpErrorAuthController.new),
          homeContentControllerProvider.overrideWith(
            _LoadedHomeContentController.new,
          ),
          homeSearchProvider.overrideWith((ref, query) async {
            if (query.$2 == null) asked.add(query.$1);
            if (query.$1 != 'nguyen van an') {
              return const HomeSearchResults(hits: [], totals: {});
            }
            return HomeSearchResults.fromJson({
              'items': [
                {
                  'id': 'doctor-1',
                  'type': 'doctor',
                  'title': 'BS. Nguyễn Văn An',
                  'url': '/bac-si/an',
                  'departmentName': 'Tim mạch',
                  'price': 310000,
                },
                {
                  'id': 'article-1',
                  'type': 'article',
                  'title': 'Phòng tăng huyết áp',
                  'description': 'Ăn nhạt',
                  'url': '/kien-thuc/phong-tang-huyet-ap',
                },
                {
                  'id': 'package-1',
                  'type': 'package',
                  'title': 'Gói tổng quát',
                  'url': '/goi-kham/tong-quat',
                  'price': 500000,
                },
                {
                  'id': 'faq-1',
                  'type': 'faq',
                  'title': 'Hỏi',
                  'url': '/hoi-dap',
                },
              ],
              'totals': {'doctor': 9, 'package': 1, 'article': 1, 'faq': 1},
              'near': true,
            });
          }),
        ],
        child: const MaterialApp(home: HomeScreen()),
      ),
    );

    await tester.tap(find.byKey(const Key('home-search-button')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('home-search-back')), findsOneWidget);

    await tester.enterText(
      find.byKey(const Key('home-search-field')),
      'nguyen',
    );
    await tester.pump(const Duration(milliseconds: 100));
    await tester.enterText(
      find.byKey(const Key('home-search-field')),
      'nguyen van an',
    );
    await tester.pumpAndSettle(const Duration(milliseconds: 400));
    expect(asked, ['nguyen van an']);
    expect(
      find.byKey(const ValueKey('home-search-result-/doctors/doctor-1')),
      findsOneWidget,
    );
    expect(
      find.byKey(
        const ValueKey('home-search-result-/departments/department-1'),
      ),
      findsNothing,
    );
    expect(
      find.byKey(const ValueKey('home-search-result-/packages/tong-quat')),
      findsOneWidget,
    );
    expect(find.text('Tất cả 11'), findsOneWidget);
    expect(find.text('Bài viết 1'), findsOneWidget);
    expect(find.text('Bác sĩ · Tim mạch'), findsOneWidget);
    expect(
      find.byKey(
        const ValueKey('home-search-result-/articles/phong-tang-huyet-ap'),
      ),
      findsOneWidget,
    );
    expect(find.text('310.000 đ'), findsOneWidget);
    expect(
      find.text('Không có mục khớp đủ, đây là các mục gần nhất.'),
      findsOneWidget,
    );
    expect(find.text('Hỏi Kun về “nguyen van an”'), findsOneWidget);
    expect(find.text('Hỏi'), findsNothing);

    await tester.tap(find.text('Bác sĩ 9'));
    await tester.pumpAndSettle();
    expect(
      find.byKey(const ValueKey('home-search-result-/packages/tong-quat')),
      findsNothing,
    );
    expect(find.text('Xem tất cả 9 kết quả'), findsOneWidget);

    await tester.enterText(find.byKey(const Key('home-search-field')), 'zzzz');
    await tester.pumpAndSettle(const Duration(milliseconds: 400));
    expect(find.text('Không tìm thấy “zzzz”'), findsOneWidget);
    expect(find.byKey(const Key('home-search-ask-kun')), findsOneWidget);

    await tester.tap(find.byKey(const Key('home-search-clear')));
    await tester.pumpAndSettle();
    expect(find.text('Chuyên khoa'), findsWidgets);
    expect(find.byType(ActionChip), findsWidgets);
  });

  testWidgets('home search shows recent keywords and removes one', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(800, 1800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final history = MemoryHomeSearchHistoryStore(['da liễu', 'nhi']);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authControllerProvider.overrideWith(_OtpErrorAuthController.new),
          homeContentControllerProvider.overrideWith(
            _LoadedHomeContentController.new,
          ),
          homeSearchHistoryStoreProvider.overrideWithValue(history),
        ],
        child: const MaterialApp(home: HomeScreen()),
      ),
    );

    await tester.tap(find.byKey(const Key('home-search-button')));
    await tester.pumpAndSettle();
    expect(find.text('Tìm gần đây'), findsOneWidget);
    await tester.tap(find.byTooltip('Xóa “da liễu” khỏi tìm gần đây'));
    await tester.pumpAndSettle();
    expect(find.text('da liễu'), findsNothing);
    expect(find.text('nhi'), findsOneWidget);
    expect(await history.read(), ['nhi']);

    await tester.tap(find.byKey(const Key('home-search-back')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('home-search-field')), findsNothing);
  });

  testWidgets('hero banners auto play and update their indicator', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(800, 2400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authControllerProvider.overrideWith(_OtpErrorAuthController.new),
          homeContentControllerProvider.overrideWith(
            _LoadedHomeContentController.new,
          ),
        ],
        child: const MaterialApp(home: HomeScreen()),
      ),
    );

    double indicatorWidth(int index) => tester
        .getSize(find.byKey(ValueKey('home-hero-indicator-$index')))
        .width;

    expect(indicatorWidth(0), 24);
    expect(indicatorWidth(1), 8);

    await tester.pump(const Duration(milliseconds: 6500));
    await tester.pump(const Duration(milliseconds: 500));
    expect(indicatorWidth(0), 8);
    expect(indicatorWidth(1), 24);

    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets('offline home explains restricted access and offers retry', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(800, 2400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authControllerProvider.overrideWith(
            _OfflineBrowsingAuthController.new,
          ),
          homeContentControllerProvider.overrideWith(
            _LoadedHomeContentController.new,
          ),
        ],
        child: const MaterialApp(home: HomeScreen()),
      ),
    );

    expect(
      find.byKey(const Key('home-offline-content-notice')),
      findsOneWidget,
    );
    expect(find.text('Kết nối lại'), findsOneWidget);
    expect(find.textContaining('nội dung công khai đã lưu'), findsOneWidget);
  });

  testWidgets('authenticated home surfaces the amount due and care shortcuts', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(800, 2400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authControllerProvider.overrideWith(_AuthenticatedHomeController.new),
          homeContentControllerProvider.overrideWith(
            _LoadedHomeContentController.new,
          ),
          notificationsControllerProvider.overrideWith(
            _BadgeNotificationsController.new,
          ),
          invoicesControllerProvider.overrideWith(_DueInvoicesController.new),
          appointmentsControllerProvider.overrideWith(
            _IdleAppointmentsController.new,
          ),
        ],
        child: const MaterialApp(home: HomeScreen()),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('home-due-card')), findsOneWidget);
    expect(find.byKey(const Key('home-due-pay')), findsOneWidget);
    for (final key in [
      'home-care-invoices',
      'home-care-records',
      'home-care-prescriptions',
      'home-care-dependents',
    ]) {
      expect(find.byKey(Key(key)), findsOneWidget, reason: key);
    }
    expect(tester.takeException(), isNull);
  });

  testWidgets('due card and care row hold up at large text', (tester) async {
    tester.view.physicalSize = const Size(360, 800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      MaterialApp(
        home: MediaQuery(
          data: const MediaQueryData(textScaler: TextScaler.linear(2)),
          child: Scaffold(
            body: ListView(
              children: [
                HomeDueCard(invoices: _DueInvoicesController().build().items),
                HomeCareRow(
                  dueInvoices: 12,
                  newRecords: 1,
                  newPrescriptions: 0,
                  onOpenRecords: () {},
                  onOpenPrescriptions: () {},
                ),
              ],
            ),
          ),
        ),
      ),
    );

    expect(find.text('9+'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
