import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/features/chatbot/application/chatbot_controller.dart';
import 'package:hospital_booking_mobile/features/chatbot/presentation/widgets/chatbot_listening_panel.dart';

/// Chỉ hiện khi trợ lý chưa dùng được; bình thường trạng thái là chấm xanh cạnh tên Kun.
class ChatbotAvailabilityBar extends StatelessWidget {
  const ChatbotAvailabilityBar({super.key, required this.state});

  final ChatbotState state;

  @override
  Widget build(BuildContext context) {
    if (state.availability == ChatbotAvailability.ready) {
      return const SizedBox.shrink();
    }
    final (icon, text, color) = switch (state.availability) {
      ChatbotAvailability.checking || ChatbotAvailability.ready => (
        Icons.sync_outlined,
        'Đang kiểm tra trạng thái trợ lý…',
        Theme.of(context).colorScheme.secondary,
      ),
      ChatbotAvailability.disabled => (
        Icons.pause_circle_outline_outlined,
        'Trợ lý đang tạm tắt',
        Theme.of(context).colorScheme.onSurfaceVariant,
      ),
      ChatbotAvailability.unavailable => (
        Icons.cloud_off_outlined,
        'Chưa thể kết nối trợ lý',
        Theme.of(context).colorScheme.error,
      ),
    };
    return Container(
      width: double.infinity,
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.surface,
        border: Border(
          bottom: BorderSide(
            color: Theme.of(context).colorScheme.outlineVariant,
          ),
        ),
      ),
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.md,
        vertical: AppSpacing.xs,
      ),
      child: Row(
        children: [
          Icon(icon, size: 14, color: color),
          const SizedBox(width: AppSpacing.xs),
          Expanded(
            child: Text(
              text,
              style: Theme.of(
                context,
              ).textTheme.bodySmall?.copyWith(color: color),
            ),
          ),
        ],
      ),
    );
  }
}

const _counterFrom = 400;

class ChatbotComposer extends StatelessWidget {
  const ChatbotComposer({
    super.key,
    required this.state,
    required this.inputController,
    required this.onSend,
    required this.onDismissError,
    this.onRetry,
    this.starting = false,
    this.listening = false,
    required this.onMic,
    required this.onVoiceDone,
    required this.onVoiceCancel,
  });

  /// Đang xin quyền, micro chưa mở: chưa được báo là đang nghe.
  final bool starting;

  /// Đang nghe người dùng nói: ô nhập nhường chỗ cho màn nghe.
  final bool listening;
  final VoidCallback onMic;
  final VoidCallback onVoiceDone;
  final VoidCallback onVoiceCancel;
  final ChatbotState state;
  final TextEditingController inputController;
  final VoidCallback onSend;
  final VoidCallback onDismissError;
  final Future<bool> Function()? onRetry;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Theme.of(context).colorScheme.surface,
      elevation: 8,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.sm,
          AppSpacing.sm,
          AppSpacing.sm,
          AppSpacing.sm,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (state.error != null) ...[
              AppErrorBanner(error: state.error!, onDismiss: onDismissError),
              const SizedBox(height: AppSpacing.xs),
              Row(
                children: [
                  if (onRetry != null)
                    TextButton.icon(
                      onPressed: state.isSending ? null : () => onRetry!(),
                      icon: const Icon(Icons.refresh_outlined),
                      label: const Text('Gửi lại'),
                    )
                  else
                    TextButton.icon(
                      onPressed: () => ProviderScope.containerOf(
                        context,
                      ).read(chatbotControllerProvider.notifier).loadSettings(),
                      icon: const Icon(Icons.refresh_outlined),
                      label: const Text('Thử kết nối lại'),
                    ),
                ],
              ),
            ],
            ValueListenableBuilder(
              valueListenable: inputController,
              builder: (context, value, _) => listening
                  ? ChatbotListeningPanel(
                      text: value.text,
                      onCancel: onVoiceCancel,
                      onDone: onVoiceDone,
                    )
                  : _field(context, hasText: value.text.trim().isNotEmpty),
            ),
            const SizedBox(height: AppSpacing.xxs),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.xs),
              child: DefaultTextStyle.merge(
                style: Theme.of(context).textTheme.labelSmall?.copyWith(
                  color: Theme.of(context).colorScheme.onSurfaceVariant,
                ),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Text(
                        starting
                            ? 'Đang mở micro. Điện thoại hỏi quyền thì Quý khách chọn Cho phép.'
                            : 'Không nhập OTP, mật khẩu hoặc thông tin quá nhạy cảm.',
                      ),
                    ),
                    // Số đếm nằm ngoài ô nhập và chỉ hiện khi gần chạm mức, để chữ trong ô luôn ngang hàng với hai nút.
                    ValueListenableBuilder(
                      valueListenable: inputController,
                      builder: (context, value, _) =>
                          value.text.characters.length >= _counterFrom
                          ? Padding(
                              padding: const EdgeInsets.only(
                                left: AppSpacing.xs,
                              ),
                              child: Text(
                                '${value.text.characters.length}/$chatbotMaxMessageLength',
                              ),
                            )
                          : const SizedBox.shrink(),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  /// Micro và nút gửi cùng nằm trong ô nhập, mỗi nút một chỗ riêng; câu dài thì ô cao lên, hai nút giữ ở góc dưới.
  Widget _field(BuildContext context, {required bool hasText}) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      decoration: BoxDecoration(
        color: scheme.surface,
        borderRadius: BorderRadius.circular(AppRadius.xl),
        border: Border.all(color: scheme.outline),
      ),
      padding: const EdgeInsets.only(
        left: AppSpacing.md,
        right: AppSpacing.xxs,
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          Expanded(
            child: TextField(
              controller: inputController,
              enabled: state.availability == ChatbotAvailability.ready,
              minLines: 1,
              maxLines: 4,
              inputFormatters: [
                LengthLimitingTextInputFormatter(chatbotMaxMessageLength),
              ],
              textCapitalization: TextCapitalization.sentences,
              decoration: InputDecoration(
                filled: false,
                border: InputBorder.none,
                enabledBorder: InputBorder.none,
                focusedBorder: InputBorder.none,
                disabledBorder: InputBorder.none,
                // Cao đúng bằng nút 48 để một dòng chữ nằm giữa, ngang micro và nút gửi.
                isDense: true,
                constraints: const BoxConstraints(minHeight: 48),
                contentPadding: const EdgeInsets.symmetric(
                  vertical: AppSpacing.sm,
                ),
                hintText: state.availability == ChatbotAvailability.disabled
                    ? 'Trợ lý đang tạm tắt'
                    : 'Nhập câu hỏi…',
              ),
              textInputAction: TextInputAction.send,
              onSubmitted: (_) => state.canSend ? onSend() : null,
            ),
          ),
          IconButton(
            tooltip: starting ? 'Hủy mở micro' : 'Nói để nhập',
            onPressed: starting
                ? onVoiceCancel
                : state.canSend
                ? onMic
                : null,
            icon: starting
                ? const SizedBox.square(
                    dimension: AppIconSize.md,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Icon(Icons.mic_none_outlined),
          ),
          if (hasText)
            IconButton.filled(
              tooltip: 'Gửi tin nhắn',
              onPressed: state.canSend ? onSend : null,
              icon: const Icon(Icons.arrow_upward_outlined),
            ),
        ],
      ),
    );
  }
}
