import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/theme/app_theme.dart';
import 'package:hospital_booking_mobile/features/chatbot/application/chatbot_voice.dart';
import 'package:hospital_booking_mobile/features/articles/application/article_providers.dart';
import 'package:hospital_booking_mobile/features/articles/application/latest_articles_provider.dart';
import 'package:hospital_booking_mobile/features/articles/data/articles_repository.dart';
import 'package:hospital_booking_mobile/features/articles/domain/article_detail.dart';
import 'package:hospital_booking_mobile/features/articles/domain/article_markdown.dart';
import 'package:hospital_booking_mobile/features/articles/domain/article_summary.dart';
import 'package:hospital_booking_mobile/features/articles/presentation/article_detail_screen.dart';
import 'package:hospital_booking_mobile/features/articles/presentation/articles_screen.dart';
import 'package:hospital_booking_mobile/features/articles/presentation/widgets/article_content.dart';
import 'package:hospital_booking_mobile/core/paging/catalog_page.dart';

const _articleJson = <String, dynamic>{
  'id': 'a1',
  'slug': 'bao-ve-tim-mach',
  'title': '5 thói quen bảo vệ tim mạch',
  'summary': 'Tóm tắt',
  'category': 'Tim mạch',
  'coverImage': null,
  'authorName': 'BS. An',
  'reviewerName': 'BS. Bình',
  'reviewedAt': '2026-11-21T03:00:00.000Z',
  'publishedAt': '2026-11-21T03:00:00.000Z',
  'updatedAt': '2026-11-22T03:00:00.000Z',
  'department': {'id': 'dep-1', 'name': 'Khoa tim mạch', 'slug': 'tim-mach'},
  'content':
      '## Vận động đều đặn\n\nĐi bộ **30 phút** mỗi ngày.\n\n- Ăn ít muối\n- Ngủ đủ giấc\n\n> Khám định kỳ.\n\n[Xem thêm](https://example.com) hoặc [lạ](javascript:alert(1))',
};

class _FakeArticles extends ArticlesRepository {
  _FakeArticles() : super(Dio());

  final categoriesRequested = <String?>[];
  bool failing = false;

  @override
  Future<CatalogPage<ArticleSummary>> fetchPage({
    String? category,
    String? search,
    int page = 1,
    int limit = 12,
    CancelToken? cancelToken,
  }) async {
    categoriesRequested.add(category);
    if (failing) {
      throw const ApiException(
        kind: ApiErrorKind.network,
        message: 'Không thể kết nối máy chủ. Vui lòng kiểm tra mạng.',
      );
    }
    return CatalogPage(
      items: [ArticleSummary.fromJson(_articleJson)],
      page: 1,
      limit: 12,
      total: 24,
      totalPages: 2,
    );
  }

  @override
  Future<List<ArticleCategory>> fetchCategories() async => const [
    ArticleCategory(name: 'Tim mạch', count: 6),
    ArticleCategory(name: 'Dinh dưỡng', count: 5),
  ];
}

