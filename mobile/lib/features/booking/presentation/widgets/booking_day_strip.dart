import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/booking/application/booking_flow_controller.dart';

/// Số ô ngày tối đa hiện trên hàng; muốn ngày xa hơn thì mở lịch tháng.
const _maxDayChips = 14;

/// Hàng ô ngày khám: các ngày còn giờ trống của bác sĩ (lấy từ máy chủ), ngày chọn tô màu chính.
class BookingDayStrip extends ConsumerWidget {
  const BookingDayStrip({
    required this.doctorId,
    required this.selectedDate,
    required this.onSelected,
    super.key,
  });

  final String doctorId;
  final String? selectedDate;
  final ValueChanged<String> onSelected;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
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
    final height = MediaQuery.textScalerOf(context).scale(64).clamp(64, 110);
    return SizedBox(
      height: height.toDouble(),
      child: available.isLoading && shown.isEmpty
          ? AppLoadingSkeleton(height: height.toDouble())
          : ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: shown.length,
              separatorBuilder: (_, _) => const SizedBox(width: AppSpacing.xs),
              itemBuilder: (context, index) => _DayChip(
                date: shown[index],
                selected: shown[index] == selectedDate,
                onTap: () => onSelected(shown[index]),
              ),
            ),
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
    final label = '${weekdayShort(parsed)}, ngày $day/$month';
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
              width: MediaQuery.textScalerOf(
                context,
              ).scale(64).clamp(64, 120).toDouble(),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Text(
                    weekdayShort(parsed),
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
