import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/booking/application/booking_flow_controller.dart';

/// Số ô ngày tối đa hiện trên hàng; muốn ngày xa hơn thì mở lịch tháng.
const _maxDayChips = 14;

String _weekdayLabel(DateTime date) => switch (date.weekday) {
  DateTime.sunday => 'CN',
  final day => 'Th ${day + 1}',
};

/// Hàng ô ngày khám: các ngày còn giờ trống của bác sĩ (lấy từ máy chủ), ngày chọn tô màu chính,
/// nút lịch ở cuối mở lịch tháng để chọn ngày xa hơn.
class BookingDayStrip extends ConsumerWidget {
  const BookingDayStrip({
    required this.doctorId,
    required this.selectedDate,
    required this.onSelected,
    required this.onOpenCalendar,
    super.key,
  });

  final String doctorId;
  final String? selectedDate;
  final ValueChanged<String> onSelected;
  final VoidCallback onOpenCalendar;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final colors = context.colors;
    final available = ref.watch(doctorAvailableDatesProvider(doctorId));
    final dates = <String>{
      ...?available.value?.entries
          .where((entry) => entry.value > 0)
          .map((entry) => entry.key),
      ?selectedDate,
    }.toList()..sort();
    final shown = dates.take(_maxDayChips).toList();
    if (selectedDate != null && !shown.contains(selectedDate)) {
      shown.add(selectedDate!);
    }
    return Row(
      children: [
        Expanded(
          child: SizedBox(
            height: 72,
            child: available.isLoading && shown.isEmpty
                ? const AppLoadingSkeleton(height: 72)
                : ListView.separated(
                    scrollDirection: Axis.horizontal,
                    itemCount: shown.length,
                    separatorBuilder: (_, _) =>
                        const SizedBox(width: AppSpacing.xs),
                    itemBuilder: (context, index) => _DayChip(
                      date: shown[index],
                      selected: shown[index] == selectedDate,
                      onTap: () => onSelected(shown[index]),
                    ),
                  ),
          ),
        ),
        const SizedBox(width: AppSpacing.xs),
        Semantics(
          button: true,
          label: 'Mở lịch tháng',
          child: ExcludeSemantics(
            child: Material(
              key: const ValueKey('booking-pick-date'),
              color: colors.surface,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(AppRadius.md),
                side: BorderSide(color: colors.border),
              ),
              clipBehavior: Clip.antiAlias,
              child: InkWell(
                onTap: onOpenCalendar,
                child: SizedBox.square(
                  dimension: 56,
                  child: Icon(
                    Icons.calendar_month_outlined,
                    color: colors.primary,
                  ),
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class _DayChip extends StatelessWidget {
  const _DayChip({
    required this.date,
    required this.selected,
    required this.onTap,
  });

  final String date;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final parsed = DateTime.tryParse(date);
    if (parsed == null) return const SizedBox.shrink();
    final day = parsed.day.toString().padLeft(2, '0');
    final month = parsed.month.toString().padLeft(2, '0');
    final label = '${_weekdayLabel(parsed)}, ngày $day/$month';
    final foreground = selected ? colors.onPrimary : colors.ink;
    return Semantics(
      key: ValueKey('booking-day-$date'),
      button: true,
      selected: selected,
      label: label,
      onTap: onTap,
      child: ExcludeSemantics(
        child: Material(
          color: selected ? colors.primary : colors.surface,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AppRadius.md),
            side: BorderSide(color: selected ? colors.primary : colors.border),
          ),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: onTap,
            child: SizedBox(
              width: 64,
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Text(
                    _weekdayLabel(parsed),
                    style: text.labelMedium?.copyWith(color: foreground),
                  ),
                  const SizedBox(height: AppSpacing.hair),
                  Text(
                    '$day/$month',
                    style: text.labelLarge?.copyWith(
                      color: foreground,
                      fontWeight: AppFontWeight.strong,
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
