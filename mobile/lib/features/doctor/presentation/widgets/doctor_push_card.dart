import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_push_controller.dart';
import 'package:hospital_booking_mobile/features/notifications/domain/push_permission_status.dart';

/// Thẻ "Thông báo đẩy" ở tab Tài khoản của bác sĩ: cho biết máy này có nhận push lịch mới, lịch hủy, người khám đã đến,
/// kết quả duyệt đổi lịch hay không, và cho bật hoặc mở cài đặt khi đang tắt.
class DoctorPushCard extends ConsumerStatefulWidget {
  const DoctorPushCard({super.key});

  @override
  ConsumerState<DoctorPushCard> createState() => _DoctorPushCardState();
}

class _DoctorPushCardState extends ConsumerState<DoctorPushCard> {
  @override
  void initState() {
    super.initState();
    // Bác sĩ có thể vừa bật quyền trong Cài đặt rồi quay lại: kiểm tra lại mỗi lần mở tab.
    Future<void>.microtask(() {
      if (mounted) {
        unawaited(
          ref.read(doctorPushControllerProvider.notifier).refreshPermission(),
        );
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(doctorPushControllerProvider);
    final controller = ref.read(doctorPushControllerProvider.notifier);
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    final denied = state.permission == PushPermissionStatus.denied;
    final on = state.isAllowed && state.isRegistered;
    final message = switch ((on, denied, state.isAllowed)) {
      (true, _, _) =>
        'Đang bật. Bạn nhận thông báo lịch mới, lịch hủy, người khám đã đến và kết quả duyệt đổi lịch ngay trên máy này.',
      (_, true, _) =>
        'Thông báo đang bị tắt. Mở Cài đặt để bật, nếu không bạn chỉ thấy thông báo khi mở ứng dụng.',
      (_, _, true) =>
        state.error ??
            'Đã có quyền nhưng chưa đồng bộ thiết bị với máy chủ. Thử lại để nhận thông báo.',
      _ =>
        'Bật để nhận lịch mới, lịch hủy và người khám đã đến ngay cả khi không mở ứng dụng.',
    };
    return AppSurfaceCard(
      key: const Key('doctor-push-card'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(
                on
                    ? Icons.notifications_active_outlined
                    : Icons.notifications_off_outlined,
                color: on ? colors.success : colors.muted,
              ),
              const SizedBox(width: AppSpacing.sm),
              Expanded(child: Text('Thông báo đẩy', style: text.titleSmall)),
            ],
          ),
          const SizedBox(height: AppSpacing.xs),
          Text(
            message,
            style: text.bodySmall?.copyWith(color: colors.textSoft),
          ),
          if (!on) ...[
            const SizedBox(height: AppSpacing.sm),
            AppPrimaryButton(
              key: const Key('doctor-push-action'),
              label: denied
                  ? 'Mở Cài đặt'
                  : state.isAllowed
                  ? 'Thử lại'
                  : 'Bật thông báo',
              variant: AppButtonVariant.secondary,
              loading: state.isBusy,
              onPressed: state.isBusy
                  ? null
                  : () => unawaited(
                      denied ? controller.openSettings() : controller.enable(),
                    ),
            ),
          ],
        ],
      ),
    );
  }
}
