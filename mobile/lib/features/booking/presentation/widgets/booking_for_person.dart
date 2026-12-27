import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/features/dependents/application/dependent_profiles_controller.dart';

/// Nói rõ đang đặt lịch cho người thân nào ngay từ bước đầu, và cho bỏ chọn.
class BookingForPerson extends ConsumerWidget {
  const BookingForPerson({
    super.key,
    required this.dependentId,
    required this.onClear,
  });

  final String dependentId;
  final VoidCallback onClear;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final person = ref
        .watch(dependentProfilesControllerProvider)
        .items
        .where((item) => item.id == dependentId)
        .firstOrNull;
    if (person == null) return const SizedBox.shrink();
    final colors = context.colors;
    return Container(
      padding: const EdgeInsets.only(left: AppSpacing.md),
      decoration: BoxDecoration(
        color: colors.primarySoft,
        borderRadius: BorderRadius.circular(AppRadius.md),
      ),
      child: Row(
        children: [
          Expanded(
            child: Text(
              'Đặt lịch cho ${person.fullName}',
              style: Theme.of(context).textTheme.titleSmall,
            ),
          ),
          IconButton(
            tooltip: 'Không đặt cho người này',
            onPressed: onClear,
            icon: const Icon(Icons.close_outlined),
          ),
        ],
      ),
    );
  }
}
