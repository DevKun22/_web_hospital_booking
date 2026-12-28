import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/auth/presentation/otp_code_field.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_providers.dart';

enum _Step { email, code, password }

/// Bác sĩ quên mật khẩu: nhập email, nhập mã gửi tới email, đặt mật khẩu mới. Cùng luồng với trang đăng nhập nội bộ trên web.
class DoctorForgotPasswordScreen extends ConsumerStatefulWidget {
  const DoctorForgotPasswordScreen({super.key});

  @override
  ConsumerState<DoctorForgotPasswordScreen> createState() =>
      _DoctorForgotPasswordScreenState();
}

class _DoctorForgotPasswordScreenState
    extends ConsumerState<DoctorForgotPasswordScreen> {
  final _formKey = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _otp = TextEditingController();
  final _next = TextEditingController();
  final _confirm = TextEditingController();
  final _otpFocus = FocusNode();
  _Step _step = _Step.email;
  String _resetToken = '';
  DateTime? _expiresAt;
  DateTime? _resendAt;
  bool _hide = true;
  bool _busy = false;
  ApiException? _error;
  Timer? _ticker;

  @override
  void initState() {
    super.initState();
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted && _step == _Step.code) setState(() {});
    });
    _otp.addListener(() {
      if (mounted) setState(() {});
    });
  }

  @override
  void dispose() {
    _ticker?.cancel();
    _email.dispose();
    _otp.dispose();
    _next.dispose();
    _confirm.dispose();
    _otpFocus.dispose();
    super.dispose();
  }

  int _left(DateTime? until) {
    final left = until?.difference(DateTime.now()).inSeconds ?? 0;
    return left < 0 ? 0 : left;
  }

  Future<void> _run(Future<void> Function() work) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await work();
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() {
        _error = error;
        if (_step == _Step.code) _otp.clear();
        if (error.code == 'PASSWORD_RESET_EXPIRED') {
          _next.clear();
          _confirm.clear();
          _step = _Step.email;
        }
      });
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _askCode() => _run(() async {
    final sent = await ref
        .read(doctorAuthRepositoryProvider)
        .requestPasswordReset(_email.text);
    if (!mounted) return;
    final now = DateTime.now();
    setState(() {
      _expiresAt = now.add(Duration(seconds: sent.expiresIn));
      _resendAt = now.add(Duration(seconds: sent.resendAfter));
      _otp.clear();
      _step = _Step.code;
    });
    _otpFocus.requestFocus();
  });

  Future<void> _submit() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    final repository = ref.read(doctorAuthRepositoryProvider);
    switch (_step) {
      case _Step.email:
        await _askCode();
      case _Step.code:
        await _run(() async {
          final token = await repository.verifyPasswordReset(
            _email.text,
            _otp.text,
          );
          if (!mounted) return;
          setState(() {
            _resetToken = token;
            _step = _Step.password;
          });
        });
      case _Step.password:
        await _run(() async {
          await repository.completePasswordReset(_resetToken, _next.text);
          if (!mounted) return;
          showAppToast(
            context,
            'Đã đặt mật khẩu mới. Hãy đăng nhập lại.',
            tone: AppStatusTone.success,
          );
          context.go('/doctor/login');
        });
    }
  }

  void _back() {
    if (_busy) return;
    if (_step == _Step.email) {
      context.go('/doctor/login');
    } else {
      setState(() {
        _error = null;
        _step = _Step.email;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final expired = _step == _Step.code && _left(_expiresAt) == 0;
    final (title, lead, action) = switch (_step) {
      _Step.email => (
        'Quên mật khẩu',
        'Nhập email của tài khoản do cơ sở khám cấp để nhận mã.',
        'Gửi mã',
      ),
      _Step.code => (
        'Nhập mã xác thực',
        'Nếu ${_email.text.trim()} có tài khoản nội bộ, mã 6 số đã được gửi tới đó. Nếu chưa thấy, hãy xem cả thư rác.',
        'Tiếp tục',
      ),
      _Step.password => (
        'Đặt mật khẩu mới',
        'Mật khẩu từ 8 ký tự và khác mật khẩu cũ.',
        'Đổi mật khẩu',
      ),
    };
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
            icon: const Icon(Icons.arrow_back_outlined),
            tooltip: 'Quay lại',
          ),
        ),
        body: SafeArea(
          top: false,
          child: ListView(
            padding: const EdgeInsets.fromLTRB(
              AppSpacing.xl,
              0,
              AppSpacing.xl,
              AppSpacing.xl,
            ),
            children: [
              Text(title, style: text.headlineSmall),
              const SizedBox(height: AppSpacing.xs),
              Text(
                lead,
                style: text.bodyMedium?.copyWith(color: colors.textSoft),
              ),
              const SizedBox(height: AppSpacing.lg),
              if (_error != null) ...[
                AppErrorBanner(error: _error!),
                const SizedBox(height: AppSpacing.md),
              ],
              Form(
                key: _formKey,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: switch (_step) {
                    _Step.email => [_emailField()],
                    _Step.code => _codeFields(expired),
                    _Step.password => [
                      _passwordField('reset-new', 'Mật khẩu mới', _next, (v) {
                        if (v.length < 8) {
                          return 'Mật khẩu mới tối thiểu 8 ký tự';
                        }
                        return v.length > 72
                            ? 'Mật khẩu mới tối đa 72 ký tự'
                            : null;
                      }),
                      const SizedBox(height: AppSpacing.sm),
                      _passwordField(
                        'reset-confirm',
                        'Nhập lại mật khẩu mới',
                        _confirm,
                        (v) =>
                            v == _next.text ? null : 'Hai mật khẩu chưa khớp',
                      ),
                    ],
                  },
                ),
              ),
              const SizedBox(height: AppSpacing.lg),
              AppPrimaryButton(
                label: action,
                loading: _busy,
                onPressed:
                    _busy ||
                        (_step == _Step.code &&
                            (expired || _otp.text.length < otpLength))
                    ? null
                    : () => unawaited(_submit()),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _emailField() => TextFormField(
    key: const Key('reset-email'),
    controller: _email,
    keyboardType: TextInputType.emailAddress,
    autofillHints: const [AutofillHints.username],
    textInputAction: TextInputAction.done,
    onFieldSubmitted: (_) => unawaited(_submit()),
    decoration: const InputDecoration(labelText: 'Email'),
    validator: (value) =>
        (value ?? '').contains('@') ? null : 'Nhập email hợp lệ',
  );

  List<Widget> _codeFields(bool expired) {
    final left = _left(_expiresAt);
    final resend = _left(_resendAt);
    return [
      OtpCodeField(
        controller: _otp,
        focusNode: _otpFocus,
        enabled: !_busy && !expired,
      ),
      const SizedBox(height: AppSpacing.sm),
      Text(
        expired
            ? 'Mã đã hết hạn. Hãy gửi lại mã mới.'
            : 'Mã hết hạn sau ${left ~/ 60}:${(left % 60).toString().padLeft(2, '0')}',
        textAlign: TextAlign.center,
        style: Theme.of(context).textTheme.bodySmall?.copyWith(
          color: expired ? context.colors.danger : context.colors.muted,
        ),
      ),
      TextButton(
        onPressed: _busy || resend > 0 ? null : () => unawaited(_askCode()),
        child: Text(resend > 0 ? 'Gửi lại mã sau $resend giây' : 'Gửi lại mã'),
      ),
    ];
  }

  Widget _passwordField(
    String key,
    String label,
    TextEditingController controller,
    String? Function(String value) check,
  ) => TextFormField(
    key: Key(key),
    controller: controller,
    obscureText: _hide,
    // Giữ bàn phím mật khẩu cả khi hiện chữ: tắt gợi ý và tự sửa.
    keyboardType: TextInputType.visiblePassword,
    enableSuggestions: false,
    autocorrect: false,
    decoration: InputDecoration(
      labelText: label,
      suffixIcon: IconButton(
        tooltip: _hide ? 'Hiện mật khẩu' : 'Ẩn mật khẩu',
        onPressed: () => setState(() => _hide = !_hide),
        icon: Icon(
          _hide ? Icons.visibility_outlined : Icons.visibility_off_outlined,
        ),
      ),
    ),
    validator: (value) => check(value ?? ''),
  );
}
