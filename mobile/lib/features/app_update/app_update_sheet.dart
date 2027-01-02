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
Future<bool> showAppUpdateSheet(BuildContext context, AppRelease release) =>
    _showSheet(context, _AppUpdateSheet(release));

/// Hỏi lại máy chủ rồi nói rõ: đang dùng bản mới nhất, có bản mới, hoặc chưa kiểm tra được.
Future<void> showAppVersionSheet(BuildContext context, WidgetRef ref) async {
  ref.invalidate(latestReleaseProvider);
  final downloaded = await _showSheet(context, const _AppVersionSheet());
  if (downloaded || !context.mounted) return;
  // Vừa xem và bỏ qua bản mới ở đây thì về tab đầu không báo lại ngay.
  if (ref.read(latestReleaseProvider).value?.isNewer ?? false) {
    await ref.read(appPreferencesProvider).dismissUpdatePrompt(DateTime.now());
  }
}

Future<bool> _showSheet(BuildContext context, Widget sheet) async =>
    await showAppSheet<bool>(
      context: context,
      useRootNavigator: true,
      isScrollControlled: true,
      useSafeArea: true,
      showClose: false,
      builder: (_) => sheet,
    ) ??
    false;

/// Khung chung: tên ở trên, nút đóng bên phải, nội dung bên dưới.
class _SheetFrame extends StatelessWidget {
  const _SheetFrame({required this.title, required this.children});

  final String title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => SafeArea(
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
                  title,
                  style: Theme.of(context).textTheme.titleLarge,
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
          ...children,
        ],
      ),
    ),
  );
}

class _ReleaseNotes extends StatelessWidget {
  const _ReleaseNotes({required this.title, required this.notes});

  final String title;
  final List<String> notes;

  @override
  Widget build(BuildContext context) {
    if (notes.isEmpty) return const SizedBox.shrink();
    final text = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.md),
      child: AppSurfaceCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(title, style: text.titleSmall),
            for (final note in notes)
              Padding(
                padding: const EdgeInsets.only(top: AppSpacing.xs),
                child: Text('• $note', style: text.bodyMedium),
              ),
          ],
        ),
      ),
    );
  }
}

class _AppVersionSheet extends ConsumerWidget {
  const _AppVersionSheet();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final latest = ref.watch(latestReleaseProvider);
    final release = latest.value;
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    if (!latest.isLoading && release != null && release.isNewer) {
      return _AppUpdateSheet(release);
    }
    return _SheetFrame(
      title: 'Phiên bản $appVersion',
      children: [
        Semantics(
          liveRegion: true,
          child: Text(
            latest.isLoading
                ? 'Đang kiểm tra bản mới...'
                : release == null
                ? 'Chưa kiểm tra được bản mới. Bạn xem lại kết nối mạng rồi thử lại.'
                : 'Bạn đang dùng bản mới nhất.',
            style: text.bodyMedium?.copyWith(
              color: !latest.isLoading && release != null
                  ? colors.success
                  : colors.textSoft,
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.md),
        if (!latest.isLoading && release?.version == appVersion)
          _ReleaseNotes(title: 'Có gì trong bản này', notes: release!.notes),
        if (!latest.isLoading && release == null)
          AppPrimaryButton(
            label: 'Thử lại',
            icon: Icons.refresh_outlined,
            onPressed: () => ref.invalidate(latestReleaseProvider),
          ),
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: const Text('Đóng'),
        ),
      ],
    );
  }
}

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
    return _SheetFrame(
      title: 'Có bản mới ${release.version}',
      children: [
        Text(
          [
            'Máy đang dùng $appVersion.',
            if (megabytes > 0) 'Khoảng $megabytes MB.',
          ].join(' '),
          style: soft,
        ),
        const SizedBox(height: AppSpacing.md),
        _ReleaseNotes(title: 'Có gì mới', notes: release.notes),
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

/// Dòng phiên bản ở màn Tài khoản: bấm vào để kiểm tra lại và xem bản đang dùng có gì.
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
      onTap: () => unawaited(showAppVersionSheet(context, ref)),
    );
  }
}
