import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:hospital_booking_mobile/features/support/presentation/widgets/support_sections.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/features/support/application/main_facility.dart';
import 'package:hospital_booking_mobile/features/support/presentation/support_actions.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/home/application/home_content_controller.dart';

class SupportCenterScreen extends ConsumerWidget {
  const SupportCenterScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final homeState = ref.watch(homeContentControllerProvider);
    final content = homeState.content;
    final facility = ref.watch(mainFacilityProvider).value;

    return Scaffold(
      appBar: AppBar(
        leading: const AppRouteBackButton(fallbackLocation: '/home'),
        title: const Text('Trung tâm hỗ trợ'),
      ),
      body: RefreshIndicator(
        onRefresh: ref.read(homeContentControllerProvider.notifier).refresh,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(
            AppSpacing.md,
            AppSpacing.xs,
            AppSpacing.md,
            AppSpacing.xxl,
          ),
          children: [
            const SupportIntro(),
            if (homeState.error != null) ...[
              const SizedBox(height: AppSpacing.sm),
              AppErrorBanner(
                error: homeState.error!,
                onDismiss: ref
                    .read(homeContentControllerProvider.notifier)
                    .dismissError,
              ),
            ],
            const SizedBox(height: AppSpacing.md),
            EmergencySupportCard(
              phoneNumber: content?.siteSettings.emergencyHotline,
              onCall: (number) => confirmAndOpenDialer(
                context,
                phoneNumber: number,
                isEmergency: true,
              ),
            ),
            const SizedBox(height: AppSpacing.lg),
            const AppSectionHeader(title: 'Hỗ trợ nhanh'),
            const SizedBox(height: AppSpacing.xs),
            SupportOptions(
              hotline: content?.siteSettings.hotline,
              address: facility?.address ?? content?.siteSettings.address,
              workingHours: content?.siteSettings.workingHours,
              mapUrl: facility?.mapUrl ?? content?.siteSettings.mapUrl,
              onCall: (number) =>
                  confirmAndOpenDialer(context, phoneNumber: number),
              onOpenMap: () => openHospitalMap(context),
            ),
            const SizedBox(height: AppSpacing.lg),
            AppSectionHeader(
              title: 'Câu hỏi thường gặp',
              actionLabel: content == null ? 'Tải lại' : null,
              onAction: content == null
                  ? ref.read(homeContentControllerProvider.notifier).refresh
                  : null,
            ),
            const SizedBox(height: AppSpacing.xs),
            FaqSection(
              items: content?.faqs ?? const [],
              isLoading: homeState.isInitialLoading,
            ),
            const SizedBox(height: AppSpacing.lg),
            const MedicalDisclaimer(),
          ],
        ),
      ),
    );
  }
}
