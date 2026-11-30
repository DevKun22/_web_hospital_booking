import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/widgets/app_detail.dart';
import 'package:hospital_booking_mobile/features/catalog/domain/catalog_entities.dart';

/// Các khối giới thiệu của hồ sơ bác sĩ (tab Thông tin): tâm niệm, quá trình công tác, hiệp hội, người duyệt.
/// Khối nào không có dữ liệu thì không hiện; mọi nội dung lấy từ phần giới thiệu bác sĩ đã được duyệt.

/// Tâm niệm nghề nghiệp: khối nền màu chủ đạo, chữ sáng.
class DoctorMottoCard extends StatelessWidget {
  const DoctorMottoCard({required this.motto, super.key});

  final String? motto;

  @override
  Widget build(BuildContext context) {
    final text = motto?.trim();
    if (text == null || text.isEmpty) return const SizedBox.shrink();
    final colors = context.colors;
    final style = Theme.of(context).textTheme;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: colors.primary,
        borderRadius: BorderRadius.circular(AppRadius.lg),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Tâm niệm nghề nghiệp',
            style: style.titleMedium?.copyWith(color: colors.onPrimary),
          ),
          const SizedBox(height: AppSpacing.xxs),
          Text(
            text,
            style: style.bodyMedium?.copyWith(color: colors.onPrimary),
          ),
        ],
      ),
    );
  }
}

/// Quá trình công tác theo mốc thời gian: thời gian, nơi làm việc và chức vụ.
class DoctorCareerSection extends StatelessWidget {
  const DoctorCareerSection({required this.entries, super.key});

  final List<DoctorCareerEntry> entries;

  @override
  Widget build(BuildContext context) {
    if (entries.isEmpty) return const SizedBox.shrink();
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    return AppDetailSection(
      title: 'Quá trình công tác',
      child: Column(
        children: [
          for (final entry in entries)
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.sm),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  SizedBox(
                    width: 96,
                    child: Text(
                      entry.period,
                      style: text.labelLarge?.copyWith(color: colors.primary),
                    ),
                  ),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(entry.place, style: text.titleSmall),
                        if (entry.role != null)
                          Text(
                            entry.role!,
                            style: text.bodySmall?.copyWith(
                              color: colors.muted,
                            ),
                          ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

/// Hiệp hội chuyên môn bác sĩ là thành viên.
class DoctorMembershipsSection extends StatelessWidget {
  const DoctorMembershipsSection({required this.items, super.key});

  final List<String> items;

  @override
  Widget build(BuildContext context) {
    if (items.isEmpty) return const SizedBox.shrink();
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    return AppDetailSection(
      title: 'Hiệp hội chuyên môn',
      child: Column(
        children: [
          for (final item in items)
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.xs),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(
                    Icons.groups_outlined,
                    size: AppIconSize.md,
                    color: colors.primary,
                  ),
                  const SizedBox(width: AppSpacing.xs),
                  Expanded(
                    child: Text(
                      item,
                      style: text.bodyMedium?.copyWith(color: colors.textSoft),
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

/// Dòng "Nội dung đã được ... duyệt ngày ...": cho người xem biết phần giới thiệu đã qua kiểm duyệt.
class DoctorReviewedNote extends StatelessWidget {
  const DoctorReviewedNote({
    required this.reviewerName,
    required this.updatedAt,
    super.key,
  });

  final String? reviewerName;
  final DateTime? updatedAt;

  @override
  Widget build(BuildContext context) {
    final name = reviewerName?.trim();
    if (name == null || name.isEmpty) return const SizedBox.shrink();
    final colors = context.colors;
    final date = updatedAt;
    final when = date == null
        ? ''
        : ' ngày ${date.day.toString().padLeft(2, '0')}/${date.month.toString().padLeft(2, '0')}/${date.year}';
    return Container(
      padding: const EdgeInsets.all(AppSpacing.sm),
      decoration: BoxDecoration(
        color: colors.successContainer,
        borderRadius: BorderRadius.circular(AppRadius.md),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(
            Icons.verified_user_outlined,
            size: AppIconSize.md,
            color: colors.success,
          ),
          const SizedBox(width: AppSpacing.xs),
          Expanded(
            child: Text(
              'Giới thiệu đã được $name duyệt$when.',
              style: Theme.of(
                context,
              ).textTheme.bodySmall?.copyWith(color: colors.success),
            ),
          ),
        ],
      ),
    );
  }
}
