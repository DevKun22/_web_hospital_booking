import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';

/// Thẻ danh mục của bác sĩ, chuyên khoa, gói khám: ô nhận diện, tên, dòng phụ, chip và một hành động.
/// Màn hình truyền ô nhận diện sẵn ([AppEntityMark], ảnh bác sĩ...) để thẻ không phụ thuộc kiểu dữ liệu.
class AppEntityCard extends StatelessWidget {
  const AppEntityCard({
    required this.leading,
    required this.title,
    super.key,
    this.subtitle,
    this.chips = const [],
    this.actionLabel,
    this.onAction,
    this.onTap,
    this.semanticLabel,
  });

  final Widget leading;
  final String title;
  final String? subtitle;
  final List<Widget> chips;
  final String? actionLabel;
  final VoidCallback? onAction;
  final VoidCallback? onTap;
  final String? semanticLabel;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    return AppSurfaceCard(
      onTap: onTap,
      semanticLabel: semanticLabel,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              leading,
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: text.titleMedium,
                    ),
                    if (subtitle != null)
                      Padding(
                        padding: const EdgeInsets.only(top: AppSpacing.xxs),
                        child: Text(
                          subtitle!,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: text.bodyMedium?.copyWith(color: colors.muted),
                        ),
                      ),
                  ],
                ),
              ),
            ],
          ),
          if (chips.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: AppSpacing.sm),
              child: Wrap(
                spacing: AppSpacing.xs,
                runSpacing: AppSpacing.xs,
                children: chips,
              ),
            ),
          if (actionLabel != null)
            Padding(
              padding: const EdgeInsets.only(top: AppSpacing.sm),
              child: SizedBox(
                width: double.infinity,
                child: FilledButton(
                  onPressed: onAction ?? onTap,
                  child: Text(actionLabel!, textAlign: TextAlign.center),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
