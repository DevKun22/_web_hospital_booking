import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/config/app_version.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/providers/app_providers.dart';
import 'package:hospital_booking_mobile/core/widgets/app_sheet.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/app_update/app_update.dart';
import 'package:hospital_booking_mobile/features/profile/presentation/widgets/profile_menu_widgets.dart';
import 'package:url_launcher/url_launcher.dart';

/// Mở trang tải bằng trình duyệt; tách ra để thay được khi kiểm tra.
final releaseLauncherProvider = Provider<Future<bool> Function(Uri url)>(
  (ref) =>
      (url) => launchUrl(url, mode: LaunchMode.externalApplication),
);

/// Trả về true khi người dùng đã bấm tải.
Future<bool> showAppUpdateSheet(
  BuildContext context,
  AppRelease release,
) async =>
    await showAppSheet<bool>(
      context: context,
      useRootNavigator: true,
      isScrollControlled: true,
      useSafeArea: true,
      showClose: false,
      builder: (_) => _AppUpdateSheet(release),
    ) ??
    false;

class _AppUpdateSheet extends ConsumerWidget {
  const _AppUpdateSheet(this.release);

  final AppRelease release;

  Future<void> _download(BuildContext context, WidgetRef ref) async {
    var opened = false;
    try {
      opened = await ref.read(releaseLauncherProvider)(release.downloadUrl);
    } on Exception {
      opened = false;
    }
    if (!context.mounted) return;
    if (opened) {
      Navigator.of(context).pop(true);
    } else {
      showAppToast(
        context,
        'Không mở được trình duyệt để tải.',
        tone: AppStatusTone.danger,
      );
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final soft = text.bodySmall?.copyWith(color: colors.textSoft);
    final megabytes = (release.sizeBytes / (1024 * 1024)).round();
    return SafeArea(
      top: false,
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.lg,
          AppSpacing.sm,
          AppSpacing.lg,
          AppSpacing.md,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    'Có bản mới ${release.version}',
                    style: text.titleLarge,
                  ),
                ),
                IconButton(
                  key: const Key('app-sheet-close'),
                  tooltip: 'Đóng',
                  onPressed: () => Navigator.of(context).pop(),
                  icon: const Icon(Icons.close_outlined),
                ),
              ],
            ),
            Text(
              [
                'Máy đang dùng $appVersion.',
                if (megabytes > 0) 'Khoảng $megabytes MB.',
              ].join(' '),
              style: soft,
            ),
            const SizedBox(height: AppSpacing.md),
            if (release.notes.isNotEmpty) ...[
              AppSurfaceCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Có gì mới', style: text.titleSmall),
                    for (final note in release.notes)
                      Padding(
                        padding: const EdgeInsets.only(top: AppSpacing.xs),
                        child: Text('• $note', style: text.bodyMedium),
                      ),
                  ],
                ),
              ),
              const SizedBox(height: AppSpacing.md),
            ],
            Text(
              'Tải xong, mở tệp và bấm Cập nhật để cài đè. Không cần gỡ app cũ.',
              style: soft,
            ),
            const SizedBox(height: AppSpacing.md),
            AppPrimaryButton(
              label: 'Tải bản mới',
              icon: Icons.download_outlined,
              onPressed: () => unawaited(_download(context, ref)),
            ),
            TextButton(
              onPressed: () => Navigator.of(context).pop(),
              child: const Text('Để sau'),
            ),
          ],
        ),
      ),
    );
  }
}

/// Bọc khung điều hướng chính: có bản mới thì báo một lần mỗi lần mở app, chỉ khi người dùng đang ở tab đầu và không có
/// màn nào khác mở phía trên, nên không chen ngang lúc đặt lịch hay thanh toán.
class AppUpdatePrompt extends ConsumerStatefulWidget {
  const AppUpdatePrompt({
    required this.onFirstTab,
    required this.child,
    super.key,
  });

  final bool onFirstTab;
  final Widget child;

  @override
  ConsumerState<AppUpdatePrompt> createState() => _AppUpdatePromptState();
}

class _AppUpdatePromptState extends ConsumerState<AppUpdatePrompt> {
  bool _handled = false;

  Future<void> _offer(AppRelease release) async {
    if (_handled || !mounted || !_isFree) return;
    _handled = true;
    final preferences = ref.read(appPreferencesProvider);
    final dismissedAt = await preferences.updatePromptDismissedAt();
    if (dismissedAt != null &&
        DateTime.now().difference(dismissedAt) < appUpdateSnooze) {
      return;
    }
    if (!mounted) return;
    if (!_isFree) {
      _handled = false;
      return;
    }
    final downloaded = await showAppUpdateSheet(context, release);
    if (!downloaded) await preferences.dismissUpdatePrompt(DateTime.now());
  }

  bool get _isFree =>
      widget.onFirstTab && (ModalRoute.of(context)?.isCurrent ?? true);

  @override
  Widget build(BuildContext context) {
    final release = ref.watch(latestReleaseProvider).value;
    if (!_handled && release != null && release.isNewer && _isFree) {
      WidgetsBinding.instance.addPostFrameCallback(
        (_) => unawaited(_offer(release)),
      );
    }
    return widget.child;
  }
}

/// Dòng phiên bản ở màn Tài khoản: có bản mới thì bấm vào để tải.
class AppVersionRow extends ConsumerWidget {
  const AppVersionRow({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final release = ref.watch(latestReleaseProvider).value;
    final newer = release != null && release.isNewer;
    return ProfileMenuRow(
      key: const Key('app-version'),
      icon: Icons.system_update_outlined,
      title: 'Phiên bản $appVersion',
      warning: newer ? 'Có bản mới ${release.version}' : null,
      trailingText: release != null && !newer ? 'Đang dùng bản mới nhất' : null,
      onTap: newer
          ? () => unawaited(showAppUpdateSheet(context, release))
          : null,
    );
  }
}
