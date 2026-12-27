import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/formatters/health_insurance.dart';
import 'package:hospital_booking_mobile/core/formatters/person_health.dart';
import 'package:hospital_booking_mobile/core/widgets/app_dialogs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_health_sheets.dart';
import 'package:hospital_booking_mobile/core/widgets/app_info_list.dart';
import 'package:hospital_booking_mobile/core/widgets/app_zone.dart';

/// Thẻ BHYT, dị ứng và tiền sử của một hồ sơ. Hồ sơ bản thân và người thân dùng chung nên cách sửa luôn giống nhau.
class AppHealthProfile extends StatelessWidget {
  const AppHealthProfile({
    super.key,
    required this.hasBhyt,
    required this.insuranceCode,
    required this.registeredHospital,
    required this.valueOf,
    required this.hasConsent,
    required this.saving,
    required this.onSave,
  });

  final bool hasBhyt;
  final String? insuranceCode;
  final String? registeredHospital;
  final String? Function(HealthField field) valueOf;

  /// Đã đồng ý lưu thông tin sức khỏe; chưa thì phiếu hỏi một lần.
  final bool hasConsent;
  final bool saving;
  final Future<void> Function(Map<String, Object?> fields) onSave;

  Future<void> _editInsurance(BuildContext context) async {
    final card = await showInsuranceSheet(
      context,
      code: insuranceCode,
      hospital: registeredHospital,
    );
    if (card == null) return;
    await onSave({
      'hasBHYT': true,
      'healthInsuranceCode': card.code,
      'registeredHospital': card.hospital.isEmpty ? null : card.hospital,
    });
  }

  Future<void> _removeInsurance(BuildContext context) async {
    final confirmed = await showAppConfirmDialog(
      context,
      title: 'Không dùng thẻ này nữa?',
      message: 'Mã thẻ và nơi đăng ký sẽ bị xóa khỏi hồ sơ.',
      cancelLabel: 'Giữ thẻ',
      confirmLabel: 'Xóa thẻ',
      danger: true,
    );
    if (confirmed) await onSave({'hasBHYT': false});
  }

  Future<void> _editHealth(BuildContext context, HealthField field) async {
    final result = await showHealthSheet(
      context,
      field: field,
      initial: valueOf(field),
      askConsent: !hasConsent,
    );
    if (result == null) return;
    await onSave({
      field.apiName: result.text.isEmpty ? null : result.text,
      if (result.consented) 'healthConsent': true,
    });
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      const AppInfoSectionTitle('Thẻ BHYT'),
      _InsuranceCard(
        hasBhyt: hasBhyt,
        code: insuranceCode,
        hospital: registeredHospital,
        onEdit: saving ? null : () => _editInsurance(context),
        onRemove: saving ? null : () => _removeInsurance(context),
      ),
      const AppInfoSectionTitle('Dị ứng và tiền sử'),
      for (final field in HealthField.values) ...[
        if (field != HealthField.values.first)
          const SizedBox(height: AppSpacing.xs),
        _HealthCard(
          field: field,
          value: valueOf(field),
          onTap: saving ? null : () => _editHealth(context, field),
        ),
      ],
    ],
  );
}

class _InsuranceCard extends StatelessWidget {
  const _InsuranceCard({
    required this.hasBhyt,
    required this.code,
    required this.hospital,
    required this.onEdit,
    required this.onRemove,
  });

  final bool hasBhyt;
  final String? code;
  final String? hospital;
  final VoidCallback? onEdit;
  final VoidCallback? onRemove;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final muted = text.bodySmall?.copyWith(color: colors.muted);
    return AppInfoCard(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(
            AppSpacing.md,
            AppSpacing.md,
            AppSpacing.md,
            AppSpacing.xs,
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (hasBhyt) ...[
                Wrap(
                  alignment: WrapAlignment.spaceBetween,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  spacing: AppSpacing.xs,
                  runSpacing: AppSpacing.xxs,
                  children: [
                    Text(
                      maskInsuranceCode(code) ?? 'Chưa có mã thẻ',
                      style: text.titleMedium,
                    ),
                    AppPill(
                      label: 'Kiểm tại quầy',
                      tint: (
                        background: colors.infoContainer,
                        foreground: colors.info,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.xxs),
                Text(
                  hospital == null
                      ? 'Chưa ghi nơi đăng ký khám ban đầu'
                      : 'Nơi đăng ký: $hospital',
                  style: muted,
                ),
              ] else ...[
                Text('Chưa có thẻ', style: text.titleSmall),
                const SizedBox(height: AppSpacing.xxs),
                Text(
                  'Thêm một lần, lần sau đặt lịch được điền sẵn.',
                  style: muted,
                ),
              ],
              const SizedBox(height: AppSpacing.xxs),
              Wrap(
                spacing: AppSpacing.xs,
                children: [
                  TextButton(
                    key: const ValueKey('insurance-edit'),
                    onPressed: onEdit,
                    child: Text(hasBhyt ? 'Sửa thẻ' : 'Thêm thẻ BHYT'),
                  ),
                  if (hasBhyt)
                    TextButton(
                      key: const ValueKey('insurance-remove'),
                      onPressed: onRemove,
                      style: TextButton.styleFrom(
                        foregroundColor: colors.danger,
                      ),
                      child: const Text('Không dùng nữa'),
                    ),
                ],
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _HealthCard extends StatelessWidget {
  const _HealthCard({
    required this.field,
    required this.value,
    required this.onTap,
  });

  final HealthField field;
  final String? value;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final declared = value != null && value!.trim().isNotEmpty;
    final shown = !declared
        ? 'Chưa khai'
        : declaresNone(value)
        ? noHealthIssue
        : value!;
    final action = declared ? 'Sửa' : 'Thêm';
    return AppInfoCard(
      children: [
        Semantics(
          button: true,
          label: '${field.title}: $shown. $action',
          child: ExcludeSemantics(
            child: InkWell(
              key: ValueKey('row-${field.apiName}'),
              onTap: onTap,
              child: Padding(
                padding: const EdgeInsets.all(AppSpacing.md),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(field.title, style: text.titleSmall),
                          const SizedBox(height: AppSpacing.hair),
                          Text(
                            shown,
                            maxLines: 3,
                            overflow: TextOverflow.ellipsis,
                            style: declared
                                ? text.bodyMedium
                                : text.bodyMedium?.copyWith(
                                    color: colors.muted,
                                  ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    Text(
                      action,
                      style: text.labelLarge?.copyWith(color: colors.primary),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }
}
