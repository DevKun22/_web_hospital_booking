import 'package:hospital_booking_mobile/features/auth/presentation/otp_code_field.dart';
export 'package:hospital_booking_mobile/features/auth/presentation/otp_code_field.dart';
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/config/app_brand.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/providers/app_providers.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_controller.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_state.dart';
import 'package:hospital_booking_mobile/features/legal/legal.dart';

final _emailPattern = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$');

/// Khối đăng nhập người khám, căn giữa, hai bước trên cùng một chỗ: nhập email rồi nhập mã 6 số.
/// Dùng ở màn /login và ngay trong màn cần tài khoản (AuthGate), nên đăng nhập xong không phải chuyển trang.
/// Bước đang hiện suy ra từ trạng thái đăng nhập (đã có mã gửi đi thì là bước nhập mã).
class LoginPanel extends ConsumerStatefulWidget {
  const LoginPanel({super.key, this.reason, this.returnTo});

  /// Câu nói vì sao cần đăng nhập ("Đăng nhập để xem lịch hẹn"); không có thì dùng câu chung.
  final String? reason;
  final String? returnTo;

  @override
  ConsumerState<LoginPanel> createState() => _LoginPanelState();
}

class _LoginPanelState extends ConsumerState<LoginPanel> {
  final _formKey = GlobalKey<FormState>();
  final _emailController = TextEditingController();
  final _otpController = TextEditingController();
  final _otpFocus = FocusNode();
  bool _termsAccepted = false;
  bool _resending = false;
  late final Timer _ticker;
  DateTime? _resendAt;

