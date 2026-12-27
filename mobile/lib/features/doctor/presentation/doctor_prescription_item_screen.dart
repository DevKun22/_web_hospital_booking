import 'dart:async';

import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/app_form.dart';
import 'package:hospital_booking_mobile/core/formatters/person_fields.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_records_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_prescriptions_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_record.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/prescription_dosing.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_medicine_picker.dart';

/// Thêm hoặc sửa một dòng thuốc của đơn nháp. Chọn thuốc từ kho (điền sẵn tên, đơn vị) hoặc nhập tên thuốc ngoài danh mục
/// (mua ngoài, không trừ kho). Thuốc kho có thể đánh dấu "người khám tự mua". [item] có giá trị là sửa.
class DoctorPrescriptionItemScreen extends ConsumerStatefulWidget {
  const DoctorPrescriptionItemScreen({
    required this.recordId,
    required this.prescriptionId,
    this.item,
    super.key,
  });

  final String recordId;
  final String prescriptionId;
  final DoctorPrescriptionItem? item;

  @override
  ConsumerState<DoctorPrescriptionItemScreen> createState() =>
      _DoctorPrescriptionItemScreenState();
}

class _DoctorPrescriptionItemScreenState
    extends ConsumerState<DoctorPrescriptionItemScreen> {
  final _formKey = GlobalKey<FormState>();
  late final _name = TextEditingController(text: widget.item?.medicineName);
  // Đọc lại cách dùng đã lưu thành từng ô; giá trị cũ không đọc được thì giữ nguyên cho tới khi bác sĩ nhập lại.
  late final _saved = PrescriptionDosing.parse(
    dosage: widget.item?.dosage,
    frequency: widget.item?.frequency,
    duration: widget.item?.duration,
    unit: widget.item?.unit,
    fromStock: widget.item?.medicineId != null,
  );
  late final _dose = TextEditingController(text: _saved.dose);
  late final _days = TextEditingController(text: _saved.days);
  late final _customText = TextEditingController(text: _saved.customText);
  late final _customPerDay = TextEditingController();
  late String _frequencyId = _saved.frequencyId;
  late final _quantity = TextEditingController(
    text: widget.item?.quantity?.toString(),
  );
  late final _unit = TextEditingController(text: _saved.unit);
  late String _stockUnit = _saved.stockUnit;
  late final _instruction = TextEditingController(
    text: widget.item?.instruction,
  );
  late String? _medicineId = widget.item?.medicineId;
  late bool _buyOutside = widget.item?.isOutside ?? false;
  DoctorMedicineOption? _picked;
  bool _saving = false;

  /// Bác sĩ đã tự sửa số lượng: đổi liều, số lần, số ngày thì không tính lại nữa.
  late bool _quantityManual =
      widget.item?.quantity != null &&
      widget.item?.quantity != _saved.autoQuantity;
  ApiException? _error;

  bool get _editing => widget.item != null;

  bool get _usesStock => _medicineId != null && !_buyOutside;

  PrescriptionDosing get _dosing => PrescriptionDosing(
    dose: _dose.text,
    unit: _unit.text,
    stockUnit: _stockUnit,
    frequencyId: _frequencyId,
    customText: _customText.text,
    customPerDay: _customPerDay.text,
    days: _days.text,
    doseRaw: _saved.doseRaw,
    daysRaw: _saved.daysRaw,
  );

  /// Đổi cách dùng thì tính lại số lượng, trừ khi bác sĩ đã tự sửa số lượng.
  void _recalculate() => setState(() {
    final auto = _dosing.autoQuantity;
    if (!_quantityManual && auto != null) _quantity.text = '$auto';
  });

  @override
  void dispose() {
    for (final controller in [
      _name,
      _dose,
      _days,
      _customText,
      _customPerDay,
      _quantity,
      _unit,
      _instruction,
    ]) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> _pick() async {
    final option = await showDoctorMedicinePicker(context);
    if (option == null || !mounted) return;
    setState(() {
      _picked = option;
      _medicineId = option.id;
      _name.text = option.name;
      // Mỗi thuốc một đơn vị: đổi thuốc thì đổi theo, không giữ đơn vị của thuốc trước.
      _unit.text = option.unit;
      _stockUnit = option.unit;
      // Thuốc hết hàng: gợi ý mua ngoài ngay để đơn không kẹt ở khâu cấp thuốc.
      _buyOutside = option.isOut;
    });
    _recalculate();
  }

  void _clearMedicine() => setState(() {
    _medicineId = null;
    _picked = null;
    _stockUnit = '';
    _buyOutside = false;
  });

  Future<void> _save() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    final dosing = _dosing;
    final input = DoctorPrescriptionItemInput(
      medicineName: _name.text,
      medicineId: _medicineId,
      buyOutside: _medicineId != null && _buyOutside,
      dosage: dosing.dosageText,
      frequency: dosing.frequencyText,
      duration: dosing.durationText,
      quantity: int.tryParse(_quantity.text.trim()),
      unit: _stockUnit.isEmpty ? _unit.text : _stockUnit,
      instruction: _instruction.text,
    );
    final actions = ref.read(doctorRecordActionsProvider);
    try {
      if (_editing) {
        await actions.updateItem(
          widget.recordId,
          widget.prescriptionId,
          widget.item!.id,
          input,
        );
      } else {
        await actions.addItem(widget.recordId, widget.prescriptionId, input);
      }
      if (!mounted) return;
      showAppToast(
        context,
        _editing ? 'Đã lưu dòng thuốc.' : 'Đã thêm thuốc vào đơn.',
        tone: AppStatusTone.success,
      );
      context.pop();
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Widget _gap() => const SizedBox(height: AppSpacing.sm);

  static final _decimal = FilteringTextInputFormatter.allow(RegExp('[0-9.,]'));

  /// Hai ô cạnh nhau; cỡ chữ lớn thì xếp dọc để chữ không vỡ.
  Widget _pair(Widget left, Widget right) =>
      MediaQuery.textScalerOf(context).scale(1) > 1.4
      ? Column(children: [left, _gap(), right])
      : Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(child: left),
            const SizedBox(width: AppSpacing.sm),
            Expanded(child: right),
          ],
        );

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    final fromStock = _medicineId != null;
    final dosing = _dosing;
    final auto = dosing.autoQuantity;
    final quantity = int.tryParse(_quantity.text.trim());
    final preview = dosing.preview(_instruction.text);
    return Scaffold(
      appBar: AppBar(
        leading: const AppRouteBackButton(fallbackLocation: '/doctor/records'),
        title: Text(_editing ? 'Sửa dòng thuốc' : 'Thêm thuốc'),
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
                  Align(
                    alignment: Alignment.centerLeft,
                    child: Wrap(
                      spacing: AppSpacing.xs,
                      children: [
                        OutlinedButton.icon(
                          key: const Key('rx-pick-medicine'),
                          onPressed: () => unawaited(_pick()),
                          icon: const Icon(Icons.search_outlined),
                          label: Text(
                            fromStock ? 'Đổi thuốc kho' : 'Chọn thuốc từ kho',
                          ),
                        ),
                        if (fromStock)
                          TextButton(
                            onPressed: _clearMedicine,
                            child: const Text('Nhập thuốc ngoài'),
                          ),
                      ],
                    ),
                  ),
                  _gap(),
                  TextFormField(
                    key: const Key('rx-name'),
                    controller: _name,
                    maxLength: FieldLimit.title,
                    buildCounter: nearLimitCounter,
                    readOnly: fromStock,
                    textCapitalization: TextCapitalization.sentences,
                    decoration: InputDecoration(
                      labelText: 'Tên thuốc',
                      helperText: fromStock
                          ? 'Thuốc trong kho'
                          : 'Thuốc ngoài danh mục: người khám tự mua',
                    ),
                    validator: (value) => (value ?? '').trim().length < 2
                        ? 'Tên thuốc tối thiểu 2 ký tự'
                        : null,
                  ),
                  if (_picked?.isOut ?? false) ...[
                    const SizedBox(height: AppSpacing.xs),
                    Align(
                      alignment: Alignment.centerLeft,
                      child: Text(
                        'Thuốc này đang hết hàng trong kho, đã bật "Người khám tự mua".',
                        style: text.bodySmall?.copyWith(color: colors.warning),
                      ),
                    ),
                  ],
                  if (fromStock)
                    SwitchListTile(
                      key: const Key('rx-buy-outside'),
                      contentPadding: EdgeInsets.zero,
                      title: const Text('Người khám tự mua ngoài'),
                      subtitle: const Text(
                        'Không trừ kho và không tính tiền thuốc này.',
                      ),
                      value: _buyOutside,
                      onChanged: (value) => setState(() => _buyOutside = value),
                    ),
                  _gap(),
                  _pair(
                    TextFormField(
                      key: const Key('rx-dose'),
                      controller: _dose,
                      keyboardType: const TextInputType.numberWithOptions(
                        decimal: true,
                      ),
                      inputFormatters: [_decimal],
                      onChanged: (_) => _recalculate(),
                      decoration: InputDecoration(
                        labelText: 'Mỗi lần',
                        hintText: _saved.doseRaw.isEmpty
                            ? 'Ví dụ: 1'
                            : _saved.doseRaw,
                        errorMaxLines: 3,
                      ),
                      validator: (_) => _dosing.doseError,
                    ),
                    TextFormField(
                      key: const Key('rx-unit'),
                      controller: _unit,
                      maxLength: 30,
                      buildCounter: nearLimitCounter,
                      onChanged: (_) => _recalculate(),
                      decoration: const InputDecoration(
                        labelText: 'Đơn vị liều',
                        hintText: 'viên',
                      ),
                    ),
                  ),
                  _gap(),
                  _pair(
                    DropdownButtonFormField<String>(
                      key: const Key('rx-frequency'),
                      initialValue: _frequencyId.isEmpty ? null : _frequencyId,
                      isExpanded: true,
                      decoration: const InputDecoration(
                        labelText: 'Số lần',
                        errorMaxLines: 3,
                      ),
                      items: [
                        for (final preset in dosingPresets)
                          DropdownMenuItem(
                            value: preset.id,
                            child: Text(
                              preset.label,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        const DropdownMenuItem(
                          value: customFrequency,
                          child: Text('Ghi tay'),
                        ),
                      ],
                      onChanged: (value) {
                        _frequencyId = value ?? '';
                        _recalculate();
                      },
                      validator: (_) => _dosing.frequencyError,
                    ),
                    TextFormField(
                      key: const Key('rx-days'),
                      controller: _days,
                      keyboardType: TextInputType.number,
                      inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                      onChanged: (_) => _recalculate(),
                      decoration: InputDecoration(
                        labelText: 'Số ngày',
                        hintText: _saved.daysRaw.isEmpty
                            ? 'Ví dụ: 5'
                            : _saved.daysRaw,
                        errorMaxLines: 3,
                      ),
                      validator: (_) => _dosing.daysError,
                    ),
                  ),
                  if (dosing.isCustom) ...[
                    _gap(),
                    TextFormField(
                      key: const Key('rx-custom-text'),
                      controller: _customText,
                      maxLength: FieldLimit.title,
                      buildCounter: nearLimitCounter,
                      onChanged: (_) => _recalculate(),
                      decoration: const InputDecoration(
                        labelText: 'Cách dùng ghi tay',
                        hintText: 'Ví dụ: sáng 1 viên, tối 2 viên',
                        errorMaxLines: 3,
                      ),
                      validator: (_) => _dosing.customTextError,
                    ),
                    _gap(),
                    TextFormField(
                      key: const Key('rx-custom-per-day'),
                      controller: _customPerDay,
                      keyboardType: const TextInputType.numberWithOptions(
                        decimal: true,
                      ),
                      inputFormatters: [_decimal],
                      onChanged: (_) => _recalculate(),
                      decoration: const InputDecoration(
                        labelText: 'Tổng dùng mỗi ngày',
                        hintText: 'Ví dụ: 3',
                      ),
                      validator: (_) => _dosing.customPerDayError,
                    ),
                  ],
                  _gap(),
                  TextFormField(
                    key: const Key('rx-quantity'),
                    controller: _quantity,
                    keyboardType: TextInputType.number,
                    inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                    onChanged: (_) => setState(() => _quantityManual = true),
                    decoration: InputDecoration(
                      labelText: _stockUnit.isEmpty
                          ? 'Số lượng cấp'
                          : 'Số lượng cấp ($_stockUnit)',
                      helperMaxLines: 3,
                      helperText: dosing.unitsDiffer
                          ? 'Kho cấp theo $_stockUnit, liều đang ghi theo ${_unit.text.trim()}. Kiểm tra đơn vị liều và tự nhập số $_stockUnit cần cấp.'
                          : auto == null
                          ? 'Nhập đủ liều, số lần và số ngày để tự tính.'
                          : quantity != null && quantity < auto
                          ? 'Ít hơn lượng cần dùng ($auto). Kiểm tra lại nếu chưa cố ý.'
                          : 'Cần dùng: $auto ${_unit.text.trim()}'.trim(),
                      suffixIcon:
                          _quantityManual && auto != null && quantity != auto
                          ? IconButton(
                              key: const Key('rx-quantity-auto'),
                              tooltip: 'Tính lại số lượng',
                              onPressed: () {
                                _quantityManual = false;
                                _recalculate();
                              },
                              icon: const Icon(Icons.refresh_outlined),
                            )
                          : null,
                    ),
                    validator: (value) {
                      final raw = (value ?? '').trim();
                      if (raw.isEmpty) {
                        return _usesStock
                            ? 'Thuốc lấy từ kho cần có số lượng.'
                            : null;
                      }
                      final amount = int.tryParse(raw) ?? 0;
                      if (amount <= 0) return 'Số lượng phải lớn hơn 0';
                      return amount > maxItemQuantity
                          ? 'Số lượng tối đa 1.000 cho mỗi dòng thuốc.'
                          : null;
                    },
                  ),
                  _gap(),
                  TextFormField(
                    key: const Key('rx-instruction'),
                    controller: _instruction,
                    maxLength: FieldLimit.reason,
                    buildCounter: nearLimitCounter,
                    onChanged: (_) => setState(() {}),
                    minLines: 2,
                    maxLines: 4,
                    textCapitalization: TextCapitalization.sentences,
                    decoration: const InputDecoration(
                      labelText: 'Hướng dẫn thêm',
                      hintText: 'Ví dụ: uống sau ăn',
                      alignLabelWithHint: true,
                    ),
                  ),
                ],
              ),
            ),
            if (preview.isNotEmpty) ...[
              const SizedBox(height: AppSpacing.sm),
              Text(
                'Người khám sẽ thấy: $preview',
                key: const Key('rx-preview'),
                style: text.bodySmall?.copyWith(color: colors.textSoft),
              ),
            ],
            const SizedBox(height: AppSpacing.lg),
            AppPrimaryButton(
              key: const Key('rx-item-save'),
              label: _editing ? 'Lưu dòng thuốc' : 'Thêm vào đơn',
              loading: _saving,
              onPressed: _saving ? null : () => unawaited(_save()),
            ),
          ],
        ),
      ),
    );
  }
}
