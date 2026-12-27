import 'package:hospital_booking_mobile/features/appointments/domain/patient_appointment.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/features/chatbot/application/chatbot_controller.dart';
import 'package:hospital_booking_mobile/features/chatbot/domain/chatbot_models.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/features/chatbot/presentation/widgets/chatbot_catalog_card.dart';
import 'package:hospital_booking_mobile/features/chatbot/presentation/widgets/chatbot_record_card.dart';
import 'package:hospital_booking_mobile/features/chatbot/presentation/widgets/chatbot_slot_cards.dart';

class ChatbotResultGroups extends StatelessWidget {
  const ChatbotResultGroups({
    super.key,
    required this.groups,
    required this.disabled,
    required this.onAction,
    this.actions = const [],
  });

  final List<ChatbotResultGroup> groups;
  final List<ChatbotAction> actions;
  final bool disabled;
  final ValueChanged<ChatbotAction> onAction;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    // Khoảng cách nằm giữa các nhóm và các thẻ, không chừa khoảng trống dưới cùng.
    spacing: AppSpacing.sm,
    children: groups
        .where((group) => group.items.isNotEmpty)
        .map(
          (group) => SizedBox(
            width: double.infinity,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  group.title,
                  style: Theme.of(context).textTheme.labelLarge?.copyWith(
                    fontWeight: AppFontWeight.strong,
                  ),
                ),
                if (group.type == 'slots') ...[
                  Text(
                    [
                      ?group.scopeLabel,
                      if (group.slotMinutes > 0)
                        'Mỗi lượt khám ${group.slotMinutes} phút',
                    ].join(' · '),
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  ChatbotSlotCards(
                    group: group,
                    browseAction: actions
                        .where(
                          (action) =>
                              action.type == 'START_BOOKING' &&
                              action.payload['browseSlots'] == true,
                        )
                        .firstOrNull,
                    disabled: disabled,
                    onAction: onAction,
                  ),
                ] else ...[
                  if (group.description != null) ...[
                    const SizedBox(height: AppSpacing.xxs),
                    Text(
                      group.description!,
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  ],
                  const SizedBox(height: AppSpacing.xs),
                  Column(
                    spacing: AppSpacing.xs,
                    children: [
                      for (final item in group.items)
                        switch (item.type) {
                          ChatbotResultType.record => ChatbotRecordCard(
                            item: item,
                            onAction: onAction,
                          ),
                          ChatbotResultType.doctor ||
                          ChatbotResultType.package ||
                          ChatbotResultType.department ||
                          ChatbotResultType.article => ChatbotCatalogCard(
                            item: item,
                            disabled: disabled,
                            onAction: onAction,
                          ),
                          _ => ChatbotResultCard(
                            item: item,
                            disabled: disabled,
                            onAction: onAction,
                          ),
                        },
                    ],
                  ),
                  if (group.total > group.items.length &&
                      _listAction(group) != null)
                    TextButton(
                      key: Key('chatbot-view-all-${group.type}'),
                      onPressed: () => onAction(_listAction(group)!),
                      child: Text(_listAction(group)!.label),
                    ),
                ],
              ],
            ),
          ),
        )
        .toList(growable: false),
  );
}

/// Mở màn danh sách đầy đủ của đúng loại đang xem; loại không có màn danh sách thì không có nút.
ChatbotAction? _listAction(ChatbotResultGroup group) {
  final (kind, noun) = switch (group.type) {
    'departments' => ('department', 'chuyên khoa'),
    'packages' => ('package', 'gói khám'),
    'doctors' => ('doctor', 'bác sĩ'),
    'articles' => ('article', 'bài viết'),
    'appointments' => ('appointment', 'lịch hẹn'),
    'records' => (group.items.first.kind, 'mục'),
    _ => (null, ''),
  };
  if (kind == null) return null;
  final departmentId = group.viewAllDepartmentId;
  return ChatbotAction(
    type: 'OPEN_LIST',
    // Màn gói khám trong app chưa lọc theo khoa nên nhãn không ghi số của riêng khoa.
    label: kind == 'package' && departmentId != null
        ? 'Xem tất cả gói khám'
        : group.viewAllLabel ?? 'Xem tất cả ${group.total} $noun',
    payload: {
      'kind': kind,
      'tab': ?group.viewAllTab,
      if (kind == 'doctor') 'departmentId': ?departmentId,
    },
  );
}

