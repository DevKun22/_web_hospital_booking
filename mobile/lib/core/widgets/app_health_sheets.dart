import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/formatters/health_insurance.dart';
import 'package:hospital_booking_mobile/core/formatters/person_fields.dart';
import 'package:hospital_booking_mobile/core/formatters/person_health.dart';
import 'package:hospital_booking_mobile/core/widgets/app_edit_sheets.dart';
import 'package:hospital_booking_mobile/core/widgets/app_form.dart';
import 'package:hospital_booking_mobile/core/widgets/app_sheet.dart';

/// Phiếu thẻ BHYT: mã thẻ và nơi đăng ký trong một lần lưu. Trả null khi đóng phiếu.
Future<({String code, String hospital})?> showInsuranceSheet(
  BuildContext context, {
  String? code,
  String? hospital,
}) => showAppSheet<({String code, String hospital})>(
  context: context,
  isScrollControlled: true,
  useRootNavigator: true,
  builder: (_) => _InsuranceSheet(code: code, hospital: hospital),
);

/// Phiếu dị ứng hoặc tiền sử: chọn Không có, hoặc Có rồi ghi nội dung. Chữ rỗng nghĩa là bỏ khai.
Future<TextEditResult?> showHealthSheet(
  BuildContext context, {
  required HealthField field,
  required bool askConsent,
  String? initial,
}) => showAppSheet<TextEditResult>(
  context: context,
  isScrollControlled: true,
  useRootNavigator: true,
  builder: (_) =>
      _HealthSheet(field: field, initial: initial, askConsent: askConsent),
);

/// Khung chung của phiếu: tiêu đề, nội dung cuộn được khi bàn phím mở, một nút lưu.
class _SheetFrame extends StatelessWidget {
  const _SheetFrame({
    required this.formKey,
    required this.title,
    required this.saveLabel,
    required this.onSave,
    required this.children,
  });

