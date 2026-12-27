import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/formatters/person_fields.dart';
import 'package:hospital_booking_mobile/core/formatters/vietnam_time.dart';
import 'package:hospital_booking_mobile/core/widgets/app_form.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/core/widgets/birth_date_picker.dart';
import 'package:hospital_booking_mobile/features/dependents/application/dependent_profiles_controller.dart';
import 'package:hospital_booking_mobile/features/dependents/domain/dependent_profile.dart';

/// Thêm người thân trong một phiếu, hỏi cùng các ô với web. Thẻ BHYT, dị ứng, CCCD bổ sung sau ở hồ sơ của người đó.
class DependentAddScreen extends ConsumerStatefulWidget {
  const DependentAddScreen({super.key});

  @override
  ConsumerState<DependentAddScreen> createState() => _DependentAddScreenState();
}

class _DependentAddScreenState extends ConsumerState<DependentAddScreen> {
  final _formKey = GlobalKey<FormState>();
  final _name = TextEditingController();
  DependentRelationship? _relationship;
  DateTime? _dateOfBirth;
  String? _gender;
  bool _consent = false;
  bool _submitted = false;

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() => _submitted = true);
    final nameOk = _formKey.currentState?.validate() ?? false;
    final relationship = _relationship;
    if (!nameOk || relationship == null || !_consent) return;
    final controller = ref.read(dependentProfilesControllerProvider.notifier);
    final created = await controller.create(
      DependentProfileDraft(
        fullName: _name.text,
        relationship: relationship,
        hasBhyt: false,
        dateOfBirth: _dateOfBirth == null ? null : formatApiDate(_dateOfBirth!),
        gender: _gender,
        consentConfirmed: true,
      ),
    );
    if (!mounted) return;
    if (created == null) {
      final message =
          ref.read(dependentProfilesControllerProvider).error?.message ??
          'Chưa lưu được. Vui lòng thử lại.';
      controller.dismissError();
      showAppToast(context, message, tone: AppStatusTone.danger);
      return;
    }
    Navigator.of(context).pop(true);
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final saving = ref.watch(dependentProfilesControllerProvider).isSaving;
    Widget error(String message) => Padding(
      padding: const EdgeInsets.only(top: AppSpacing.xxs),
      child: Text(
        message,
        style: text.bodySmall?.copyWith(color: colors.danger),
      ),
    );
    return Scaffold(
      appBar: AppBar(
        leading: const AppRouteBackButton(fallbackLocation: '/dependents'),
        title: const Text('Thêm người thân'),
      ),
      body: Column(
        children: [
          Expanded(
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.page,
                AppSpacing.xs,
                AppSpacing.page,
                AppSpacing.xl,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text('Người này là gì của bạn? *', style: text.titleSmall),
                  const SizedBox(height: AppSpacing.xs),
                  AppChoiceChips<DependentRelationship>(
                    items: DependentRelationship.values,
                    selected: _relationship,
                    labelOf: (item) => item.label,
                    onChanged: (value) => setState(() => _relationship = value),
                  ),
                  if (_submitted && _relationship == null)
                    error('Chọn mối quan hệ.'),
                  const SizedBox(height: AppSpacing.md),
                  Form(
                    key: _formKey,
                    child: TextFormField(
                      key: const ValueKey('dependent-name'),
                      controller: _name,
                      textCapitalization: TextCapitalization.words,
                      maxLength: FieldLimit.name,
                      buildCounter: nearLimitCounter,
                      autovalidateMode: AutovalidateMode.onUnfocus,
                      decoration: const InputDecoration(
                        labelText: 'Họ và tên *',
                      ),
                      validator: personNameError,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  AppPickerField(
                    label: 'Ngày sinh',
                    placeholder: 'Chọn ngày sinh',
                    value: _dateOfBirth == null
                        ? null
                        : formatDateVi(formatApiDate(_dateOfBirth!)),
                    icon: Icons.calendar_month_outlined,
                    onTap: () async {
                      final picked = await showBirthDatePicker(
                        context,
                        initial: _dateOfBirth,
                      );
                      if (picked != null && mounted) {
                        setState(() => _dateOfBirth = picked);
                      }
                    },
                    onClear: () => setState(() => _dateOfBirth = null),
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  AppSegmentedChoice<String>(
                    label: 'Giới tính',
                    items: const ['MALE', 'FEMALE', 'OTHER'],
                    selected: _gender,
                    labelOf: personGenderLabel,
                    onChanged: (value) => setState(() => _gender = value),
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  CheckboxListTile(
                    key: const ValueKey('dependent-consent'),
                    contentPadding: EdgeInsets.zero,
                    controlAffinity: ListTileControlAffinity.leading,
                    value: _consent,
                    onChanged: (value) =>
                        setState(() => _consent = value ?? false),
                    title: Text(
                      'Tôi có quyền cung cấp thông tin và đặt lịch cho người này.',
                      style: text.bodyMedium,
                    ),
                  ),
                  if (_submitted && !_consent)
                    error('Cần xác nhận quyền này để lưu.'),
                  const SizedBox(height: AppSpacing.xs),
                  Text(
                    'Thẻ BHYT, dị ứng, CCCD thêm sau.',
                    style: text.bodySmall?.copyWith(color: colors.muted),
                  ),
                ],
              ),
            ),
          ),
          SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.page,
                AppSpacing.xs,
                AppSpacing.page,
                AppSpacing.sm,
              ),
              child: FilledButton(
                key: const ValueKey('dependent-save'),
                onPressed: saving ? null : _save,
                style: FilledButton.styleFrom(
                  minimumSize: const Size.fromHeight(
                    AppSize.primaryControlHeight,
                  ),
                ),
                child: Text(saving ? 'Đang lưu…' : 'Lưu hồ sơ'),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
