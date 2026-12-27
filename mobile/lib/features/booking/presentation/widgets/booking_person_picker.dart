import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/dependents/domain/dependent_profile.dart';

enum BookingPatientType { self, relative }

/// Chọn người đến khám: bày sẵn bản thân và từng người thân như trên web, thêm người mới ngay tại chỗ.
class BookingPersonPicker extends StatelessWidget {
  const BookingPersonPicker({
    super.key,
    required this.signedIn,
    required this.selfName,
    required this.people,
    required this.selectedId,
    required this.loading,
    required this.failed,
    required this.enabled,
    required this.onSelf,
    required this.onPerson,
    required this.onAdd,
    required this.onRetry,
    required this.onSignInNotice,
  });

  final bool signedIn;
  final String? selfName;
  final List<DependentProfile> people;

  /// Người thân đang chọn; null là đặt cho bản thân.
  final String? selectedId;
  final bool loading;
  final bool failed;
  final bool enabled;
  final VoidCallback onSelf;
  final ValueChanged<DependentProfile> onPerson;
  final VoidCallback onAdd;
  final VoidCallback onRetry;
  final VoidCallback onSignInNotice;

  @override
  Widget build(BuildContext context) {
    final rows = <Widget>[
      _PersonRow(
        key: const Key('booking-person-self'),
        icon: Icons.person_outline_outlined,
        title: 'Bản thân',
        note: selfName,
        selected: selectedId == null,
        onTap: enabled ? onSelf : null,
      ),
      if (!signedIn)
        _PersonRow(
          key: const Key('booking-person-sign-in'),
          icon: Icons.group_outlined,
          title: 'Người thân',
          note: 'Cần đăng nhập',
          onTap: enabled ? onSignInNotice : null,
        )
      else ...[
        for (final person in people)
          _PersonRow(
            key: Key('booking-person-${person.id}'),
            icon: Icons.group_outlined,
            title: person.fullName,
            note: person.relationship.label,
            selected: person.id == selectedId,
            onTap: enabled ? () => onPerson(person) : null,
          ),
        if (people.isEmpty && loading)
          const _PersonRow(
            icon: Icons.group_outlined,
            title: 'Đang tải hồ sơ người thân...',
            trailing: SizedBox.square(
              dimension: 18,
              child: CircularProgressIndicator(strokeWidth: 2),
            ),
          )
        else if (people.isEmpty && failed)
          _PersonRow(
            icon: Icons.wifi_off_outlined,
            title: 'Chưa tải được hồ sơ người thân',
            trailing: TextButton(
              onPressed: onRetry,
              child: const Text('Thử lại'),
            ),
          )
        else
          _PersonRow(
            key: const Key('booking-person-add'),
            icon: Icons.person_add_alt_1_outlined,
            title: 'Thêm người thân',
            note: people.isEmpty ? 'Tạo một lần, lần sau chọn nhanh' : null,
            onTap: enabled ? onAdd : null,
          ),
      ],
    ];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final (index, row) in rows.indexed) ...[
          if (index > 0) const SizedBox(height: AppSpacing.xs),
          row,
        ],
      ],
    );
  }
}

class _PersonRow extends StatelessWidget {
  const _PersonRow({
    super.key,
    required this.icon,
    required this.title,
    this.note,
    this.selected = false,
    this.onTap,
    this.trailing,
  });

  final IconData icon;
  final String title;
  final String? note;
  final bool selected;
  final VoidCallback? onTap;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final text = Theme.of(context).textTheme;
    return Semantics(
      selected: selected,
      button: onTap != null,
      child: Material(
        color: selected ? colors.primaryContainer : colors.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.md),
          side: BorderSide(
            color: selected ? colors.primary : colors.outlineVariant,
            width: selected ? 2 : 1,
          ),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 56),
            child: Padding(
              padding: const EdgeInsets.symmetric(
                horizontal: AppSpacing.md,
                vertical: AppSpacing.xs,
              ),
              child: Row(
                children: [
                  Icon(icon, color: colors.primary),
                  const SizedBox(width: AppSpacing.sm),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(title, style: text.titleSmall),
                        if (note case final value? when value.isNotEmpty)
                          Text(
                            value,
                            style: text.bodySmall?.copyWith(
                              color: colors.onSurfaceVariant,
                            ),
                          ),
                      ],
                    ),
                  ),
                  if (trailing case final widget?)
                    widget
                  else if (selected)
                    Icon(Icons.check_circle_outlined, color: colors.primary),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
