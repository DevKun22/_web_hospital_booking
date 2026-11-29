import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/app_step_indicator.dart';

/// Chỉ báo 4 bước của luồng đặt lịch: Dịch vụ, Thời gian, Thông tin và bước cuối.
/// Bước cuối là "Xác thực" khi còn OTP, "Hoàn tất" khi người đã đăng nhập đặt cho chính mình.
class BookingJourneyIndicator extends StatelessWidget {
  const BookingJourneyIndicator({
    required this.currentStep,
    this.finalStepLabel = 'Xác thực',
    super.key,
  });

  /// 0: chọn dịch vụ (bác sĩ hoặc gói), 1: chọn ngày giờ, 2: thông tin người khám, 3: bước cuối.
  final int currentStep;
  final String finalStepLabel;

  @override
  Widget build(BuildContext context) => AppStepIndicator(
    steps: ['Dịch vụ', 'Thời gian', 'Thông tin', finalStepLabel],
    current: currentStep,
  );
}
