import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';

/// Số chữ số của mã OTP.
const otpLength = 6;

/// Ô mã 6 số: sáu ô hiển thị, một ô nhập ẩn phía trên nhận gõ, dán cả mã và tự điền mã từ hệ thống.
class OtpCodeField extends StatelessWidget {
  const OtpCodeField({
    super.key,
    required this.controller,
    required this.focusNode,
    this.enabled = true,
  });

  final TextEditingController controller;
  final FocusNode focusNode;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    return Semantics(
      label: 'Mã xác thực 6 chữ số',
      child: Stack(
        alignment: Alignment.center,
        children: [
          ListenableBuilder(
            listenable: Listenable.merge([controller, focusNode]),
            builder: (context, _) {
              final value = controller.text;
              // Ô đang chờ nhập (ô cuối khi đã đủ số) có viền đậm màu chính.
              final active = value.length < otpLength
                  ? value.length
                  : otpLength - 1;
              return Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  for (var i = 0; i < otpLength; i += 1) ...[
                    if (i > 0) const SizedBox(width: AppSpacing.xs),
                    Flexible(
                      child: ConstrainedBox(
                        constraints: const BoxConstraints(
                          maxWidth: AppSize.controlHeight,
                        ),
                        child: AspectRatio(
                          aspectRatio: 0.85,
                          child: DecoratedBox(
                            decoration: BoxDecoration(
                              color: colors.surface,
                              borderRadius: BorderRadius.circular(AppRadius.sm),
                              border: focusNode.hasFocus && i == active
                                  ? Border.all(color: colors.primary, width: 2)
                                  : Border.all(color: colors.border),
                            ),
                            child: Center(
                              child: Text(
                                i < value.length ? value[i] : '',
                                style: text.headlineSmall,
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                  ],
                ],
              );
            },
          ),
          Positioned.fill(
            child: Opacity(
              opacity: 0,
              child: TextField(
                controller: controller,
                focusNode: focusNode,
                enabled: enabled,
                autofocus: true,
                keyboardType: TextInputType.number,
                autofillHints: const [AutofillHints.oneTimeCode],
                inputFormatters: [
                  FilteringTextInputFormatter.digitsOnly,
                  LengthLimitingTextInputFormatter(otpLength),
                ],
                showCursor: false,
                enableInteractiveSelection: true,
                decoration: const InputDecoration(
                  border: InputBorder.none,
                  filled: false,
                  counterText: '',
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
