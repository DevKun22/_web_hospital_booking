import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/app_entity_row.dart';
import 'package:hospital_booking_mobile/core/widgets/resized_network_image.dart';
import 'package:hospital_booking_mobile/features/chatbot/domain/chatbot_models.dart';

/// Các thẻ giờ khám Kun gợi ý, cùng quy tắc với web: mỗi bác sĩ một thẻ, khoa và ngày giống nhau thì chỉ ghi ở đầu nhóm.
class ChatbotSlotCards extends StatelessWidget {
  const ChatbotSlotCards({
    super.key,
    required this.group,
    required this.browseAction,
    required this.disabled,
    required this.onAction,
  });

  final ChatbotResultGroup group;
  final ChatbotAction? browseAction;
  final bool disabled;
  final ValueChanged<ChatbotAction> onAction;

  @override
  Widget build(BuildContext context) {
    final cards = <(String?, String?), List<ChatbotResultItem>>{};
    for (final slot in group.items.where(
      (item) => item.type == ChatbotResultType.slot,
    )) {
      (cards[(slot.doctorId, slot.date)] ??= []).add(slot);
    }
    final firsts = cards.values.map((slots) => slots.first).toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: AppSpacing.xs,
      children: [
        for (final slots in cards.values)
          _SlotCard(
            key: ValueKey('${slots.first.doctorId}-${slots.first.date}'),
            slots: slots,
            showDepartment:
                firsts.map((slot) => slot.departmentName).toSet().length > 1,
            showDate: firsts.map((slot) => slot.date).toSet().length > 1,
            startOnly: group.slotMinutes > 0,
            browseAction: browseAction,
            disabled: disabled,
            onAction: onAction,
          ),
      ],
    );
  }
}

/// Bấm phần tên để xem cả lịch, bấm giờ để chọn, "Xem thêm" mở các giờ còn lại ngay trong thẻ.
class _SlotCard extends StatefulWidget {
  const _SlotCard({
    super.key,
    required this.slots,
    required this.showDepartment,
    required this.showDate,
    required this.startOnly,
    required this.browseAction,
    required this.disabled,
    required this.onAction,
  });

  final List<ChatbotResultItem> slots;
  final bool showDepartment;
  final bool showDate;
  final bool startOnly;
  final ChatbotAction? browseAction;
  final bool disabled;
  final ValueChanged<ChatbotAction> onAction;

  @override
  State<_SlotCard> createState() => _SlotCardState();
}

class _SlotCardState extends State<_SlotCard> {
  /// Số giờ hiện sẵn; máy chủ xếp các giờ đáng chọn nhất lên đầu.
  static const _preview = 3;
  static const _imageSize = 44.0;
  bool _expanded = false;

