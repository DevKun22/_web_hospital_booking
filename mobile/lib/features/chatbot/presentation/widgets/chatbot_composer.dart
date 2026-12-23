import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/features/chatbot/application/chatbot_controller.dart';
import 'package:hospital_booking_mobile/features/chatbot/domain/chatbot_models.dart';

import 'package:hospital_booking_mobile/core/design/app_colors.dart';

class ChatbotAvailabilityBar extends StatelessWidget {
  const ChatbotAvailabilityBar({super.key, required this.state});

  final ChatbotState state;

  @override
  Widget build(BuildContext context) {
    final (icon, text, color) = switch (state.availability) {
      ChatbotAvailability.checking => (
        Icons.sync_outlined,
        'Đang kiểm tra trạng thái trợ lý…',
        Theme.of(context).colorScheme.secondary,
      ),
      ChatbotAvailability.ready => (
        Icons.circle_outlined,
        'Đang sẵn sàng hỗ trợ',
        context.colors.success,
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

class ChatbotComposer extends StatelessWidget {
  const ChatbotComposer({
    super.key,
    required this.state,
    required this.inputController,
    required this.onSend,
    required this.onAction,
    required this.onDismissError,
    this.onRetry,
    this.signedIn = false,
    this.listening = false,
    this.onMic,
  });

  final bool signedIn;

  /// Đang nghe người dùng nói; bấm micro lần nữa để dừng.
  final bool listening;
  final VoidCallback? onMic;
  final ChatbotState state;
  final TextEditingController inputController;
  final VoidCallback onSend;
  final ValueChanged<ChatbotAction> onAction;
  final VoidCallback onDismissError;
  final Future<bool> Function()? onRetry;

  @override
  Widget build(BuildContext context) {
    // Hàng chip chỉ chứa gợi ý chung; gợi ý bước tiếp theo nằm ngay dưới câu trả lời (ChatbotFollowUps).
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
            SingleChildScrollView(
              key: const Key('chatbot-starter-chips'),
              scrollDirection: Axis.horizontal,
              child: Row(
                children: [
                  for (final action
                      in signedIn
                          ? chatbotAccountActions
                          : chatbotStarterActions)
                    Padding(
                      padding: const EdgeInsets.only(right: AppSpacing.xs),
                      child: ActionChip(
                        shape: const StadiumBorder(),
                        label: Text(action.label),
                        onPressed: state.canSend
                            ? () => onAction(action)
                            : null,
                      ),
                    ),
                ],
              ),
            ),
            const SizedBox(height: AppSpacing.xs),
            Row(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                Expanded(
                  child: TextField(
                    controller: inputController,
                    enabled: state.availability == ChatbotAvailability.ready,
                    minLines: 1,
                    maxLines: 4,
                    maxLength: chatbotMaxMessageLength,
                    buildCounter:
                        (
                          _, {
                          required currentLength,
                          required isFocused,
                          maxLength,
                        }) => isFocused
                        ? Text('$currentLength/$maxLength')
                        : null,
                    textCapitalization: TextCapitalization.sentences,
                    decoration: InputDecoration(
                      hintText:
                          state.availability == ChatbotAvailability.disabled
                          ? 'Trợ lý đang tạm tắt'
                          : listening
                          ? 'Đang nghe…'
                          : 'Nhập câu hỏi…',
                    ),
                    onSubmitted: (_) => state.canSend ? onSend() : null,
                  ),
                ),
                const SizedBox(width: AppSpacing.xs),
                // Ô còn trống thì là micro, có chữ thì là nút gửi.
                ValueListenableBuilder(
                  valueListenable: inputController,
                  builder: (context, value, _) {
                    final mic =
                        onMic != null &&
                        (listening || value.text.trim().isEmpty);
                    if (!mic) {
                      return IconButton.filled(
                        tooltip: 'Gửi tin nhắn',
                        onPressed: state.canSend ? onSend : null,
                        icon: const Icon(Icons.send_outlined),
                      );
                    }
                    return IconButton.filled(
                      tooltip: listening ? 'Dừng nghe' : 'Nói để nhập',
                      onPressed: state.canSend ? onMic : null,
                      icon: Icon(
                        listening
                            ? Icons.stop_circle_outlined
                            : Icons.mic_none_outlined,
                      ),
                    );
                  },
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.xxs),
            Text(
              'Không nhập OTP, mật khẩu hoặc thông tin quá nhạy cảm.',
              style: Theme.of(context).textTheme.labelSmall?.copyWith(
                color: Theme.of(context).colorScheme.onSurfaceVariant,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
