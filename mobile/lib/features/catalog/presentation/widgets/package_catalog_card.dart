import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/app_entity_mark.dart';
import 'package:hospital_booking_mobile/core/widgets/app_entity_row.dart';
import 'package:hospital_booking_mobile/core/widgets/app_topic_mark.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/core/widgets/app_zone.dart';
import 'package:hospital_booking_mobile/features/packages/domain/medical_package.dart';

/// Dòng gói khám cùng kiểu với chuyên khoa và bác sĩ: ảnh hoặc biểu tượng theo khoa, tên, khoa hoặc mô tả, giá trọn gói và nhãn gọn; chạm để xem chi tiết và đặt.
class PackageCatalogCard extends StatelessWidget {
  const PackageCatalogCard({required this.item, super.key});

  final MedicalPackage item;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final slug = item.slug;
    final subtitle = item.departmentName ?? item.summary;
    return AppEntityRow(
      onTap: () {
        if (slug != null) {
          context.push('/packages/${Uri.encodeComponent(slug)}');
        }
      },
      semanticLabel: 'Gói ${item.name}, ${formatVnd(item.finalPrice)}',
      leading: AppEntityMark(
        name: item.name,
        image: item.image,
        icon: packageIcon(item.departmentName),
      ),
      title: item.name,
      subtitle: subtitle,
      meta: Wrap(
        spacing: AppSpacing.xs,
        runSpacing: AppSpacing.xxs,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: [
          Text(
            formatVnd(item.finalPrice),
            style: text.titleSmall?.copyWith(color: colors.primaryDark),
          ),
          if (item.isPopular)
            AppPill(label: 'Nổi bật', tint: colors.zone(AppZone.warning)),
          if (item.isBhytSupport)
            AppPill(label: 'Có BHYT', tint: colors.zone(AppZone.success)),
        ],
      ),
    );
  }
}
