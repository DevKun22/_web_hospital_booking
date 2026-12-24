import 'dart:async';

import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/app/navigation/booking_navigation.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:hospital_booking_mobile/core/errors/swallowed_error.dart';
import 'package:hospital_booking_mobile/core/config/app_brand.dart';
import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/features/chatbot/domain/chatbot_models.dart';

/// Biểu tượng theo loại gợi ý: nhìn qua biết nút đưa tới việc gì.
IconData chatbotActionIcon(String type) => switch (type) {
  'ASK_QUESTION' => Icons.help_outline_outlined,
  'VIEW_DEPARTMENTS' || 'VIEW_DEPARTMENT' => Icons.local_hospital_outlined,
  'VIEW_DOCTOR' ||
  'VIEW_DOCTORS' ||
  'CHANGE_DOCTOR' => Icons.person_outline_outlined,
  'VIEW_PACKAGES' || 'VIEW_PACKAGE' => Icons.health_and_safety_outlined,
  'START_BOOKING' || 'CHANGE_DATE' => Icons.event_available_outlined,
  'LOOKUP_APPOINTMENT' ||
  'SELECT_APPOINTMENT' ||
  'VIEW_APPOINTMENT' => Icons.event_note_outlined,
  'LOGIN_REQUIRED' => Icons.login_outlined,
  'CONFIRM_CANCEL_APPOINTMENT' => Icons.event_busy_outlined,
  'DISMISS_PENDING_ACTION' => Icons.close_outlined,
  'RESUME_BOOKING' => Icons.replay_outlined,
  'EMERGENCY_ADVICE' => Icons.call_outlined,
  _ => Icons.arrow_forward_outlined,
};

/// Gợi ý trùng với thẻ kết quả đang hiện (chọn khoa, gói, bác sĩ, giờ) thì bỏ: thẻ đã là nơi chọn.
List<ChatbotAction> visibleChatbotActions(
  List<ChatbotAction> actions,
  List<ChatbotResultGroup> results,
) {
  final covered = results.map(
    (group) => switch (group.type) {
      'departments' => 'VIEW_DEPARTMENT',
      'packages' => 'VIEW_PACKAGE',
      'doctors' => 'VIEW_DOCTOR',
      'slots' => 'VIEW_AVAILABLE_SLOTS',
      _ => '',
    },
  );
  return actions
      .where(
        (action) =>
            !covered.contains(action.type) &&
            // Nút cấp cứu chỉ hiện khi có số để gọi (115, số của cơ sở).
            (action.type != 'EMERGENCY_ADVICE' ||
                (action.payload['phone']?.toString().isNotEmpty ?? false)),
      )
      .take(4)
      .toList(growable: false);
}

/// Gợi ý bước tiếp theo nằm ngay dưới câu trả lời mà nó bám theo, mỗi nút đủ lớn để chạm.
class ChatbotFollowUps extends StatelessWidget {
  const ChatbotFollowUps({
    super.key,
    required this.actions,
    required this.disabled,
    required this.onAction,
  });

  final List<ChatbotAction> actions;
  final bool disabled;
  final ValueChanged<ChatbotAction> onAction;

  @override
  Widget build(BuildContext context) {
    if (actions.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: AppSpacing.xs),
      child: Wrap(
        spacing: AppSpacing.xs,
        children: [
          for (final action in actions)
            OutlinedButton.icon(
              key: ValueKey('chatbot-follow-up-${action.type}-${action.label}'),
              style: OutlinedButton.styleFrom(
                minimumSize: const Size(0, 44),
                shape: const StadiumBorder(),
                padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm),
              ),
              onPressed: disabled ? null : () => onAction(action),
              icon: Icon(chatbotActionIcon(action.type), size: AppIconSize.sm),
              label: Text(action.label),
            ),
        ],
      ),
    );
  }
}

