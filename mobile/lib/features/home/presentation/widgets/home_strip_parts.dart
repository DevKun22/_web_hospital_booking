import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';

/// Khối danh sách gọn của Trang chủ (bác sĩ nổi bật, gói khám): các dòng trong một thẻ, ngăn bằng đường kẻ mảnh.
class HomeListGroup extends StatelessWidget {
  const HomeListGroup({super.key, required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) => AppSurfaceCard(
    padding: EdgeInsets.zero,
    child: Column(
      children: [
        for (var i = 0; i < children.length; i++) ...[
          if (i > 0) Divider(height: 1, color: context.colors.divider),
          children[i],
        ],
      ],
    ),
  );
}

/// Số dòng tối đa mỗi khối ở Trang chủ; xem thêm thì bấm "Tất cả".
const homeListMaxRows = 3;

/// Dòng danh sách Trang chủ: ô ảnh vuông bên trái, nội dung ở giữa, phần cuối (nút hoặc mũi tên) bên phải.
class HomeListRow extends StatelessWidget {
  const HomeListRow({
    super.key,
    required this.leading,
    required this.onTap,
    required this.child,
    this.trailing,
    this.semanticLabel,
  });

  final Widget leading;
  final VoidCallback onTap;
  final Widget child;
  final Widget? trailing;
  final String? semanticLabel;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: semanticLabel,
    child: InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.sm),
        child: Row(
          children: [
            leading,
            const SizedBox(width: AppSpacing.sm),
            Expanded(child: child),
            if (trailing != null) ...[
              const SizedBox(width: AppSpacing.xs),
              trailing!,
            ],
          ],
        ),
      ),
    ),
  );
}

String homeInitials(String name) {
  final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty);
  final list = parts.toList();
  if (list.isEmpty) return '?';
  if (list.length == 1) return list.first.characters.first.toUpperCase();
  return '${list[list.length - 2].characters.first}${list.last.characters.first}'
      .toUpperCase();
}