/// Thẻ lịch hẹn và các loại chưa có thẻ riêng.
class ChatbotResultCard extends StatelessWidget {
  const ChatbotResultCard({
    super.key,
    required this.item,
    required this.disabled,
    required this.onAction,
  });

  final ChatbotResultItem item;
  final bool disabled;
  final ValueChanged<ChatbotAction> onAction;

  @override
  Widget build(BuildContext context) {
    final action = item.action;
    final subtitle = switch (item.type) {
      ChatbotResultType.slot => [
        item.departmentName,
        item.date == null ? null : formatDateVi(item.date!),
        '${item.startTime ?? ''}-${item.endTime ?? ''}',
      ].whereType<String>().where((value) => value.isNotEmpty).join(' · '),
      ChatbotResultType.appointment => [
        item.date == null ? null : formatDateVi(item.date!),
        '${item.startTime ?? ''}-${item.endTime ?? ''}',
        item.doctorName,
        item.departmentName,
        PatientAppointmentStatus.fromApi(
          item.status,
        ).labelAt(item.activeUntil, DateTime.now()),
      ].whereType<String>().where((value) => value.isNotEmpty).join(' · '),
      _ => item.description,
    };
    return Container(
      padding: const EdgeInsets.all(AppSpacing.sm),
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.surfaceContainerLowest,
        borderRadius: BorderRadius.circular(AppRadius.md),
        border: Border.all(color: Theme.of(context).colorScheme.outlineVariant),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(
                chatbotResultIcon(item.type),
                size: 20,
                color: context.colors.primary,
              ),
              const SizedBox(width: AppSpacing.xs),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      item.displayName,
                      style: Theme.of(context).textTheme.labelLarge,
                    ),
                    if (subtitle?.isNotEmpty == true) ...[
                      const SizedBox(height: AppSpacing.xxs),
                      Text(
                        subtitle!,
                        style: Theme.of(context).textTheme.bodySmall?.copyWith(
                          color: Theme.of(context).colorScheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
          if (action != null) ...[
            const SizedBox(height: AppSpacing.xs),
            SizedBox(
              width: double.infinity,
              child: OutlinedButton(
                style: OutlinedButton.styleFrom(
                  minimumSize: const Size.fromHeight(40),
                ),
                onPressed: disabled ? null : () => onAction(action),
                child: Text(chatbotResultActionLabel(item.type)),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

IconData chatbotResultIcon(ChatbotResultType type) => switch (type) {
  ChatbotResultType.slot => Icons.schedule_outlined,
  ChatbotResultType.appointment => Icons.event_note_outlined,
  _ => Icons.info_outline,
};

String chatbotResultActionLabel(ChatbotResultType type) => switch (type) {
  ChatbotResultType.slot => 'Chọn khung giờ',
  ChatbotResultType.appointment => 'Xem chi tiết lịch',
  _ => 'Xem thêm',
};

/// Thẻ thông tin có cấu trúc: tiêu đề, các dòng nhãn-giá trị và một ghi chú. Chữ lớn thì giá trị xuống dòng, không tràn.
class ChatbotFactCardView extends StatelessWidget {
  const ChatbotFactCardView({super.key, required this.card});

  final ChatbotFactCard card;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final text = Theme.of(context).textTheme;
    return Container(
      key: Key('chatbot-fact-card-${card.kind}'),
      width: double.infinity,
      margin: const EdgeInsets.only(top: AppSpacing.sm),
      padding: const EdgeInsets.all(AppSpacing.sm),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(AppRadius.md),
        border: Border.all(color: scheme.outlineVariant),
        color: scheme.surfaceContainerLowest,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(
                card.kind == 'doctor'
                    ? Icons.person_outline_outlined
                    : Icons.health_and_safety_outlined,
                size: 20,
                color: context.colors.primary,
              ),
              const SizedBox(width: AppSpacing.xs),
              Expanded(
                child: Text(
                  card.title,
                  style: text.labelLarge?.copyWith(
                    fontWeight: AppFontWeight.strong,
                  ),
                ),
              ),
            ],
          ),
          for (final row in card.rows) ...[
            const SizedBox(height: AppSpacing.xs),
            Divider(height: 1, color: scheme.outlineVariant),
            const SizedBox(height: AppSpacing.xs),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  row.label,
                  style: text.bodySmall?.copyWith(
                    color: scheme.onSurfaceVariant,
                  ),
                ),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Text(
                    row.value,
                    textAlign: TextAlign.end,
                    style: text.bodySmall?.copyWith(
                      fontWeight: AppFontWeight.strong,
                    ),
                  ),
                ),
              ],
            ),
          ],
          if (card.note != null) ...[
            const SizedBox(height: AppSpacing.xs),
            Divider(height: 1, color: scheme.outlineVariant),
            const SizedBox(height: AppSpacing.xs),
            Text(
              card.note!,
              style: text.bodySmall?.copyWith(color: scheme.onSurfaceVariant),
            ),
          ],
        ],
      ),
    );
  }
}

