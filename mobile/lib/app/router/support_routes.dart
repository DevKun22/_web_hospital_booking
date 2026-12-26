import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:hospital_booking_mobile/features/legal/legal_document_screen.dart';
import 'package:hospital_booking_mobile/features/support/presentation/faq_screen.dart';
import 'package:hospital_booking_mobile/features/support/presentation/support_center_screen.dart';

/// Hỗ trợ, câu hỏi thường gặp, điều khoản và chính sách: ai cũng mở được, không cần đăng nhập.
final supportRoutes = <RouteBase>[
  GoRoute(
    path: '/support',
    builder: (_, _) => const AppRouteBackScope(
      fallbackLocation: '/home',
      child: SupportCenterScreen(),
    ),
  ),
  GoRoute(
    path: '/faq',
    builder: (_, _) =>
        const AppRouteBackScope(fallbackLocation: '/home', child: FaqScreen()),
  ),
  for (final isPrivacy in [false, true])
    GoRoute(
      path: isPrivacy ? '/privacy' : '/terms',
      builder: (_, _) => AppRouteBackScope(
        fallbackLocation: '/home',
        child: LegalDocumentScreen(isPrivacy: isPrivacy),
      ),
    ),
];
