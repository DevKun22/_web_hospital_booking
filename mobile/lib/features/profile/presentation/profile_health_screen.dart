import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/formatters/person_health.dart';
import 'package:hospital_booking_mobile/core/widgets/app_health_profile.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/profile/application/patient_profile_controller.dart';
import 'package:hospital_booking_mobile/features/profile/presentation/profile_actions.dart';

/// Bảo hiểm và sức khỏe của chủ tài khoản: thẻ BHYT, dị ứng, tiền sử; những gì được điền sẵn khi đặt lịch.
class ProfileHealthScreen extends ConsumerWidget {
  const ProfileHealthScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(patientProfileControllerProvider);
    final profile = state.profile;
    return Scaffold(
      appBar: AppBar(
        leading: const AppRouteBackButton(fallbackLocation: '/profile'),
        title: const Text('Bảo hiểm và sức khỏe'),
      ),
      body: SafeArea(
        child: profile == null
            ? (state.isInitialLoading
                  ? const Padding(
                      padding: EdgeInsets.all(AppSpacing.page),
                      child: AppLoadingSkeleton(height: 220),
                    )
                  : const AppEmptyState(
                      icon: Icons.person_off_outlined,
                      title: 'Chưa có dữ liệu hồ sơ',
                      message: 'Quay lại và thử đồng bộ hồ sơ một lần nữa.',
                    ))
            : ListView(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.page,
                  AppSpacing.xs,
                  AppSpacing.page,
                  AppSpacing.xxl,
                ),
                children: [
                  Text(
                    'Được điền sẵn khi bạn đặt lịch.',
                    style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                      color: context.colors.muted,
                    ),
                  ),
                  AppHealthProfile(
                    hasBhyt: profile.hasBhyt,
                    insuranceCode: profile.healthInsuranceCode,
                    registeredHospital: profile.registeredHospital,
                    valueOf: (field) => switch (field) {
                      HealthField.allergies => profile.allergies,
                      HealthField.medicalHistory => profile.medicalHistory,
                      HealthField.familyHistory => profile.familyHistory,
                    },
                    hasConsent: profile.hasHealthConsent,
                    saving: state.isSaving,
                    onSave: (fields) => context.mounted
                        ? saveProfileFields(context, ref, fields)
                        : Future.value(),
                  ),
                ],
              ),
      ),
    );
  }
}
