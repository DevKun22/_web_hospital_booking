export 'package:hospital_booking_mobile/features/booking/presentation/widgets/booking_patient_submit_section.dart';
import 'package:hospital_booking_mobile/core/formatters/person_fields.dart';
import 'package:hospital_booking_mobile/core/formatters/health_insurance.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/app_form.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';

/// Họ tên, số điện thoại và email (nơi nhận OTP) của người đến khám.

/// Xung đột khi tạo lịch do khung giờ vừa có người đặt: mã `SLOT_UNAVAILABLE` (bản máy chủ cũ trả 409 không kèm mã riêng, mã mặc định
/// `REQUEST_FAILED`, nên vẫn được nhận).
/// Xung đột có mã riêng (trùng ngày, trùng giờ, vượt giới hạn lịch, quá nhiều lịch chờ OTP, email không dùng được, điều khoản
/// đã đổi) không phải lỗi khung giờ: hiện đúng thông điệp của máy chủ, không bảo người dùng chọn giờ khác.
bool isSlotTakenError(ApiException? error) =>
    error != null &&
    error.kind == ApiErrorKind.conflict &&
    (error.code == null ||
        error.code == 'REQUEST_FAILED' ||
        error.code == 'SLOT_UNAVAILABLE');

class BookingPatientContactFields extends StatelessWidget {
  const BookingPatientContactFields({
    super.key,
    required this.name,
    required this.phone,
    required this.email,
    required this.isRelative,
    required this.isSubmitting,
    this.skipsOtp = false,
    this.accountPhone,
  });

  final TextEditingController name;
  final TextEditingController phone;
  final TextEditingController email;

  /// Đặt cho người thân: các trường lấy từ hồ sơ người thân nên chỉ đọc.
  final bool isRelative;
  final bool isSubmitting;

  /// Người đã đăng nhập đặt cho chính mình: không cần OTP nên không hiện dòng nhắc gửi mã.
  final bool skipsOtp;

  /// Số điện thoại của tài khoản (nếu có). Máy chủ ưu tiên số này, chỉ dùng số nhập ở đây khi tài khoản chưa có.
  final String? accountPhone;

  @override
  Widget build(BuildContext context) {
    final signedIn = isRelative || skipsOtp;
    final phoneLocked = signedIn && (accountPhone?.trim().isNotEmpty ?? false);
    final emailLocked = signedIn;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        TextFormField(
          controller: name,
          maxLength: isRelative ? null : FieldLimit.name,
          buildCounter: nearLimitCounter,
          readOnly: isRelative,
          textInputAction: TextInputAction.next,
          autofillHints: const [AutofillHints.name],
          decoration: const InputDecoration(
            labelText: 'Họ và tên *',
            prefixIcon: Icon(Icons.person_outline_outlined),
          ),
          validator: isRelative ? null : personNameError,
        ),
        const SizedBox(height: AppSpacing.sm),
        TextFormField(
          controller: phone,
          readOnly: phoneLocked,
          keyboardType: TextInputType.phone,
          textInputAction: TextInputAction.next,
          autofillHints: const [AutofillHints.telephoneNumber],
          decoration: InputDecoration(
            labelText: 'Số điện thoại *',
            prefixIcon: const Icon(Icons.phone_outlined),
            helperText: phoneLocked
                ? 'Số điện thoại của tài khoản. Muốn đổi, vào Hồ sơ.'
                : (signedIn
                      ? 'Tài khoản chưa có số điện thoại; số này dùng để cơ sở khám liên hệ.'
                      : null),
            suffixIcon: phoneLocked
                ? IconButton(
                    tooltip: 'Đổi số trong Hồ sơ',
                    onPressed: () => context.push('/profile/personal'),
                    icon: const Icon(Icons.edit_outlined),
                  )
                : null,
          ),
          validator: phoneError,
        ),
        const SizedBox(height: AppSpacing.sm),
        TextFormField(
          controller: email,
          readOnly: emailLocked,
          keyboardType: TextInputType.emailAddress,
          textInputAction: TextInputAction.next,
          autofillHints: const [AutofillHints.email],
          decoration: InputDecoration(
            labelText: emailLocked ? 'Email đăng nhập *' : 'Email *',
            prefixIcon: const Icon(Icons.email_outlined),
            helperText: emailLocked
                ? 'Lịch hẹn gửi về email đăng nhập, không đổi ở đây.'
                : null,
            suffixIcon: emailLocked ? const Icon(Icons.lock_outline) : null,
          ),
          validator: (value) {
            final email = value?.trim() ?? '';
            if (email.isEmpty) return 'Email là bắt buộc.';
            if (!RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(email)) {
              return 'Email không hợp lệ.';
            }
            return null;
          },
        ),
        if (!skipsOtp) ...[
          const SizedBox(height: AppSpacing.lg),
          Row(
            children: [
              Icon(
                Icons.email_outlined,
                size: 18,
                color: Theme.of(context).colorScheme.primary,
              ),
              const SizedBox(width: AppSpacing.xs),
              Expanded(
                child: Text(
                  'Mã xác thực sẽ gửi qua email.',
                  style: Theme.of(context).textTheme.bodyMedium,
                ),
              ),
            ],
          ),
        ],
      ],
    );
  }
}

