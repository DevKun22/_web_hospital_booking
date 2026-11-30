import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_dialogs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_records_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_record.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_action_guard.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_tone.dart';

/// Một dòng thuốc trong đơn: tên, cách dùng, số lượng, lời dặn và trạng thái cấp thuốc. Đơn nháp ([draft]) có menu sửa và
/// xóa; đơn đã phát hành ([issued]) có nút đánh dấu mua ngoài hoặc hết hàng cho dòng kho còn chờ cấp.
class DoctorPrescriptionItemCard extends ConsumerWidget {
  const DoctorPrescriptionItemCard({
    required this.item,
    required this.recordId,
    required this.prescriptionId,
    required this.draft,
    required this.issued,
    super.key,
  });

  final DoctorPrescriptionItem item;
  final String recordId;
  final String prescriptionId;
  final bool draft;
  final bool issued;

  Future<void> _delete(BuildContext context, WidgetRef ref) async {
    final ok = await showAppConfirmDialog(
      context,
      title: 'Xóa thuốc này?',
      message: '"${item.medicineName}" sẽ bị xóa khỏi đơn.',
      confirmLabel: 'Xóa',
      danger: true,
    );
    if (!ok || !context.mounted) return;
    await runDoctorAction(
      context,
      () => ref
          .read(doctorRecordActionsProvider)
          .deleteItem(recordId, prescriptionId, item.id),
      'Đã xóa thuốc khỏi đơn.',
    );
  }

  Future<void> _resolve(
    BuildContext context,
    WidgetRef ref, {
    required bool outOfStock,
  }) => runDoctorAction(
    context,
    () => ref
        .read(doctorRecordActionsProvider)
        .resolveItem(recordId, prescriptionId, item.id, outOfStock: outOfStock),
    outOfStock ? 'Đã đánh dấu hết hàng.' : 'Đã đánh dấu mua ngoài.',
  );

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    final quantity = item.quantity == null
        ? null
        : 'Số lượng: ${item.quantity}${item.unit == null ? '' : ' ${item.unit}'}';
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpacing.xs),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(child: Text(item.medicineName, style: text.titleSmall)),
              AppStatusBadge(
                label: item.fulfillmentLabel,
                tone: appTone(item.fulfillmentTone),
              ),
              if (draft)
                PopupMenuButton<String>(
                  key: Key('rx-item-menu-${item.id}'),
                  tooltip: 'Tùy chọn',
                  icon: const Icon(Icons.more_vert_outlined),
                  onSelected: (value) {
                    if (value == 'edit') {
                      unawaited(
                        context.push(
                          '/doctor/records/$recordId/prescriptions/$prescriptionId/item',
                          extra: item,
                        ),
                      );
                    } else {
                      unawaited(_delete(context, ref));
                    }
                  },
                  itemBuilder: (_) => const [
                    PopupMenuItem(value: 'edit', child: Text('Sửa')),
                    PopupMenuItem(value: 'delete', child: Text('Xóa')),
                  ],
                ),
            ],
          ),
          if (item.usage.isNotEmpty) Text(item.usage, style: text.bodyMedium),
          if (quantity != null)
            Text(
              quantity,
              style: text.bodySmall?.copyWith(color: colors.textSoft),
            ),
          if (item.instruction != null)
            Text(
              item.instruction!,
              style: text.bodySmall?.copyWith(color: colors.muted),
            ),
          if (item.fulfillmentNote != null && !item.isOutside)
            Text(
              item.fulfillmentNote!,
              style: text.bodySmall?.copyWith(color: colors.muted),
            ),
          if (issued && item.canResolve)
            Padding(
              padding: const EdgeInsets.only(top: AppSpacing.xs),
              child: Wrap(
                spacing: AppSpacing.xs,
                children: [
                  OutlinedButton(
                    key: Key('rx-item-outside-${item.id}'),
                    onPressed: () =>
                        unawaited(_resolve(context, ref, outOfStock: false)),
                    child: const Text('Mua ngoài'),
                  ),
                  OutlinedButton(
                    key: Key('rx-item-oos-${item.id}'),
                    onPressed: () =>
                        unawaited(_resolve(context, ref, outOfStock: true)),
                    child: const Text('Hết hàng'),
                  ),
                ],
              ),
            ),
          const Divider(height: AppSpacing.md),
        ],
      ),
    );
  }
}
