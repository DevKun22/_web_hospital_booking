import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_records_controller.dart';
import 'package:hospital_booking_mobile/features/medical_records/presentation/medical_document_screen.dart';

/// Xem tệp đính kèm (PDF hoặc ảnh) của một kết quả xét nghiệm; tệp tải qua API của bác sĩ và chỉ nằm trong bộ nhớ.
class DoctorLabFileScreen extends ConsumerWidget {
  const DoctorLabFileScreen({
    required this.recordId,
    required this.labId,
    super.key,
  });

  final String recordId;
  final String labId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final key = (recordId: recordId, labId: labId);
    return MedicalDocumentViewer(
      title: 'Tệp xét nghiệm',
      document: ref.watch(doctorLabFileProvider(key)),
      onReload: () => ref.invalidate(doctorLabFileProvider(key)),
    );
  }
}
