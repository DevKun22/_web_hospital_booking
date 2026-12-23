import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/app_entity_row.dart';
import 'package:hospital_booking_mobile/core/widgets/resized_network_image.dart';
import 'package:hospital_booking_mobile/features/chatbot/domain/chatbot_models.dart';

/// Thẻ bác sĩ, gói khám, chuyên khoa và bài viết trong khung chat, cùng bố cục với web:
/// ảnh, thông tin, một nút xem trang và một nút chọn. Dữ liệu thiếu thì bỏ dòng đó.
class ChatbotCatalogCard extends StatelessWidget {
  const ChatbotCatalogCard({
    super.key,
    required this.item,
    required this.disabled,
    required this.onAction,
  });

  final ChatbotResultItem item;
  final bool disabled;
  final ValueChanged<ChatbotAction> onAction;

  static const _imageSize = 56.0;

  static String _join(List<String?> parts) =>
      parts.whereType<String>().where((part) => part.isNotEmpty).join(' · ');

  List<String> get _lines => switch (item.type) {
    ChatbotResultType.doctor => [
      item.departmentName ?? '',
      item.expertise.isNotEmpty
          ? item.expertise.join(', ')
          : item.specialization ?? '',
    ],
    ChatbotResultType.package => [
      item.departmentName ?? '',
      _join([
        if (item.itemCount > 0) '${item.itemCount} hạng mục',
        if (item.resultTime != null) 'Kết quả: ${item.resultTime}',
        if (item.supportsInsurance) 'Hỗ trợ BHYT',
      ]),
    ],
    ChatbotResultType.department => [
      _join([
        if (item.doctorCount > 0) '${item.doctorCount} bác sĩ',
        if (item.packageCount > 0) '${item.packageCount} gói khám',
      ]),
      item.description ?? '',
    ],
    _ => [
      _join([
        item.category,
        if (item.publishedAt != null) formatDateVi(item.publishedAt!),
        item.departmentName,
      ]),
    ],
  }.where((line) => line.isNotEmpty).toList();

  String? get _price => switch (item.type) {
    ChatbotResultType.doctor when item.consultationFee > 0 =>
      'Phí khám ${formatVnd(item.consultationFee)}',
    ChatbotResultType.package when item.finalPrice > 0 => formatVnd(
      item.finalPrice,
    ),
    ChatbotResultType.department when item.minFee > 0 =>
      'Phí khám từ ${formatVnd(item.minFee)}',
    _ => null,
  };

  (String, String) get _labels => switch (item.type) {
    ChatbotResultType.doctor => ('Xem hồ sơ', 'Chọn bác sĩ'),
    ChatbotResultType.package => ('Xem gói', 'Chọn gói khám'),
    ChatbotResultType.department => ('Xem khoa', 'Chọn khoa'),
    _ => ('Đọc bài', 'Tóm tắt'),
  };

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    final (viewLabel, actionLabel) = _labels;
    final view = item.viewAction;
    final action = item.action;
    final price = _price;
    final soft = text.bodySmall?.copyWith(color: scheme.onSurfaceVariant);
    return Container(
      padding: const EdgeInsets.all(AppSpacing.sm),
      decoration: BoxDecoration(
        color: scheme.surfaceContainerLowest,
        borderRadius: BorderRadius.circular(AppRadius.md),
        border: Border.all(color: scheme.outlineVariant),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _image(context),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(item.displayName, style: text.labelLarge),
                    AppRatingLine(
                      rating: item.ratingAverage,
                      count: item.ratingCount,
                      extra: item.experience > 0
                          ? '${item.experience} năm kinh nghiệm'
                          : null,
                    ),
                    for (final line in _lines)
                      Text(
                        line,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: soft,
                      ),
                    if (item.reviewerName != null)
                      Text(
                        '${item.reviewerName} duyệt',
                        style: soft?.copyWith(color: colors.success),
                      ),
                    if (price != null)
                      Text(
                        price,
                        style: text.labelMedium?.copyWith(
                          color: colors.primary,
                          fontWeight: AppFontWeight.strong,
                        ),
                      ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.xs),
          // Chữ lớn thì hai nút tự xuống dòng thay vì ép chữ.
          Wrap(
            alignment: WrapAlignment.end,
            spacing: AppSpacing.xs,
            children: [
              if (view != null)
                OutlinedButton(
                  // Mở trang ngay trên máy nên bấm được cả khi Kun đang trả lời.
                  onPressed: () => onAction(view),
                  child: Text(viewLabel),
                ),
              if (action != null)
                FilledButton(
                  onPressed: disabled ? null : () => onAction(action),
                  child: Text(actionLabel),
                ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _image(BuildContext context) {
    final colors = context.colors;
    final fallback = ColoredBox(
      color: colors.infoContainer,
      child: Icon(switch (item.type) {
        ChatbotResultType.doctor => Icons.person_outline_outlined,
        ChatbotResultType.package => Icons.health_and_safety_outlined,
        ChatbotResultType.department => Icons.local_hospital_outlined,
        _ => Icons.article_outlined,
      }, color: colors.primary),
    );
    final image = resizedNetworkImage(
      context,
      item.image,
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
                alignment: item.type == ChatbotResultType.doctor
                    ? Alignment.topCenter
                    : Alignment.center,
                excludeFromSemantics: true,
                errorBuilder: (_, _, _) => fallback,
              ),
      ),
    );
  }
}