  @override
  void initState() {
    super.initState();
    _emailController.text = ref.read(authControllerProvider).email ?? '';
    _otpController.addListener(_onOtpChanged);
    // Một nhịp mỗi giây cho cả hai đồng hồ ở bước nhập mã: hạn của mã và thời gian chờ gửi lại.
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted && _isOtpStep(ref.read(authControllerProvider))) {
        setState(() {});
      }
    });
  }

  static bool _isOtpStep(AuthState auth) =>
      auth.challenge != null &&
      (auth.status == AuthStatus.awaitingOtp ||
          auth.status == AuthStatus.verifyingOtp);

  /// Số giây còn lại của mã đang dùng; 0 là mã đã hết hạn.
  int _secondsUntilExpiry(AuthState auth) {
    final expiresAt = auth.challenge?.expiresAt;
    if (expiresAt == null) return 0;
    final left = expiresAt.difference(DateTime.now()).inSeconds;
    return left < 0 ? 0 : left;
  }

  @override
  void dispose() {
    _ticker.cancel();
    _emailController.dispose();
    _otpController.dispose();
    _otpFocus.dispose();
    super.dispose();
  }

  void _onOtpChanged() {
    setState(() {});
    final auth = ref.read(authControllerProvider);
    // Đủ 6 số (gõ hoặc dán từ email) thì tự xác nhận.
    if (_otpController.text.length == otpLength &&
        auth.status == AuthStatus.awaitingOtp &&
        _secondsUntilExpiry(auth) > 0) {
      unawaited(_verify());
    }
  }

  void _startResendCountdown([Duration? wait]) {
    final seconds =
        ref.read(authControllerProvider).challenge?.resendAfterSeconds ?? 60;
    setState(
      () => _resendAt = DateTime.now().add(wait ?? Duration(seconds: seconds)),
    );
  }

  int get _secondsUntilResend {
    final at = _resendAt;
    if (at == null) return 0;
    final left = at.difference(DateTime.now()).inSeconds;
    return left < 0 ? 0 : left;
  }

  Future<void> _sendCode() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    // Cơ sở khám đã soạn điều khoản thì phải đồng ý trước khi gửi OTP.
    final terms = requiredTerms(ref);
    if (terms != null && !_termsAccepted) return showTermsRequired(context);
    await _request(terms?.version);
  }

  /// Gửi lại mã ở bước nhập mã: mã cũ vẫn dùng được cho tới khi mã mới gửi thành công.
  /// Máy chủ báo còn phải chờ thì đếm ngược theo đúng số giây máy chủ trả về.
  Future<void> _resend() async {
    setState(() => _resending = true);
    final sent = await ref
        .read(authControllerProvider.notifier)
        .resendOtp(termsVersion: requiredTerms(ref)?.version);
    if (!mounted) return;
    setState(() => _resending = false);
    if (sent) {
      _otpController.clear();
      _startResendCountdown();
      _otpFocus.requestFocus();
      return;
    }
    final error = ref
        .read(authControllerProvider)
        .errorFor(AuthErrorOrigin.requestOtp);
    final retryAfter = error?.retryAfterSeconds;
    if (error?.code == 'OTP_COOLDOWN' && retryAfter != null) {
      _startResendCountdown(Duration(seconds: retryAfter));
    } else if (refreshIfTermsRejected(ref, error?.code)) {
      // Máy chủ đòi đồng ý lại: quay về bước email để đồng ý bản mới rồi gửi mã.
      _changeEmail();
      setState(() => _termsAccepted = false);
      showTermsRequired(context);
    }
  }

  Future<void> _request(String? termsVersion) async {
    final sent = await ref
        .read(authControllerProvider.notifier)
        .requestOtp(
          _emailController.text.trim(),
          returnTo: widget.returnTo,
          termsVersion: termsVersion,
        );
    if (!mounted) return;
    if (sent) {
      _otpController.clear();
      _startResendCountdown();
      _otpFocus.requestFocus();
      return;
    }
    final error = ref
        .read(authControllerProvider)
        .errorFor(AuthErrorOrigin.requestOtp);
    if (refreshIfTermsRejected(ref, error?.code)) {
      setState(() => _termsAccepted = false);
    }
  }

  Future<void> _verify() async {
    final otp = _otpController.text;
    if (otp.length != otpLength) return;
    final ok = await ref.read(authControllerProvider.notifier).verifyOtp(otp);
    if (!ok && mounted) _otpController.clear();
  }

  void _changeEmail() {
    ref.read(authControllerProvider.notifier).restartLogin();
    _otpController.clear();
    _resendAt = null;
  }

  @override
  Widget build(BuildContext context) {
    final auth = ref.watch(authControllerProvider);
    // Giữ điều khoản đã đồng ý suốt hai bước: ô đồng ý không còn ở bước nhập mã, nhưng gửi lại mã vẫn cần phiên bản này.
    ref.watch(legalDocumentsProvider);
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final onOtpStep = _isOtpStep(auth);
    // Ở bước nhập mã, lỗi có thể đến từ xác nhận mã hoặc từ gửi lại mã.
    final error = onOtpStep
        ? auth.errorFor(AuthErrorOrigin.verifyOtp) ??
              auth.errorFor(AuthErrorOrigin.requestOtp)
        : auth.errorFor(AuthErrorOrigin.requestOtp) ??
              auth.errorFor(AuthErrorOrigin.session);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const Center(
          child: AppBrandLogo(variant: AppBrandLogoVariant.full, width: 200),
        ),
        const SizedBox(height: AppSpacing.md),
        Text(
          onOtpStep ? 'Nhập mã 6 số' : 'Đăng nhập người khám',
          textAlign: TextAlign.center,
          style: text.headlineSmall,
        ),
        const SizedBox(height: AppSpacing.xxs),
        if (onOtpStep)
          Wrap(
            alignment: WrapAlignment.center,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Text(
                'Đã gửi tới ${auth.challenge?.maskedTarget ?? auth.email ?? ''}',
                textAlign: TextAlign.center,
                style: text.bodyMedium?.copyWith(color: colors.muted),
              ),
              TextButton(
                onPressed: auth.status == AuthStatus.verifyingOtp
                    ? null
                    : _changeEmail,
                child: const Text('Đổi email'),
              ),
            ],
          )
        else
          Text(
            widget.reason ??
                'Xem lịch hẹn, kết quả khám và hóa đơn. Mã gửi về email, không cần mật khẩu.',
            textAlign: TextAlign.center,
            style: text.bodyMedium?.copyWith(color: colors.muted),
          ),
        const SizedBox(height: AppSpacing.lg),
        if (error != null) ...[
          AppErrorBanner(
            error: error,
            onDismiss: ref.read(authControllerProvider.notifier).dismissError,
          ),
          const SizedBox(height: AppSpacing.md),
        ],
        if (onOtpStep) ..._otpStep(auth) else ..._emailStep(auth),
      ],
    );
  }

  List<Widget> _emailStep(AuthState auth) => [
    Form(
      key: _formKey,
      child: TextFormField(
        controller: _emailController,
        keyboardType: TextInputType.emailAddress,
        textInputAction: TextInputAction.done,
        autofillHints: const [AutofillHints.email],
        decoration: const InputDecoration(
          labelText: 'Email',
          hintText: 'ban@email.com',
          prefixIcon: Icon(Icons.email_outlined),
        ),
        validator: (value) => _emailPattern.hasMatch(value?.trim() ?? '')
            ? null
            : 'Nhập email hợp lệ',
        onFieldSubmitted: (_) => _sendCode(),
      ),
    ),
    const SizedBox(height: AppSpacing.xs),
    TermsConsentTile(
      value: _termsAccepted,
      onChanged: (value) => setState(() => _termsAccepted = value),
    ),
    const SizedBox(height: AppSpacing.sm),
    AppPrimaryButton(
      label: 'Gửi mã',
      loading: auth.status == AuthStatus.requestingOtp,
      onPressed: _sendCode,
    ),
    const SizedBox(height: AppSpacing.md),
    Text(
      'Lần đầu dùng ${AppBrand.name}? Tài khoản tự tạo khi bạn xác nhận mã.',
      textAlign: TextAlign.center,
      style: Theme.of(
        context,
      ).textTheme.bodySmall?.copyWith(color: context.colors.muted),
    ),
    // Bác sĩ có tài khoản riêng do cơ sở khám cấp, đăng nhập bằng mật khẩu và mã xác thực.
    const SizedBox(height: AppSpacing.sm),
    TextButton(
      key: const Key('login-doctor-entry'),
      onPressed: () => context.go('/doctor/login'),
      child: const Text('Dành cho bác sĩ'),
    ),
  ];

  List<Widget> _otpStep(AuthState auth) {
    final verifying = auth.status == AuthStatus.verifyingOtp;
    // Mã thử nghiệm chỉ có khi máy chủ chạy chế độ phát triển, và chỉ hiện khi app bật nhật ký mạng.
    final debugOtp =
        auth.challenge?.debugOtp != null &&
            ref.watch(appConfigProvider).enableNetworkLogs
        ? auth.challenge?.debugOtp
        : null;
    final wait = _secondsUntilResend;
    final expiresIn = _secondsUntilExpiry(auth);
    final expired = expiresIn == 0;
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    return [
      OtpCodeField(
        controller: _otpController,
        focusNode: _otpFocus,
        enabled: !verifying && !expired,
      ),
      const SizedBox(height: AppSpacing.sm),
      Text(
        expired
            ? 'Mã đã hết hạn. Hãy gửi lại mã mới.'
            : 'Mã hết hạn sau ${expiresIn ~/ 60}:${(expiresIn % 60).toString().padLeft(2, '0')}',
        textAlign: TextAlign.center,
        style: text.bodySmall?.copyWith(
          color: expired ? colors.danger : colors.muted,
        ),
      ),
      if (debugOtp != null) ...[
        const SizedBox(height: AppSpacing.sm),
        Text(
          'OTP thử nghiệm: $debugOtp',
          textAlign: TextAlign.center,
          style: Theme.of(context).textTheme.labelLarge,
        ),
      ],
      const SizedBox(height: AppSpacing.lg),
      AppPrimaryButton(
        label: 'Xác nhận',
        loading: verifying,
        onPressed: _otpController.text.length == otpLength && !expired
            ? _verify
            : null,
      ),
      const SizedBox(height: AppSpacing.xs),
      Center(
        child: TextButton.icon(
          onPressed: wait > 0 || verifying || _resending ? null : _resend,
          icon: _resending
              ? const SizedBox.square(
                  dimension: AppIconSize.sm,
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
              : const Icon(Icons.refresh_outlined),
          label: Text(
            _resending
                ? 'Đang gửi lại mã'
                : wait > 0
                ? 'Gửi lại mã sau ${wait}s'
                : 'Gửi lại mã',
          ),
        ),
      ),
      Text(
        'Chưa thấy thư? Xem cả mục thư rác. Mã dán từ email sẽ tự điền.',
        textAlign: TextAlign.center,
        style: text.bodySmall?.copyWith(color: colors.muted),
      ),
    ];
  }
}