  ChatbotAction get _browse {
    final first = widget.slots.first;
    final prefill = widget.browseAction?.payload['prefill'];
    return ChatbotAction(
      type: 'START_BOOKING',
      label: 'Xem lịch bác sĩ',
      payload: {
        'browseSlots': true,
        'prefill': {
          if (prefill is Map) ...Map<String, dynamic>.from(prefill),
          'departmentId': ?first.departmentId,
          'doctorId': first.doctorId,
          'date': first.date,
        },
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final slots = widget.slots;
    final first = slots.first;
    final scheme = Theme.of(context).colorScheme;
    final text = Theme.of(context).textTheme;
    final soft = text.bodySmall?.copyWith(color: scheme.onSurfaceVariant);
    final hidden = slots.length - _preview;
    final shown = _expanded
        ? ([...slots]
            ..sort((a, b) => (a.startTime ?? '').compareTo(b.startTime ?? '')))
        : slots.take(_preview).toList();
    final place = [
      if (widget.showDepartment) ?first.departmentName,
      if (widget.showDate)
        if (first.date case final day?) formatDateVi(day),
    ].join(' · ');
    final compact = ButtonStyle(
      minimumSize: const WidgetStatePropertyAll(Size(56, 44)),
      padding: const WidgetStatePropertyAll(
        EdgeInsets.symmetric(horizontal: AppSpacing.xs),
      ),
      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
    );
    return Material(
      color: scheme.surfaceContainerLowest,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppRadius.md),
        side: BorderSide(color: scheme.outlineVariant),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Semantics(
            button: true,
            hint: 'Xem lịch bác sĩ',
            child: InkWell(
              key: Key('chatbot-slot-doctor-${first.doctorId}'),
              // Mở màn đặt lịch ngay trên máy nên bấm được cả khi Kun đang trả lời.
              onTap: first.doctorId == null || first.date == null
                  ? null
                  : () => widget.onAction(_browse),
              child: Padding(
                padding: const EdgeInsets.all(AppSpacing.sm),
                child: Row(
                  children: [
                    _image(context),
                    const SizedBox(width: AppSpacing.sm),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(first.displayName, style: text.labelLarge),
                          if (place.isNotEmpty) Text(place, style: soft),
                          AppRatingLine(
                            rating: first.ratingAverage,
                            count: first.ratingCount,
                            extra: first.experience > 0
                                ? '${first.experience} năm kinh nghiệm'
                                : null,
                          ),
                          if (first.consultationFee > 0)
                            Text(
                              'Phí khám ${formatVnd(first.consultationFee)}',
                              style: soft,
                            ),
                        ],
                      ),
                    ),
                    Icon(
                      Icons.chevron_right_outlined,
                      color: scheme.onSurfaceVariant,
                    ),
                  ],
                ),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(
              AppSpacing.sm,
              0,
              AppSpacing.sm,
              AppSpacing.sm,
            ),
            child: Wrap(
              spacing: AppSpacing.xs,
              runSpacing: AppSpacing.xs,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                for (final slot in shown)
                  OutlinedButton(
                    style: compact,
                    onPressed: widget.disabled || slot.action == null
                        ? null
                        : () => widget.onAction(slot.action!),
                    child: Text(
                      widget.startOnly
                          ? slot.startTime ?? ''
                          : '${slot.startTime ?? ''}–${slot.endTime ?? ''}',
                      semanticsLabel:
                          'Chọn khung giờ ${slot.startTime} đến ${slot.endTime}',
                    ),
                  ),
                if (hidden > 0 && !_expanded)
                  TextButton(
                    style: compact.copyWith(
                      padding: const WidgetStatePropertyAll(
                        EdgeInsets.symmetric(horizontal: AppSpacing.xxs),
                      ),
                      backgroundColor: WidgetStatePropertyAll(
                        context.colors.infoContainer,
                      ),
                      shape: WidgetStatePropertyAll(
                        RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(AppRadius.sm),
                        ),
                      ),
                    ),
                    onPressed: () => setState(() => _expanded = true),
                    child: Text(
                      'Xem thêm\n(+$hidden)',
                      textAlign: TextAlign.center,
                      style: text.labelSmall?.copyWith(
                        color: context.colors.primary,
                        letterSpacing: 0,
                      ),
                      semanticsLabel: 'Xem thêm $hidden khung giờ',
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _image(BuildContext context) {
    final colors = context.colors;
    final fallback = ColoredBox(
      color: colors.infoContainer,
      child: Icon(Icons.person_outline_outlined, color: colors.primary),
    );
    final image = resizedNetworkImage(
      context,
      widget.slots.first.image,
      logicalWidth: _imageSize,
      logicalHeight: _imageSize,
    );
    return ClipRRect(
      borderRadius: BorderRadius.circular(AppRadius.sm),
      child: SizedBox.square(
        dimension: _imageSize,
        child: image == null
            ? fallback
            : Image(
                image: image,
                fit: BoxFit.cover,
                alignment: Alignment.topCenter,
                errorBuilder: (_, _, _) => fallback,
              ),
      ),
    );
  }
}
