import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/errors/swallowed_error.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/home/application/home_content_controller.dart';
import 'package:hospital_booking_mobile/features/support/application/main_facility.dart';
import 'package:hospital_booking_mobile/features/support/application/support_action_launcher.dart';

/// Gọi điện và chỉ đường, dùng chung cho Trung tâm hỗ trợ và bảng Tiện ích.

/// Mở bản đồ tới cơ sở khám chính; chưa tải được cơ sở thì dùng địa chỉ trong thông tin chung.
Future<void> openHospitalMap(BuildContext context) async {
  final container = ProviderScope.containerOf(context, listen: false);
  MainFacility? facility;
  try {
    facility = await container.read(mainFacilityProvider.future);
  } catch (error) {
    logSwallowedError('support_actions', error);
    container.invalidate(mainFacilityProvider);
  }
  final site = container
      .read(homeContentControllerProvider)
      .content
      ?.siteSettings;
  var opened = false;
  try {
    opened = await container
        .read(hospitalLocationLauncherProvider)
        .openLocation(
          mapUrl: facility == null ? site?.mapUrl : facility.mapUrl,
          address: facility?.address ?? site?.address,
        );
  } catch (error) {
    logSwallowedError('support_actions', error);
  }
  if (!context.mounted || opened) return;
  showAppToast(
    context,
    'Chưa mở được bản đồ. Vui lòng thử lại.',
    tone: AppStatusTone.danger,
  );
}

/// Gọi tổng đài của cơ sở khám.
Future<void> callHospitalHotline(BuildContext context) async {
  final hotline = ProviderScope.containerOf(
    context,
    listen: false,
  ).read(homeContentControllerProvider).content?.siteSettings.hotline;
  if (hotline == null) {
    showAppToast(context, 'Chưa có số tổng đài.', tone: AppStatusTone.warning);
    return;
  }
  await confirmAndOpenDialer(context, phoneNumber: hotline);
}

/// Hỏi lại trước khi mở trình gọi để không bấm nhầm.
Future<void> confirmAndOpenDialer(
  BuildContext context, {
  required String phoneNumber,
  bool isEmergency = false,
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
    opened = await ProviderScope.containerOf(
      context,
      listen: false,
    ).read(supportActionLauncherProvider).openPhoneDialer(phoneNumber);
  } catch (error) {
    logSwallowedError('support_actions', error);
    opened = false;
  }
  if (!context.mounted || opened) return;
  showAppToast(
    context,
    'Không thể mở trình gọi trên thiết bị này. Vui lòng nhập số thủ công.',
    tone: AppStatusTone.danger,
  );
}
