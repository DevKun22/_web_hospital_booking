import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/features/chatbot/application/chatbot_controller.dart';
import 'package:hospital_booking_mobile/features/chatbot/domain/chatbot_models.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';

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
    children: groups
        .where((group) => group.items.isNotEmpty)
        .map(
          (group) => Padding(
            padding: const EdgeInsets.only(bottom: AppSpacing.sm),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  group.type == 'slots' ? 'Giờ khám gợi ý' : group.title,
                  style: Theme.of(context).textTheme.labelLarge?.copyWith(
                    fontWeight: AppFontWeight.strong,
                  ),
                ),
                if (group.type == 'slots') ...[
                  Text(
                    [
                      ?group.scopeLabel,
                      'Đang gợi ý ${group.items.length} khung giờ',
                    ].join(' · '),
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  _SlotResults(
                    items: group.items,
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
                  ...group.items.map(
                    (item) => Padding(
                      padding: const EdgeInsets.only(bottom: AppSpacing.xs),
                      child: item.type == ChatbotResultType.record
                          ? _RecordCard(item: item, onAction: onAction)
                          : ChatbotResultCard(
                              item: item,
                              disabled: disabled,
                              onAction: onAction,
                            ),
                    ),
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
    'records' => (group.items.first.kind, 'mục'),
    _ => (null, ''),
  };
  if (kind == null) return null;
  final departments = group.items.map((item) => item.departmentId).toSet();
  return ChatbotAction(
    type: 'OPEN_LIST',
    label: 'Xem tất cả ${group.total} $noun',
    payload: {
      'kind': kind,
      if (kind == 'doctor' && departments.length == 1)
        'departmentId': departments.first,
    },
  );
}

/// Một mục trong tài khoản: cả thẻ bấm được để mở đúng màn chi tiết, kể cả khi trợ lý đang bận.
class _RecordCard extends StatelessWidget {
  const _RecordCard({required this.item, required this.onAction});

  final ChatbotResultItem item;
  final ValueChanged<ChatbotAction> onAction;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final text = Theme.of(context).textTheme;
    final action = item.action;
    return Material(
      color: scheme.surfaceContainerLowest,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppRadius.md),
        side: BorderSide(color: scheme.outlineVariant),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        key: Key('chatbot-record-${item.id}'),
        onTap: action == null ? null : () => onAction(action),
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.sm),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(item.displayName, style: text.labelLarge),
                    if (item.subtitle != null)
                      Text(
                        item.subtitle!,
                        style: text.bodySmall?.copyWith(
                          color: scheme.onSurfaceVariant,
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(width: AppSpacing.xs),
              Icon(Icons.chevron_right_outlined, color: context.colors.primary),
            ],
          ),
        ),
      ),
    );
  }
}

class _SlotResults extends StatelessWidget {
  const _SlotResults({
    required this.items,
    required this.browseAction,
    required this.disabled,
    required this.onAction,
  });

  final List<ChatbotResultItem> items;
  final ChatbotAction? browseAction;
  final bool disabled;
  final ValueChanged<ChatbotAction> onAction;

