import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_entity_row.dart';
import 'package:hospital_booking_mobile/core/widgets/resized_network_image.dart';
import 'package:hospital_booking_mobile/features/catalog/domain/catalog_entities.dart';

/// Dòng bác sĩ trong danh sách: ảnh, tên, chuyên khoa, sao đánh giá, kinh nghiệm và phí khám; chạm để xem hồ sơ và đặt khám.
class DoctorCatalogCard extends StatelessWidget {
  const DoctorCatalogCard({required this.doctor, super.key});

  final CatalogDoctor doctor;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return AppEntityRow(
      onTap: () => context.push('/doctors/${Uri.encodeComponent(doctor.id)}'),
      semanticLabel: 'Hồ sơ ${doctor.displayName}, ${doctor.departmentName}',
      leading: ClipRRect(
        borderRadius: BorderRadius.circular(AppRadius.md),
        child: SizedBox.square(
          dimension: 64,
          child: doctor.avatar?.trim().isNotEmpty == true
              ? Image(
                  image: resizedNetworkImage(
                    context,
                    doctor.avatar,
                    logicalWidth: 64,
                    logicalHeight: 64,
                  )!,
                  fit: BoxFit.cover,
                  alignment: Alignment.topCenter,
                  errorBuilder: (_, _, _) => _AvatarFallback(colors: colors),
                )
              : _AvatarFallback(colors: colors),
        ),
      ),
      title: doctor.displayName,
      subtitle: doctor.departmentName,
      meta: AppRatingLine(
        rating: doctor.averageRating,
        count: doctor.reviewCount,
      ),
    );
  }
}

class _AvatarFallback extends StatelessWidget {
  const _AvatarFallback({required this.colors});

  final AppColors colors;

  @override
  Widget build(BuildContext context) => ColoredBox(
    color: colors.primarySoft,
    child: Icon(Icons.person_outlined, color: colors.primary),
  );
}
