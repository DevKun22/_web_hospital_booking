import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/resized_network_image.dart';
import 'package:hospital_booking_mobile/features/catalog/domain/catalog_entities.dart';
import 'package:hospital_booking_mobile/features/home/presentation/widgets/home_strip_parts.dart';

/// Bác sĩ nổi bật: dải thẻ vuốt ngang, mỗi thẻ có ảnh lớn, tên, khoa và kinh nghiệm, sao đánh giá cùng phí khám.
class HomeDoctorStrip extends StatelessWidget {
  const HomeDoctorStrip({super.key, required this.items});

  final List<CatalogDoctor> items;

  @override
  Widget build(BuildContext context) => HomeCardCarousel(
    mediaRatio: AppMediaRatio.person,
    cards: [
      for (final doctor in items.take(homeCarouselMaxCards))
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
    final details = [
      doctor.departmentName,
      if (doctor.experience != null) '${doctor.experience} năm',
    ].join(' · ');
    final avatar = resizedNetworkImage(
      context,
      doctor.avatar,
      logicalWidth: 320,
      logicalHeight: 180,
    );
    final rating = doctor.reviewCount > 0
        ? doctor.averageRating.toStringAsFixed(1).replaceAll('.', ',')
        : null;
    return HomeMediaCard(
      mediaRatio: AppMediaRatio.person,
      onTap: () => context.push('/doctors/${Uri.encodeComponent(doctor.id)}'),
      semanticLabel: '${doctor.displayName}, $details',
      title: doctor.displayName,
      image: avatar == null
          ? ColoredBox(
              color: colors.primarySoft,
              child: Center(
                child: Text(
                  homeInitials(doctor.fullName),
                  style: text.headlineSmall?.copyWith(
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
      lines: [
        Text(
          details,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: text.bodySmall?.copyWith(color: colors.muted),
        ),
        if (rating != null || doctor.consultationFee > 0)
          Row(
            children: [
              if (rating != null) ...[
                Icon(
                  Icons.star_outlined,
                  size: AppIconSize.sm,
                  color: AppPalette.star,
                ),
                const SizedBox(width: AppSpacing.hair),
                Text(
                  rating,
                  style: text.labelMedium?.copyWith(color: colors.textSoft),
                ),
                const SizedBox(width: AppSpacing.xs),
              ],
              if (doctor.consultationFee > 0)
                Flexible(
                  child: Text(
                    formatVnd(doctor.consultationFee),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: text.labelMedium?.copyWith(
                      color: colors.primaryDark,
                    ),
                  ),
                ),
            ],
          ),
      ],
    );
  }
}
