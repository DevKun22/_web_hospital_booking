import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';

/// "Đang hiện 8 trong 42 bác sĩ", hoặc "5 bác sĩ" khi đã hiện hết. Web dùng cùng câu chữ.
String shownLabel(int shown, int total, String noun) =>
    shown < total ? 'Đang hiện $shown trong $total $noun' : '$total $noun';

/// "Xem thêm 8 trong 34 còn lại", hoặc "Xem thêm 6 bác sĩ" ở đợt cuối.
String showMoreLabel(int remaining, int pageSize, String noun) =>
    remaining > pageSize
    ? 'Xem thêm $pageSize trong $remaining còn lại'
    : 'Xem thêm $remaining $noun';

/// Nút dưới cùng danh sách; hiện hết rồi thì tự ẩn.
class AppShowMoreButton extends StatelessWidget {
  const AppShowMoreButton({
    super.key,
    required this.remaining,
    required this.pageSize,
    required this.noun,
    required this.onPressed,
    this.loading = false,
  });

  final int remaining;
  final int pageSize;
  final String noun;
  final VoidCallback onPressed;
  final bool loading;

  @override
  Widget build(BuildContext context) {
    if (remaining <= 0) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpacing.sm),
      child: SizedBox(
        width: double.infinity,
        child: OutlinedButton(
          key: const Key('show-more'),
          onPressed: loading ? null : onPressed,
          child: Text(
            loading ? 'Đang tải…' : showMoreLabel(remaining, pageSize, noun),
            textAlign: TextAlign.center,
          ),
        ),
      ),
    );
  }
}