/// Mở trang gốc của một nguồn trên website (đường dẫn tương đối ghép với địa chỉ web của cơ sở khám).
///
/// App đã có màn cho nguồn (bài viết, bác sĩ, chuyên khoa, gói khám, hỗ trợ) thì mở màn đó, quay lại vẫn về đoạn chat.
Future<bool> openChatbotSource(
  BuildContext context,
  ChatbotSourceRef source,
) async {
  final screen = source.app;
  if (screen != null && screen.startsWith('/')) {
    // Đặt lịch là một tab của khung app nên phải chuyển tab, không chồng lên màn trợ lý.
    if (screen == '/booking') {
      openBookingFromCurrentRoute(context, screen);
    } else {
      unawaited(context.push(screen));
    }
    return true;
  }
  final path = source.url?.trim();
  if (path == null || path.isEmpty) return false;
  final uri = path.startsWith('/')
      ? Uri.tryParse('${AppBrand.webUrl}$path')
      : null;
  if (uri == null) return false;
  try {
    return await launchUrl(uri, mode: LaunchMode.externalApplication);
  } catch (error) {
    logSwallowedError('chatbot_open_source', error);
    return false;
  }
}

/// Nguồn tri thức của câu trả lời, dạng thẻ nhỏ; nguồn là nội dung được duyệt kèm người duyệt và ngày cập nhật.
class ChatbotSourceChips extends StatelessWidget {
  const ChatbotSourceChips({super.key, required this.sources, this.onOpen});

  final List<ChatbotSourceRef> sources;

  /// Mở một nguồn; mặc định mở màn trong app, hoặc trang web. Tách ra để kiểm thử không gọi nền tảng thật.
  final Future<bool> Function(ChatbotSourceRef source)? onOpen;

  @override
  Widget build(BuildContext context) {
    if (sources.isEmpty) return const SizedBox.shrink();
    final scheme = Theme.of(context).colorScheme;
    final style = Theme.of(
      context,
    ).textTheme.labelSmall?.copyWith(color: scheme.onSurfaceVariant);
    return Padding(
      padding: const EdgeInsets.only(top: AppSpacing.sm),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(
                Icons.description_outlined,
                size: 14,
                color: scheme.onSurfaceVariant,
              ),
              const SizedBox(width: AppSpacing.xxs),
              Text('Nguồn', style: style),
            ],
          ),
          const SizedBox(height: AppSpacing.xs),
          for (final source in sources.take(3))
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.xs),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Semantics(
                    button: source.canOpen,
                    label: 'Nguồn: ${source.title}',
                    child: Material(
                      color: scheme.surfaceContainerLow,
                      shape: StadiumBorder(
                        side: BorderSide(color: scheme.outlineVariant),
                      ),
                      child: InkWell(
                        customBorder: const StadiumBorder(),
                        onTap: !source.canOpen
                            ? null
                            : () async {
                                final open = onOpen;
                                final opened = await (open == null
                                    ? openChatbotSource(context, source)
                                    : open(source));
                                if (!opened && context.mounted) {
                                  showAppToast(
                                    context,
                                    'Chưa mở được trang nguồn. Quý khách thử lại sau nhé.',
                                    tone: AppStatusTone.danger,
                                  );
                                }
                              },
                        child: Padding(
                          padding: const EdgeInsets.symmetric(
                            horizontal: AppSpacing.xs,
                            vertical: AppSpacing.xxs,
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Flexible(
                                child: Text(
                                  source.title,
                                  style: style?.copyWith(color: scheme.primary),
                                ),
                              ),
                              if (source.opensWebsite) ...[
                                const SizedBox(width: AppSpacing.xxs),
                                Icon(
                                  Icons.open_in_new_outlined,
                                  size: 12,
                                  color: scheme.primary,
                                ),
                              ],
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                  if (source.reviewLine != null)
                    Padding(
                      padding: const EdgeInsets.only(
                        left: AppSpacing.xxs,
                        top: AppSpacing.xxs,
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            Icons.verified_outlined,
                            size: 13,
                            color: scheme.tertiary,
                          ),
                          const SizedBox(width: AppSpacing.xxs),
                          Flexible(
                            child: Text(source.reviewLine!, style: style),
                          ),
                        ],
                      ),
                    ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}
