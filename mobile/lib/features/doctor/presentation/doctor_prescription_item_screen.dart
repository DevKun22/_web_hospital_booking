import 'dart:async';

import 'package:flutter/material.dart';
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
  late final _dosage = TextEditingController(text: widget.item?.dosage);
  late final _frequency = TextEditingController(text: widget.item?.frequency);
  late final _duration = TextEditingController(text: widget.item?.duration);
  late final _quantity = TextEditingController(
    text: widget.item?.quantity?.toString(),
  );
  late final _unit = TextEditingController(text: widget.item?.unit);
  late final _instruction = TextEditingController(
    text: widget.item?.instruction,
  );
  late String? _medicineId = widget.item?.medicineId;
  late bool _buyOutside = widget.item?.isOutside ?? false;
  DoctorMedicineOption? _picked;
  bool _saving = false;
  ApiException? _error;

  bool get _editing => widget.item != null;

  @override
  void dispose() {
    for (final controller in [
      _name,
      _dosage,
      _frequency,
      _duration,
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
      if (_unit.text.trim().isEmpty) _unit.text = option.unit;
      // Thuốc hết hàng: gợi ý mua ngoài ngay để đơn không kẹt ở khâu cấp thuốc.
      _buyOutside = option.isOut;
    });
  }

  void _clearMedicine() => setState(() {
    _medicineId = null;
    _picked = null;
    _buyOutside = false;
  });

  Future<void> _save() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    final input = DoctorPrescriptionItemInput(
      medicineName: _name.text,
      medicineId: _medicineId,
      buyOutside: _medicineId != null && _buyOutside,
      dosage: _dosage.text,
      frequency: _frequency.text,
      duration: _duration.text,
      quantity: int.tryParse(_quantity.text.trim()),
      unit: _unit.text,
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

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    final fromStock = _medicineId != null;
    return Scaffold(
      appBar: AppBar(title: Text(_editing ? 'Sửa dòng thuốc' : 'Thêm thuốc')),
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
                  TextFormField(
                    key: const Key('rx-dosage'),
                    controller: _dosage,
                    decoration: const InputDecoration(
                      labelText: 'Liều dùng',
                      hintText: 'Ví dụ: 1 viên',
                    ),
                  ),
                  _gap(),
                  TextFormField(
                    key: const Key('rx-frequency'),
                    controller: _frequency,
                    decoration: const InputDecoration(
                      labelText: 'Tần suất',
                      hintText: 'Ví dụ: 2 lần mỗi ngày',
                    ),
                  ),
                  _gap(),
                  TextFormField(
                    key: const Key('rx-duration'),
                    controller: _duration,
                    decoration: const InputDecoration(
                      labelText: 'Thời gian dùng',
                      hintText: 'Ví dụ: 5 ngày',
                    ),
                  ),
                  _gap(),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(
                        flex: 2,
                        child: TextFormField(
                          key: const Key('rx-quantity'),
                          controller: _quantity,
                          keyboardType: TextInputType.number,
                          inputFormatters: [
                            FilteringTextInputFormatter.digitsOnly,
                          ],
                          decoration: const InputDecoration(
                            labelText: 'Số lượng',
                          ),
                          validator: (value) {
                            final raw = (value ?? '').trim();
                            if (raw.isEmpty) return null;
                            final number = int.tryParse(raw);
                            return number == null || number <= 0
                                ? 'Số lượng phải lớn hơn 0'
                                : null;
                          },
                        ),
                      ),
                      const SizedBox(width: AppSpacing.sm),
                      Expanded(
                        flex: 2,
                        child: TextFormField(
                          key: const Key('rx-unit'),
                          controller: _unit,
                          decoration: const InputDecoration(
                            labelText: 'Đơn vị',
                          ),
                        ),
                      ),
                    ],
                  ),
                  _gap(),
                  TextFormField(
                    key: const Key('rx-instruction'),
                    controller: _instruction,
                    minLines: 2,
                    maxLines: 4,
                    textCapitalization: TextCapitalization.sentences,
                    decoration: const InputDecoration(
                      labelText: 'Hướng dẫn dùng',
                      alignLabelWithHint: true,
                    ),
                  ),
                ],
              ),
            ),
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