/// Thông tin bổ sung (giới tính, ngày sinh, CCCD, địa chỉ, BHYT) thu gọn trong một thẻ.
class BookingPatientExtraSection extends StatelessWidget {
  const BookingPatientExtraSection({
    super.key,
    required this.isRelative,
    required this.gender,
    required this.onGenderChanged,
    required this.dateOfBirth,
    required this.onPickDateOfBirth,
    required this.cccd,
    required this.address,
    required this.hasBhyt,
    required this.onHasBhytChanged,
    required this.insuranceCode,
    required this.registeredHospital,
  });

  final bool isRelative;
  final String? gender;
  final ValueChanged<String?>? onGenderChanged;
  final TextEditingController dateOfBirth;
  final VoidCallback onPickDateOfBirth;
  final TextEditingController cccd;
  final TextEditingController address;
  final bool hasBhyt;
  final ValueChanged<bool>? onHasBhytChanged;
  final TextEditingController insuranceCode;
  final TextEditingController registeredHospital;

  @override
  Widget build(BuildContext context) => Card(
    clipBehavior: Clip.antiAlias,
    child: ExpansionTile(
      leading: const Icon(Icons.badge_outlined),
      title: const Text('Thông tin bổ sung'),
      subtitle: const Text('BHYT và thông tin tiếp nhận'),
      childrenPadding: const EdgeInsets.fromLTRB(
        AppSpacing.md,
        AppSpacing.xs,
        AppSpacing.md,
        AppSpacing.md,
      ),
      children: [
        AppSegmentedChoice<String>(
          label: 'Giới tính',
          items: const ['MALE', 'FEMALE', 'OTHER'],
          selected: gender,
          labelOf: (value) => switch (value) {
            'MALE' => 'Nam',
            'FEMALE' => 'Nữ',
            _ => 'Khác',
          },
          onChanged: isRelative ? null : onGenderChanged,
        ),
        const SizedBox(height: AppSpacing.md),
        ValueListenableBuilder<TextEditingValue>(
          valueListenable: dateOfBirth,
          builder: (context, value, _) {
            final text = value.text.trim();
            return AppPickerField(
              label: 'Ngày sinh',
              placeholder: 'Chọn ngày sinh',
              value: text.isEmpty ? null : formatDateVi(text),
              icon: Icons.calendar_month_outlined,
              onTap: isRelative ? null : onPickDateOfBirth,
            );
          },
        ),
        const SizedBox(height: AppSpacing.md),
        TextFormField(
          controller: cccd,
          maxLength: isRelative ? null : 12,
          buildCounter: nearLimitCounter,
          autovalidateMode: AutovalidateMode.onUnfocus,
          validator: isRelative ? null : citizenIdError,
          readOnly: isRelative,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(
            labelText: 'CCCD',
            prefixIcon: Icon(Icons.credit_card_outlined),
          ),
        ),
        const SizedBox(height: AppSpacing.md),
        TextFormField(
          controller: address,
          maxLength: FieldLimit.address,
          buildCounter: nearLimitCounter,
          readOnly: isRelative,
          decoration: const InputDecoration(
            labelText: 'Địa chỉ',
            prefixIcon: Icon(Icons.location_on_outlined),
          ),
        ),
        const SizedBox(height: AppSpacing.xs),
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          value: hasBhyt,
          title: const Text('Có thẻ BHYT'),
          subtitle: const Text('Nhập mã thẻ để cơ sở khám chuẩn bị thủ tục.'),
          onChanged: isRelative ? null : onHasBhytChanged,
        ),
        if (hasBhyt) const SizedBox(height: AppSpacing.xs),
        if (hasBhyt) ...[
          TextFormField(
            controller: insuranceCode,
            readOnly: isRelative,
            decoration: const InputDecoration(
              labelText: 'Mã thẻ BHYT *',
              helperText: insuranceCodeHint,
              helperMaxLines: 3,
              errorMaxLines: 4,
            ),
            autovalidateMode: AutovalidateMode.onUnfocus,
            validator: (value) =>
                hasBhyt && !isRelative ? insuranceCodeError(value) : null,
          ),
          const SizedBox(height: AppSpacing.sm),
          TextFormField(
            controller: registeredHospital,
            maxLength: FieldLimit.hospital,
            buildCounter: nearLimitCounter,
            readOnly: isRelative,
            decoration: const InputDecoration(
              labelText: 'Nơi đăng ký khám ban đầu',
            ),
          ),
        ],
      ],
    ),
  );
}
