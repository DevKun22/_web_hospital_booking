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
      // Tải lại lỗi thì giữ biểu mẫu đang gõ, không thay bằng màn báo lỗi.
      body: detail.when(
        skipError: true,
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

  /// Đang khám thì ngừng gõ một chút là tự lưu, giống web. Lưu lỗi thì chờ bác sĩ gõ tiếp hoặc bấm Lưu.
  Timer? _autoSave;

  void _changed(String _) {
    setState(() {});
    _scheduleAutoSave();
  }

  void _scheduleAutoSave() {
    _autoSave?.cancel();
    if (!widget.record.autoSaves || !_dirty) return;
    _autoSave = Timer(const Duration(milliseconds: 1500), () async {
      // Trong lúc gửi mà bác sĩ gõ thêm thì lưu tiếp phần mới.
      if (await _send() && mounted) _scheduleAutoSave();
    });
  }

  bool get _dirty =>
      _symptoms.text != (widget.record.symptoms ?? '') ||
      _diagnosis.text != (widget.record.diagnosis ?? '') ||
      _treatment.text != (widget.record.treatment ?? '') ||
      _notes.text != (widget.record.doctorNotes ?? '');

  Future<void> _leave() async {
    final navigator = Navigator.of(context);
    _autoSave?.cancel();
    if (widget.record.autoSaves && _dirty && !_saving && await _send()) {
      if (mounted) navigator.pop();
      return;
    }
    if (!mounted) return;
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

  /// Hồ sơ vừa tải lại: ô chưa sửa nhận nội dung mới, ô đang gõ giữ nguyên, để bản tự lưu không ghi đè bằng chữ cũ.
  @override
  void didUpdateWidget(_Form old) {
    super.didUpdateWidget(old);
    void rebase(TextEditingController field, String? before, String? after) {
      final fresh = after ?? '';
      if (field.text == (before ?? '') && field.text != fresh) {
        field.text = fresh;
      }
    }

    final (before, after) = (old.record, widget.record);
    rebase(_symptoms, before.symptoms, after.symptoms);
    rebase(_diagnosis, before.diagnosis, after.diagnosis);
    rebase(_treatment, before.treatment, after.treatment);
    rebase(_notes, before.doctorNotes, after.doctorNotes);
  }

  @override
  void dispose() {
    _autoSave?.cancel();
    _symptoms.dispose();
    _diagnosis.dispose();
    _treatment.dispose();
    _notes.dispose();
    super.dispose();
  }

  /// Gửi nội dung lên máy chủ; trả true khi lưu được.
  Future<bool> _send() async {
    if (_saving) return false;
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
              before: {
                'symptoms': widget.record.symptoms,
                'diagnosis': widget.record.diagnosis,
                'treatment': widget.record.treatment,
                'doctorNotes': widget.record.doctorNotes,
              },
              after: {
                'symptoms': _symptoms.text,
                'diagnosis': _diagnosis.text,
                'treatment': _treatment.text,
                'doctorNotes': _notes.text,
              },
            ),
          );
      return true;
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error);
      return false;
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _save() async {
    _autoSave?.cancel();
    if (!await _send() || !mounted) return;
    showAppToast(context, 'Đã lưu nội dung khám.', tone: AppStatusTone.success);
    Navigator.of(context).pop();
  }

  Widget _field(String label, TextEditingController controller, {Key? key}) =>
      Padding(
        padding: const EdgeInsets.only(bottom: AppSpacing.sm),
        child: TextField(
          key: key,
          controller: controller,
          onChanged: _changed,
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
        unawaited(_leave());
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
          if (widget.record.autoSaves)
            Text(
              _saving
                  ? 'Đang lưu...'
                  : _dirty
                  ? 'Chưa lưu, sẽ tự lưu khi bạn ngừng gõ.'
                  : 'Mọi thay đổi đã được lưu.',
              key: const Key('record-autosave'),
              style: Theme.of(context).textTheme.bodySmall,
            ),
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
