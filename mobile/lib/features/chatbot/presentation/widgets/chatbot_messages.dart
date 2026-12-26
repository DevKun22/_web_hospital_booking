import 'dart:async';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/formatters/vietnam_time.dart';
import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/features/chatbot/presentation/widgets/chatbot_results.dart';
import 'package:hospital_booking_mobile/features/chatbot/application/chatbot_controller.dart';
import 'package:hospital_booking_mobile/features/chatbot/domain/chatbot_models.dart';
import 'package:hospital_booking_mobile/features/chatbot/presentation/widgets/chatbot_follow_ups.dart';
import 'package:hospital_booking_mobile/features/chatbot/presentation/widgets/kun_listen_button.dart';

import 'package:hospital_booking_mobile/core/design/app_colors.dart';

class ChatbotMessageBubble extends StatelessWidget {
  const ChatbotMessageBubble({
    super.key,
    required this.message,
    required this.disabled,
    required this.onAction,
    this.onRate,
    this.isLatest = false,
  });

  final ChatMessage message;
  final bool disabled;
  final ValueChanged<ChatbotAction> onAction;

  /// Gửi đánh giá cho câu trả lời; null thì không hiện hàng đánh giá.
  final void Function(String messageId, ChatbotFeedback? value)? onRate;

  /// Tin mới nhất: chỉ tin này hiện gợi ý bước tiếp theo, tin cũ để lại như lịch sử.
  final bool isLatest;

  @override
  Widget build(BuildContext context) {
    final isUser = message.role == ChatMessageRole.user;
    final isAlert = message.role == ChatMessageRole.alert;
    final canListen = !isUser && message.id != 'welcome';
    final canRate = !isAlert && message.messageId != null && onRate != null;
    final sentAt = message.sentAt == null
        ? null
        : Text(
            formatMessageTime(message.sentAt!),
            style: Theme.of(context).textTheme.labelSmall?.copyWith(
              color: Theme.of(context).colorScheme.onSurfaceVariant,
            ),
          );
    final bubble = Align(
      alignment: isUser ? Alignment.centerRight : Alignment.centerLeft,
      child: ConstrainedBox(
        constraints: BoxConstraints(
          maxWidth: MediaQuery.sizeOf(context).width * 0.86,
        ),
        child: DecoratedBox(
          decoration: BoxDecoration(
            color: isUser
                ? Theme.of(context).colorScheme.primary
                : isAlert
                ? context.colors.warningContainer
                : Theme.of(context).colorScheme.surface,
            borderRadius: BorderRadius.only(
              topLeft: const Radius.circular(AppRadius.lg),
              topRight: const Radius.circular(AppRadius.lg),
              bottomLeft: Radius.circular(isUser ? 18 : 5),
              bottomRight: Radius.circular(isUser ? 5 : 18),
            ),
            border: isUser
                ? null
                : Border.all(
                    color: isAlert
                        ? context.colors.warning
                        : Theme.of(context).colorScheme.outlineVariant,
                  ),
          ),
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.sm),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (isAlert && message.source != null) ...[
                  Text(
                    message.source!.label.toUpperCase(),
                    style: Theme.of(context).textTheme.labelSmall?.copyWith(
                      color: context.colors.warning,
                      fontWeight: AppFontWeight.strong,
                      letterSpacing: 0.4,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xxs),
                ],
                Text(
                  message.content,
                  style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                    color: isUser
                        ? Theme.of(context).colorScheme.onPrimary
                        : null,
                    height: 1.45,
                  ),
                ),
                for (final card
                    in isUser ? const <ChatbotFactCard>[] : message.facts)
                  ChatbotFactCardView(card: card),
                if (!isUser && message.results.isNotEmpty) ...[
                  const SizedBox(height: AppSpacing.sm),
                  ChatbotResultGroups(
                    groups: message.results,
                    actions: message.actions,
                    disabled: disabled,
                    onAction: onAction,
                  ),
                ],
                if (!isUser && isLatest && message.pendingExpiresAt != null)
                  ChatbotConfirmDeadline(expiresAt: message.pendingExpiresAt!),
                if (!isUser) ChatbotSourceChips(sources: message.sources),
                if (canListen || (!isUser && canRate))
                  Row(
                    children: [
                      // Chỉ đọc phần chữ trả lời, không đọc các thẻ có mã, số tiền từng khoản hay tên bác sĩ.
                      if (canListen)
                        KunListenButton(
                          id: 'chat:${message.id}',
                          text: message.content.replaceAll('•', ''),
                        ),
                      Expanded(
                        child: canRate
                            ? ChatbotFeedbackRow(
                                feedback: message.feedback,
                                disabled: disabled,
                                onRate: (value) =>
                                    onRate!(message.messageId!, value),
                              )
                            : const SizedBox.shrink(),
                      ),
                      ?sentAt,
                    ],
                  ),
                if (canRate && message.feedback == ChatbotFeedback.notHelpful)
                  ChatbotDislikeReasons(
                    disabled: disabled,
                    onRate: (value) => onRate!(message.messageId!, value),
                  ),
                if (!isUser && isLatest)
                  ChatbotFollowUps(
                    actions: visibleChatbotActions(
                      message.actions,
                      message.results,
                    ),
                    disabled: disabled,
                    onAction: onAction,
                  ),
              ],
            ),
          ),
        ),
      ),
    );
    if (!isUser || sentAt == null) return bubble;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        bubble,
        const SizedBox(height: AppSpacing.xxs),
        sentAt,
      ],
    );
  }
}

