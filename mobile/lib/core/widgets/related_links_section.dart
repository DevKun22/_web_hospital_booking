import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/navigation/open_screen.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/state/related_records.dart';
import 'package:hospital_booking_mobile/core/widgets/app_detail.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';

enum RelatedScreen { appointment, invoice, record, prescription }

/// Việc còn phải làm của lần khám, đặt trên đầu màn chi tiết lịch khám; không còn việc gì thì ẩn.
class VisitTodosSection extends StatelessWidget {
  const VisitTodosSection({required this.related, super.key});

  final RelatedRecords? related;

  @override
  Widget build(BuildContext context) {
    final todos = related?.todos ?? const <VisitTodo>[];
    if (todos.isEmpty) return const SizedBox.shrink();
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('Bạn còn ${todos.length} việc', style: text.titleMedium),
          for (final (index, todo) in todos.indexed)
            Padding(
              padding: const EdgeInsets.only(top: AppSpacing.xs),
              child: Material(
                color: colors.surface,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(AppRadius.lg),
                  side: BorderSide(color: colors.warning, width: 1.5),
                ),
                clipBehavior: Clip.antiAlias,
                child: InkWell(
                  key: Key('visit-todo-$index'),
                  onTap: () => openScreen(GoRouter.of(context), todo.location),
                  child: Padding(
                    padding: const EdgeInsets.all(AppSpacing.md),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                todo.title,
                                style: text.titleSmall?.copyWith(
                                  color: colors.warning,
                                ),
                              ),
                              Text(todo.detail, style: text.bodyMedium),
                              Text(
                                todo.hint,
                                style: text.bodySmall?.copyWith(
                                  color: colors.muted,
                                ),
                              ),
                            ],
                          ),
                        ),
                        Icon(Icons.chevron_right_outlined, color: colors.muted),
                      ],
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// Lối sang các hồ sơ cùng lần khám, mỗi dòng kèm tình trạng; mục đang xem thì ẩn.
class RelatedLinksSection extends StatelessWidget {
  const RelatedLinksSection({
    required this.related,
    required this.current,
    super.key,
  });

  final RelatedRecords? related;
  final RelatedScreen current;

  (IconData, String) _targetOf(VisitLink link, String appointmentId) =>
      switch (link.kind) {
        'appointment' => (Icons.event_outlined, '/appointments/${link.id}'),
        'record' => (Icons.assignment_outlined, '/medical-records/${link.id}'),
        'invoice' => (Icons.receipt_long_outlined, '/invoices/${link.id}'),
        _ => (
          Icons.medication_outlined,
          link.id == null
              ? '/prescriptions?visit=$appointmentId'
              : '/prescriptions/${link.id}',
        ),
      };

  @override
  Widget build(BuildContext context) {
    final data = related;
    if (data == null) return const SizedBox.shrink();
    final links = [
      for (final link in data.links)
        // Đang xem một đơn mà lần khám có nhiều đơn thì vẫn cần lối sang các đơn còn lại.
        if (link.kind != current.name &&
            !(current == RelatedScreen.prescription &&
                link.kind == 'prescriptions' &&
                link.id != null))
          link,
    ];
    if (links.isEmpty) return const SizedBox.shrink();
    return AppDetailSection(
      title: current == RelatedScreen.appointment
          ? 'Hồ sơ lần khám'
          : 'Thuộc lần khám',
      child: Column(
        children: [
          for (final link in links)
            Builder(
              builder: (context) {
                final (icon, location) = _targetOf(link, data.appointmentId);
                return ListTile(
                  key: Key('related-${link.kind}'),
                  contentPadding: EdgeInsets.zero,
                  leading: Icon(icon),
                  title: Text(link.label),
                  subtitle: link.note.isEmpty ? null : Text(link.note),
                  trailing: const Icon(Icons.chevron_right_outlined),
                  onTap: () => openScreen(GoRouter.of(context), location),
                );
              },
            ),
        ],
      ),
    );
  }
}
