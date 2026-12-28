import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/app/navigation/booking_navigation.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/app_topic_mark.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/core/widgets/resized_network_image.dart';
import 'package:hospital_booking_mobile/features/catalog/domain/catalog_entities.dart';
import 'package:hospital_booking_mobile/features/home/presentation/widgets/home_strip_parts.dart';

/// Gói khám: thẻ nhỏ có ảnh thấp, tên gói, giá và nhãn BHYT.
class HomePackageStrip extends StatelessWidget {
  const HomePackageStrip({super.key, required this.items});

  final List<CatalogMedicalPackage> items;

  @override
  Widget build(BuildContext context) => HomeCardStrip(
    cards: [
      for (final item in items.take(homeStripMaxCards))
        _PackageCard(item: item),
    ],
  );
}

class _PackageCard extends StatelessWidget {
  const _PackageCard({required this.item});

  final CatalogMedicalPackage item;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    final url = item.image?.trim() ?? '';
    final image = url.isEmpty
        ? null
        : widthResizedNetworkImage(context, url, logicalWidth: 200);
    final tint = colors.zone(AppZone.primary);
    return HomeSmallCard(
      width: 168,
      semanticLabel: 'Gói ${item.name}, ${formatVnd(item.finalPrice)}',
      onTap: item.slug == null
          ? () => openBookingFromCurrentRoute(
              context,
              '/booking?packageId=${item.id}',
            )
          : () => context.push('/packages/${Uri.encodeComponent(item.slug!)}'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SizedBox(
            height: 86,
            child: image == null
                ? ColoredBox(
                    color: tint.background,
                    child: Icon(
                      packageIcon(item.departmentName),
                      size: 32,
                      color: tint.foreground,
                    ),
                  )
                : Image(image: image, fit: BoxFit.cover),
          ),
          Padding(
            padding: const EdgeInsets.all(AppSpacing.xs),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  item.name,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: text.labelLarge?.copyWith(color: colors.ink),
                ),
                const SizedBox(height: AppSpacing.xxs),
                Wrap(
                  spacing: AppSpacing.xs,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Text(
                      formatVnd(item.finalPrice),
                      style: text.labelMedium?.copyWith(
                        color: colors.primaryDark,
                      ),
                    ),
                    if (item.isBhytSupport)
                      AppStatusBadge(
                        label: 'BHYT',
                        tone: AppStatusTone.success,
                      ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