/// Kun đang trả lời. Chờ lâu hơn bình thường (AI bận) thì nói thật, để người dùng không tưởng app bị treo.
class ChatbotTypingIndicator extends StatefulWidget {
  const ChatbotTypingIndicator({
    super.key,
    this.slowAfter = const Duration(seconds: 6),
  });

  final Duration slowAfter;

  @override
  State<ChatbotTypingIndicator> createState() => _ChatbotTypingIndicatorState();
}

class _ChatbotTypingIndicatorState extends State<ChatbotTypingIndicator> {
  late final Timer _timer = Timer(widget.slowAfter, () {
    if (mounted) setState(() => _slow = true);
  });
  bool _slow = false;

  @override
  void initState() {
    super.initState();
    // Chạm vào `_timer` để khởi tạo lười bắt đầu đếm ngay.
    _timer.isActive;
  }

  @override
  void dispose() {
    _timer.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Align(
    alignment: Alignment.centerLeft,
    child: Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.sm),
      child: Row(
        children: [
          const SizedBox.square(
            dimension: 16,
            child: CircularProgressIndicator(strokeWidth: 2),
          ),
          const SizedBox(width: AppSpacing.xs),
          Flexible(
            child: Text(
              _slow
                  ? 'Câu này cần thêm chút thời gian, Quý khách đợi Kun một lát nhé…'
                  : 'Kun đang trả lời…',
            ),
          ),
        ],
      ),
    ),
  );
}

/// Hiển thị thời điểm hết hạn xác nhận hủy lịch do máy chủ trả về.
class ChatbotConfirmDeadline extends StatelessWidget {
  const ChatbotConfirmDeadline({super.key, required this.expiresAt});

  final DateTime expiresAt;

  @override
  Widget build(BuildContext context) {
    String two(int value) => value.toString().padLeft(2, '0');
    return Padding(
      padding: const EdgeInsets.only(top: AppSpacing.xs),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(Icons.timer_outlined, size: 14, color: context.colors.warning),
          const SizedBox(width: AppSpacing.xxs),
          Flexible(
            child: Text(
              'Xác nhận trước ${two(expiresAt.hour)}:${two(expiresAt.minute)}, quá giờ này Kun sẽ hỏi lại.',
              style: Theme.of(
                context,
              ).textTheme.labelSmall?.copyWith(color: context.colors.warning),
            ),
          ),
        ],
      ),
    );
  }
}
