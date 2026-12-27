import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/app_sheet.dart';
import 'package:go_router/go_router.dart';

/// Vì sao đặt cho người thân thì cần đăng nhập.
Future<void> showRelativeLoginNotice(
  BuildContext context,
) => showAppSheet<void>(
  context: context,
  useSafeArea: true,
  builder: (sheetContext) => Padding(
    padding: const EdgeInsets.fromLTRB(
      AppSpacing.xl,
      AppSpacing.xxs,
      AppSpacing.xl,
      AppSpacing.xl,
    ),
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        CircleAvatar(
          radius: 26,
          backgroundColor: Theme.of(sheetContext).colorScheme.primaryContainer,
          child: Icon(
            Icons.group_outlined,
            color: Theme.of(sheetContext).colorScheme.primary,
          ),
        ),
        const SizedBox(height: AppSpacing.md),
        Text(
          'Đặt lịch cho người thân',
          style: Theme.of(
            sheetContext,
          ).textTheme.titleLarge?.copyWith(fontWeight: AppFontWeight.strong),
        ),
        const SizedBox(height: AppSpacing.xs),
        Text(
          'Đăng nhập giúp hệ thống xác nhận bạn là người quản lý hồ sơ, nhận OTP và xem lịch hoặc kết quả khám của người thân.',
          textAlign: TextAlign.center,
          style: Theme.of(sheetContext).textTheme.bodyMedium?.copyWith(
            color: Theme.of(sheetContext).colorScheme.onSurfaceVariant,
          ),
        ),
        const SizedBox(height: AppSpacing.lg),
        SizedBox(
          width: double.infinity,
          child: FilledButton(
            onPressed: () {
              Navigator.of(sheetContext).pop();
              context.push('/login?from=%2Fbooking%2Fpatient');
            },
            child: const Text('Đăng nhập để tiếp tục'),
          ),
        ),
      ],
    ),
  ),
);
