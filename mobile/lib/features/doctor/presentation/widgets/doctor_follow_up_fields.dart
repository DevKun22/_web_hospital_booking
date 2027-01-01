import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/formatters/person_fields.dart';
import 'package:hospital_booking_mobile/core/formatters/vietnam_time.dart';
import 'package:hospital_booking_mobile/core/widgets/app_form.dart';

/// Hẹn tái khám: chọn nhanh theo số ngày hoặc tự chọn ngày, kèm lời dặn người khám đọc được khi kết quả công bố.
/// [date] giữ ngày dạng yyyy-MM-dd, trống là không hẹn.
class DoctorFollowUpFields extends StatelessWidget {
  const DoctorFollowUpFields({
    required this.visitDate,
    required this.date,
    required this.note,
    required this.onChanged,
    super.key,
  });

  static const _quickDays = [7, 14, 30];

  final DateTime visitDate;
  final TextEditingController date;
  final TextEditingController note;
  final VoidCallback onChanged;

  void _set(String value) {
    date.text = value;
    if (value.isEmpty) note.clear();
    onChanged();
  }

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final visit = DateTime.utc(visitDate.year, visitDate.month, visitDate.day);
    final today = vietnamToday();
    final from = today.isAfter(visit) ? today : visit;
    final first = visit.add(const Duration(days: 1));
    final last = visit.add(const Duration(days: 366));
    Future<void> pick() async {
      final current = DateTime.tryParse(date.text) ?? from;
      final picked = await showDatePicker(
        context: context,
        initialDate: current.isBefore(first) ? first : current,
        firstDate: first,
        lastDate: last,
      );
      if (picked != null && context.mounted) _set(formatApiDate(picked));
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Hẹn tái khám', style: text.titleSmall),
        const SizedBox(height: AppSpacing.xs),
        Wrap(
          spacing: AppSpacing.xs,
          runSpacing: AppSpacing.xs,
          children: [
            for (final days in _quickDays)
              ChoiceChip(
                key: Key('follow-up-$days'),
                label: Text('$days ngày'),
                selected:
                    date.text == formatApiDate(from.add(Duration(days: days))),
                onSelected: (_) =>
                    _set(formatApiDate(from.add(Duration(days: days)))),
              ),
          ],
        ),
        const SizedBox(height: AppSpacing.xs),
        Wrap(
          spacing: AppSpacing.xs,
          runSpacing: AppSpacing.xs,
          children: [
            OutlinedButton.icon(
              key: const Key('follow-up-date'),
              onPressed: pick,
              icon: const Icon(Icons.event_outlined),
              label: Text(
                date.text.isEmpty ? 'Chọn ngày khác' : formatDateVi(date.text),
              ),
            ),
            if (date.text.isNotEmpty)
              TextButton(
                onPressed: () => _set(''),
                child: const Text('Bỏ hẹn'),
              ),
          ],
        ),
        if (date.text.isNotEmpty) ...[
          const SizedBox(height: AppSpacing.sm),
          TextField(
            key: const Key('follow-up-note'),
            controller: note,
            maxLength: FieldLimit.note,
            buildCounter: nearLimitCounter,
            onChanged: (_) => onChanged(),
            minLines: 2,
            maxLines: 4,
            textCapitalization: TextCapitalization.sentences,
            decoration: const InputDecoration(
              labelText: 'Lời dặn tái khám',
              helperText: 'Người khám đọc được khi kết quả công bố.',
            ),
          ),
        ],
      ],
    );
  }
}