  @override
  Widget build(BuildContext context) {
    final groups = <(String?, String?), List<ChatbotResultItem>>{};
    for (final slot in items.where(
      (item) => item.type == ChatbotResultType.slot,
    )) {
      (groups[(slot.doctorId, slot.date)] ??= []).add(slot);
    }
    final prefill = browseAction?.payload['prefill'];
    final textTheme = Theme.of(context).textTheme;
    final colors = Theme.of(context).colorScheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final slots in groups.values)
          Container(
            margin: const EdgeInsets.only(bottom: AppSpacing.xs),
            padding: const EdgeInsets.all(AppSpacing.sm),
            decoration: BoxDecoration(
              color: colors.surfaceContainerLowest,
              borderRadius: BorderRadius.circular(AppRadius.md),
              border: Border.all(color: colors.outlineVariant),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(slots.first.displayName, style: textTheme.labelLarge),
                Text(
                  [
                    ?slots.first.departmentName,
                    if (slots.first.date case final day?) formatDateVi(day),
                  ].join(' · '),
                  style: textTheme.bodySmall,
                ),
                Wrap(
                  spacing: AppSpacing.xs,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    for (final slot in slots)
                      OutlinedButton(
                        onPressed: disabled || slot.action == null
                            ? null
                            : () => onAction(slot.action!),
                        child: Text(
                          '${slot.startTime ?? ''}–${slot.endTime ?? ''}',
                        ),
                      ),
                    if (slots.first.doctorId != null &&
                        slots.first.date != null)
                      TextButton(
                        onPressed: disabled
                            ? null
                            : () => onAction(
                                ChatbotAction(
                                  type: 'START_BOOKING',
                                  label: 'Xem lịch bác sĩ',
                                  payload: {
                                    'browseSlots': true,
                                    'prefill': {
                                      if (prefill is Map)
                                        ...Map<String, dynamic>.from(prefill),
                                      if (slots.first.departmentId != null)
                                        'departmentId':
                                            slots.first.departmentId,
                                      'doctorId': slots.first.doctorId,
                                      'date': slots.first.date,
                                    },
                                  },
                                ),
                              ),
                        child: const Text('Xem lịch bác sĩ'),
                      ),
                  ],
                ),
              ],
            ),
          ),
      ],
    );
  }
}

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
      ChatbotResultType.doctor => item.departmentName,
      ChatbotResultType.package => item.departmentName ?? item.summary,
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
        chatbotAppointmentStatusLabels[item.status] ?? item.status,
      ].whereType<String>().where((value) => value.isNotEmpty).join(' · '),
      _ => item.description,
    };
    final price = switch (item.type) {
      ChatbotResultType.doctor => item.consultationFee,
      ChatbotResultType.package => item.finalPrice,
      _ => 0,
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
                    if (price > 0) ...[
                      const SizedBox(height: AppSpacing.xxs),
                      Text(
                        formatVnd(price),
                        style: Theme.of(context).textTheme.labelMedium
                            ?.copyWith(
                              color: context.colors.primary,
                              fontWeight: AppFontWeight.strong,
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
  ChatbotResultType.department => Icons.local_hospital_outlined,
  ChatbotResultType.package => Icons.health_and_safety_outlined,
  ChatbotResultType.doctor => Icons.person_outline_outlined,
  ChatbotResultType.slot => Icons.schedule_outlined,
  ChatbotResultType.appointment => Icons.event_note_outlined,
  ChatbotResultType.record => Icons.description_outlined,
  ChatbotResultType.unknown => Icons.info_outline,
};

String chatbotResultActionLabel(ChatbotResultType type) => switch (type) {
  ChatbotResultType.department => 'Chọn chuyên khoa',
  ChatbotResultType.package => 'Chọn gói khám',
  ChatbotResultType.doctor => 'Chọn bác sĩ',
  ChatbotResultType.slot => 'Chọn khung giờ',
  ChatbotResultType.appointment => 'Xem chi tiết lịch',
  ChatbotResultType.record => 'Mở',
  ChatbotResultType.unknown => 'Xem thêm',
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

/// "Câu trả lời này thế nào?" với hai nút; đã đánh giá thì chỉ còn lời cảm ơn. Nút đủ lớn để chạm, tự xuống dòng khi chữ lớn.
class ChatbotFeedbackRow extends StatelessWidget {
  const ChatbotFeedbackRow({
    super.key,
    required this.feedback,
    required this.onRate,
    this.disabled = false,
  });

  final ChatbotFeedback? feedback;
  final bool disabled;
  final ValueChanged<ChatbotFeedback> onRate;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final label = Theme.of(
      context,
    ).textTheme.labelSmall?.copyWith(color: scheme.onSurfaceVariant);
    if (feedback != null) {
      return Padding(
        padding: const EdgeInsets.only(top: AppSpacing.xs),
        child: Text('Cảm ơn Quý khách đã phản hồi.', style: label),
      );
    }
    return Padding(
      padding: const EdgeInsets.only(top: AppSpacing.xs),
      child: Wrap(
        spacing: AppSpacing.xs,
        runSpacing: AppSpacing.xxs,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: [
          Text('Câu trả lời này thế nào?', style: label),
          OutlinedButton.icon(
            key: const Key('chatbot-feedback-helpful'),
            style: OutlinedButton.styleFrom(
              minimumSize: const Size(0, 40),
              visualDensity: VisualDensity.compact,
            ),
            onPressed: disabled ? null : () => onRate(ChatbotFeedback.helpful),
            icon: const Icon(Icons.thumb_up_outlined, size: 16),
            label: const Text('Hữu ích'),
          ),
          OutlinedButton.icon(
            key: const Key('chatbot-feedback-not-helpful'),
            style: OutlinedButton.styleFrom(
              minimumSize: const Size(0, 40),
              visualDensity: VisualDensity.compact,
              foregroundColor: scheme.onSurfaceVariant,
            ),
            onPressed: disabled
                ? null
                : () => onRate(ChatbotFeedback.notHelpful),
            icon: const Icon(Icons.thumb_down_outlined, size: 16),
            label: const Text('Chưa đúng'),
          ),
        ],
      ),
    );
  }
}
