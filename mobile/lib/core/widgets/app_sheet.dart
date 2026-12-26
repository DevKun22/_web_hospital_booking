import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';

/// Bảng trượt từ dưới lên của app: luôn có nút đóng ở góc phải, không bắt người dùng biết vuốt hay phím của máy.
Future<T?> showAppSheet<T>({
  required BuildContext context,
  required WidgetBuilder builder,
  bool useRootNavigator = false,
  bool isScrollControlled = false,
  bool useSafeArea = false,
  bool isDismissible = true,
  bool enableDrag = true,
  Color? backgroundColor,

  /// Tắt khi bảng tự vẽ nút đóng, ví dụ cần khóa nút trong lúc đang gửi.
  bool showClose = true,
}) => showModalBottomSheet<T>(
  context: context,
  useRootNavigator: useRootNavigator,
  isScrollControlled: isScrollControlled,
  useSafeArea: useSafeArea,
  isDismissible: isDismissible,
  enableDrag: enableDrag,
  backgroundColor: backgroundColor,
  // Thanh kéo nằm chung hàng với nút đóng.
  showDragHandle: false,
  builder: (sheetContext) => !showClose
      ? Builder(builder: builder)
      : Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            SizedBox(
              height: 48,
              child: Stack(
                alignment: Alignment.center,
                children: [
                  if (enableDrag)
                    Container(
                      width: 32,
                      height: 4,
                      decoration: BoxDecoration(
                        color: sheetContext.colors.border,
                        borderRadius: BorderRadius.circular(AppRadius.pill),
                      ),
                    ),
                  Positioned(
                    right: AppSpacing.xs,
                    child: IconButton(
                      key: const Key('app-sheet-close'),
                      tooltip: 'Đóng',
                      // Bảng đang gửi dữ liệu có thể tạm chặn đóng.
                      onPressed: () => Navigator.of(sheetContext).maybePop(),
                      icon: const Icon(Icons.close_outlined),
                    ),
                  ),
                ],
              ),
            ),
            Flexible(child: Builder(builder: builder)),
          ],
        ),
);
