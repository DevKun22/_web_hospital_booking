import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/network/connection_status.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_appointments_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_notifications_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_providers.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_records_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_schedule_providers.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_workspace_provider.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_session.dart';

enum DoctorAuthStatus {
  bootstrapping,
  unauthenticated,
  requestingOtp,
  awaitingOtp,
  verifyingOtp,
  authenticated,

  /// Có phiên lưu sẵn nhưng chưa nối được máy chủ để khôi phục.
  offline,
}

class DoctorAuthState {
  const DoctorAuthState({
    required this.status,
    this.user,
    this.challenge,
    this.email,
    this.error,
  });

  const DoctorAuthState.bootstrapping()
    : this(status: DoctorAuthStatus.bootstrapping);

  const DoctorAuthState.unauthenticated({ApiException? error})
    : this(status: DoctorAuthStatus.unauthenticated, error: error);

  final DoctorAuthStatus status;
  final DoctorUser? user;
  final DoctorOtpChallenge? challenge;
  final String? email;
  final ApiException? error;

  bool get isAuthenticated => status == DoctorAuthStatus.authenticated;
  bool get isBusy =>
      status == DoctorAuthStatus.requestingOtp ||
      status == DoctorAuthStatus.verifyingOtp;
}

final doctorAuthControllerProvider =
    NotifierProvider<DoctorAuthController, DoctorAuthState>(
      DoctorAuthController.new,
    );

class DoctorAuthController extends Notifier<DoctorAuthState> {
  StreamSubscription<void>? _sessionSubscription;

  @override
  DoctorAuthState build() {
    _sessionSubscription = ref
        .read(doctorSessionEventsProvider)
        .invalidated
        .listen((_) {
          _clearData();
          state = const DoctorAuthState.unauthenticated(
            error: ApiException(
              kind: ApiErrorKind.unauthorized,
              code: 'SESSION_INVALIDATED',
              message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
            ),
          );
        });
    ref.onDispose(() => _sessionSubscription?.cancel());
    // Mạng trở lại khi đang chờ khôi phục phiên: thử khôi phục lại, không bắt bác sĩ bấm.
    ref.listen(connectionStatusProvider.select((s) => s.restoredCount), (_, _) {
      if (state.status == DoctorAuthStatus.offline) unawaited(bootstrap());
    });
    Future<void>.microtask(bootstrap);
    return const DoctorAuthState.bootstrapping();
  }

  Future<void> bootstrap() async {
    state = const DoctorAuthState.bootstrapping();
    final repository = ref.read(doctorAuthRepositoryProvider);
    try {
      final session = await repository.restoreSession();
      if (session == null) {
        state = const DoctorAuthState.unauthenticated();
        return;
      }
      state = DoctorAuthState(
        status: DoctorAuthStatus.authenticated,
        user: await _withPermissions(session.user),
      );
    } on ApiException catch (error) {
      state = error.isConnectionIssue
          ? DoctorAuthState(status: DoctorAuthStatus.offline, error: error)
          : DoctorAuthState.unauthenticated(error: error);
    }
  }

  /// Quyền của vai lấy riêng từ `/auth/dashboard/me`; lỗi mạng ở bước này thì vẫn vào được với quyền rỗng
  /// (màn nào cần quyền sẽ ẩn nút) và lần mở sau sẽ lấy lại.
  Future<DoctorUser> _withPermissions(DoctorUser user) async {
    try {
      return await ref.read(doctorAuthRepositoryProvider).fetchCurrentUser();
    } on ApiException {
      return user;
    }
  }

  Future<bool> login(String email, String password) async {
    state = DoctorAuthState(
      status: DoctorAuthStatus.requestingOtp,
      email: email,
    );
    try {
      final challenge = await ref
          .read(doctorAuthRepositoryProvider)
          .login(email, password);
      state = DoctorAuthState(
        status: DoctorAuthStatus.awaitingOtp,
        email: email,
        challenge: challenge,
      );
      return true;
    } on ApiException catch (error) {
      state = DoctorAuthState.unauthenticated(error: error);
      return false;
    }
  }

  Future<bool> verifyOtp(String otp) async {
    final challenge = state.challenge;
    if (challenge == null) return false;
    state = DoctorAuthState(
      status: DoctorAuthStatus.verifyingOtp,
      email: state.email,
      challenge: challenge,
    );
    try {
      final session = await ref
          .read(doctorAuthRepositoryProvider)
          .verifyOtp(challengeId: challenge.challengeId, otp: otp);
      _clearData();
      state = DoctorAuthState(
        status: DoctorAuthStatus.authenticated,
        user: await _withPermissions(session.user),
      );
      return true;
    } on ApiException catch (error) {
      // Sai mã hoặc lỗi mạng: ở lại bước nhập mã để thử lại. Hết lượt hoặc hết hạn: về bước đầu.
      state = _challengeDead(error)
          ? DoctorAuthState.unauthenticated(error: error)
          : DoctorAuthState(
              status: DoctorAuthStatus.awaitingOtp,
              email: state.email,
              challenge: challenge,
              error: error,
            );
      return false;
    }
  }

  bool _challengeDead(ApiException error) =>
      error.statusCode == 429 ||
      error.message.contains('hết hạn') ||
      error.message.contains('đã được sử dụng');

  /// Đổi mật khẩu rồi tải lại thông tin để bỏ cờ "phải đổi mật khẩu".
  Future<void> changePassword(String current, String next) async {
    final repository = ref.read(doctorAuthRepositoryProvider);
    await repository.changePassword(
      currentPassword: current,
      newPassword: next,
    );
    final user = await repository.fetchCurrentUser();
    state = DoctorAuthState(status: DoctorAuthStatus.authenticated, user: user);
  }

  /// Về bước nhập email và mật khẩu.
  void restart() {
    if (state.isBusy) return;
    state = const DoctorAuthState.unauthenticated();
  }

  Future<void> logout() async {
    await ref.read(doctorAuthRepositoryProvider).logout();
    _clearData();
    state = const DoctorAuthState.unauthenticated();
  }

  /// Xóa dữ liệu của bác sĩ đang giữ trong bộ nhớ (lịch hẹn, thông báo, lịch làm việc) khi đăng xuất hoặc hết phiên,
  /// để người đăng nhập sau không thấy dữ liệu của người trước.
  void _clearData() {
    ref.invalidate(doctorAppointmentsControllerProvider);
    ref.invalidate(doctorNotificationsControllerProvider);
    ref.invalidate(doctorUnreadCountProvider);
    ref.invalidate(doctorWorkspaceProvider);
    ref.invalidate(doctorSlotsProvider);
    ref.invalidate(doctorShiftsProvider);
    ref.invalidate(doctorChangeRequestsProvider);
    ref.invalidate(doctorRecordsControllerProvider);
    ref.invalidate(doctorRecordDetailProvider);
    ref.invalidate(doctorRecordOfAppointmentProvider);
  }
}
