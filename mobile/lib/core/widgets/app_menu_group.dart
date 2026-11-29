import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';

/// Một dòng của [AppMenuGroup]: biểu tượng, nhãn, giá trị phụ; có [switchValue] thì hiện công tắc, không thì mũi tên.
class AppMenuItem {
  const AppMenuItem({
    required this.icon,
    required this.label,
    this.value,
    this.onTap,
    this.switchValue,
    this.onSwitch,
    this.danger = false,
  });

  final IconData icon;
  final String label;
  final String? value;
  final VoidCallback? onTap;
  final bool? switchValue;
  final ValueChanged<bool>? onSwitch;
  final bool danger;
}

/// Nhóm mục cài đặt trong một thẻ, có tiêu đề nhóm tùy chọn và đường kẻ giữa các dòng.
class AppMenuGroup extends StatelessWidget {
  const AppMenuGroup({required this.items, super.key, this.title});

  final String? title;
  final List<AppMenuItem> items;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (title != null)
          Padding(
            padding: const EdgeInsets.only(
              left: AppSpacing.xxs,
              bottom: AppSpacing.xs,
            ),
            child: Text(
              title!,
              style: text.labelLarge?.copyWith(color: colors.muted),
            ),
          ),
        AppSurfaceCard(
          padding: EdgeInsets.zero,
          child: Column(
            children: [
              for (var i = 0; i < items.length; i++) ...[
                if (i > 0) Divider(height: 1, color: colors.divider),
                _MenuRow(item: items[i]),
              ],
            ],
          ),
        ),
      ],
    );
  }
}

class _MenuRow extends StatelessWidget {
  const _MenuRow({required this.item});

  final AppMenuItem item;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final tint = item.danger ? colors.danger : colors.ink;
    final hasSwitch = item.switchValue != null;
    final row = ConstrainedBox(
      constraints: const BoxConstraints(minHeight: AppSize.optionRowHeight),
      child: Padding(
        padding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.md,
          vertical: AppSpacing.sm,
        ),
        child: Row(
          children: [
            Icon(
              item.icon,
              size: AppIconSize.lg,
              color: item.danger ? colors.danger : colors.primary,
            ),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: Text(
                item.label,
                style: text.bodyLarge?.copyWith(color: tint),
              ),
            ),
            if (item.value != null && !hasSwitch)
              Flexible(
                child: Padding(
                  padding: const EdgeInsets.only(left: AppSpacing.xs),
                  child: Text(
                    item.value!,
                    textAlign: TextAlign.end,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: text.bodyMedium?.copyWith(color: colors.muted),
                  ),
                ),
              ),
            if (hasSwitch)
              Switch(value: item.switchValue!, onChanged: item.onSwitch)
            else if (item.onTap != null)
              Padding(
                padding: const EdgeInsets.only(left: AppSpacing.xxs),
                child: Icon(Icons.chevron_right_outlined, color: colors.muted),
              ),
          ],
        ),
      ),
    );
    if (hasSwitch || item.onTap == null) return row;
    return InkWell(onTap: item.onTap, child: row);
  }
}
