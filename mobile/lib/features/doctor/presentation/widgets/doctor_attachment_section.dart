import 'dart:async';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart' show AsyncData;
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_attachment.dart';
import 'package:hospital_booking_mobile/features/medical_records/domain/patient_medical_record.dart';
import 'package:hospital_booking_mobile/features/medical_records/presentation/medical_document_screen.dart';

enum DoctorUploadState { running, done, failed }

/// Khối "Tệp đính kèm" của form xét nghiệm: hiện tệp đang đính kèm (xem, gỡ) hoặc tệp vừa chọn (xem ngay, đang tải lên,
/// thử lại khi lỗi), kèm ba cách chọn: chụp ảnh phiếu, chọn ảnh trong máy, chọn tệp PDF.
class DoctorAttachmentSection extends StatelessWidget {
  const DoctorAttachmentSection({
    required this.recordId,
    required this.upload,
    required this.onRetry,
    required this.enabled,
    required this.onTakePhoto,
    required this.onPickGallery,
    required this.onPickDocument,
    required this.onClear,
    this.labId,
    this.existingUrl,
    this.attachment,
    this.problem,
    super.key,
  });

  final String recordId;
  final String? labId;

  /// Địa chỉ tệp đang gắn trên máy chủ; null khi không có tệp hoặc vừa gỡ.
  final String? existingUrl;
  final DoctorUploadState upload;
  final VoidCallback onRetry;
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
            icon: Icons.picture_as_pdf_outlined,
            image: picked.isImage ? picked.bytes : null,
            title: picked.name,
            subtitle:
                '${formatAttachmentSize(picked.size)} · ${switch (upload) {
                  DoctorUploadState.running => 'đang tải lên...',
                  DoctorUploadState.done => 'đã tải lên, bấm Lưu để đính kèm',
                  DoctorUploadState.failed => 'chưa tải lên được',
                }}',
            loading: upload == DoctorUploadState.running,
            actions: [
              if (upload == DoctorUploadState.failed)
                TextButton(
                  key: const Key('lab-attachment-retry'),
                  onPressed: enabled ? onRetry : null,
                  child: const Text('Thử lại'),
                ),
              TextButton(
                key: const Key('lab-attachment-view'),
                onPressed: () => _viewPicked(context, picked),
                child: const Text('Xem'),
              ),
              TextButton(
                key: const Key('lab-attachment-clear'),
                onPressed: enabled ? onClear : null,
                child: const Text('Gỡ'),
              ),
            ],
          )
        else if (existingUrl != null)
          _FileRow(
            icon: Icons.attach_file_outlined,
            title: 'Đã có tệp đính kèm',
            actions: [
              if (labId != null)
                TextButton(
                  key: const Key('lab-attachment-view'),
                  onPressed: () => context.push(
                    '/doctor/records/$recordId/lab/$labId/file',
                    extra: existingUrl,
                  ),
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

/// Xem tệp vừa chọn từ bộ nhớ máy, không cần đợi tải lên xong.
void _viewPicked(BuildContext context, DoctorAttachment file) => unawaited(
  Navigator.of(context).push<void>(
    MaterialPageRoute(
      builder: (_) => MedicalDocumentViewer(
        fallbackLocation: '/doctor/records',
        title: file.name,
        document: AsyncData(
          MedicalDocument(
            bytes: file.bytes,
            contentType: file.mimeType ?? '',
            fileName: file.name,
          ),
        ),
      ),
    ),
  ),
);

class _FileRow extends StatelessWidget {
  const _FileRow({
    required this.icon,
    required this.title,
    required this.actions,
    this.subtitle,
    this.image,
    this.loading = false,
  });

  final IconData icon;
  final String title;
  final String? subtitle;
  final List<Widget> actions;

  /// Ảnh thu nhỏ của tệp; null thì hiện [icon].
  final Uint8List? image;
  final bool loading;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    final thumbnail = image;
    final row = Row(
      children: [
        if (thumbnail == null)
          Icon(icon, color: colors.primary)
        else
          ClipRRect(
            borderRadius: BorderRadius.circular(AppRadius.sm),
            child: Image.memory(
              thumbnail,
              key: const Key('lab-attachment-thumb'),
              width: 56,
              height: 56,
              cacheWidth: 168,
              fit: BoxFit.cover,
              errorBuilder: (_, _, _) =>
                  Icon(Icons.image_outlined, color: colors.primary),
            ),
          ),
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
      ],
    );
    // Nút nằm dòng riêng để tên tệp dài và cỡ chữ lớn không đè lên nhau.
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        row,
        if (loading) ...[
          const SizedBox(height: AppSpacing.xs),
          const LinearProgressIndicator(),
        ],
        Wrap(children: actions),
      ],
    );
  }
}
