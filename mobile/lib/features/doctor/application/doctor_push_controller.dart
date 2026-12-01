import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/config/client_platform.dart';
import 'package:hospital_booking_mobile/core/errors/swallowed_error.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_appointments_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_auth_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_notifications_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_providers.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_workspace_provider.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_push_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_notification.dart';
import 'package:hospital_booking_mobile/features/notifications/data/push_messaging_gateway.dart';
import 'package:hospital_booking_mobile/features/notifications/domain/push_message.dart';
import 'package:hospital_booking_mobile/features/notifications/domain/push_permission_status.dart';

final doctorPushRepositoryProvider = Provider<DoctorPushRepository>(
  (ref) => DoctorPushRepository(ref.watch(doctorDioProvider)),
);

final doctorPushControllerProvider =
    NotifierProvider<DoctorPushController, DoctorPushState>(
      DoctorPushController.new,
    );

class DoctorPushState {
  const DoctorPushState({
    this.permission = PushPermissionStatus.unknown,
    this.isRegistered = false,
    this.isBusy = false,
    this.messageEvent = 0,
    this.navigationDestination,
    this.error,
  });

  final PushPermissionStatus permission;

  /// Máy chủ đã nhận token của phiên bác sĩ này.
  final bool isRegistered;
  final bool isBusy;
  final int messageEvent;
  final String? navigationDestination;
  final String? error;

  bool get isAllowed =>
      permission == PushPermissionStatus.authorized ||
      permission == PushPermissionStatus.provisional;

  DoctorPushState copyWith({
    PushPermissionStatus? permission,
    bool? isRegistered,
    bool? isBusy,
    int? messageEvent,
    String? navigationDestination,
    String? error,
    bool clearNavigation = false,
    bool clearError = false,
  }) => DoctorPushState(
    permission: permission ?? this.permission,
    isRegistered: isRegistered ?? this.isRegistered,
    isBusy: isBusy ?? this.isBusy,
    messageEvent: messageEvent ?? this.messageEvent,
    navigationDestination: clearNavigation
        ? null
        : navigationDestination ?? this.navigationDestination,
    error: clearError ? null : error ?? this.error,
  );
}

/// Push cho bác sĩ: khi đã đăng nhập thì kiểm tra quyền thông báo (hỏi một lần nếu chưa hỏi), đăng ký token của thiết bị
/// vào phiên bác sĩ và giữ token mới nhất. Push đến lúc app đang mở thì làm mới số chưa đọc và danh sách; chạm vào push
/// (kể cả khi app đã đóng) thì mở đúng lịch hẹn hoặc ca làm. Chỉ xử lý push có `audience = staff`.
class DoctorPushController extends Notifier<DoctorPushState> {
  final List<StreamSubscription<Object?>> _subscriptions = [];
  int _generation = 0;
  String? _doctorId;

  @override
  DoctorPushState build() {
    final generation = ++_generation;
    _doctorId = ref.watch(
      doctorAuthControllerProvider.select(
        (auth) => auth.status == DoctorAuthStatus.authenticated
            ? auth.user?.id
            : null,
      ),
    );
    ref.onDispose(() {
      _generation += 1;
      for (final subscription in _subscriptions) {
        unawaited(subscription.cancel());
      }
      _subscriptions.clear();
    });
    if (_doctorId != null) {
      Future<void>.microtask(() => _initialize(generation));
    }
    return const DoctorPushState();
  }

  Future<void> _initialize(int generation) async {
    try {
      final gateway = ref.read(pushMessagingGatewayProvider);
      _listen(gateway, generation);
      var permission = await gateway.permissionStatus();
      if (permission == PushPermissionStatus.notDetermined) {
        permission = await gateway.requestPermission();
      }
      if (generation != _generation) return;
      state = state.copyWith(permission: permission, clearError: true);
      if (state.isAllowed) await _registerCurrentToken(generation);
      final initial = await gateway.getInitialMessage();
      if (generation != _generation ||
          initial == null ||
          !initial.isStaffAudience) {
        return;
      }
      _open(initial);
    } catch (error) {
      logSwallowedError('doctor_push_controller', error);
      if (generation != _generation) return;
      state = state.copyWith(
        error: 'Chưa thể khởi tạo thông báo đẩy. Bạn vẫn xem được hộp thư.',
      );
    }
  }

