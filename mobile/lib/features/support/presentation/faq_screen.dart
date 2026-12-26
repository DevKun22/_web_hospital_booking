import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/home/application/home_content_controller.dart';
import 'package:hospital_booking_mobile/features/support/presentation/widgets/support_sections.dart';

/// Câu hỏi thường gặp, mở thẳng từ bảng Tiện ích.
class FaqScreen extends ConsumerWidget {
  const FaqScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final home = ref.watch(homeContentControllerProvider);
    return Scaffold(
      appBar: AppBar(
        leading: const AppRouteBackButton(fallbackLocation: '/home'),
        title: const Text('Câu hỏi thường gặp'),
      ),
      body: RefreshIndicator(
        onRefresh: ref.read(homeContentControllerProvider.notifier).refresh,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(AppSpacing.md),
          children: [
            FaqSection(
              items: home.content?.faqs ?? const [],
              isLoading: home.isInitialLoading,
            ),
          ],
        ),
      ),
    );
  }
}
