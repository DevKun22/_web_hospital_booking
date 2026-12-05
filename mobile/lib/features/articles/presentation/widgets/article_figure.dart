import 'dart:async';

import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/core/widgets/resized_network_image.dart';

/// Ảnh trong thân bài: rộng bằng cột chữ, mô tả làm chú thích; chạm để xem lớn và phóng to.
class ArticleFigure extends StatelessWidget {
  const ArticleFigure({required this.url, required this.caption, super.key});

  final String url;
  final String caption;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final picture = widthResizedNetworkImage(
      context,
      url,
      logicalWidth: MediaQuery.sizeOf(context).width,
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Semantics(
          button: true,
          label: 'Xem ảnh lớn: $caption',
          child: GestureDetector(
            onTap: () => unawaited(
              showDialog<void>(
                context: context,
                builder: (_) => _Viewer(picture: picture, caption: caption),
              ),
            ),
            child: ClipRRect(
              borderRadius: BorderRadius.circular(AppRadius.lg),
              child: Image(
                image: picture,
                fit: BoxFit.fitWidth,
                semanticLabel: caption,
                errorBuilder: (_, _, _) => AspectRatio(
                  aspectRatio: AppMediaRatio.wide,
                  child: ColoredBox(color: colors.primarySoft),
                ),
              ),
            ),
          ),
        ),
        if (caption.isNotEmpty) ...[
          const SizedBox(height: AppSpacing.xs),
          Text(
            caption,
            textAlign: TextAlign.center,
            style: Theme.of(
              context,
            ).textTheme.bodySmall?.copyWith(color: colors.muted),
          ),
        ],
      ],
    );
  }
}

class _Viewer extends StatelessWidget {
  const _Viewer({required this.picture, required this.caption});

  final ImageProvider<Object> picture;
  final String caption;

  @override
  Widget build(BuildContext context) => Dialog.fullscreen(
    child: Scaffold(
      appBar: AppBar(
        leading: IconButton(
          tooltip: 'Đóng',
          onPressed: () => Navigator.of(context).pop(),
          icon: const Icon(Icons.close_outlined),
        ),
        title: Text(caption, overflow: TextOverflow.ellipsis),
      ),
      body: SafeArea(
        child: Center(
          child: InteractiveViewer(
            child: Image(image: picture, semanticLabel: caption),
          ),
        ),
      ),
    ),
  );
}
