import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/errors/swallowed_error.dart';
import 'package:hospital_booking_mobile/core/providers/app_providers.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_controller.dart';
import 'package:hospital_booking_mobile/features/booking/data/booking_submission_repository.dart';
import 'package:hospital_booking_mobile/features/booking/data/pending_booking_store.dart';
import 'package:hospital_booking_mobile/features/booking/domain/booking_catalog.dart';
import 'package:hospital_booking_mobile/features/booking/domain/booking_submission.dart';

final pendingBookingStoreProvider = Provider<PendingBookingStore>(
  (ref) => SecurePendingBookingStore(),
);

final bookingSubmissionRepositoryProvider =
    Provider<BookingSubmissionRepository>(
      (ref) => BookingSubmissionRepository(
        ref.watch(authDioProvider),
        ref.watch(authenticatedDioProvider),
        ref.watch(tokenStorageProvider).getOrCreateDeviceId,
      ),
    );

final bookingSubmissionControllerProvider =
    NotifierProvider<BookingSubmissionController, BookingSubmissionState>(
      BookingSubmissionController.new,
    );

enum BookingSubmissionStatus {
  restoring,
  idle,
  submitting,
  awaitingOtp,
  resendingOtp,
  verifyingOtp,
  abandoning,
  success,
  expired,
}

class BookingSubmissionState {
  const BookingSubmissionState({
    required this.status,
    this.pending,
    this.appointment,
    this.error,
  });

  const BookingSubmissionState.idle()
    : this(status: BookingSubmissionStatus.idle);

  final BookingSubmissionStatus status;
  final PendingBooking? pending;
  final BookedAppointment? appointment;
  final ApiException? error;

  bool get isBusy =>
      status == BookingSubmissionStatus.submitting ||
      status == BookingSubmissionStatus.resendingOtp ||
      status == BookingSubmissionStatus.verifyingOtp ||
      status == BookingSubmissionStatus.abandoning;
}

class BookingSubmissionController extends Notifier<BookingSubmissionState> {
  bool _createInFlight = false;
  Completer<void>? _restoreCompleter;

  @override
  BookingSubmissionState build() {
    // Đổi hoặc thoát tài khoản: bỏ lịch vừa đặt đang hiện ở màn thành công (thông tin của người trước).
    // Lịch đang giữ chờ OTP thì giữ: chỉ chủ email xác thực được, và xác thực khi đã đăng nhập không đổi phiên.
    ref.listen<String?>(
      authControllerProvider.select((auth) => auth.user?.id),
      (previous, next) {
        if (previous == null || previous == next) return;
        if (state.status == BookingSubmissionStatus.success) {
          state = const BookingSubmissionState.idle();
        }
      },
    );
    _restoreCompleter = Completer<void>();
    Future<void>.microtask(_restorePending);
    return const BookingSubmissionState(
      status: BookingSubmissionStatus.restoring,
    );
  }

  Future<void> waitUntilRestored() =>
      _restoreCompleter?.future ?? Future<void>.value();

  /// [authenticated]: người dùng đang đăng nhập; gửi kèm phiên để đặt cho chính
  /// mình không cần OTP.
  Future<bool> submit({
    required BookingSelection selection,
    required BookingPatientDraft patient,
    bool authenticated = false,
    String? termsVersion,
  }) async {
    if (_createInFlight ||
        state.isBusy ||
        state.status == BookingSubmissionStatus.restoring ||
        state.pending != null ||
        !selection.isComplete) {
      return false;
    }
    _createInFlight = true;
    state = const BookingSubmissionState(
      status: BookingSubmissionStatus.submitting,
    );
    try {
      final creation = await ref
          .read(bookingSubmissionRepositoryProvider)
          .create(
            selection: selection,
            patient: patient,
            authenticated: authenticated,
            termsVersion: termsVersion,
          );
      final confirmed = creation.confirmed;
      if (confirmed != null) {
        // Đã đăng nhập, đặt cho chính mình: lịch được xác nhận ngay, không có bước OTP.
        state = BookingSubmissionState(
          status: BookingSubmissionStatus.success,
          appointment: confirmed,
        );
        return true;
      }
      final pending = creation.pending!;
      await _savePendingSafely(pending);
      state = BookingSubmissionState(
        status: BookingSubmissionStatus.awaitingOtp,
        pending: pending,
      );
      return true;
    } on ApiException catch (error) {
      state = BookingSubmissionState(
        status: BookingSubmissionStatus.idle,
        error: error,
      );
      return false;
    } finally {
      _createInFlight = false;
    }
  }