  final GlobalKey<FormState> formKey;
  final String title;
  final String saveLabel;
  final VoidCallback onSave;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.fromLTRB(
      AppSpacing.page,
      0,
      AppSpacing.page,
      MediaQuery.viewInsetsOf(context).bottom + AppSpacing.md,
    ),
    child: SafeArea(
      child: SingleChildScrollView(
        child: Form(
          key: formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(title, style: Theme.of(context).textTheme.titleMedium),
              const SizedBox(height: AppSpacing.sm),
              ...children,
              const SizedBox(height: AppSpacing.md),
              FilledButton(
                key: const ValueKey('edit-sheet-save'),
                onPressed: onSave,
                style: FilledButton.styleFrom(
                  minimumSize: const Size.fromHeight(
                    AppSize.primaryControlHeight,
                  ),
                ),
                child: Text(saveLabel),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

class _InsuranceSheet extends StatefulWidget {
  const _InsuranceSheet({this.code, this.hospital});

  final String? code;
  final String? hospital;

  @override
  State<_InsuranceSheet> createState() => _InsuranceSheetState();
}

class _InsuranceSheetState extends State<_InsuranceSheet> {
  final _formKey = GlobalKey<FormState>();
  late final _code = TextEditingController(text: widget.code ?? '');
  late final _hospital = TextEditingController(text: widget.hospital ?? '');

  @override
  void dispose() {
    _code.dispose();
    _hospital.dispose();
    super.dispose();
  }

  void _save() {
    if (_formKey.currentState?.validate() != true) return;
    Navigator.of(
      context,
    ).pop((code: _code.text.trim(), hospital: _hospital.text.trim()));
  }

  @override
  Widget build(BuildContext context) => _SheetFrame(
    formKey: _formKey,
    title: 'Thẻ BHYT',
    saveLabel: 'Lưu thẻ',
    onSave: _save,
    children: [
      TextFormField(
        key: const ValueKey('insurance-code'),
        controller: _code,
        autofocus: widget.code == null,
        textCapitalization: TextCapitalization.characters,
        maxLength: 50,
        buildCounter: nearLimitCounter,
        autovalidateMode: AutovalidateMode.onUnfocus,
        validator: insuranceCodeError,
        decoration: const InputDecoration(
          labelText: 'Mã thẻ *',
          helperText: insuranceCodeHint,
          helperMaxLines: 2,
        ),
      ),
      const SizedBox(height: AppSpacing.sm),
      TextFormField(
        key: const ValueKey('insurance-hospital'),
        controller: _hospital,
        textCapitalization: TextCapitalization.sentences,
        maxLength: FieldLimit.hospital,
        buildCounter: nearLimitCounter,
        decoration: const InputDecoration(
          labelText: 'Nơi đăng ký khám ban đầu',
          helperText: 'Ghi đúng như trên thẻ',
        ),
      ),
      const SizedBox(height: AppSpacing.sm),
      Text(
        'Mang thẻ hoặc CCCD để quầy tiếp nhận kiểm tra.',
        style: Theme.of(
          context,
        ).textTheme.bodySmall?.copyWith(color: context.colors.muted),
      ),
    ],
  );
}

class _HealthSheet extends StatefulWidget {
  const _HealthSheet({
    required this.field,
    required this.askConsent,
    this.initial,
  });

  final HealthField field;
  final bool askConsent;
  final String? initial;

  @override
  State<_HealthSheet> createState() => _HealthSheetState();
}

class _HealthSheetState extends State<_HealthSheet> {
  final _formKey = GlobalKey<FormState>();
  late final bool _declared = widget.initial?.trim().isNotEmpty ?? false;
  late bool? _hasIssue = _declared ? !declaresNone(widget.initial) : null;
  late final _detail = TextEditingController(
    text: _hasIssue == true ? widget.initial : '',
  );
  bool _consented = false;
  String? _error;

  @override
  void dispose() {
    _detail.dispose();
    super.dispose();
  }

  void _save() {
    if (_hasIssue == null) {
      setState(() => _error = 'Chọn Không có hoặc Có.');
      return;
    }
    if (_formKey.currentState?.validate() != true) return;
    if (widget.askConsent && !_consented) {
      setState(() => _error = 'Cần đồng ý để lưu nội dung này.');
      return;
    }
    Navigator.of(context).pop(
      TextEditResult(
        _hasIssue! ? _detail.text.trim() : noHealthIssue,
        consented: _consented,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    return _SheetFrame(
      formKey: _formKey,
      title: widget.field.title,
      saveLabel: 'Lưu',
      onSave: _save,
      children: [
        Wrap(
          spacing: AppSpacing.xs,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            AppChoiceChips<bool>(
              items: const [false, true],
              selected: _hasIssue,
              labelOf: (value) => value ? 'Có' : noHealthIssue,
              onChanged: (value) => setState(() {
                _hasIssue = value;
                _error = null;
              }),
            ),
            if (_declared)
              TextButton(
                key: const ValueKey('health-clear'),
                onPressed: () =>
                    Navigator.of(context).pop(const TextEditResult('')),
                child: const Text('Bỏ khai'),
              ),
          ],
        ),
        if (_hasIssue == true) ...[
          const SizedBox(height: AppSpacing.sm),
          TextFormField(
            key: const ValueKey('edit-sheet-field'),
            controller: _detail,
            autofocus: _detail.text.isEmpty,
            textCapitalization: TextCapitalization.sentences,
            maxLength: widget.field.maxLength,
            buildCounter: nearLimitCounter,
            minLines: 2,
            maxLines: 6,
            decoration: InputDecoration(
              labelText: widget.field.question,
              helperText: widget.field.hint,
              helperMaxLines: 2,
            ),
            validator: (value) => (value?.trim().isEmpty ?? true)
                ? 'Ghi nội dung, hoặc chọn Không có.'
                : null,
          ),
        ],
        if (widget.askConsent)
          CheckboxListTile(
            key: const ValueKey('health-consent-checkbox'),
            contentPadding: EdgeInsets.zero,
            controlAffinity: ListTileControlAffinity.leading,
            value: _consented,
            onChanged: (value) => setState(() {
              _consented = value ?? false;
              _error = null;
            }),
            title: Text(
              'Đồng ý cho cơ sở khám lưu thông tin sức khỏe này',
              style: text.bodyMedium,
            ),
            subtitle: Text(
              'Chỉ hỏi lần đầu, xóa được bất cứ lúc nào.',
              style: text.bodySmall?.copyWith(color: colors.muted),
            ),
          ),
        if (_error != null)
          Padding(
            padding: const EdgeInsets.only(top: AppSpacing.xxs),
            child: Text(
              _error!,
              style: text.bodySmall?.copyWith(color: colors.danger),
            ),
          ),
      ],
    );
  }
}
