import 'package:flutter/material.dart';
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
  builder: (sheetContext) => !showClose
      ? Builder(builder: builder)
      : Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            SizedBox(
              width: double.infinity,
              height: 48,
              child: Align(
                alignment: Alignment.centerRight,
                child: Padding(
                  padding: const EdgeInsets.only(right: AppSpacing.xs),
                  child: IconButton(
                    key: const Key('app-sheet-close'),
                    tooltip: 'Đóng',
                    // Bảng đang gửi dữ liệu có thể tạm chặn đóng.
                    onPressed: () => Navigator.of(sheetContext).maybePop(),
                    icon: const Icon(Icons.close_outlined),
                  ),
                ),
              ),
            ),
            Flexible(child: Builder(builder: builder)),
          ],
        ),
);
