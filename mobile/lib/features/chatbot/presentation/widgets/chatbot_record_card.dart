import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/features/chatbot/domain/chatbot_models.dart';

/// Một mục trong tài khoản. Trạng thái thể hiện bằng viền, biểu tượng và nhãn chữ, không tô nền;
/// cả thẻ bấm được để mở đúng màn chi tiết, kể cả khi trợ lý đang bận.
class ChatbotRecordCard extends StatelessWidget {
  const ChatbotRecordCard({
    super.key,
    required this.item,
    required this.onAction,
  });

  final ChatbotResultItem item;
  final ValueChanged<ChatbotAction> onAction;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    final action = item.action;
    final color = switch (item.tone) {
      'TODO' => colors.warning,
      'UPCOMING' => colors.info,
      'DONE' => colors.success,
      'CANCELLED' => colors.danger,
      _ => null,
    };
    final icon = switch (item.kind) {
      'appointment' => Icons.calendar_month_outlined,
      'invoice' => Icons.receipt_long_outlined,
      'prescription' => Icons.medication_outlined,
      'medical_record' => Icons.description_outlined,
      _ => Icons.notifications_outlined,
    };
    return Material(
      color: scheme.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppRadius.md),
        side: BorderSide(
          color: color ?? scheme.outlineVariant,
          width: color == null ? 1 : 1.5,
        ),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        key: Key('chatbot-record-${item.id}'),
        onTap: action == null ? null : () => onAction(action),
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.sm),
          child: Row(
            children: [
              Icon(icon, size: AppIconSize.md, color: color ?? colors.primary),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    // Chữ lớn thì nhãn xuống dòng thay vì ép tiêu đề.
                    Wrap(
                      alignment: WrapAlignment.spaceBetween,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      spacing: AppSpacing.xs,
                      children: [
                        Text(item.displayName, style: text.labelLarge),
                        if (item.statusLabel != null)
                          Text(
                            item.statusLabel!,
                            style: text.labelMedium?.copyWith(
                              color: color,
                              fontWeight: AppFontWeight.strong,
                            ),
                          ),
                      ],
                    ),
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
              const SizedBox(width: AppSpacing.xxs),
              Icon(
                Icons.chevron_right_outlined,
                size: AppIconSize.md,
                color: scheme.onSurfaceVariant,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
