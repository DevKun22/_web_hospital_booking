import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/auth/presentation/otp_code_field.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_auth_controller.dart';

/// Đăng nhập dành cho bác sĩ: bước 1 email và mật khẩu, bước 2 mã xác thực gửi tới email.
/// Tài khoản do cơ sở khám cấp; app không có đăng ký.
class DoctorLoginScreen extends ConsumerStatefulWidget {
  const DoctorLoginScreen({super.key});

  @override
  ConsumerState<DoctorLoginScreen> createState() => _DoctorLoginScreenState();
}

class _DoctorLoginScreenState extends ConsumerState<DoctorLoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _otp = TextEditingController();
  final _otpFocus = FocusNode();
  bool _hidePassword = true;
  Timer? _ticker;
  DateTime? _lockedUntil;

  @override
  void initState() {
    super.initState();
    _otp.addListener(_onOtpChanged);
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() {});
    });
  }

  @override
  void dispose() {
    _ticker?.cancel();
    _email.dispose();
    _password.dispose();
    _otp.dispose();
    _otpFocus.dispose();
    super.dispose();
  }

  int _secondsLeft(DoctorAuthState auth) {
    final expiresAt = auth.challenge?.expiresAt;
    if (expiresAt == null) return 0;
    final left = expiresAt.difference(DateTime.now()).inSeconds;
    return left < 0 ? 0 : left;
  }

  /// Máy chủ khóa tạm sau nhiều lần sai: ghi lại mốc mở khóa để đếm ngược và khóa nút gửi.
  void _trackLock(ApiException? error) {
    final seconds = error?.retryAfterSeconds;
    if (error?.code == 'LOGIN_RATE_LIMITED' && seconds != null) {
      _lockedUntil = DateTime.now().add(Duration(seconds: seconds));
    }
  }

  int get _lockSecondsLeft {
    final until = _lockedUntil;
    if (until == null) return 0;
    final left = (until.difference(DateTime.now()).inMilliseconds / 1000)
        .ceil();
    return left < 0 ? 0 : left;
  }

  void _onOtpChanged() {
    final auth = ref.read(doctorAuthControllerProvider);
    // Đủ 6 số (gõ hoặc dán từ email) thì tự xác nhận.
    if (_otp.text.length == otpLength &&
        auth.status == DoctorAuthStatus.awaitingOtp &&
        _secondsLeft(auth) > 0) {
      unawaited(_verify());
    }
  }

  Future<void> _login() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    FocusScope.of(context).unfocus();
    final sent = await ref
        .read(doctorAuthControllerProvider.notifier)
        .login(_email.text, _password.text);
    if (sent && mounted) {
      _otp.clear();
      _otpFocus.requestFocus();
    }
  }

  Future<void> _verify() async {
    final ok = await ref
        .read(doctorAuthControllerProvider.notifier)
        .verifyOtp(_otp.text);
    if (!mounted) return;
    if (ok) {
      context.go('/doctor');
    } else {
      _otp.clear();
    }
  }

  void _back() {
    final auth = ref.read(doctorAuthControllerProvider);
    if (auth.isBusy) return;
    if (auth.challenge != null) {
      ref.read(doctorAuthControllerProvider.notifier).restart();
      _otp.clear();
    } else {
      context.go('/home');
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = ref.watch(doctorAuthControllerProvider);
    ref.listen(
      doctorAuthControllerProvider,
      (_, next) => _trackLock(next.error),
    );
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final lockLeft = _lockSecondsLeft;
    final onOtp =
        auth.challenge != null &&
        (auth.status == DoctorAuthStatus.awaitingOtp ||
            auth.status == DoctorAuthStatus.verifyingOtp);
    final secondsLeft = _secondsLeft(auth);
    final expired = onOtp && secondsLeft == 0;
    return PopScope<void>(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _back();
      },
      child: Scaffold(
        backgroundColor: colors.canvas,
        appBar: AppBar(
          backgroundColor: colors.canvas,
          leading: IconButton(
            onPressed: _back,
            icon: Icon(
              onOtp ? Icons.arrow_back_outlined : Icons.close_outlined,
            ),
            tooltip: onOtp ? 'Quay lại' : 'Về trang chủ',
          ),
        ),
        body: SafeArea(
          top: false,
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.xl,
                0,
                AppSpacing.xl,
                AppSpacing.xl,
              ),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 420),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      onOtp ? 'Nhập mã xác thực' : 'Đăng nhập dành cho bác sĩ',
                      style: text.headlineSmall,
                    ),
                    const SizedBox(height: AppSpacing.xs),
                    Text(
                      onOtp
                          ? 'Mã gồm 6 số đã gửi tới ${auth.challenge?.maskedTarget ?? 'email của bạn'}.'
                          : 'Dùng tài khoản do cơ sở khám cấp. Mã xác thực sẽ được gửi tới email của bạn.',
                      style: text.bodyMedium?.copyWith(color: colors.textSoft),
                    ),
                    const SizedBox(height: AppSpacing.lg),
                    if (lockLeft > 0) ...[
                      _LockNotice(secondsLeft: lockLeft),
                      const SizedBox(height: AppSpacing.md),
                    ] else if (auth.error != null) ...[
                      AppErrorBanner(error: auth.error!),
                      if (auth.error!.attemptsLeft != null) ...[
                        const SizedBox(height: AppSpacing.xs),
                        Text(
                          auth.error!.attemptsLeft == 0
                              ? 'Bạn đã hết lượt thử.'
                              : 'Còn ${auth.error!.attemptsLeft} lần thử trước khi bị khóa tạm.',
                          style: text.bodySmall?.copyWith(color: colors.danger),
                        ),
                      ],
                      const SizedBox(height: AppSpacing.md),
                    ],
                    if (onOtp)
                      ..._otpStep(auth, expired, secondsLeft)
                    else
                      ..._credentialsStep(auth, lockLeft > 0),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  List<Widget> _credentialsStep(DoctorAuthState auth, bool locked) => [
    Form(
      key: _formKey,
      child: Column(
        children: [
          TextFormField(
            key: const Key('doctor-email'),
            controller: _email,
            keyboardType: TextInputType.emailAddress,
            autofillHints: const [AutofillHints.username],
            textInputAction: TextInputAction.next,
            decoration: const InputDecoration(labelText: 'Email'),
            validator: (value) =>
                (value ?? '').contains('@') ? null : 'Nhập email hợp lệ',
          ),
          const SizedBox(height: AppSpacing.sm),
          TextFormField(
            key: const Key('doctor-password'),
            controller: _password,
            obscureText: _hidePassword,
            // Giữ bàn phím mật khẩu cả khi hiện chữ: tắt gợi ý và tự sửa để chạm không chọn cả chuỗi như một từ.
            keyboardType: TextInputType.visiblePassword,
            enableSuggestions: false,
            autocorrect: false,
            autofillHints: const [AutofillHints.password],
            textInputAction: TextInputAction.done,
            onFieldSubmitted: (_) => unawaited(_login()),
            decoration: InputDecoration(
              labelText: 'Mật khẩu',
              suffixIcon: IconButton(
                tooltip: _hidePassword ? 'Hiện mật khẩu' : 'Ẩn mật khẩu',
                onPressed: () => setState(() => _hidePassword = !_hidePassword),
                icon: Icon(
                  _hidePassword
                      ? Icons.visibility_outlined
                      : Icons.visibility_off_outlined,
                ),
              ),
            ),
            validator: (value) =>
                (value ?? '').length >= 6 ? null : 'Mật khẩu tối thiểu 6 ký tự',
          ),
        ],
      ),
    ),
    const SizedBox(height: AppSpacing.lg),
    AppPrimaryButton(
      label: 'Gửi mã xác thực',
      loading: auth.status == DoctorAuthStatus.requestingOtp,
      onPressed: auth.isBusy || locked ? null : () => unawaited(_login()),
    ),
    const SizedBox(height: AppSpacing.xs),
    TextButton(
      onPressed: auth.isBusy
          ? null
          : () => context.go('/doctor/forgot-password'),
      child: const Text('Quên mật khẩu?'),
    ),
  ];

  List<Widget> _otpStep(DoctorAuthState auth, bool expired, int secondsLeft) {
    final colors = context.colors;
    final verifying = auth.status == DoctorAuthStatus.verifyingOtp;
    return [
      OtpCodeField(
        controller: _otp,
        focusNode: _otpFocus,
        enabled: !verifying && !expired,
      ),
      const SizedBox(height: AppSpacing.sm),
      Text(
        expired
            ? 'Mã đã hết hạn. Hãy quay lại và đăng nhập lại.'
            : 'Mã hết hạn sau ${secondsLeft ~/ 60}:${(secondsLeft % 60).toString().padLeft(2, '0')}',
        textAlign: TextAlign.center,
        style: Theme.of(context).textTheme.bodySmall?.copyWith(
          color: expired ? colors.danger : colors.muted,
        ),
      ),
      const SizedBox(height: AppSpacing.lg),
      AppPrimaryButton(
        label: 'Xác nhận',
        loading: verifying,
        onPressed: verifying || expired || _otp.text.length < otpLength
            ? null
            : () => unawaited(_verify()),
      ),
    ];
  }
}

/// Thông báo bị khóa tạm kèm đếm ngược; màn hình tự làm mới mỗi giây nên số giây luôn đúng.
class _LockNotice extends StatelessWidget {
  const _LockNotice({required this.secondsLeft});

  final int secondsLeft;

  String get _label {
    final minutes = secondsLeft ~/ 60;
    final seconds = (secondsLeft % 60).toString().padLeft(2, '0');
    return minutes >= 60
        ? '${minutes ~/ 60} giờ ${minutes % 60} phút'
        : '$minutes:$seconds';
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    return Container(
      key: const Key('doctor-login-lock'),
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: colors.danger.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(AppRadius.md),
      ),
      child: Row(
        children: [
          Icon(Icons.lock_clock_outlined, color: colors.danger),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Text(
              'Đăng nhập tạm khóa do nhập sai nhiều lần. Thử lại sau $_label.',
              style: text.bodyMedium?.copyWith(color: colors.danger),
            ),
          ),
        ],
      ),
    );
  }
}
