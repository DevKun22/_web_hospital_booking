import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/app/navigation/booking_navigation.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/core/widgets/resized_network_image.dart';
import 'package:hospital_booking_mobile/features/catalog/domain/catalog_entities.dart';
import 'package:hospital_booking_mobile/features/home/presentation/widgets/home_strip_parts.dart';

/// Gói khám: dải thẻ vuốt ngang, mỗi thẻ có ảnh lớn, tên gói, giá và nhãn BHYT.
class HomePackageStrip extends StatelessWidget {
  const HomePackageStrip({super.key, required this.items});

  final List<CatalogMedicalPackage> items;

  @override
  Widget build(BuildContext context) => HomeCardCarousel(
    cards: [
      for (final item in items.take(homeCarouselMaxCards))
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
    final image = resizedNetworkImage(
      context,
      item.image,
      logicalWidth: 320,
      logicalHeight: 180,
    );
    final tint = colors.zone(AppZone.warning);
    return HomeMediaCard(
      onTap: item.slug == null
          ? () => openBookingFromCurrentRoute(
              context,
              '/booking?packageId=${item.id}',
            )
          : () => context.push('/packages/${Uri.encodeComponent(item.slug!)}'),
      semanticLabel: 'Gói ${item.name}, ${formatVnd(item.finalPrice)}',
      title: item.name,
      image: image == null
          ? ColoredBox(
              color: tint.background,
              child: Icon(
                Icons.inventory_2_outlined,
                size: 40,
                color: tint.foreground,
              ),
            )
          : Image(image: image, fit: BoxFit.cover),
      lines: [
        Wrap(
          spacing: 8,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Text(
              formatVnd(item.finalPrice),
              style: text.labelLarge?.copyWith(color: colors.primaryDark),
            ),
            if (item.isBhytSupport)
              AppStatusBadge(label: 'BHYT', tone: AppStatusTone.success),
          ],
        ),
      ],
    );
  }
}