  void _listen(PushMessagingGateway gateway, int generation) {
    _subscriptions
      ..add(
        gateway.tokenRefreshes.listen((token) {
          if (generation == _generation && state.isAllowed) {
            unawaited(_register(token, generation));
          }
        }, onError: _logStreamError),
      )
      ..add(
        gateway.foregroundMessages.listen((message) {
          if (generation != _generation || !message.isStaffAudience) return;
          _refreshData();
        }, onError: _logStreamError),
      )
      ..add(
        gateway.openedMessages.listen((message) {
          if (generation != _generation || !message.isStaffAudience) return;
          _open(message);
        }, onError: _logStreamError),
      );
  }

  void _logStreamError(Object error, StackTrace _) =>
      logSwallowedError('doctor_push_stream', error);

  /// Xin quyền (hoặc đăng ký lại) từ thẻ ở tab Tài khoản.
  Future<void> enable() async {
    if (state.isBusy || _doctorId == null) return;
    final generation = _generation;
    state = state.copyWith(isBusy: true, clearError: true);
    try {
      final gateway = ref.read(pushMessagingGatewayProvider);
      var permission = await gateway.permissionStatus();
      if (permission == PushPermissionStatus.notDetermined) {
        permission = await gateway.requestPermission();
      }
      if (generation != _generation) return;
      state = state.copyWith(permission: permission);
      if (state.isAllowed) await _registerCurrentToken(generation);
    } catch (error) {
      logSwallowedError('doctor_push_controller', error);
      if (generation == _generation) {
        state = state.copyWith(error: 'Không thể bật thông báo lúc này.');
      }
    } finally {
      if (generation == _generation) state = state.copyWith(isBusy: false);
    }
  }

  Future<bool> openSettings() =>
      ref.read(pushMessagingGatewayProvider).openNotificationSettings();

  Future<void> refreshPermission() async {
    if (_doctorId == null) return;
    final generation = _generation;
    try {
      final permission = await ref
          .read(pushMessagingGatewayProvider)
          .permissionStatus();
      if (generation != _generation) return;
      state = state.copyWith(permission: permission);
      if (state.isAllowed && !state.isRegistered) {
        await _registerCurrentToken(generation);
      }
    } catch (error) {
      logSwallowedError('doctor_push_controller', error);
    }
  }

  Future<void> _registerCurrentToken(int generation) async {
    final token = await ref.read(pushMessagingGatewayProvider).getToken();
    if (generation != _generation) return;
    if (token == null || token.trim().isEmpty) {
      state = state.copyWith(
        isRegistered: false,
        error: 'Chưa lấy được mã thiết bị. Kiểm tra mạng rồi thử lại.',
      );
      return;
    }
    await _register(token, generation);
  }

  Future<void> _register(String token, int generation) async {
    if (_doctorId == null || generation != _generation) return;
    try {
      await ref
          .read(doctorPushRepositoryProvider)
          .register(token: token, platform: clientPlatform);
      if (generation != _generation) return;
      state = state.copyWith(isRegistered: true, clearError: true);
    } catch (error) {
      logSwallowedError('doctor_push_controller', error);
      if (generation != _generation) return;
      state = state.copyWith(
        isRegistered: false,
        error: 'Đã bật quyền nhưng chưa đồng bộ được thiết bị với máy chủ.',
      );
    }
  }

  /// Push đến lúc app đang mở: làm mới huy hiệu, hộp thư, lịch hẹn và màn Hôm nay để mọi nơi cùng đúng.
  void _refreshData() {
    ref.invalidate(doctorUnreadCountProvider);
    ref.invalidate(doctorWorkspaceProvider);
    unawaited(ref.read(doctorAppointmentsControllerProvider.notifier).load());
    unawaited(ref.read(doctorNotificationsControllerProvider.notifier).load());
  }

  void _open(PushMessage message) {
    _refreshData();
    final destination = DoctorNotification.destinationOf(
      entityType: message.data['entityType'],
      entityId: message.data['entityId'],
    );
    state = state.copyWith(
      navigationDestination: destination ?? '/doctor/notifications',
      messageEvent: state.messageEvent + 1,
    );
  }

  void acknowledgeNavigation() => state = state.copyWith(clearNavigation: true);
}
