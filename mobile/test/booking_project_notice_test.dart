import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/widgets/booking_patient_submit_section.dart';

void main() {
  for (final skipsOtp in [true, false]) {
    testWidgets('bước đặt lịch luôn nhắc đây là đồ án (bỏ OTP: $skipsOtp)', (
      tester,
    ) async {
      tester.view.physicalSize = const Size(360, 800);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light,
          home: MediaQuery(
            data: const MediaQueryData(textScaler: TextScaler.linear(1.6)),
            child: Scaffold(
              body: SingleChildScrollView(
                child: BookingPatientSubmitSection(
                  error: null,
                  onDismissError: () {},
                  onReselectSlot: () {},
                  isBusy: false,
                  isSubmitting: false,
                  onSubmit: () {},
                  priceLabel: 'Giá gói',
                  price: '500.000 đ',
                  skipsOtp: skipsOtp,
                ),
              ),
            ),
          ),
        ),
      );
      expect(
        find.text('Lịch này chỉ để thử nghiệm đồ án, không có buổi khám thật.'),
        findsOneWidget,
      );
      expect(tester.takeException(), isNull);
    });
  }
}
