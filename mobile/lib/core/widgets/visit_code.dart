import 'dart:async';

import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/app_sheet.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:qr_flutter/qr_flutter.dart';

/// Quầy cần đưa mã khám. Mọi quầy dùng chung một mã, chỉ khác tên nút và lời nhắc.
enum VisitCounter {
  reception('Mã QR', 'Đưa mã này ở quầy tiếp nhận'),
  cashier('Trả tại quầy', 'Đưa mã này ở quầy thu ngân'),
  pharmacy('Mã nhận thuốc', 'Đưa mã này ở quầy thuốc');

  const VisitCounter(this.button, this.hint);

  final String button;
  final String hint;
}

/// Hình QR của mã khám. Nội dung chỉ là mã lịch: máy quét ở quầy gõ thẳng mã vào ô tìm kiếm của khu quản trị;
/// không chứa tên, bác sĩ hay thông tin sức khỏe.
class VisitCodeImage extends StatelessWidget {
  const VisitCodeImage({
    required this.bookingCode,
    required this.size,
    super.key,
  });

  final String bookingCode;
  final double size;

  @override
  Widget build(BuildContext context) => Semantics(
    image: true,
    label: 'QR mã lịch $bookingCode',
    child: ExcludeSemantics(
      // Luôn nền trắng để máy quét đọc được, kể cả khi app ở nền tối.
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: AppPalette.onHero,
          borderRadius: BorderRadius.circular(AppRadius.md),
          border: Border.all(color: context.colors.border),
        ),
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.xs),
          child: QrImageView(data: bookingCode, size: size),
        ),
      ),
    ),
  );
}

/// Bảng mã khám, dùng chung cho lịch, hóa đơn và đơn thuốc.
Future<void> showVisitCode(
  BuildContext context, {
  required VisitCounter counter,
  required String bookingCode,
  String? patientName,
  String appointmentDate = '',
  String startTime = '',
}) => showAppSheet<void>(
  context: context,
  useRootNavigator: true,
  isScrollControlled: true,
  useSafeArea: true,
  builder: (context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final when = [
      if (startTime.isNotEmpty) formatTimeShort(startTime),
      if (appointmentDate.isNotEmpty) formatDateVi(appointmentDate),
    ].join(', ');
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.md,
        0,
        AppSpacing.md,
        AppSpacing.lg,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text('Mã khám', style: text.titleLarge),
          const SizedBox(height: AppSpacing.sm),
          VisitCodeImage(bookingCode: bookingCode, size: 210),
          const SizedBox(height: AppSpacing.sm),
          SelectableText(
            bookingCode,
            textAlign: TextAlign.center,
            style: text.titleLarge?.copyWith(fontWeight: AppFontWeight.strong),
          ),
          if (patientName != null && patientName.isNotEmpty)
            Text(
              patientName,
              textAlign: TextAlign.center,
              style: text.titleMedium,
            ),
          if (when.isNotEmpty)
            Text(
              'Lịch khám $when',
              textAlign: TextAlign.center,
              style: text.bodyMedium?.copyWith(color: colors.muted),
            ),
          const SizedBox(height: AppSpacing.sm),
          Text(
            counter.hint,
            textAlign: TextAlign.center,
            style: text.titleSmall?.copyWith(color: colors.primary),
          ),
          const SizedBox(height: AppSpacing.xxs),
          Text(
            'Không gửi ảnh mã này cho người khác.',
            textAlign: TextAlign.center,
            style: text.bodySmall?.copyWith(color: colors.muted),
          ),
        ],
      ),
    );
  },
);

/// Nút mở mã khám trên thẻ hóa đơn, đơn thuốc.
class VisitCodeButton extends StatelessWidget {
  const VisitCodeButton({
    required this.counter,
    required this.bookingCode,
    super.key,
    this.patientName,
    this.appointmentDate = '',
    this.startTime = '',
  });

  final VisitCounter counter;
  final String bookingCode;
  final String? patientName;
  final String appointmentDate;
  final String startTime;

  @override
  Widget build(BuildContext context) => OutlinedButton.icon(
    onPressed: () => unawaited(
      showVisitCode(
        context,
        counter: counter,
        bookingCode: bookingCode,
        patientName: patientName,
        appointmentDate: appointmentDate,
        startTime: startTime,
      ),
    ),
    icon: const Icon(Icons.qr_code_2_outlined, size: 20),
    label: Text(counter.button),
  );
}
