import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/app/navigation/booking_navigation.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_detail.dart';
import 'package:hospital_booking_mobile/core/widgets/app_load_failure.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/core/widgets/kun_floating_button.dart';
import 'package:hospital_booking_mobile/core/widgets/resized_network_image.dart';
import 'package:hospital_booking_mobile/features/articles/application/article_providers.dart';
import 'package:hospital_booking_mobile/features/articles/domain/article_detail.dart';
import 'package:hospital_booking_mobile/features/articles/presentation/widgets/article_content.dart';
import 'package:hospital_booking_mobile/features/articles/presentation/widgets/article_row.dart';

/// Bài viết kiến thức sức khỏe: ảnh bìa, danh mục, ngày, số phút đọc, dòng "bác sĩ duyệt", nội dung và lưu ý tham khảo.
/// Bài gắn với một chuyên khoa thì có nút đặt lịch khám khoa đó.
class ArticleDetailScreen extends ConsumerWidget {
  const ArticleDetailScreen({required this.slug, super.key});

  final String slug;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final detail = ref.watch(articleDetailProvider(slug));
    final departmentId = detail.value?.summary.departmentId;
    return AppRouteBackScope(
      fallbackLocation: '/articles',
      child: Scaffold(
        appBar: AppBar(
          leading: const AppRouteBackButton(fallbackLocation: '/articles'),
          title: const Text('Kiến thức sức khỏe'),
        ),
        body: detail.when(
          loading: () => const _ArticleLoading(),
          error: (error, _) => AppLoadFailure(
            error: error,
            title: 'Không tải được bài viết',
            onRetry: () => ref.invalidate(articleDetailProvider(slug)),
          ),
          data: (article) => _ArticleBody(article: article),
        ),
        floatingActionButton: KunFloatingButton(
          onTap: () => context.push('/chatbot'),
        ),
        bottomNavigationBar: departmentId == null
            ? null
            : AppDetailBar(
                primaryLabel:
                    'Đặt lịch khám ${detail.value?.summary.departmentName ?? ''}'
                        .trim(),
                primaryIcon: Icons.calendar_today_outlined,
                onPrimary: () => openBookingFromCurrentRoute(
                  context,
                  Uri(
                    path: '/booking',
                    queryParameters: {'departmentId': departmentId},
                  ).toString(),
                ),
              ),
      ),
    );
  }
}

class _ArticleLoading extends StatelessWidget {
  const _ArticleLoading();

  @override
  Widget build(BuildContext context) => const SingleChildScrollView(
    padding: EdgeInsets.all(AppSpacing.lg),
    child: Column(
      children: [
        AppLoadingSkeleton(height: 180),
        SizedBox(height: AppSpacing.md),
        AppLoadingSkeleton(height: 60),
        SizedBox(height: AppSpacing.md),
        AppLoadingSkeleton(height: 240),
      ],
    ),
  );
}

class _ArticleBody extends StatelessWidget {
  const _ArticleBody({required this.article});

  final ArticleDetail article;

  @override
  Widget build(BuildContext context) {
    final item = article.summary;
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    final cover = resizedNetworkImage(
      context,
      item.coverImage,
      logicalWidth: 640,
      logicalHeight: 320,
    );
    final reviewedAt = item.reviewedAt;
    final published = item.publishedAt ?? item.updatedAt;
    return ListView(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.page,
        AppSpacing.xs,
        AppSpacing.page,
        AppSpacing.xxl * 3,
      ),
      children: [
        if (cover != null) ...[
          ClipRRect(
            borderRadius: BorderRadius.circular(AppRadius.lg),
            child: AspectRatio(
              aspectRatio: AppMediaRatio.wide,
              child: Image(
                image: cover,
                fit: BoxFit.cover,
                errorBuilder: (_, _, _) =>
                    ColoredBox(color: colors.primarySoft),
              ),
            ),
          ),
          const SizedBox(height: AppSpacing.md),
        ],
        if (item.category != null) ...[
          Align(
            alignment: Alignment.centerLeft,
            child: AppStatusBadge(
              label: item.category!,
              tone: AppStatusTone.info,
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
        ],
        Text(
          item.title,
          style: text.headlineSmall?.copyWith(color: colors.ink),
        ),
        const SizedBox(height: AppSpacing.xs),
        Text(
          [
            if (published != null) formatArticleDate(published),
            '${article.readingMinutes} phút đọc',
            if (item.authorName != null) 'Biên soạn: ${item.authorName}',
          ].join(' · '),
          style: text.bodySmall?.copyWith(color: colors.muted),
        ),
        if (item.reviewerName != null) ...[
          const SizedBox(height: AppSpacing.sm),
          Container(
            padding: const EdgeInsets.all(AppSpacing.sm),
            decoration: BoxDecoration(
              color: colors.successContainer,
              borderRadius: BorderRadius.circular(AppRadius.md),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(
                  Icons.verified_user_outlined,
                  size: 20,
                  color: colors.success,
                ),
                const SizedBox(width: AppSpacing.xs),
                Expanded(
                  child: Text(
                    'Nội dung đã được ${item.reviewerName} duyệt'
                    '${reviewedAt == null ? '' : ' ngày ${formatArticleDate(reviewedAt)}'}.',
                    style: text.bodyMedium?.copyWith(color: colors.success),
                  ),
                ),
              ],
            ),
          ),
        ],
        const SizedBox(height: AppSpacing.md),
        Align(
          alignment: Alignment.centerLeft,
          child: OutlinedButton.icon(
            key: const ValueKey('article-summarize'),
            onPressed: () => context.push(
              Uri(
                path: '/chatbot',
                queryParameters: {'article': item.slug},
              ).toString(),
            ),
            icon: const Icon(Icons.auto_awesome_outlined),
            label: const Text('Tóm tắt bài này với Kun'),
          ),
        ),
        const SizedBox(height: AppSpacing.lg),
        ArticleContent(blocks: article.blocks),
        const SizedBox(height: AppSpacing.sm),
        Container(
          padding: const EdgeInsets.all(AppSpacing.md),
          decoration: BoxDecoration(
            color: colors.surfaceMuted,
            borderRadius: BorderRadius.circular(AppRadius.md),
            border: Border.all(color: colors.border),
          ),
          child: Text(
            'Đây là thông tin tham khảo, không thay thế tư vấn, chẩn đoán hay điều trị của bác sĩ. Nếu có dấu hiệu nặng hoặc kéo dài, hãy đến cơ sở y tế gần nhất.',
            style: text.bodySmall?.copyWith(
              color: colors.textSoft,
              height: 1.5,
            ),
          ),
        ),
      ],
    );
  }
}
