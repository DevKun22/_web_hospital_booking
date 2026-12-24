import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/widgets/app_dialogs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/core/widgets/app_load_failure.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_records_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_records_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_record.dart';

/// Ghi hoặc sửa nội dung khám của hồ sơ: triệu chứng, chẩn đoán, hướng điều trị, ghi chú của bác sĩ. Để trống một ô là xóa
/// nội dung ô đó.
class DoctorRecordEditScreen extends ConsumerWidget {
  const DoctorRecordEditScreen({required this.recordId, super.key});

  final String recordId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final detail = ref.watch(doctorRecordDetailProvider(recordId));
    return Scaffold(
      appBar: AppBar(title: const Text('Nội dung khám')),
      body: detail.when(
        loading: () => const Padding(
          padding: EdgeInsets.all(AppSpacing.page),
          child: AppLoadingSkeleton(height: 220),
        ),
        error: (error, _) => AppLoadFailure(
          error: error,
          title: 'Không tải được hồ sơ',
          onRetry: () => ref.invalidate(doctorRecordDetailProvider(recordId)),
        ),
        data: (record) => _Form(record: record),
      ),
    );
  }
}

class _Form extends ConsumerStatefulWidget {
  const _Form({required this.record});

  final DoctorRecord record;

  @override
  ConsumerState<_Form> createState() => _FormState();
}

class _FormState extends ConsumerState<_Form> {
  late final _symptoms = TextEditingController(text: widget.record.symptoms);
  late final _diagnosis = TextEditingController(text: widget.record.diagnosis);
  late final _treatment = TextEditingController(text: widget.record.treatment);
  late final _notes = TextEditingController(text: widget.record.doctorNotes);
  bool _saving = false;
  ApiException? _error;

  bool get _dirty =>
      _symptoms.text != (widget.record.symptoms ?? '') ||
      _diagnosis.text != (widget.record.diagnosis ?? '') ||
      _treatment.text != (widget.record.treatment ?? '') ||
      _notes.text != (widget.record.doctorNotes ?? '');

  Future<void> _confirmLeave() async {
    final navigator = Navigator.of(context);
    final leave = await showAppConfirmDialog(
      context,
      title: 'Bỏ nội dung chưa lưu?',
      message: 'Phần bạn vừa ghi chưa được lưu vào hồ sơ.',
      confirmLabel: 'Bỏ nội dung',
      cancelLabel: 'Ghi tiếp',
      danger: true,
    );
    if (leave && mounted) navigator.pop();
  }

  @override
  void dispose() {
    _symptoms.dispose();
    _diagnosis.dispose();
    _treatment.dispose();
    _notes.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await ref
          .read(doctorRecordActionsProvider)
          .saveContent(
            widget.record.id,
            DoctorRecordContent(
              symptoms: _symptoms.text,
              diagnosis: _diagnosis.text,
              treatment: _treatment.text,
              doctorNotes: _notes.text,
            ),
          );
      if (!mounted) return;
      showAppToast(
        context,
        'Đã lưu nội dung khám.',
        tone: AppStatusTone.success,
      );
      Navigator.of(context).pop();
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Widget _field(String label, TextEditingController controller, {Key? key}) =>
      Padding(
        padding: const EdgeInsets.only(bottom: AppSpacing.sm),
        child: TextField(
          key: key,
          controller: controller,
          minLines: 3,
          maxLines: 8,
          keyboardType: TextInputType.multiline,
          textCapitalization: TextCapitalization.sentences,
          decoration: InputDecoration(
            labelText: label,
            alignLabelWithHint: true,
          ),
        ),
      );

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: false,
    onPopInvokedWithResult: (didPop, _) {
      if (didPop) return;
      if (_dirty) {
        unawaited(_confirmLeave());
      } else {
        Navigator.of(context).pop();
      }
    },
    child: SafeArea(
      child: ListView(
        padding: const EdgeInsets.all(AppSpacing.page),
        children: [
          if (_error != null) ...[
            AppErrorBanner(error: _error!),
            const SizedBox(height: AppSpacing.md),
          ],
          _field('Triệu chứng', _symptoms, key: const Key('record-symptoms')),
          _field('Chẩn đoán', _diagnosis, key: const Key('record-diagnosis')),
          _field(
            'Hướng điều trị',
            _treatment,
            key: const Key('record-treatment'),
          ),
          _field('Ghi chú của bác sĩ', _notes, key: const Key('record-notes')),
          const SizedBox(height: AppSpacing.sm),
          AppPrimaryButton(
            key: const Key('record-save'),
            label: 'Lưu nội dung khám',
            loading: _saving,
            onPressed: _saving ? null : () => unawaited(_save()),
          ),
        ],
      ),
    ),
  );
}
