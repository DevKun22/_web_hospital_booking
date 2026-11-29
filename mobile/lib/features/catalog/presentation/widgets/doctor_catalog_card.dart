import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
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
    final text = Theme.of(context).textTheme;
    return AppEntityRow(
      onTap: () => context.push('/doctors/${Uri.encodeComponent(doctor.id)}'),
      semanticLabel: 'Hồ sơ ${doctor.displayName}, ${doctor.departmentName}',
      leading: CircleAvatar(
        radius: 30,
        backgroundColor: colors.primarySoft,
        backgroundImage: resizedNetworkImage(
          context,
          doctor.avatar,
          logicalWidth: 60,
          logicalHeight: 60,
        ),
        child: doctor.avatar?.trim().isNotEmpty != true
            ? Icon(Icons.person_outlined, color: colors.primary)
            : null,
      ),
      title: doctor.displayName,
      subtitle: doctor.departmentName,
      meta: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          AppRatingLine(
            rating: doctor.averageRating,
            count: doctor.reviewCount,
            extra: doctor.experience != null
                ? '${doctor.experience} năm kinh nghiệm'
                : null,
          ),
          Text(
            'Phí khám ${formatVnd(doctor.consultationFee)}',
            style: text.bodySmall?.copyWith(color: colors.primaryDark),
          ),
        ],
      ),
    );
  }
}
