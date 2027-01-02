import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/features/booking/domain/booking_catalog.dart';

/// Buổi trong ngày dùng để nhóm khung giờ.
enum SlotPeriod { morning, afternoon, evening }

/// Sáng: trước 12:00; chiều: 12:00 đến trước 18:00; tối: từ 18:00.
SlotPeriod slotPeriodOf(String startTime) {
  final hour = int.tryParse(startTime.split(':').first) ?? 0;
  if (hour < 12) return SlotPeriod.morning;
  if (hour < 18) return SlotPeriod.afternoon;
  return SlotPeriod.evening;
}

class _PeriodStyle {
  const _PeriodStyle(this.title, this.icon, this.background, this.accent);

  final String title;
  final IconData icon;
  final Color background;
  final Color accent;
}

_PeriodStyle _styleOf(SlotPeriod period, AppColors colors) => switch (period) {
  SlotPeriod.morning => _PeriodStyle(
    'Buổi sáng',
    Icons.wb_sunny_outlined,
    colors.infoContainer,
    colors.info,
  ),
  SlotPeriod.afternoon => _PeriodStyle(
    'Buổi chiều',
    Icons.wb_twilight_outlined,
    colors.warningContainer,
    colors.warning,
  ),
  SlotPeriod.evening => _PeriodStyle(
    'Buổi tối',
    Icons.nights_stay_outlined,
    colors.violetContainer,
    colors.violet,
  ),
};

/// Khung giờ chia theo buổi (sáng/chiều/tối). Mọi ô cùng cỡ, xếp 3 cột: giờ bắt đầu và số chỗ;
/// giờ kết thúc, số thứ tự do nơi dùng hiện khi đã chọn.
class BookingSlotPicker extends StatelessWidget {
  const BookingSlotPicker({
    super.key,
    required this.items,
    required this.selectedId,
    required this.onSelected,
  });

  final List<BookingSlot> items;
  final String? selectedId;
  final ValueChanged<String> onSelected;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final groups = <SlotPeriod, List<BookingSlot>>{};
    for (final slot in items) {
      groups.putIfAbsent(slotPeriodOf(slot.startTime), () => []).add(slot);
    }
    final periods = SlotPeriod.values
        .where(groups.containsKey)
        .toList(growable: false);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (var i = 0; i < periods.length; i += 1) ...[
          if (i > 0) const SizedBox(height: AppSpacing.sm),
          _PeriodCard(
            style: _styleOf(periods[i], colors),
            slots: groups[periods[i]]!,
            selectedId: selectedId,
            onSelected: onSelected,
          ),
        ],
      ],
    );
  }
}

class _PeriodCard extends StatelessWidget {
  const _PeriodCard({
    required this.style,
    required this.slots,
    required this.selectedId,
    required this.onSelected,
  });

  final _PeriodStyle style;
  final List<BookingSlot> slots;
  final String? selectedId;
  final ValueChanged<String> onSelected;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final minutes = slots.map((slot) => slot.minutes).toSet();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Icon(style.icon, size: AppIconSize.md, color: style.accent),
            const SizedBox(width: AppSpacing.xs),
            Expanded(
              child: Text(
                style.title,
                style: Theme.of(context).textTheme.titleSmall,
              ),
            ),
            // Các khung dài ngắn khác nhau thì giờ kết thúc đã có ở thanh dưới khi chọn.
            if (minutes.length == 1)
              Expanded(
                child: Text(
                  'Mỗi khung ${minutes.single} phút',
                  textAlign: TextAlign.end,
                  style: Theme.of(
                    context,
                  ).textTheme.bodySmall?.copyWith(color: colors.muted),
                ),
              ),
          ],
        ),
        const SizedBox(height: AppSpacing.sm),
        LayoutBuilder(
          builder: (context, constraints) {
            const gap = 8.0;
            final scale = MediaQuery.textScalerOf(context).scale(1);
            final columns = scale > 1.3 ? 2 : 3;
            final width =
                (constraints.maxWidth - gap * (columns - 1)) / columns;
            return Wrap(
              spacing: gap,
              runSpacing: gap,
              children: [
                for (final slot in slots)
                  SizedBox(
                    width: width,
                    child: _SlotTile(
                      slot: slot,
                      selected: slot.id == selectedId,
                      onTap: () => onSelected(slot.id),
                    ),
                  ),
              ],
            );
          },
        ),
      ],
    );
  }
}

/// Ô giờ nhỏ: hiện giờ bắt đầu và số chỗ, chọn thì tô màu chính; trình đọc màn hình đọc cả khoảng giờ.
class _SlotTile extends StatelessWidget {
  const _SlotTile({
    required this.slot,
    required this.selected,
    required this.onTap,
  });

  final BookingSlot slot;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final hours = formatTimeRange(slot.startTime, slot.endTime);
    final label = '$hours, ${slot.seatsLeftLabel}';
    final ink = selected ? colors.onPrimary : colors.ink;
    return Semantics(
      key: ValueKey('booking-slot-${slot.id}'),
      button: true,
      selected: selected,
      label: label,
      onTap: onTap,
      child: ExcludeSemantics(
        child: Material(
          color: selected ? colors.primary : colors.surface,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AppRadius.sm),
            side: BorderSide(color: selected ? colors.primary : colors.border),
          ),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: onTap,
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: AppSpacing.sm),
              child: Column(
                children: [
                  Text(
                    formatTimeShort(slot.startTime),
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.labelLarge?.copyWith(
                      color: ink,
                      fontWeight: selected
                          ? AppFontWeight.strong
                          : AppFontWeight.medium,
                    ),
                  ),
                  Text(
                    slot.seatsLeftLabel,
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: selected
                          ? colors.onPrimary
                          : slot.isShared && slot.remaining == 1
                          ? colors.warning
                          : colors.muted,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
