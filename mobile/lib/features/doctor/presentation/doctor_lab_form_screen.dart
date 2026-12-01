import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/widgets/app_dialogs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_file_picker.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_records_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_records_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_attachment.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_record.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_attachment_section.dart';

/// Thêm hoặc sửa một kết quả xét nghiệm của hồ sơ. [lab] có giá trị là sửa (và có nút xóa), null là thêm mới. Tệp kết
/// quả đính kèm bằng web; ở đây chỉ nhập số liệu và kết luận.
class DoctorLabFormScreen extends ConsumerStatefulWidget {
  const DoctorLabFormScreen({required this.recordId, this.lab, super.key});

  final String recordId;
  final DoctorLabResult? lab;

  @override
  ConsumerState<DoctorLabFormScreen> createState() =>
      _DoctorLabFormScreenState();
}

class _DoctorLabFormScreenState extends ConsumerState<DoctorLabFormScreen> {
  final _formKey = GlobalKey<FormState>();
  late final _name = TextEditingController(text: widget.lab?.testName);
  late final _value = TextEditingController(text: widget.lab?.resultValue);
  late final _unit = TextEditingController(text: widget.lab?.unit);
  late final _range = TextEditingController(text: widget.lab?.referenceRange);
  late final _conclusion = TextEditingController(text: widget.lab?.conclusion);
  bool _saving = false;
  ApiException? _error;
  // Tệp mới vừa chọn (chưa tải lên) và cờ gỡ tệp đang đính kèm; chỉ tải lên khi bấm Lưu.
  DoctorAttachment? _attachment;
  String? _attachmentProblem;
  bool _removeExisting = false;

  bool get _editing => widget.lab != null;
  bool get _hasExistingFile =>
      (widget.lab?.hasFile ?? false) && !_removeExisting;

  Future<void> _pick(
    Future<DoctorAttachment?> Function(DoctorFilePicker) choose,
  ) async {
    DoctorAttachment? file;
    try {
      file = await choose(ref.read(doctorFilePickerProvider));
    } on Object {
      if (mounted) {
        setState(
          () => _attachmentProblem =
              'Không mở được bộ chọn tệp. Hãy cấp quyền rồi thử lại.',
        );
      }
      return;
    }
    if (file == null || !mounted) return;
    final problem = file.problem;
    setState(() {
      _attachmentProblem = problem;
      if (problem == null) _attachment = file;
    });
  }

  @override
  void dispose() {
    _name.dispose();
    _value.dispose();
    _unit.dispose();
    _range.dispose();
    _conclusion.dispose();
    super.dispose();
  }

  Future<void> _run(Future<void> Function() action, String done) async {
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await action();
      if (!mounted) return;
      showAppToast(context, done, tone: AppStatusTone.success);
      context.pop();
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _save() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    final input = DoctorLabInput(
      testName: _name.text,
      resultValue: _value.text,
      unit: _unit.text,
      referenceRange: _range.text,
      conclusion: _conclusion.text,
      // Gỡ tệp cũ mà không chọn tệp mới thì gửi fileUrl rỗng để máy chủ xóa liên kết.
      changeFile: _removeExisting && _attachment == null,
    );
    final actions = ref.read(doctorRecordActionsProvider);
    await _run(
      () => _editing
          ? actions.updateLab(
              widget.recordId,
              widget.lab!.id,
              input,
              attachment: _attachment,
            )
          : actions.addLab(widget.recordId, input, attachment: _attachment),
      _editing ? 'Đã lưu kết quả xét nghiệm.' : 'Đã thêm kết quả xét nghiệm.',
    );
  }

  Future<void> _delete() async {
    final ok = await showAppConfirmDialog(
      context,
      title: 'Xóa kết quả này?',
      message: 'Kết quả "${widget.lab!.testName}" sẽ bị xóa khỏi hồ sơ.',
      confirmLabel: 'Xóa',
      danger: true,
    );
    if (!ok || !mounted) return;
    await _run(
      () => ref
          .read(doctorRecordActionsProvider)
          .deleteLab(widget.recordId, widget.lab!.id),
      'Đã xóa kết quả xét nghiệm.',
    );
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: Text(_editing ? 'Sửa xét nghiệm' : 'Thêm xét nghiệm'),
      actions: [
        if (_editing)
          IconButton(
            key: const Key('lab-delete'),
            tooltip: 'Xóa kết quả',
            onPressed: _saving ? null : () => unawaited(_delete()),
            icon: const Icon(Icons.delete_outlined),
          ),
      ],
    ),
    body: SafeArea(
      child: ListView(
        padding: const EdgeInsets.all(AppSpacing.page),
        children: [
          if (_error != null) ...[
            AppErrorBanner(error: _error!),
            const SizedBox(height: AppSpacing.md),
          ],
          Form(
            key: _formKey,
            child: Column(
              children: [
                TextFormField(
                  key: const Key('lab-name'),
                  controller: _name,
                  textCapitalization: TextCapitalization.sentences,
                  decoration: const InputDecoration(
                    labelText: 'Tên xét nghiệm',
                  ),
                  validator: (value) => (value ?? '').trim().length < 2
                      ? 'Tên xét nghiệm tối thiểu 2 ký tự'
                      : null,
                ),
                const SizedBox(height: AppSpacing.sm),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      flex: 3,
                      child: TextFormField(
                        key: const Key('lab-value'),
                        controller: _value,
                        decoration: const InputDecoration(labelText: 'Kết quả'),
                      ),
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    Expanded(
                      flex: 2,
                      child: TextFormField(
                        key: const Key('lab-unit'),
                        controller: _unit,
                        decoration: const InputDecoration(labelText: 'Đơn vị'),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.sm),
                TextFormField(
                  key: const Key('lab-range'),
                  controller: _range,
                  decoration: const InputDecoration(
                    labelText: 'Khoảng tham chiếu',
                  ),
                ),
                const SizedBox(height: AppSpacing.sm),
                TextFormField(
                  key: const Key('lab-conclusion'),
                  controller: _conclusion,
                  minLines: 2,
                  maxLines: 5,
                  textCapitalization: TextCapitalization.sentences,
                  decoration: const InputDecoration(
                    labelText: 'Kết luận',
                    alignLabelWithHint: true,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          DoctorAttachmentSection(
            recordId: widget.recordId,
            labId: widget.lab?.id,
            hasExisting: _hasExistingFile,
            attachment: _attachment,
            problem: _attachmentProblem,
            enabled: !_saving,
            onTakePhoto: () =>
                unawaited(_pick((picker) => picker.pickPhoto(camera: true))),
            onPickGallery: () =>
                unawaited(_pick((picker) => picker.pickPhoto(camera: false))),
            onPickDocument: () =>
                unawaited(_pick((picker) => picker.pickDocument())),
            // Gỡ tệp vừa chọn thì quay về tệp cũ (nếu có); không còn tệp mới thì gỡ tệp cũ.
            onClear: () => setState(() {
              _attachmentProblem = null;
              if (_attachment != null) {
                _attachment = null;
              } else if (_editing) {
                _removeExisting = true;
              }
            }),
          ),
          const SizedBox(height: AppSpacing.lg),
          AppPrimaryButton(
            key: const Key('lab-save'),
            label: 'Lưu kết quả',
            loading: _saving,
            onPressed: _saving ? null : () => unawaited(_save()),
          ),
        ],
      ),
    ),
  );
}
