import 'package:hospital_booking_mobile/core/formatters/person_fields.dart';
import 'package:hospital_booking_mobile/core/formatters/person_health.dart';
import 'package:hospital_booking_mobile/core/widgets/app_health_profile.dart';
import 'package:hospital_booking_mobile/core/widgets/app_dialogs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:hospital_booking_mobile/core/formatters/vietnam_time.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/app_edit_sheets.dart';
import 'package:hospital_booking_mobile/core/widgets/app_info_list.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/core/widgets/birth_date_picker.dart';
import 'package:hospital_booking_mobile/features/dependents/application/dependent_profiles_controller.dart';
import 'package:hospital_booking_mobile/features/dependents/domain/dependent_profile.dart';

/// Hồ sơ người thân dạng xem: chạm một dòng để sửa riêng dòng đó; cuối trang có nút ngừng quản lý.
class DependentDetailScreen extends ConsumerWidget {
  const DependentDetailScreen({super.key, required this.dependentId});

  final String dependentId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(dependentProfilesControllerProvider);
    DependentProfile? dependent;
    for (final item in state.items) {
      if (item.id == dependentId) dependent = item;
    }
    if (dependent == null) {
      return Scaffold(
        appBar: AppBar(
          leading: const AppRouteBackButton(fallbackLocation: '/dependents'),
          title: const Text('Hồ sơ người thân'),
        ),
        body: state.loaded
            ? AppEmptyState(
                icon: Icons.person_off_outlined,
                title: 'Không tìm thấy hồ sơ',
                message: 'Hồ sơ có thể đã ngừng được quản lý.',
                action: FilledButton(
                  onPressed: context.pop,
                  child: const Text('Quay lại'),
                ),
              )
            : const Center(child: CircularProgressIndicator()),
      );
    }
    final saving = state.isSaving;
    final person = dependent;

    Future<void> save(Map<String, Object?> fields) async {
      final controller = ref.read(dependentProfilesControllerProvider.notifier);
      final ok = await controller.updateFields(person.id, fields);
      if (!context.mounted) return;
      final message = ok
          ? 'Đã lưu.'
          : (ref.read(dependentProfilesControllerProvider).error?.message ??
                'Chưa lưu được. Vui lòng thử lại.');
      controller.dismissError();
      showAppToast(
        context,
        message,
        tone: ok ? AppStatusTone.success : AppStatusTone.danger,
      );
    }

    Future<void> text({
      required String field,
      required String title,
      String? current,
      TextInputType keyboardType = TextInputType.text,
      TextCapitalization capitalization = TextCapitalization.none,
      List<TextInputFormatter>? formatters,
      int? maxLength,
      int maxLines = 1,
      bool allowEmpty = true,
      String? Function(String)? validator,
    }) async {
      final result = await showTextEditSheet(
        context,
        title: title,
        label: title,
        initial: current,
        keyboardType: keyboardType,
        capitalization: capitalization,
        inputFormatters: formatters,
        maxLength: maxLength,
        minLines: maxLines == 1 ? 1 : 2,
        maxLines: maxLines,
        allowEmpty: allowEmpty,
        validator: validator,
      );
      if (result == null || !context.mounted) return;
      await save({field: result.text.isEmpty ? null : result.text});
    }

    Future<void> pickDateOfBirth() async {
      final picked = await showBirthDatePicker(
        context,
        initial: DateTime.tryParse(person.dateOfBirth ?? ''),
      );
      if (picked == null || !context.mounted) return;
      await save({'dateOfBirth': formatApiDate(picked)});
    }

    Future<void> pickGender() async {
      final pick = await showOptionSheet<String>(
        context,
        title: 'Giới tính',
        options: const ['MALE', 'FEMALE', 'OTHER'],
        labelOf: personGenderLabel,
        selected: person.gender,
        allowClear: true,
      );
      if (pick == null || !context.mounted) return;
      await save({'gender': pick.value});
    }

    /// Hỏi lần lượt đúng những mục còn thiếu.
    Future<void> fillMissing() async {
      if (person.dateOfBirth == null) await pickDateOfBirth();
      if (person.gender == null && context.mounted) await pickGender();
    }

    VoidCallback? tap(Future<void> Function() action) =>
        saving ? null : () => action();

