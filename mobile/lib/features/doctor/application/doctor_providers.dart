import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/network/access_token_store.dart';
import 'package:hospital_booking_mobile/core/network/dio_factory.dart';
import 'package:hospital_booking_mobile/core/network/session_events.dart';
import 'package:hospital_booking_mobile/core/network/session_refresh_coordinator.dart';
import 'package:hospital_booking_mobile/core/providers/app_providers.dart';
import 'package:hospital_booking_mobile/core/storage/token_storage.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_auth_repository.dart';

/// Phiên của bác sĩ tách hẳn phiên người khám: kho token, token truy cập và sự kiện hết phiên riêng,
/// còn cơ chế làm mới (gộp một lần chạy, xoay refresh token) dùng chung `SessionRefreshCoordinator`.
final doctorTokenStorageProvider = Provider<TokenStorage>(
  (ref) => SecureTokenStorage(refreshTokenKey: 'doctor_refresh_token'),
);

final doctorAccessTokenStoreProvider = Provider<AccessTokenStore>(
  (ref) => AccessTokenStore(),
);

final doctorSessionEventsProvider = Provider<SessionEvents>((ref) {
  final events = SessionEvents();
  ref.onDispose(events.dispose);
  return events;
});

final doctorRefreshCoordinatorProvider = Provider<SessionRefreshCoordinator>(
  (ref) => SessionRefreshCoordinator(
    authDio: ref.watch(authDioProvider),
    tokenStorage: ref.watch(doctorTokenStorageProvider),
    accessTokenStore: ref.watch(doctorAccessTokenStoreProvider),
    sessionEvents: ref.watch(doctorSessionEventsProvider),
    refreshPath: '/auth/dashboard/mobile/refresh',
  ),
);

/// Dio gửi Bearer của bác sĩ và tự làm mới khi gặp 401: dùng cho mọi API dashboard của bác sĩ.
final doctorDioProvider = Provider<Dio>((ref) {
  final dio = createAuthenticatedDio(
    config: ref.watch(appConfigProvider),
    accessTokenStore: ref.watch(doctorAccessTokenStoreProvider),
    refreshCoordinator: ref.watch(doctorRefreshCoordinatorProvider),
    connection: connectionObserverOf(ref),
  );
  ref.onDispose(() => dio.close(force: true));
  return dio;
});

final doctorAuthRepositoryProvider = Provider<DoctorAuthRepository>(
  (ref) => DoctorAuthRepository(
    authDio: ref.watch(authDioProvider),
    doctorDio: ref.watch(doctorDioProvider),
    tokenStorage: ref.watch(doctorTokenStorageProvider),
    refreshCoordinator: ref.watch(doctorRefreshCoordinatorProvider),
  ),
);
