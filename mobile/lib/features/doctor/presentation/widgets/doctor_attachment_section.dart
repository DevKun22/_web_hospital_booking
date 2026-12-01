import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_attachment.dart';

/// Khối "Tệp đính kèm" của form xét nghiệm: hiện tệp đang đính kèm (xem, gỡ) hoặc tệp vừa chọn (chờ tải lên khi Lưu), kèm
/// ba cách chọn: chụp ảnh phiếu, chọn ảnh trong máy, chọn tệp PDF.
class DoctorAttachmentSection extends StatelessWidget {
  const DoctorAttachmentSection({
    required this.recordId,
    required this.hasExisting,
    required this.enabled,
    required this.onTakePhoto,
    required this.onPickGallery,
    required this.onPickDocument,
    required this.onClear,
    this.labId,
    this.attachment,
    this.problem,
    super.key,
  });

  final String recordId;
  final String? labId;
  final bool hasExisting;
  final DoctorAttachment? attachment;
  final String? problem;
  final bool enabled;
  final VoidCallback onTakePhoto;
  final VoidCallback onPickGallery;
  final VoidCallback onPickDocument;
  final VoidCallback onClear;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    final picked = attachment;
    return Column(
      key: const Key('lab-attachment'),
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Tệp đính kèm', style: text.titleSmall),
        const SizedBox(height: AppSpacing.xs),
        if (picked != null)
          _FileRow(
            icon: picked.mimeType == 'application/pdf'
                ? Icons.picture_as_pdf_outlined
                : Icons.image_outlined,
            title: picked.name,
            subtitle:
                '${formatAttachmentSize(picked.size)} · sẽ tải lên khi bạn bấm Lưu',
            actions: [
              TextButton(
                key: const Key('lab-attachment-clear'),
                onPressed: enabled ? onClear : null,
                child: const Text('Gỡ'),
              ),
            ],
          )
        else if (hasExisting)
          _FileRow(
            icon: Icons.attach_file_outlined,
            title: 'Đã có tệp đính kèm',
            actions: [
              if (labId != null)
                TextButton(
                  key: const Key('lab-attachment-view'),
                  onPressed: () =>
                      context.push('/doctor/records/$recordId/lab/$labId/file'),
                  child: const Text('Xem'),
                ),
              TextButton(
                key: const Key('lab-attachment-clear'),
                onPressed: enabled ? onClear : null,
                child: const Text('Gỡ'),
              ),
            ],
          )
        else
          Text(
            'Chưa có tệp. Chụp phiếu xét nghiệm hoặc chọn tệp PDF, ảnh (tối đa 10 MB).',
            style: text.bodySmall?.copyWith(color: colors.muted),
          ),
        if (problem != null) ...[
          const SizedBox(height: AppSpacing.xs),
          Text(
            problem!,
            key: const Key('lab-attachment-problem'),
            style: text.bodySmall?.copyWith(color: colors.danger),
          ),
        ],
        const SizedBox(height: AppSpacing.xs),
        Wrap(
          spacing: AppSpacing.xs,
          runSpacing: AppSpacing.xs,
          children: [
            OutlinedButton.icon(
              key: const Key('lab-attach-camera'),
              onPressed: enabled ? onTakePhoto : null,
              icon: const Icon(Icons.photo_camera_outlined),
              label: const Text('Chụp ảnh'),
            ),
            OutlinedButton.icon(
              key: const Key('lab-attach-gallery'),
              onPressed: enabled ? onPickGallery : null,
              icon: const Icon(Icons.photo_library_outlined),
              label: const Text('Ảnh trong máy'),
            ),
            OutlinedButton.icon(
              key: const Key('lab-attach-document'),
              onPressed: enabled ? onPickDocument : null,
              icon: const Icon(Icons.picture_as_pdf_outlined),
              label: const Text('Tệp PDF'),
            ),
          ],
        ),
      ],
    );
  }
}

class _FileRow extends StatelessWidget {
  const _FileRow({
    required this.icon,
    required this.title,
    required this.actions,
    this.subtitle,
  });

  final IconData icon;
  final String title;
  final String? subtitle;
  final List<Widget> actions;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    return Row(
      children: [
        Icon(icon, color: colors.primary),
        const SizedBox(width: AppSpacing.sm),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: text.bodyMedium,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
              ),
              if (subtitle != null)
                Text(
                  subtitle!,
                  style: text.bodySmall?.copyWith(color: colors.muted),
                ),
            ],
          ),
        ),
        ...actions,
      ],
    );
  }
}