    return Scaffold(
      appBar: AppBar(
        leading: const AppRouteBackButton(fallbackLocation: '/dependents'),
        title: Text(person.fullName),
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(
            AppSpacing.page,
            0,
            AppSpacing.page,
            AppSpacing.xxl,
          ),
          children: [
            if (person.missingInfo.isNotEmpty) ...[
              const SizedBox(height: AppSpacing.xs),
              AppInfoCard(
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(
                      AppSpacing.md,
                      AppSpacing.xs,
                      AppSpacing.xs,
                      AppSpacing.xs,
                    ),
                    child: Wrap(
                      alignment: WrapAlignment.spaceBetween,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        Text('Còn thiếu ${person.missingInfo.join(', ')}'),
                        TextButton(
                          key: const ValueKey('fill-missing'),
                          onPressed: tap(fillMissing),
                          child: const Text('Bổ sung ngay'),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ],
            AppInfoSection(
              title: 'Cá nhân',
              children: [
                AppInfoRow(
                  key: const ValueKey('row-fullName'),
                  label: 'Họ và tên',
                  value: person.fullName,
                  onTap: tap(
                    () => text(
                      field: 'fullName',
                      title: 'Họ và tên',
                      current: person.fullName,
                      capitalization: TextCapitalization.words,
                      maxLength: FieldLimit.name,
                      allowEmpty: false,
                      validator: personNameError,
                    ),
                  ),
                ),
                AppInfoRow(
                  key: const ValueKey('row-relationship'),
                  label: 'Mối quan hệ',
                  value: person.relationship.label,
                  onTap: tap(() async {
                    final pick = await showOptionSheet<DependentRelationship>(
                      context,
                      title: 'Mối quan hệ',
                      options: DependentRelationship.values,
                      labelOf: (item) => item.label,
                      selected: person.relationship,
                    );
                    if (pick?.value == null || !context.mounted) return;
                    await save({'relationship': pick!.value!.apiValue});
                  }),
                ),
                AppInfoRow(
                  key: const ValueKey('row-dateOfBirth'),
                  label: 'Ngày sinh',
                  value: person.dateOfBirth == null
                      ? null
                      : formatDateVi(person.dateOfBirth!),
                  addLabel: 'Thêm ngày sinh',
                  onTap: tap(pickDateOfBirth),
                ),
                AppInfoRow(
                  key: const ValueKey('row-gender'),
                  label: 'Giới tính',
                  value: person.gender == null
                      ? null
                      : personGenderLabel(person.gender!),
                  addLabel: 'Thêm giới tính',
                  onTap: tap(pickGender),
                ),
                AppInfoRow(
                  key: const ValueKey('row-cccd'),
                  label: 'CCCD',
                  value: person.cccd,
                  addLabel: 'Thêm số CCCD',
                  onTap: tap(
                    () => text(
                      field: 'cccd',
                      title: 'Số CCCD',
                      current: person.cccd,
                      keyboardType: TextInputType.number,
                      formatters: [FilteringTextInputFormatter.digitsOnly],
                      maxLength: 12,
                      validator: citizenIdError,
                    ),
                  ),
                ),
                AppInfoRow(
                  key: const ValueKey('row-address'),
                  label: 'Địa chỉ',
                  value: person.address,
                  addLabel: 'Thêm địa chỉ',
                  onTap: tap(
                    () => text(
                      field: 'address',
                      title: 'Địa chỉ',
                      current: person.address,
                      capitalization: TextCapitalization.sentences,
                      maxLength: FieldLimit.address,
                      maxLines: 3,
                    ),
                  ),
                ),
              ],
            ),
            AppHealthProfile(
              hasBhyt: person.hasBhyt,
              insuranceCode: person.healthInsuranceCode,
              registeredHospital: person.registeredHospital,
              valueOf: (field) => switch (field) {
                HealthField.allergies => person.allergies,
                HealthField.medicalHistory => person.medicalHistory,
                HealthField.familyHistory => person.familyHistory,
              },
              hasConsent: person.hasHealthConsent,
              saving: saving,
              onSave: save,
            ),
            const SizedBox(height: AppSpacing.lg),
            TextButton.icon(
              key: const ValueKey('dependent-archive'),
              style: TextButton.styleFrom(
                foregroundColor: context.colors.danger,
              ),
              onPressed: saving ? null : () => _archive(context, ref, person),
              icon: const Icon(Icons.person_remove_outlined),
              label: const Text('Ngừng quản lý hồ sơ này'),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _archive(
    BuildContext context,
    WidgetRef ref,
    DependentProfile dependent,
  ) async {
    final confirmed = await showAppConfirmDialog(
      context,
      title: 'Ngừng quản lý hồ sơ?',
      message:
          'Hồ sơ ${dependent.fullName} sẽ không còn xuất hiện khi đặt lịch. Các lịch và kết quả đã có vẫn được giữ nguyên.',
      confirmLabel: 'Ngừng quản lý',
      cancelLabel: 'Giữ lại',
    );
    if (!confirmed || !context.mounted) return;
    final success = await ref
        .read(dependentProfilesControllerProvider.notifier)
        .archive(dependent.id);
    if (!context.mounted || !success) return;
    context.pop();
    showAppToast(
      context,
      'Đã ngừng quản lý hồ sơ người thân.',
      tone: AppStatusTone.success,
    );
  }
}
