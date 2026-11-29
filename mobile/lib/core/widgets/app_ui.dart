import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_motion.dart';

export 'app_brand_mark.dart';
export 'app_catalog_scaffold.dart';
export 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';

/// Đệm cuối trang cho màn hình nằm trong thanh điều hướng chính. Nội dung đã dừng
/// phía trên thanh nên chỉ cần chừa chỗ cho nút "Đặt khám" nhô lên.
const double appMainContentBottomInset = 24;

enum AppStatusTone { success, warning, danger, info }

/// Cặp màu chữ/nền theo tông trạng thái, dùng chung cho nhãn, thông báo, màn kết quả.
extension AppStatusToneColors on AppStatusTone {
  ({Color foreground, Color background}) colorsOf(BuildContext context) {
    final c = context.colors;
    return switch (this) {
      AppStatusTone.success => (
        foreground: c.success,
        background: c.successContainer,
      ),
      AppStatusTone.warning => (
        foreground: c.warning,
        background: c.warningContainer,
      ),
      AppStatusTone.danger => (
        foreground: c.danger,
        background: c.dangerContainer,
      ),
      AppStatusTone.info => (foreground: c.info, background: c.infoContainer),
    };
  }

  IconData get icon => switch (this) {
    AppStatusTone.success => Icons.check_circle_outlined,
    AppStatusTone.warning => Icons.error_outlined,
    AppStatusTone.danger => Icons.cancel_outlined,
    AppStatusTone.info => Icons.info_outline,
  };
}

/// Kiểu nút hành động: chính (nền đặc), phụ (viền), nguy hiểm (nền đỏ).
enum AppButtonVariant { primary, secondary, danger }

class AppPrimaryButton extends StatelessWidget {
  const AppPrimaryButton({
    required this.label,
    required this.onPressed,
    super.key,
    this.icon,
    this.loading = false,
    this.variant = AppButtonVariant.primary,
  });

  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final bool loading;
  final AppButtonVariant variant;

  @override
  Widget build(BuildContext context) {
    final size = const Size.fromHeight(AppSize.primaryControlHeight);
    final content = loading
        ? const SizedBox.square(
            dimension: 22,
            child: CircularProgressIndicator(strokeWidth: 2),
          )
        : Row(
            mainAxisAlignment: MainAxisAlignment.center,
            mainAxisSize: MainAxisSize.min,
            children: [
              if (icon != null) ...[
                Icon(icon),
                const SizedBox(width: AppSpacing.xs),
              ],
              Flexible(child: Text(label, textAlign: TextAlign.center)),
            ],
          );
    final handler = loading ? null : onPressed;
    return switch (variant) {
      AppButtonVariant.primary => FilledButton(
        onPressed: handler,
        style: FilledButton.styleFrom(minimumSize: size),
        child: content,
      ),
      AppButtonVariant.secondary => OutlinedButton(
        onPressed: handler,
        style: OutlinedButton.styleFrom(minimumSize: size),
        child: content,
      ),
      AppButtonVariant.danger => FilledButton(
        onPressed: handler,
        style: FilledButton.styleFrom(
          minimumSize: size,
          backgroundColor: context.colors.danger,
          foregroundColor: context.colors.surface,
        ),
        child: content,
      ),
    };
  }
}

/// Mức bề mặt của thẻ: phẳng (nhóm thông tin), viền (mặc định), nổi (nội dung cần tách khỏi nền).
enum AppSurfaceLevel { flat, outlined, raised }

/// Consistent white content surface used by feature screens.
class AppSurfaceCard extends StatelessWidget {
  const AppSurfaceCard({
    required this.child,
    super.key,
    this.padding = const EdgeInsets.all(AppSpacing.md),
    this.onTap,
    this.semanticLabel,
    this.backgroundColor,
    this.borderColor,
    this.level = AppSurfaceLevel.outlined,
  });

  final AppSurfaceLevel level;
  final Widget child;
  final EdgeInsetsGeometry padding;
  final VoidCallback? onTap;
  final String? semanticLabel;
  final Color? backgroundColor;
  final Color? borderColor;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final radius = BorderRadius.circular(AppRadius.card);
    final tinted = level == AppSurfaceLevel.flat;
    Widget card = Card(
      clipBehavior: Clip.antiAlias,
      color: backgroundColor ?? (tinted ? colors.surfaceMuted : null),
      shape: (borderColor == null && !tinted)
          ? null
          : RoundedRectangleBorder(
              borderRadius: radius,
              side: tinted && borderColor == null
                  ? BorderSide.none
                  : BorderSide(color: borderColor!),
            ),
      child: InkWell(
        onTap: onTap,
        child: Padding(padding: padding, child: child),
      ),
    );
    if (level == AppSurfaceLevel.raised) {
      card = DecoratedBox(
        decoration: BoxDecoration(
          borderRadius: radius,
          boxShadow: AppShadow.soft,
        ),
        child: card,
      );
    }
    if (semanticLabel == null) return card;
    return Semantics(
      button: onTap != null,
      label: semanticLabel,
      onTap: onTap,
      child: ExcludeSemantics(child: card),
    );
  }
}

class AppSectionHeader extends StatelessWidget {
  const AppSectionHeader({
    required this.title,
    super.key,
    this.actionLabel,
    this.onAction,
  });

