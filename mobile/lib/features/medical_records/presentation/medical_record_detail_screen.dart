import 'package:hospital_booking_mobile/core/widgets/app_load_failure.dart';
import 'package:hospital_booking_mobile/features/medical_records/presentation/widgets/medical_record_sections.dart';
import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/features/medical_records/application/medical_records_controller.dart';

class MedicalRecordDetailScreen extends ConsumerWidget {
  const MedicalRecordDetailScreen({required this.recordId, super.key});

  final String recordId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final detail = ref.watch(medicalRecordDetailProvider(recordId));
    return Scaffold(
      appBar: AppBar(
        leading: const AppRouteBackButton(fallbackLocation: '/medical-records'),
        title: const Text('Chi tiết kết quả khám'),
        actions: [
          IconButton(
            tooltip: 'Làm mới',
            onPressed: () =>
                ref.invalidate(medicalRecordDetailProvider(recordId)),
            icon: const Icon(Icons.refresh_outlined),
          ),
        ],
      ),
      body: SafeArea(
        child: detail.when(
          loading: () => const MedicalRecordDetailLoading(),
          error: (error, _) => AppLoadFailure(
            error: error,
            title: 'Không tải được kết quả khám',
            onRetry: () =>
                ref.invalidate(medicalRecordDetailProvider(recordId)),
          ),
          data: (record) => MedicalRecordDetailContent(record: record),
        ),
      ),
    );
  }
}