void main() {
  test('ảnh trong bài: chỉ dựng ảnh của kho hệ thống đứng riêng một dòng', () {
    final blocks = parseArticleMarkdown(
      'Mở đầu\n![Hình một](https://res.cloudinary.com/a/1.jpg)\n\n'
      '![Lạ](https://example.com/x.jpg)\n\n'
      'chữ ![giữa dòng](https://res.cloudinary.com/a/2.jpg) tiếp',
    );
    expect(blocks.map((block) => block.runtimeType), [
      ArticleParagraph,
      ArticleImage,
      ArticleParagraph,
    ]);
    final image = blocks[1] as ArticleImage;
    expect(image.url, 'https://res.cloudinary.com/a/1.jpg');
    expect(image.alt, 'Hình một');
    final text = (blocks[2] as ArticleParagraph).children
        .whereType<ArticleText>()
        .map((node) => node.text)
        .join();
    expect(text, 'chữ giữa dòng tiếp');
  });

  const styled =
      '<u>Lưu ý</u> <c-do>dễ chấn thương</c-do>, Q&amp;A \\[1\\]  \ndòng hai\n\n---\n\n'
      '| Tiêu chí | Buổi sáng | Buổi tối | Ghi chú |\n| --- | --- | --- | --- |\n'
      '| Nhiệt độ | <n-vang>Lạnh</n-vang><br>dễ co cơ | Ấm hơn | A\\|B |\n|  |  |  |  |';

  test('đọc bảng, màu chữ, xuống dòng và ký hiệu bảo vệ như website', () {
    final blocks = parseArticleMarkdown(styled);
    expect(blocks.map((block) => block.runtimeType), [
      ArticleParagraph,
      ArticleDivider,
      ArticleTable,
    ]);
    final line = (blocks[0] as ArticleParagraph).children;
    expect(line.whereType<ArticleStyled>().map((node) => node.tag), [
      'u',
      'c-do',
    ]);
    expect(line.whereType<ArticleBreak>(), hasLength(1));
    expect(
      line.whereType<ArticleText>().map((node) => node.text).join(),
      ' , Q&A [1]dòng hai',
    );
    final rows = (blocks[2] as ArticleTable).rows;
    expect(rows, hasLength(2));
    expect(rows[1], hasLength(4));
    expect(
      rows[1][3].whereType<ArticleText>().map((node) => node.text).join(),
      'A|B',
    );
  });

  for (final theme in [AppTheme.light, AppTheme.dark]) {
    testWidgets(
      'bảng rộng vuốt ngang, chữ lớn không vỡ (${theme.brightness})',
      (tester) async {
        tester.view.physicalSize = const Size(360, 800);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.reset);
        await tester.pumpWidget(
          MaterialApp(
            theme: theme,
            home: MediaQuery(
              data: const MediaQueryData(textScaler: TextScaler.linear(1.6)),
              child: Scaffold(
                body: SingleChildScrollView(
                  child: ArticleContent(blocks: parseArticleMarkdown(styled)),
                ),
              ),
            ),
          ),
        );
        expect(tester.takeException(), isNull);
        final last = find.textContaining('A|B', findRichText: true);
        expect(tester.getTopLeft(last).dx, greaterThan(360));
        await tester.dragFrom(
          Offset(180, tester.getCenter(find.byType(Table)).dy),
          const Offset(-700, 0),
        );
        await tester.pumpAndSettle();
        expect(tester.getTopRight(last).dx, lessThanOrEqualTo(360));
      },
    );
  }

  test('đọc Markdown: mục, đoạn, danh sách, trích dẫn và liên kết an toàn', () {
    final blocks = parseArticleMarkdown(
      ArticleDetail.fromJson(_articleJson).blocks.isEmpty
          ? ''
          : _articleJson['content'] as String,
    );
    expect(blocks[0], isA<ArticleHeading>());
    expect((blocks[0] as ArticleHeading).level, 2);
    final paragraph = blocks[1] as ArticleParagraph;
    expect(paragraph.children.whereType<ArticleBold>(), hasLength(1));
    expect((blocks[2] as ArticleList).items, hasLength(2));
    expect(blocks[3], isA<ArticleQuote>());
    final last = (blocks.last as ArticleParagraph).children;
    expect(last.whereType<ArticleLink>(), hasLength(1));
    expect(last.whereType<ArticleLink>().single.href, 'https://example.com');
  });

  test('bài viết đọc đủ trường và ước tính thời gian đọc', () {
    final detail = ArticleDetail.fromJson(_articleJson);
    expect(detail.summary.category, 'Tim mạch');
    expect(detail.summary.reviewerName, 'BS. Bình');
    expect(detail.summary.departmentId, 'dep-1');
    expect(detail.readingMinutes, 1);
  });

  testWidgets(
    'danh sách Kiến thức có chip danh mục kèm số bài và lọc theo chip',
    (tester) async {
      final repository = _FakeArticles();
      await tester.pumpWidget(
        ProviderScope(
          overrides: [articlesRepositoryProvider.overrideWithValue(repository)],
          child: MaterialApp.router(
            theme: AppTheme.light,
            routerConfig: GoRouter(
              routes: [
                GoRoute(path: '/', builder: (_, _) => const ArticlesScreen()),
              ],
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('5 thói quen bảo vệ tim mạch'), findsOneWidget);
      expect(find.text('24 bài viết'), findsOneWidget);
      expect(find.text('Tất cả (11)'), findsOneWidget);
      expect(find.text('Tim mạch (6)'), findsOneWidget);

      await tester.tap(find.text('Tim mạch (6)'));
      await tester.pumpAndSettle();
      expect(repository.categoriesRequested.last, 'Tim mạch');
    },
  );

  testWidgets('chi tiết bài: người duyệt, nội dung và nút đặt lịch theo khoa', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    final router = GoRouter(
      routes: [
        GoRoute(
          path: '/',
          builder: (_, _) => const ArticleDetailScreen(slug: 'bao-ve-tim-mach'),
        ),
      ],
    );
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          articleDetailProvider(
            'bao-ve-tim-mach',
          ).overrideWith((ref) async => ArticleDetail.fromJson(_articleJson)),
        ],
        child: MaterialApp.router(theme: AppTheme.light, routerConfig: router),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('5 thói quen bảo vệ tim mạch'), findsOneWidget);
    expect(find.textContaining('BS. Bình duyệt'), findsOneWidget);
    expect(find.text('Vận động đều đặn'), findsOneWidget);
    expect(find.text('Đặt lịch khám Khoa tim mạch'), findsOneWidget);
    await tester.drag(find.byType(ListView), const Offset(0, -600));
    await tester.pumpAndSettle();
    expect(find.textContaining('thông tin tham khảo'), findsOneWidget);
  });

  testWidgets(
    'lỗi mạng khi chưa có bài nào hiện "Mất kết nối", không phải "chưa có bài"',
    (tester) async {
      final repository = _FakeArticles()..failing = true;
      await tester.pumpWidget(
        ProviderScope(
          overrides: [articlesRepositoryProvider.overrideWithValue(repository)],
          child: MaterialApp.router(
            theme: AppTheme.light,
            routerConfig: GoRouter(
              routes: [
                GoRoute(path: '/', builder: (_, _) => const ArticlesScreen()),
              ],
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Mất kết nối'), findsOneWidget);
      expect(find.text('Chưa có bài viết phù hợp'), findsNothing);

      repository.failing = false;
      await tester.tap(find.text('Thử lại'));
      await tester.pumpAndSettle();
      expect(find.text('5 thói quen bảo vệ tim mạch'), findsOneWidget);
    },
  );

  test('đọc bài viết: bỏ ảnh, bảng, ký hiệu và địa chỉ web', () {
    final blocks = parseArticleMarkdown(
      [
        '## Ngủ bao nhiêu',
        'Cần **7 đến 9 tiếng** mỗi đêm.',
        '![Phòng ngủ](https://res.cloudinary.com/demo/a.jpg)',
        '- Ngủ đúng giờ\n- Tránh [cà phê](https://vi-du.test/ca-phe)',
        '| Tuổi | Giờ |\n| --- | --- |\n| 18 | 8 |',
        '---',
        'Nguồn: https://vi-du.test/bai-goc',
      ].join('\n\n'),
    );
    expect(
      articleSpeechText('Giấc ngủ', blocks),
      'Giấc ngủ\nNgủ bao nhiêu\nCần 7 đến 9 tiếng mỗi đêm.\nNgủ đúng giờ\nTránh cà phê\nNguồn:',
    );
  });

  for (final hasVoice in [true, false]) {
    testWidgets(
      hasVoice
          ? 'bấm Nghe bài này thì đọc, bấm lại thì dừng, rời trang cũng dừng'
          : 'máy thiếu giọng tiếng Việt thì bấm Nghe bài này báo rõ',
      (tester) async {
        tester.view.physicalSize = const Size(1080, 2400);
        tester.view.devicePixelRatio = 3;
        addTearDown(tester.view.reset);
        final voice = _FakeVoice(hasVoice);
        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              chatbotVoiceProvider.overrideWithValue(voice),
              articleDetailProvider('bao-ve-tim-mach').overrideWith(
                (ref) async => ArticleDetail.fromJson(_articleJson),
              ),
            ],
            child: MaterialApp.router(
              theme: AppTheme.light,
              routerConfig: GoRouter(
                routes: [
                  GoRoute(
                    path: '/',
                    builder: (_, _) =>
                        const ArticleDetailScreen(slug: 'bao-ve-tim-mach'),
                  ),
                ],
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
        expect(voice.spoken, isEmpty);
        await tester.tap(find.text('Nghe bài này'));
        await tester.pumpAndSettle();
        if (!hasVoice) {
          expect(voice.spoken, isEmpty);
          expect(
            find.textContaining('chưa có giọng đọc tiếng Việt'),
            findsOneWidget,
          );
          return;
        }
        expect(voice.spoken.single, startsWith('5 thói quen bảo vệ tim mạch'));
        await tester.tap(find.text('Dừng đọc'));
        await tester.pumpAndSettle();
        expect(voice.speaking.value, isNull);

        await tester.tap(find.text('Nghe bài này'));
        await tester.pumpAndSettle();
        expect(voice.speaking.value, isNotNull);
        await tester.pumpWidget(const SizedBox());
        expect(voice.speaking.value, isNull);
      },
    );
  }
}

class _FakeVoice extends Fake implements KunVoice {
  _FakeVoice(this.hasVoice);

  final bool hasVoice;
  final spoken = <String>[];

  @override
  final ValueNotifier<String?> speaking = ValueNotifier(null);

  @override
  Future<bool> canSpeak() async => hasVoice;

  @override
  Future<void> stopListening() async {}

  @override
  Future<void> speak(String id, String text) async {
    speaking.value = id;
    spoken.add(text);
  }

  // Bộ đọc thật cũng chỉ đổi trạng thái sau khi lệnh dừng chạy xong.
  @override
  Future<void> stopSpeaking() async {
    await Future<void>.value();
    speaking.value = null;
  }
}
