import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_entity_mark.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/catalog/domain/catalog_entities.dart';

/// Chuyên khoa nổi bật: hàng vòng tròn ảnh hoặc chữ viết tắt (mỗi khoa một tông màu), tên tối đa hai dòng bên dưới, vuốt ngang xem thêm.
class HomeDepartmentGrid extends StatelessWidget {
  const HomeDepartmentGrid({super.key, required this.items});

  final List<CatalogDepartment> items;

  @override
  Widget build(BuildContext context) => SizedBox(
    height: 118,
    child: ListView.separated(
      scrollDirection: Axis.horizontal,
      itemCount: items.length,
      separatorBuilder: (_, _) => const SizedBox(width: AppSpacing.xs),
      itemBuilder: (context, index) =>
          _DepartmentCircle(item: items[index], index: index),
    ),
  );
}

class _DepartmentCircle extends StatelessWidget {
  const _DepartmentCircle({required this.item, required this.index});

  final CatalogDepartment item;
  final int index;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: item.name,
    excludeSemantics: true,
    child: InkWell(
      onTap: () => context.push('/departments/${Uri.encodeComponent(item.id)}'),
      borderRadius: BorderRadius.circular(AppRadius.md),
      child: SizedBox(
        width: 84,
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            AppEntityMark(
              name: item.name,
              image: item.image,
              size: AppTileSize.xl,
              circle: true,
              toneIndex: index,
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(
              item.name,
              maxLines: 2,
              textAlign: TextAlign.center,
              overflow: TextOverflow.ellipsis,
              style: Theme.of(context).textTheme.labelMedium?.copyWith(
                color: context.colors.ink,
                height: 1.2,
              ),
            ),
          ],
        ),
      ),
    ),
  );
}
