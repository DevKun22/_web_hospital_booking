import 'dart:async';

import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_auth_controller.dart';

/// Đổi mật khẩu của bác sĩ. [forced] là lần đăng nhập đầu hoặc sau khi quản trị đặt lại mật khẩu: chưa đổi thì
/// chưa dùng được chức năng nào khác, nên màn này thay cho nội dung (xem `DoctorGate`) và chỉ cho đăng xuất.
class DoctorChangePasswordScreen extends ConsumerStatefulWidget {
  const DoctorChangePasswordScreen({super.key, this.forced = false});

  final bool forced;

  @override
  ConsumerState<DoctorChangePasswordScreen> createState() =>
      _DoctorChangePasswordScreenState();
}

class _DoctorChangePasswordScreenState
    extends ConsumerState<DoctorChangePasswordScreen> {
  final _formKey = GlobalKey<FormState>();
  final _current = TextEditingController();
  final _next = TextEditingController();
  final _confirm = TextEditingController();
  bool _hide = true;
  bool _saving = false;
  ApiException? _error;

  @override
  void dispose() {
    _current.dispose();
    _next.dispose();
    _confirm.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await ref
          .read(doctorAuthControllerProvider.notifier)
          .changePassword(_current.text, _next.text);
      if (!mounted) return;
      showAppToast(
        context,
        'Đã đổi mật khẩu. Các thiết bị khác cần đăng nhập lại.',
        tone: AppStatusTone.success,
      );
      if (!widget.forced) {
        if (context.canPop()) {
          context.pop();
        } else {
          context.go('/doctor/account');
        }
      }
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  InputDecoration _decoration(String label) => InputDecoration(
    labelText: label,
    suffixIcon: IconButton(
      tooltip: _hide ? 'Hiện mật khẩu' : 'Ẩn mật khẩu',
      onPressed: () => setState(() => _hide = !_hide),
      icon: Icon(
        _hide ? Icons.visibility_outlined : Icons.visibility_off_outlined,
      ),
    ),
  );

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(
        automaticallyImplyLeading: false,
        leading: widget.forced
            ? null
            : const AppRouteBackButton(fallbackLocation: '/doctor/account'),
        title: Text(widget.forced ? 'Đặt mật khẩu mới' : 'Đổi mật khẩu'),
        actions: [
          if (widget.forced)
            TextButton(
              onPressed: () => unawaited(
                ref.read(doctorAuthControllerProvider.notifier).logout(),
              ),
              child: const Text('Đăng xuất'),
            ),
        ],
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(AppSpacing.page),
          children: [
            if (widget.forced) ...[
              Text(
                'Tài khoản của bạn do cơ sở khám cấp hoặc vừa được đặt lại. Hãy đặt mật khẩu riêng trước khi tiếp tục.',
                style: text.bodyMedium?.copyWith(
                  color: context.colors.textSoft,
                ),
              ),
              const SizedBox(height: AppSpacing.md),
            ],
            if (_error != null) ...[
              AppErrorBanner(error: _error!),
              const SizedBox(height: AppSpacing.md),
            ],
            Form(
              key: _formKey,
              child: Column(
                children: [
                  TextFormField(
                    key: const Key('password-current'),
                    controller: _current,
                    obscureText: _hide,
                    // Giữ bàn phím mật khẩu cả khi hiện chữ: tắt gợi ý và tự sửa để chạm không chọn cả chuỗi như một từ.
                    keyboardType: TextInputType.visiblePassword,
                    enableSuggestions: false,
                    autocorrect: false,
                    decoration: _decoration('Mật khẩu hiện tại'),
                    validator: (value) =>
                        (value ?? '').isEmpty ? 'Nhập mật khẩu hiện tại' : null,
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  TextFormField(
                    key: const Key('password-new'),
                    controller: _next,
                    obscureText: _hide,
                    // Giữ bàn phím mật khẩu cả khi hiện chữ: tắt gợi ý và tự sửa để chạm không chọn cả chuỗi như một từ.
                    keyboardType: TextInputType.visiblePassword,
                    enableSuggestions: false,
                    autocorrect: false,
                    decoration: _decoration('Mật khẩu mới'),
                    validator: (value) {
                      final v = value ?? '';
                      if (v.length < 8) return 'Mật khẩu mới tối thiểu 8 ký tự';
                      if (v.length > 72) return 'Mật khẩu mới tối đa 72 ký tự';
                      if (v == _current.text) {
                        return 'Mật khẩu mới phải khác mật khẩu hiện tại';
                      }
                      return null;
                    },
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  TextFormField(
                    key: const Key('password-confirm'),
                    controller: _confirm,
                    obscureText: _hide,
                    // Giữ bàn phím mật khẩu cả khi hiện chữ: tắt gợi ý và tự sửa để chạm không chọn cả chuỗi như một từ.
                    keyboardType: TextInputType.visiblePassword,
                    enableSuggestions: false,
                    autocorrect: false,
                    decoration: _decoration('Nhập lại mật khẩu mới'),
                    validator: (value) =>
                        value == _next.text ? null : 'Hai mật khẩu chưa khớp',
                  ),
                ],
              ),
            ),
            const SizedBox(height: AppSpacing.lg),
            AppPrimaryButton(
              label: 'Lưu mật khẩu',
              loading: _saving,
              onPressed: _saving ? null : () => unawaited(_submit()),
            ),
          ],
        ),
      ),
    );
  }
}
