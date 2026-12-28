import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';

/// Bảng chi phí dự kiến dùng chung cho bước đặt lịch và chi tiết lịch khám, cùng cách ghi với web.
/// Khám theo gói thì khám với bác sĩ đã nằm trong giá gói nên ghi "Đã gồm" thay vì một số tiền.
class AppVisitCost extends StatelessWidget {
  const AppVisitCost({
    super.key,
    required this.doctorName,
    required this.price,
    required this.total,
    this.packageName,
    this.serviceFee = 0,
    this.bhytDiscount = 0,
  });

  final String? packageName;
  final String doctorName;

  /// Giá gói khi khám theo gói, phí khám của bác sĩ khi khám theo bác sĩ.
  final double price;
  final double serviceFee;
  final double bhytDiscount;
  final double total;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final exam = doctorName.trim().isEmpty
        ? 'Phí khám'
        : 'Khám với $doctorName';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (packageName != null) ...[
          _CostRow(label: packageName!, value: formatVnd(price)),
          _CostRow(label: exam, value: 'Đã gồm', color: colors.success),
        ] else
          _CostRow(label: exam, value: formatVnd(price)),
        if (serviceFee > 0)
          _CostRow(label: 'Phí dịch vụ', value: formatVnd(serviceFee)),
        if (bhytDiscount > 0)
          _CostRow(label: 'Hỗ trợ BHYT', value: '-${formatVnd(bhytDiscount)}'),
        const Divider(height: AppSpacing.md),
        _CostRow(
          label: 'Tạm tính',
          value: formatVnd(total),
          color: colors.primaryDark,
        ),
        Text(
          packageName != null
              ? 'Chưa gồm thuốc và chỉ định thêm ngoài gói, nếu có.'
              : 'Chưa gồm thuốc, xét nghiệm và chỉ định thêm, nếu có.',
          style: text.bodySmall?.copyWith(color: colors.muted),
        ),
      ],
    );
  }
}

class _CostRow extends StatelessWidget {
  const _CostRow({required this.label, required this.value, this.color});

  final String label;
  final String value;
  final Color? color;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: AppSpacing.xs),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(child: Text(label)),
        const SizedBox(width: AppSpacing.sm),
        Text(
          value,
          style: Theme.of(context).textTheme.bodyLarge?.copyWith(
            color: color,
            fontWeight: AppFontWeight.strong,
          ),
        ),
      ],
    ),
  );
}
