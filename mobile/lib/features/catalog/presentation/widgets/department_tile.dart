import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_entity_mark.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/catalog/domain/catalog_entities.dart';

/// Dòng chuyên khoa trong khối danh sách: vòng tròn ảnh hoặc chữ viết tắt (mỗi khoa một tông màu theo thứ tự),
/// tên đậm, mô tả một đến hai dòng, số bác sĩ và gói do máy chủ đếm sẵn, mũi tên.
class DepartmentTile extends StatelessWidget {
  const DepartmentTile({super.key, required this.department, this.index = 0});

  final CatalogDepartment department;

  /// Thứ tự trong danh sách, dùng chọn tông màu vòng tròn.
  final int index;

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
    final text = Theme.of(context).textTheme;
    final bookable = department.availableSlotCount > 0;
    final description = department.description?.trim();
    return Semantics(
      button: true,
      label: [
        department.name,
        _meta,
        if (bookable) 'còn lịch trống',
      ].join(', '),
      excludeSemantics: true,
      child: InkWell(
        onTap: () =>
            context.push('/departments/${Uri.encodeComponent(department.id)}'),
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.sm),
          child: Row(
            children: [
              AppEntityMark(
                name: department.name,
                image: department.image,
                circle: true,
                toneIndex: index,
              ),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      department.name,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: text.titleMedium,
                    ),
                    Padding(
                      padding: const EdgeInsets.only(top: AppSpacing.hair),
                      child: Text(
                        description?.isNotEmpty == true ? description! : _meta,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: text.bodySmall?.copyWith(color: colors.muted),
                      ),
                    ),
                    if (description?.isNotEmpty == true)
                      Padding(
                        padding: const EdgeInsets.only(top: AppSpacing.hair),
                        child: Text(
                          _meta,
                          style: text.bodySmall?.copyWith(
                            color: colors.textSoft,
                          ),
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
    );
  }
}

/// Danh sách dọc các dòng chuyên khoa gom trong một khối, ngăn bằng đường kẻ mảnh.
class DepartmentList extends StatelessWidget {
  const DepartmentList({super.key, required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) => AppSurfaceCard(
    padding: EdgeInsets.zero,
    child: Column(
      children: [
        for (var i = 0; i < children.length; i++) ...[
          if (i > 0) Divider(height: 1, color: context.colors.divider),
          children[i],
        ],
      ],
    ),
  );
}
