import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/app/navigation/booking_navigation.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/app_entity_mark.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/catalog/domain/catalog_entities.dart';
import 'package:hospital_booking_mobile/features/home/presentation/widgets/home_strip_parts.dart';

/// Gói khám: tối đa ba dòng gọn trong một khối, mỗi dòng có ảnh hoặc chữ viết tắt, tên gói, giá và nhãn BHYT, mũi tên.
class HomePackageStrip extends StatelessWidget {
  const HomePackageStrip({super.key, required this.items});

  final List<CatalogMedicalPackage> items;

  @override
  Widget build(BuildContext context) => HomeListGroup(
    children: [
      for (final item in items.take(homeListMaxRows)) _PackageRow(item: item),
    ],
  );
}

class _PackageRow extends StatelessWidget {
  const _PackageRow({required this.item});

  final CatalogMedicalPackage item;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    return HomeListRow(
      onTap: item.slug == null
          ? () => openBookingFromCurrentRoute(
              context,
              '/booking?packageId=${item.id}',
            )
          : () => context.push('/packages/${Uri.encodeComponent(item.slug!)}'),
      semanticLabel: 'Gói ${item.name}, ${formatVnd(item.finalPrice)}',
      leading: AppEntityMark(name: item.name, image: item.image),
      trailing: Icon(Icons.chevron_right_outlined, color: colors.muted),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            item.name,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: text.titleSmall?.copyWith(color: colors.ink),
          ),
          Wrap(
            spacing: AppSpacing.xs,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Text(
                formatVnd(item.finalPrice),
                style: text.labelMedium?.copyWith(
                  color: colors.primaryDark,
                  fontWeight: AppFontWeight.strong,
                ),
              ),
              if (item.isBhytSupport)
                AppStatusBadge(label: 'BHYT', tone: AppStatusTone.success),
            ],
          ),
        ],
      ),
    );
  }
}
