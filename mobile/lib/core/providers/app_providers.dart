import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/config/app_config.dart';
import 'package:hospital_booking_mobile/core/network/access_token_store.dart';
import 'package:hospital_booking_mobile/core/network/connection_status.dart';
import 'package:hospital_booking_mobile/core/network/dio_factory.dart';
import 'package:hospital_booking_mobile/core/network/session_events.dart';
import 'package:hospital_booking_mobile/core/network/session_refresh_coordinator.dart';
import 'package:hospital_booking_mobile/core/storage/app_preferences.dart';
import 'package:hospital_booking_mobile/core/storage/token_storage.dart';

final appConfigProvider = Provider<AppConfig>(
  (ref) => throw StateError('AppConfig must be overridden during bootstrap.'),
);

final tokenStorageProvider = Provider<TokenStorage>(
  (ref) => SecureTokenStorage(),
);

final appPreferencesProvider = Provider<AppPreferences>(
  (ref) => SharedAppPreferences(),
);

final accessTokenStoreProvider = Provider<AccessTokenStore>(
  (ref) => AccessTokenStore(),
);

final sessionEventsProvider = Provider<SessionEvents>((ref) {
  final events = SessionEvents();
  ref.onDispose(events.dispose);
  return events;
});

/// Báo tình trạng đường truyền cho [connectionStatusProvider] từ mọi yêu cầu API.
ConnectionObserver connectionObserverOf(Ref ref) => ConnectionObserver(
  onReachable: () =>
      ref.read(connectionStatusProvider.notifier).reportReachable(),
  onUnreachable: () =>
      ref.read(connectionStatusProvider.notifier).reportUnreachable(),
);

final authDioProvider = Provider<Dio>((ref) {
  final dio = createBaseDio(
    ref.watch(appConfigProvider),
    connection: connectionObserverOf(ref),
  );
  ref.onDispose(() => dio.close(force: true));
  return dio;
});

final sessionRefreshCoordinatorProvider = Provider<SessionRefreshCoordinator>(
  (ref) => SessionRefreshCoordinator(
    authDio: ref.watch(authDioProvider),
    tokenStorage: ref.watch(tokenStorageProvider),
    accessTokenStore: ref.watch(accessTokenStoreProvider),
    sessionEvents: ref.watch(sessionEventsProvider),
  ),
);

final authenticatedDioProvider = Provider<Dio>((ref) {
  final dio = createAuthenticatedDio(
    config: ref.watch(appConfigProvider),
    accessTokenStore: ref.watch(accessTokenStoreProvider),
    refreshCoordinator: ref.watch(sessionRefreshCoordinatorProvider),
    connection: connectionObserverOf(ref),
  );
  ref.onDispose(() => dio.close(force: true));
  return dio;
});