  final String title;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) => Row(
    children: [
      Expanded(
        child: Text(
          title,
          style: Theme.of(
            context,
          ).textTheme.titleMedium?.copyWith(fontWeight: AppFontWeight.strong),
        ),
      ),
      if (actionLabel != null)
        TextButton(onPressed: onAction, child: Text(actionLabel!)),
    ],
  );
}

class AppGradientOverviewCard extends StatelessWidget {
  const AppGradientOverviewCard({
    required this.icon,
    required this.title,
    required this.subtitle,
    super.key,
  });

  final IconData icon;
  final String title;
  final String subtitle;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(AppSpacing.lg),
    decoration: BoxDecoration(
      gradient: LinearGradient(
        colors: [AppPalette.heroDeep, AppPalette.heroMid],
      ),
      borderRadius: BorderRadius.circular(AppRadius.lg),
      boxShadow: AppShadow.soft,
    ),
    child: Row(
      children: [
        Container(
          width: 50,
          height: 50,
          decoration: BoxDecoration(
            color: AppPalette.onHeroFaint,
            borderRadius: BorderRadius.circular(AppRadius.md),
          ),
          child: Icon(icon, color: AppPalette.onHero),
        ),
        const SizedBox(width: AppSpacing.md),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: Theme.of(context).textTheme.titleMedium?.copyWith(
                  color: AppPalette.onHero,
                  fontWeight: AppFontWeight.strong,
                ),
              ),
              const SizedBox(height: AppSpacing.xxs),
              Text(
                subtitle,
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: AppPalette.onHeroMuted,
                  height: 1.35,
                ),
              ),
            ],
          ),
        ),
      ],
    ),
  );
}

class AppPageIntro extends StatelessWidget {
  const AppPageIntro({
    required this.title,
    required this.subtitle,
    super.key,
    this.badge,
  });

  final String title;
  final String subtitle;
  final String? badge;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: Text(
              title,
              style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                fontWeight: AppFontWeight.strong,
                letterSpacing: -0.4,
              ),
            ),
          ),
          if (badge != null)
            AppStatusBadge(label: badge!, tone: AppStatusTone.info),
        ],
      ),
      const SizedBox(height: AppSpacing.xs),
      Text(
        subtitle,
        style: Theme.of(context).textTheme.bodyLarge?.copyWith(
          color: Theme.of(context).colorScheme.onSurfaceVariant,
          height: 1.35,
        ),
      ),
    ],
  );
}

class AppSearchField extends StatelessWidget {
  const AppSearchField({
    required this.controller,
    required this.hintText,
    required this.onChanged,
    super.key,
    this.onClear,
  });

  final TextEditingController controller;
  final String hintText;
  final ValueChanged<String> onChanged;
  final VoidCallback? onClear;

  @override
  Widget build(BuildContext context) => Semantics(
    textField: true,
    label: hintText,
    child: TextField(
      controller: controller,
      onChanged: onChanged,
      textInputAction: TextInputAction.search,
      decoration: InputDecoration(
        hintText: hintText,
        prefixIcon: const Icon(Icons.search_outlined),
        suffixIcon: controller.text.isEmpty
            ? null
            : IconButton(
                tooltip: 'Xóa từ khóa',
                onPressed: onClear,
                icon: const Icon(Icons.close_outlined),
              ),
      ),
    ),
  );
}

class AppStatusBadge extends StatelessWidget {
  const AppStatusBadge({
    required this.label,
    required this.tone,
    super.key,
    this.icon,
  });

  final String label;
  final AppStatusTone tone;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final (:foreground, :background) = tone.colorsOf(context);

    return DecoratedBox(
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(AppRadius.pill),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.sm,
          vertical: AppSpacing.xs,
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (icon != null) ...[
              Icon(icon, size: 16, color: foreground),
              const SizedBox(width: AppSpacing.xxs),
            ],
            // Flexible để nhãn dài tự xuống dòng thay vì tràn khỏi khung.
            Flexible(
              child: Text(
                label,
                style: Theme.of(context).textTheme.labelMedium?.copyWith(
                  color: foreground,
                  fontWeight: AppFontWeight.strong,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class AppEmptyState extends StatelessWidget {
  const AppEmptyState({
    required this.icon,
    required this.title,
    required this.message,
    super.key,
    this.action,
  });

  final IconData icon;
  final String title;
  final String message;
  final Widget? action;

  @override
  Widget build(BuildContext context) => Center(
    child: ConstrainedBox(
      constraints: const BoxConstraints(maxWidth: 420),
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.xl),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 72,
              height: 72,
              decoration: BoxDecoration(
                color: Theme.of(context).colorScheme.primaryContainer,
                borderRadius: BorderRadius.circular(AppRadius.xl),
              ),
              child: Icon(
                icon,
                size: 34,
                color: Theme.of(context).colorScheme.primary,
              ),
            ),
            const SizedBox(height: AppSpacing.lg),
            Text(
              title,
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(
              message,
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                color: Theme.of(context).colorScheme.onSurfaceVariant,
              ),
            ),
            if (action != null) ...[
              const SizedBox(height: AppSpacing.lg),
              action!,
            ],
          ],
        ),
      ),
    ),
  );
}

class AppLoadingSkeleton extends StatelessWidget {
  const AppLoadingSkeleton({super.key, this.height = 96});

  final double height;

  @override
  Widget build(BuildContext context) => Semantics(
    label: 'Đang tải nội dung',
    child: PulseBox(height: height),
  );
}
