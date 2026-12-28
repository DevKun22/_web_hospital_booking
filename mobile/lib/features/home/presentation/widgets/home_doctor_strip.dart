import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/resized_network_image.dart';
import 'package:hospital_booking_mobile/features/catalog/domain/catalog_entities.dart';
import 'package:hospital_booking_mobile/features/home/presentation/widgets/home_strip_parts.dart';

/// Bác sĩ nổi bật: thẻ dọc nhỏ có ảnh tròn, tên, khoa, sao đánh giá và phí khám.
class HomeDoctorStrip extends StatelessWidget {
  const HomeDoctorStrip({super.key, required this.items});

  final List<CatalogDoctor> items;

  @override
  Widget build(BuildContext context) => HomeCardStrip(
    cards: [
      for (final doctor in items.take(homeStripMaxCards))
        _DoctorCard(doctor: doctor),
    ],
  );
}

class _DoctorCard extends StatelessWidget {
  const _DoctorCard({required this.doctor});

  final CatalogDoctor doctor;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    final url = doctor.avatar?.trim() ?? '';
    final avatar = url.isEmpty
        ? null
        : widthResizedNetworkImage(context, url, logicalWidth: 128);
    final rating = doctor.reviewCount > 0
        ? doctor.averageRating.toStringAsFixed(1).replaceAll('.', ',')
        : null;
    final meta = [
      ?rating,
      if (doctor.consultationFee > 0) formatVnd(doctor.consultationFee),
    ].join(' · ');
    return HomeSmallCard(
      width: 136,
      semanticLabel: '${doctor.displayName}, ${doctor.departmentName}',
      onTap: () => context.push('/doctors/${Uri.encodeComponent(doctor.id)}'),
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.xs),
        child: Column(
          children: [
            ClipOval(
              child: SizedBox.square(
                dimension: 64,
                child: avatar == null
                    ? ColoredBox(
                        color: colors.primarySoft,
                        child: Center(
                          child: Text(
                            homeInitials(doctor.fullName),
                            style: text.titleMedium?.copyWith(
                              color: colors.primaryDark,
                            ),
                          ),
                        ),
                      )
                    : Image(
                        image: avatar,
                        fit: BoxFit.cover,
                        alignment: Alignment.topCenter,
                      ),
              ),
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(
              doctor.displayName,
              maxLines: 2,
              textAlign: TextAlign.center,
              overflow: TextOverflow.ellipsis,
              style: text.labelLarge?.copyWith(color: colors.ink),
            ),
            Text(
              doctor.departmentName,
              maxLines: 1,
              textAlign: TextAlign.center,
              overflow: TextOverflow.ellipsis,
              style: text.bodySmall?.copyWith(color: colors.muted),
            ),
            if (meta.isNotEmpty)
              Text.rich(
                TextSpan(
                  children: [
                    if (rating != null)
                      const TextSpan(
                        text: '★ ',
                        style: TextStyle(color: AppPalette.star),
                      ),
                    TextSpan(text: meta),
                  ],
                ),
                textAlign: TextAlign.center,
                style: text.labelMedium?.copyWith(color: colors.primaryDark),
              ),
          ],
        ),
      ),
    );
  }
}
