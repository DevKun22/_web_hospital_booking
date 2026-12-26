import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/articles/domain/article_markdown.dart';
import 'package:hospital_booking_mobile/features/articles/presentation/widgets/article_content.dart';
import 'package:hospital_booking_mobile/features/legal/legal.dart';

/// Màn đọc Điều khoản sử dụng hoặc Chính sách bảo mật ngay trong app, cùng nội dung với trang web.
class LegalDocumentScreen extends ConsumerWidget {
  const LegalDocumentScreen({required this.isPrivacy, super.key});

  final bool isPrivacy;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final legal = ref.watch(legalDocumentsProvider);
    final document = isPrivacy ? legal.value?.privacy : legal.value?.terms;
    return Scaffold(
      appBar: AppBar(
        leading: const AppRouteBackButton(fallbackLocation: '/home'),
        title: Text(isPrivacy ? 'Chính sách bảo mật' : 'Điều khoản sử dụng'),
      ),
      body: SafeArea(
        child: document != null
            ? SingleChildScrollView(
                padding: const EdgeInsets.all(AppSpacing.page),
                child: ArticleContent(
                  blocks: parseArticleMarkdown(document.body),
                ),
              )
            : legal.isLoading
            ? const Padding(
                padding: EdgeInsets.all(AppSpacing.page),
                child: AppLoadingSkeleton(),
              )
            : AppEmptyState(
                icon: Icons.description_outlined,
                title: 'Chưa có nội dung để hiện',
                message: 'Vui lòng kiểm tra kết nối mạng rồi thử lại.',
                action: OutlinedButton(
                  onPressed: () => ref.invalidate(legalDocumentsProvider),
                  child: const Text('Thử lại'),
                ),
              ),
      ),
    );
  }
}
