import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:hospital_booking_mobile/features/support/presentation/widgets/support_sections.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/errors/swallowed_error.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/home/application/home_content_controller.dart';
import 'package:hospital_booking_mobile/features/support/application/support_action_launcher.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';

class SupportCenterScreen extends ConsumerWidget {
  const SupportCenterScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final homeState = ref.watch(homeContentControllerProvider);
    final content = homeState.content;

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
              onCall: (number) => _confirmAndOpenDialer(
                context,
                ref,
                phoneNumber: number,
                isEmergency: true,
              ),
            ),
            const SizedBox(height: AppSpacing.lg),
            const AppSectionHeader(title: 'Hỗ trợ nhanh'),
            const SizedBox(height: AppSpacing.xs),
            SupportOptions(
              hotline: content?.siteSettings.hotline,
              address: content?.siteSettings.address,
              workingHours: content?.siteSettings.workingHours,
              mapUrl: content?.siteSettings.mapUrl,
              onCall: (number) => _confirmAndOpenDialer(
                context,
                ref,
                phoneNumber: number,
                isEmergency: false,
              ),
              onOpenMap: () => _openMap(
                context,
                ref,
                mapUrl: content?.siteSettings.mapUrl,
                address: content?.siteSettings.address,
              ),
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

  Future<void> _openMap(
    BuildContext context,
    WidgetRef ref, {
    String? mapUrl,
    String? address,
  }) async {
    var opened = false;
    try {
      opened = await ref
          .read(hospitalLocationLauncherProvider)
          .openLocation(mapUrl: mapUrl, address: address);
    } catch (error) {
      logSwallowedError('support_center_screen', error);
      opened = false;
    }
    if (!context.mounted || opened) return;
    showAppToast(
      context,
      'Chưa thể mở bản đồ trên thiết bị này.',
      tone: AppStatusTone.danger,
    );
  }

  Future<void> _confirmAndOpenDialer(
    BuildContext context,
    WidgetRef ref, {
    required String phoneNumber,
    required bool isEmergency,
  }) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        icon: Icon(
          isEmergency ? Icons.emergency_outlined : Icons.phone_in_talk_outlined,
          color: isEmergency ? context.colors.danger : context.colors.primary,
        ),
        title: Text(isEmergency ? 'Gọi cấp cứu?' : 'Gọi tổng đài?'),
        content: Text(
          isEmergency
              ? 'Ứng dụng sẽ mở trình quay số với số $phoneNumber. Chỉ sử dụng khi cần hỗ trợ khẩn cấp.'
              : 'Ứng dụng sẽ mở trình quay số với số $phoneNumber để bạn xác nhận cuộc gọi.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Hủy'),
          ),
          FilledButton.icon(
            key: const Key('support-confirm-call-button'),
            onPressed: () => Navigator.of(dialogContext).pop(true),
            icon: const Icon(Icons.phone_outlined),
            label: const Text('Mở trình gọi'),
          ),
        ],
      ),
    );
    if (confirmed != true || !context.mounted) return;

    bool opened;
    try {
      opened = await ref
          .read(supportActionLauncherProvider)
          .openPhoneDialer(phoneNumber);
    } catch (error) {
      logSwallowedError('support_center_screen', error);
      opened = false;
    }
    if (!context.mounted || opened) return;
    showAppToast(
      context,
      'Không thể mở trình gọi trên thiết bị này. Vui lòng nhập số thủ công.',
      tone: AppStatusTone.danger,
    );
  }
}
