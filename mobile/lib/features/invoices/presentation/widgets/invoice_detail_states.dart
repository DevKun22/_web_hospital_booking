import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';

class InvoiceDetailLoading extends StatelessWidget {
  const InvoiceDetailLoading({super.key});

  @override
  Widget build(BuildContext context) => ListView(
    padding: const EdgeInsets.all(AppSpacing.md),
    children: const [
      AppLoadingSkeleton(height: 210),
      SizedBox(height: AppSpacing.md),
      AppLoadingSkeleton(height: 260),
      SizedBox(height: AppSpacing.md),
      AppLoadingSkeleton(height: 190),
    ],
  );
}