/// Hai nút đánh giá câu trả lời: nút đang chọn được tô đậm, bấm lại là bỏ, bấm nút kia là đổi.
class ChatbotFeedbackRow extends StatelessWidget {
  const ChatbotFeedbackRow({
    super.key,
    required this.feedback,
    required this.onRate,
    this.disabled = false,
  });

  final ChatbotFeedback? feedback;
  final bool disabled;
  final ValueChanged<ChatbotFeedback?> onRate;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final thanks = Text(
      'Cảm ơn Quý khách.',
      style: Theme.of(
        context,
      ).textTheme.labelSmall?.copyWith(color: colors.onSurfaceVariant),
    );
    // Đã khen thì chỉ còn lời cảm ơn; đã chê thì còn đổi hoặc bỏ được.
    if (feedback == ChatbotFeedback.helpful) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: AppSpacing.sm),
        child: thanks,
      );
    }
    final disliked = feedback?.isDislike ?? false;
    Widget button(
      String key,
      bool chosen,
      ChatbotFeedback value,
      String label,
      IconData icon,
    ) => IconButton(
      key: Key(key),
      tooltip: chosen ? 'Bỏ đánh giá' : label,
      isSelected: chosen,
      color: chosen ? colors.primary : null,
      style: chosen
          ? IconButton.styleFrom(backgroundColor: context.colors.primarySoft)
          : null,
      onPressed: disabled ? null : () => onRate(chosen ? null : value),
      icon: Icon(icon, size: AppIconSize.md),
    );
    return Wrap(
      crossAxisAlignment: WrapCrossAlignment.center,
      children: [
        button(
          'chatbot-feedback-helpful',
          false,
          ChatbotFeedback.helpful,
          'Câu trả lời hữu ích',
          Icons.thumb_up_outlined,
        ),
        button(
          'chatbot-feedback-not-helpful',
          disliked,
          ChatbotFeedback.notHelpful,
          'Câu trả lời chưa đúng',
          Icons.thumb_down_outlined,
        ),
        if (feedback != null && feedback != ChatbotFeedback.notHelpful) thanks,
      ],
    );
  }
}

/// Vừa chê thì hỏi thêm chưa đúng ở đâu; người dùng có thể bỏ qua.
class ChatbotDislikeReasons extends StatelessWidget {
  const ChatbotDislikeReasons({
    super.key,
    required this.onRate,
    this.disabled = false,
  });

  final bool disabled;
  final ValueChanged<ChatbotFeedback> onRate;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Text(
        'Chưa đúng ở đâu ạ? Có thể bỏ qua.',
        style: Theme.of(context).textTheme.labelSmall?.copyWith(
          color: Theme.of(context).colorScheme.onSurfaceVariant,
        ),
      ),
      Wrap(
        spacing: AppSpacing.xs,
        children: [
          for (final reason in ChatbotFeedback.reasons)
            ActionChip(
              key: Key('chatbot-feedback-${reason.name}'),
              label: Text(reason.label),
              labelStyle: Theme.of(context).textTheme.labelMedium,
              onPressed: disabled ? null : () => onRate(reason),
            ),
        ],
      ),
    ],
  );
}
