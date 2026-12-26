import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_info_list.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/profile/domain/patient_profile.dart';

/// Đầu tab Tài khoản: tên, email; bấm cả thẻ để mở Thông tin cá nhân. Chỉ nhắc bổ sung khi thông tin cá nhân còn thiếu,
/// phần sức khỏe còn thiếu thì dòng "Bảo hiểm và sức khỏe" tự nhắc.
class ProfileHeader extends StatelessWidget {
  const ProfileHeader({super.key, required this.profile, required this.onTap});

  final PatientProfile profile;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final muted = text.bodySmall?.copyWith(color: colors.muted);
    final personalMissing =
        profile.completedCount + (profile.hasHealthInfo ? 0 : 1) <
        profile.totalCount;
    return AppInfoCard(
      children: [
        InkWell(
          key: const Key('profile-personal'),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Row(
              children: [
                CircleAvatar(
                  radius: 26,
                  backgroundColor: colors.primarySoft,
                  child: Text(
                    profile.fullName.isEmpty
                        ? 'B'
                        : profile.fullName.substring(0, 1).toUpperCase(),
                    style: text.titleLarge?.copyWith(color: colors.primary),
                  ),
                ),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        profile.fullName,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: text.titleMedium,
                      ),
                      if (profile.email != null)
                        Text(
                          profile.email!,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: muted,
                        ),
                      Text(
                        personalMissing
                            ? 'Đã có ${profile.completedCount}/${profile.totalCount} mục, bổ sung thêm'
                            : 'Thông tin cá nhân',
                        style: personalMissing
                            ? muted?.copyWith(color: colors.warning)
                            : muted,
                      ),
                    ],
                  ),
                ),
                Icon(Icons.chevron_right_outlined, color: colors.muted),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class ProfileLoading extends StatelessWidget {
  const ProfileLoading({super.key});

  @override
  Widget build(BuildContext context) => ListView(
    padding: const EdgeInsets.all(AppSpacing.page),
    children: const [
      AppLoadingSkeleton(height: 120),
      SizedBox(height: AppSpacing.sm),
      AppLoadingSkeleton(height: 80),
      SizedBox(height: AppSpacing.sm),
      AppLoadingSkeleton(height: 160),
    ],
  );
}

/// Che giữa mã thẻ BHYT, chỉ để lại 3 ký tự đầu và cuối.
String? maskInsuranceCode(String? value) {
  final normalized = value?.trim();
  if (normalized == null || normalized.isEmpty) return null;
  if (normalized.length <= 6) return normalized;
  return '${normalized.substring(0, 3)}•••${normalized.substring(normalized.length - 3)}';
}
