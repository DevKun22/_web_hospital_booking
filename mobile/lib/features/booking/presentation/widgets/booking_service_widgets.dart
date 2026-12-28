import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/features/booking/domain/booking_catalog.dart';

/// Chọn hình thức khám; mỗi ô nói rõ người khám sẽ trả khoản nào.
class BookingServiceModePicker extends StatelessWidget {
  const BookingServiceModePicker({
    super.key,
    required this.selected,
    required this.onSelected,
  });

  final BookingServiceMode selected;
  final ValueChanged<BookingServiceMode> onSelected;

  @override
  Widget build(BuildContext context) => IntrinsicHeight(
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final (mode, label, hint) in const [
          (
            BookingServiceMode.doctor,
            'Khám theo bác sĩ',
            'Trả phí khám của bác sĩ bạn chọn',
          ),
          (
            BookingServiceMode.package,
            'Khám theo gói',
            'Trả một giá cho cả gói, đã gồm khám bác sĩ',
          ),
        ]) ...[
          if (mode == BookingServiceMode.package)
            const SizedBox(width: AppSpacing.xs),
          Expanded(
            child: _ModeOption(
              key: ValueKey('booking-mode-${mode.name}'),
              label: label,
              hint: hint,
              selected: mode == selected,
              onTap: () => onSelected(mode),
            ),
          ),
        ],
      ],
    ),
  );
}

class _ModeOption extends StatelessWidget {
  const _ModeOption({
    super.key,
    required this.label,
    required this.hint,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final String hint;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final radius = BorderRadius.circular(AppRadius.lg);
    return Semantics(
      button: true,
      selected: selected,
      child: Material(
        color: selected ? colors.primarySoft : colors.surface,
        shape: RoundedRectangleBorder(
          borderRadius: radius,
          side: BorderSide(
            color: selected ? colors.primary : colors.border,
            width: selected ? 1.5 : 1,
          ),
        ),
        child: InkWell(
          onTap: onTap,
          borderRadius: radius,
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.sm),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(label, style: text.titleSmall),
                const SizedBox(height: AppSpacing.hair),
                Text(
                  hint,
                  style: text.bodySmall?.copyWith(color: colors.textSoft),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
