import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_icon.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/widgets/resized_network_image.dart';

/// Từ chung đứng đầu tên khoa, gói ("Khoa", "Gói khám"...) và học hàm của bác sĩ ("TS.BS") không mang nghĩa nên bỏ khi lấy chữ viết tắt.
const _genericWords = {'khoa', 'chuyên', 'gói', 'khám', 'dịch', 'vụ'};

/// Hai chữ đầu của tên khoa hoặc gói sau khi bỏ từ chung: "Khoa Tim mạch" → "TM", "Gói khám tổng quát" → "TQ".
String entityInitials(String name) {
  final words = name
      .trim()
      .split(RegExp(r'\s+'))
      .where((word) => word.isNotEmpty)
      .toList();
  final meaningful = words
      .skipWhile(
        (word) =>
            word.contains('.') || _genericWords.contains(word.toLowerCase()),
      )
      .toList();
  final source = meaningful.isEmpty ? words : meaningful;
  if (source.isEmpty) return '?';
  return source
      .take(2)
      .map((word) => word.characters.first)
      .join()
      .toUpperCase();
}

const _tones = [
  AppZone.primary,
  AppZone.care,
];

/// Dấu nhận diện của khoa hoặc gói khám: ảnh do quản trị tải lên, chưa có ảnh (hay ảnh lỗi) thì là chữ viết tắt.
/// Mọi khoa, gói dùng chung một tông màu của thương hiệu, nên thêm khoa mới không cần chọn biểu tượng hay màu.
class AppEntityMark extends StatelessWidget {
  const AppEntityMark({
    super.key,
    required this.name,
    this.image,
    this.size = AppTileSize.lg,
    this.onTinted = false,
    this.circle = false,
    this.toneIndex,
    this.icon,
  });

  final String name;
  final String? image;
  final AppTileSize size;

  /// Đặt trên nền đã tô màu (đầu trang chi tiết): nền chữ viết tắt đổi sang màu bề mặt cho nổi.
  final bool onTinted;

  /// Hình tròn thay vì ô bo góc (danh sách chuyên khoa).
  final bool circle;

  /// Chọn một trong các tông màu của bộ nhận diện cho chữ viết tắt (xoay vòng theo số thứ tự); null dùng tông chính.
  final int? toneIndex;

  /// Hiện biểu tượng thay cho chữ viết tắt (gói khám dùng biểu tượng theo khoa).
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final picture = resizedNetworkImage(
      context,
      image,
      logicalWidth: size.box,
      logicalHeight: size.box,
    );
    final tint = toneIndex == null
        ? (background: colors.primarySoft, foreground: colors.primaryDark)
        : colors.zone(_tones[toneIndex! % _tones.length]);
    final monogram = _Monogram(
      label: entityInitials(name),
      icon: icon,
      size: size,
      circle: circle,
      background: onTinted ? colors.surface : tint.background,
      foreground: tint.foreground,
    );
    return ExcludeSemantics(
      child: picture == null
          ? monogram
          : ClipRRect(
              borderRadius: BorderRadius.circular(
                circle ? AppRadius.pill : AppRadius.md,
              ),
              child: SizedBox(
                width: size.box,
                height: size.box,
                child: Image(
                  image: picture,
                  fit: BoxFit.cover,
                  errorBuilder: (_, _, _) => monogram,
                ),
              ),
            ),
    );
  }
}

class _Monogram extends StatelessWidget {
  const _Monogram({
    required this.label,
    required this.size,
    required this.background,
    required this.foreground,
    required this.circle,
    this.icon,
  });

  final IconData? icon;
  final bool circle;
  final String label;
  final AppTileSize size;
  final Color background;
  final Color foreground;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final style = size == AppTileSize.sm || size == AppTileSize.md
        ? text.labelLarge
        : text.titleMedium;
    return Container(
      width: size.box,
      height: size.box,
      alignment: Alignment.center,
      padding: const EdgeInsets.all(AppSpacing.xxs),
      decoration: BoxDecoration(
        color: background,
        shape: circle ? BoxShape.circle : BoxShape.rectangle,
        borderRadius: circle ? null : BorderRadius.circular(AppRadius.md),
      ),
      child: icon != null
          ? AppIcon(icon, size: size.box * 0.5, color: foreground)
          : FittedBox(
              fit: BoxFit.scaleDown,
              child: Text(
                label,
                maxLines: 1,
                style: style?.copyWith(
                  color: foreground,
                  fontWeight: AppFontWeight.strong,
                ),
              ),
            ),
    );
  }
}
