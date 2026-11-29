import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_entity_mark.dart';
import 'package:hospital_booking_mobile/core/widgets/app_entity_row.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/catalog/domain/catalog_entities.dart';

/// Dòng chuyên khoa: ảnh hoặc chữ viết tắt, tên, mô tả ngắn, số bác sĩ và gói do máy chủ đếm sẵn, nhãn "Còn lịch" khi có giờ trống.
class DepartmentTile extends StatelessWidget {
  const DepartmentTile({super.key, required this.department});

  final CatalogDepartment department;

  String get _meta {
    final parts = [
      if (department.doctorCount > 0) '${department.doctorCount} bác sĩ',
      if (department.packageCount > 0) '${department.packageCount} gói',
    ];
    return parts.isEmpty ? 'Xem chuyên khoa' : parts.join(' · ');
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final bookable = department.availableSlotCount > 0;
    final description = department.description?.trim();
    return AppEntityRow(
      onTap: () =>
          context.push('/departments/${Uri.encodeComponent(department.id)}'),
      semanticLabel: [
        department.name,
        _meta,
        if (bookable) 'còn lịch trống',
      ].join(', '),
      leading: AppEntityMark(name: department.name, image: department.image),
      title: department.name,
      subtitle: description?.isNotEmpty == true ? description : _meta,
      meta: description?.isNotEmpty == true
          ? Text(
              _meta,
              style: Theme.of(
                context,
              ).textTheme.bodySmall?.copyWith(color: colors.textSoft),
            )
          : null,
      trailing: bookable
          ? AppStatusBadge(label: 'Còn lịch', tone: AppStatusTone.success)
          : null,
    );
  }
}

/// Danh sách dọc các dòng chuyên khoa, cách đều nhau.
class DepartmentList extends StatelessWidget {
  const DepartmentList({super.key, required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Column(
    children: [
      for (final child in children)
        Padding(
          padding: const EdgeInsets.only(bottom: AppSpacing.sm),
          child: child,
        ),
    ],
  );
}