  Future<bool> verifyOtp(String otp) async {
    final pending = state.pending;
    if (pending == null || state.isBusy) return false;
    state = BookingSubmissionState(
      status: BookingSubmissionStatus.verifyingOtp,
      pending: pending,
    );
    // Đã đăng nhập (có thể là tài khoản khác với email nhận OTP): chỉ xác nhận lịch, không xin phiên mới,
    // để không thay ngầm tài khoản đang dùng bằng tài khoản của email đặt lịch.
    final signedIn = ref.read(authControllerProvider).isAuthenticated;
    try {
      final verified = await ref
          .read(bookingSubmissionRepositoryProvider)
          .verify(pending: pending, otp: otp, issueSession: !signedIn);
      final appointment = verified.appointment;
      final session = verified.session;
      if (session != null &&
          !ref.read(authControllerProvider).isAuthenticated) {
        await ref.read(authControllerProvider.notifier).adoptSession(session);
      }
      await _clearPendingSafely();
      state = BookingSubmissionState(
        status: BookingSubmissionStatus.success,
        appointment: appointment,
      );
      return true;
    } on ApiException catch (error) {
      if (error.code == 'BOOKING_HOLD_EXPIRED' || error.statusCode == 410) {
        await _clearPendingSafely();
        state = BookingSubmissionState(
          status: BookingSubmissionStatus.expired,
          error: error,
        );
      } else {
        state = BookingSubmissionState(
          status: BookingSubmissionStatus.awaitingOtp,
          pending: pending,
          error: error,
        );
      }
      return false;
    }
  }

  Future<bool> resendOtp() async {
    final pending = state.pending;
    if (pending == null || state.isBusy) return false;
    state = BookingSubmissionState(
      status: BookingSubmissionStatus.resendingOtp,
      pending: pending,
    );
    try {
      final refreshed = await ref
          .read(bookingSubmissionRepositoryProvider)
          .resend(pending);
      await _savePendingSafely(refreshed);
      state = BookingSubmissionState(
        status: BookingSubmissionStatus.awaitingOtp,
        pending: refreshed,
      );
      return true;
    } on ApiException catch (error) {
      if (error.code == 'BOOKING_HOLD_EXPIRED' || error.statusCode == 410) {
        await _clearPendingSafely();
        state = BookingSubmissionState(
          status: BookingSubmissionStatus.expired,
          error: error,
        );
      } else {
        // Máy chủ báo còn phải chờ: đếm ngược theo đúng số giây đó.
        final retryAfter = error.retryAfterSeconds;
        final waiting = retryAfter == null
            ? pending
            : pending.copyWith(
                resendAvailableAt: DateTime.now().add(
                  Duration(seconds: retryAfter),
                ),
              );
        await _savePendingSafely(waiting);
        state = BookingSubmissionState(
          status: BookingSubmissionStatus.awaitingOtp,
          pending: waiting,
          error: error,
        );
      }
      return false;
    }
  }

  Future<void> reset() async {
    await _clearPendingSafely();
    state = const BookingSubmissionState.idle();
  }

  Future<bool> discardPending() async {
    final pending = state.pending;
    if (pending == null) return true;
    if (state.isBusy) return false;
    state = BookingSubmissionState(
      status: BookingSubmissionStatus.abandoning,
      pending: pending,
    );
    try {
      await ref.read(bookingSubmissionRepositoryProvider).abandon(pending);
      await _clearPendingSafely();
      state = const BookingSubmissionState.idle();
      return true;
    } on ApiException catch (error) {
      state = BookingSubmissionState(
        status: BookingSubmissionStatus.awaitingOtp,
        pending: pending,
        error: error,
      );
      return false;
    }
  }

  Future<void> expirePending() async {
    final pending = state.pending;
    if (pending == null || !pending.holdExpired) return;
    await _clearPendingSafely();
    state = const BookingSubmissionState(
      status: BookingSubmissionStatus.expired,
      error: ApiException(
        kind: ApiErrorKind.conflict,
        code: 'BOOKING_HOLD_EXPIRED',
        message: 'Thời gian giữ lịch đã hết. Vui lòng chọn lại giờ khám.',
      ),
    );
  }

  void dismissError() {
    final pending = state.pending;
    state = BookingSubmissionState(
      status: pending == null
          ? BookingSubmissionStatus.idle
          : BookingSubmissionStatus.awaitingOtp,
      pending: pending,
      appointment: state.appointment,
    );
  }

  Future<void> _restorePending() async {
    try {
      final pending = await ref.read(pendingBookingStoreProvider).read();
      if (pending == null) {
        state = const BookingSubmissionState.idle();
      } else if (pending.holdExpired) {
        await _clearPendingSafely();
        state = const BookingSubmissionState(
          status: BookingSubmissionStatus.expired,
          error: ApiException(
            kind: ApiErrorKind.conflict,
            code: 'BOOKING_HOLD_EXPIRED',
            message: 'Thời gian giữ lịch đã hết. Vui lòng chọn lại giờ khám.',
          ),
        );
      } else {
        state = BookingSubmissionState(
          status: BookingSubmissionStatus.awaitingOtp,
          pending: pending,
        );
      }
    } catch (error) {
      logSwallowedError('booking_submission_controller', error);
      state = const BookingSubmissionState.idle();
    } finally {
      final completer = _restoreCompleter;
      if (completer != null && !completer.isCompleted) completer.complete();
    }
  }

  Future<void> _savePendingSafely(PendingBooking pending) async {
    try {
      await ref.read(pendingBookingStoreProvider).write(pending);
    } catch (error) {
      logSwallowedError('booking_submission_controller', error);
      // The server result remains authoritative for the active app session.
    }
  }

  Future<void> _clearPendingSafely() async {
    try {
      await ref.read(pendingBookingStoreProvider).clear();
    } catch (error) {
      logSwallowedError('booking_submission_controller', error);
      // The in-memory state must still advance after a storage failure.
    }
  }
}
