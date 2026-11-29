import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/app/navigation/booking_navigation.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/core/widgets/resized_network_image.dart';
import 'package:hospital_booking_mobile/features/catalog/domain/catalog_entities.dart';
import 'package:hospital_booking_mobile/features/home/presentation/widgets/home_strip_parts.dart';

/// Bác sĩ nổi bật: tối đa ba dòng gọn trong một khối, mỗi dòng có ảnh vuông, tên, khoa và kinh nghiệm,
/// sao đánh giá cùng phí khám, và nút "Đặt" vào thẳng đặt lịch với bác sĩ đó.
class HomeDoctorStrip extends StatelessWidget {
  const HomeDoctorStrip({super.key, required this.items});

  final List<CatalogDoctor> items;

  @override
  Widget build(BuildContext context) => HomeListGroup(
    children: [
      for (final doctor in items.take(homeListMaxRows))
        _DoctorRow(doctor: doctor),
    ],
  );
}

class _DoctorRow extends StatelessWidget {
  const _DoctorRow({required this.doctor});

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
      logicalWidth: 48,
      logicalHeight: 48,
    );
    final rating = doctor.reviewCount > 0
        ? doctor.averageRating.toStringAsFixed(1).replaceAll('.', ',')
        : null;
    return HomeListRow(
      onTap: () => context.push('/doctors/${Uri.encodeComponent(doctor.id)}'),
      semanticLabel: '${doctor.displayName}, $details',
      leading: ClipRRect(
        borderRadius: BorderRadius.circular(AppRadius.md),
        child: SizedBox.square(
          dimension: 48,
          child: avatar == null
              ? ColoredBox(
                  color: colors.primarySoft,
                  child: Center(
                    child: Text(
                      homeInitials(doctor.fullName),
                      style: text.titleSmall?.copyWith(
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
      trailing: FilledButton(
        onPressed: () => openBookingFromCurrentRoute(
          context,
          Uri(
            path: '/booking',
            queryParameters: {'doctorId': doctor.id},
          ).toString(),
        ),
        style: FilledButton.styleFrom(
          minimumSize: const Size(0, 34),
          padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
        ),
        child: const Text('Đặt'),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            doctor.displayName,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: text.titleSmall?.copyWith(color: colors.ink),
          ),
          Text(
            details,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: text.bodySmall?.copyWith(color: colors.muted),
          ),
          if (rating != null || doctor.consultationFee > 0)
            Wrap(
              spacing: AppSpacing.xs,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                if (rating != null)
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(
                        Icons.star_outlined,
                        size: AppIconSize.sm,
                        color: AppPalette.star,
                      ),
                      const SizedBox(width: AppSpacing.xxs),
                      Text(
                        rating,
                        style: text.labelMedium?.copyWith(
                          color: colors.textSoft,
                        ),
                      ),
                    ],
                  ),
                if (doctor.consultationFee > 0)
                  Text(
                    formatVnd(doctor.consultationFee),
                    style: text.labelMedium?.copyWith(
                      color: colors.primaryDark,
                      fontWeight: AppFontWeight.strong,
                    ),
                  ),
              ],
            ),
        ],
      ),
    );
  }
}
