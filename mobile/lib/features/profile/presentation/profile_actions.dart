import 'package:hospital_booking_mobile/core/formatters/person_fields.dart';
import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/formatters/vietnam_time.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/widgets/app_edit_sheets.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/core/widgets/birth_date_picker.dart';
import 'package:hospital_booking_mobile/features/profile/application/patient_profile_controller.dart';
import 'package:hospital_booking_mobile/features/profile/domain/patient_profile.dart';

/// Lưu riêng các trường vừa sửa và báo kết quả bằng thông báo ngắn. Trả true khi máy chủ đã nhận.
Future<bool> saveProfileFields(
  BuildContext context,
  WidgetRef ref,
  Map<String, Object?> fields,
) async {
  final controller = ref.read(patientProfileControllerProvider.notifier);
  final saved = await controller.saveFields(fields);
  if (!context.mounted) return saved;
  final message = saved
      ? 'Đã lưu.'
      : (ref.read(patientProfileControllerProvider).error?.message ??
            'Chưa lưu được. Vui lòng thử lại.');
  controller.dismissError();
  showAppToast(
    context,
    message,
    tone: saved ? AppStatusTone.success : AppStatusTone.danger,
  );
  return saved;
}

/// Các hành động sửa một dòng của hồ sơ cá nhân; mỗi hàm mở bảng sửa phù hợp rồi lưu riêng trường đó.
class ProfileEdits {
  const ProfileEdits(this.context, this.ref, this.profile);

  final BuildContext context;
  final WidgetRef ref;
  final PatientProfile profile;

  Future<void> _text({
    required String field,
    required String title,
    required String label,
    String? current,
    String? description,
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
      label: label,
      description: description,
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
    await saveProfileFields(context, ref, {
      field: result.text.isEmpty ? null : result.text,
    });
  }

  Future<void> fullName() => _text(
    field: 'fullName',
    title: 'Họ và tên',
    label: 'Họ và tên',
    current: profile.fullName,
    capitalization: TextCapitalization.words,
    maxLength: FieldLimit.name,
    allowEmpty: false,
    validator: personNameError,
  );

  Future<void> phone() => _text(
    field: 'phone',
    title: 'Số điện thoại liên hệ',
    description: 'Cơ sở khám dùng để liên hệ khi cần.',
    label: 'Số điện thoại',
    current: profile.phone,
    keyboardType: TextInputType.phone,
    maxLength: 12,
    validator: phoneError,
  );

  Future<void> cccd() => _text(
    field: 'cccd',
    title: 'Số CCCD',
    label: 'CCCD',
    current: profile.cccd,
    keyboardType: TextInputType.number,
    formatters: [FilteringTextInputFormatter.digitsOnly],
    maxLength: 12,
    validator: citizenIdError,
  );

  Future<void> address() => _text(
    field: 'address',
    title: 'Địa chỉ',
    label: 'Địa chỉ',
    current: profile.address,
    capitalization: TextCapitalization.sentences,
    maxLength: FieldLimit.address,
    maxLines: 3,
  );

  Future<void> dateOfBirth() async {
    final picked = await showBirthDatePicker(
      context,
      initial: DateTime.tryParse(profile.dateOfBirth ?? ''),
    );
    if (picked == null || !context.mounted) return;
    await saveProfileFields(context, ref, {
      'dateOfBirth': formatApiDate(picked),
    });
  }

  Future<void> gender() async {
    final pick = await showOptionSheet<PatientGender>(
      context,
      title: 'Giới tính',
      options: PatientGender.values,
      labelOf: (item) => item.label,
      selected: profile.gender,
      allowClear: true,
    );
    if (pick == null || !context.mounted) return;
    await saveProfileFields(context, ref, {'gender': pick.value?.apiValue});
  }
}
