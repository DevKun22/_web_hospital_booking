import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_records_controller.dart';
import 'package:hospital_booking_mobile/features/medical_records/presentation/medical_document_screen.dart';

/// Xem tệp PDF hoặc ảnh của một kết quả xét nghiệm, hoặc tệp kết quả chung của hồ sơ khi [labId] null; tệp tải qua API của bác sĩ và chỉ nằm trong bộ nhớ.
class DoctorLabFileScreen extends ConsumerWidget {
  const DoctorLabFileScreen({
    required this.recordId,
    this.labId,
    this.version,
    super.key,
  });

  final String recordId;
  final String? labId;

  /// Địa chỉ tệp đang gắn, để mở lại đúng tệp đó thì không phải tải.
  final String? version;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final key = (recordId: recordId, labId: labId, version: version);
    return MedicalDocumentViewer(
      fallbackLocation: '/doctor/records',
      title: labId == null ? 'Tệp kết quả' : 'Tệp xét nghiệm',
      document: ref.watch(doctorLabFileProvider(key)),
      onReload: () => ref.invalidate(doctorLabFileProvider(key)),
    );
  }
}
