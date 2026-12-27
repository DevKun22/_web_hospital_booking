import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/formatters/person_fields.dart';
import 'package:hospital_booking_mobile/core/widgets/app_form.dart';

/// Hộp thoại nhập lý do (khóa khung giờ, hủy lịch...): nút xác nhận chỉ bật khi đủ [minLength] ký tự.
/// Trả về lý do đã cắt khoảng trắng, hoặc null khi bác sĩ bỏ qua.
Future<String?> showReasonDialog(
  BuildContext context, {
  required String title,
  required String label,
  required String confirmLabel,
  String? helper,
  String? initialValue,
  int minLength = 2,
}) => showDialog<String>(
  context: context,
  builder: (_) => _ReasonDialog(
    title: title,
    label: label,
    confirmLabel: confirmLabel,
    helper: helper,
    initialValue: initialValue,
    minLength: minLength,
  ),
);

class _ReasonDialog extends StatefulWidget {
  const _ReasonDialog({
    required this.title,
    required this.label,
    required this.confirmLabel,
    required this.minLength,
    this.helper,
    this.initialValue,
  });

  final String title;
  final String label;
  final String confirmLabel;
  final String? helper;
  final String? initialValue;
  final int minLength;

  @override
  State<_ReasonDialog> createState() => _ReasonDialogState();
}

class _ReasonDialogState extends State<_ReasonDialog> {
  late final _controller = TextEditingController(text: widget.initialValue);

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: Text(widget.title),
    content: TextField(
      key: const Key('reason-field'),
      controller: _controller,
      maxLength: FieldLimit.reason,
      buildCounter: nearLimitCounter,
      maxLines: 3,
      autofocus: true,
      onChanged: (_) => setState(() {}),
      decoration: InputDecoration(
        labelText: widget.label,
        helperText: widget.helper,
        helperMaxLines: 4,
      ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Bỏ qua'),
      ),
      FilledButton(
        onPressed: _controller.text.trim().length < widget.minLength
            ? null
            : () => Navigator.pop(context, _controller.text.trim()),
        child: Text(widget.confirmLabel),
      ),
    ],
  );
}
