import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'helpers/fake_auth_controller.dart';
import 'package:hospital_booking_mobile/features/chatbot/application/chatbot_controller.dart';
import 'package:hospital_booking_mobile/features/chatbot/data/chatbot_repository.dart';
import 'package:hospital_booking_mobile/features/chatbot/domain/chatbot_models.dart';
import 'package:hospital_booking_mobile/features/chatbot/presentation/chatbot_screen.dart';
import 'package:hospital_booking_mobile/features/chatbot/application/chatbot_voice.dart';
import 'package:hospital_booking_mobile/features/chatbot/presentation/widgets/chatbot_catalog_card.dart';
import 'package:hospital_booking_mobile/features/chatbot/presentation/widgets/chatbot_results.dart';

class _ScreenChatbotRepository extends ChatbotRepository {
  _ScreenChatbotRepository() : super(Dio(), Dio());

  @override
  Future<ChatbotSettings> getSettings() async => const ChatbotSettings(
    isActive: true,
    aiEnabled: true,
    faqEnabled: true,
    fallbackEnabled: true,
  );

  @override
  Future<ChatbotResponse> sendMessage({
    required String message,
    String? sessionId,
    ChatbotAction? action,
  }) async => const ChatbotResponse(
    sessionId: 'session-1',
    source: ChatbotSource.system,
    reply: 'Tôi đã tìm thấy chuyên khoa phù hợp.',
    intent: 'DEPARTMENT_LIST',
    state: 'SUGGESTING_DEPARTMENT',
    nextStep: 'CHOOSE_DEPARTMENT',
    confidence: 1,
    draft: ChatBookingDraft(departmentId: 'department-1'),
    results: [
      ChatbotResultGroup(
        type: 'departments',
        title: 'Chuyên khoa phù hợp',
        items: [
          ChatbotResultItem(
            type: ChatbotResultType.department,
            id: 'department-1',
            name: 'Tim mạch',
          ),
        ],
        total: 1,
        limit: 3,
      ),
    ],
    suggestedActions: [],
  );
}

/// Giữ câu trả lời lại tới khi gọi [answer], để thử lúc đang đọc tin cũ.
class _WaitingRepository extends _LongReplyRepository {
  var _gate = Completer<void>();

  void answer() {
    _gate.complete();
    _gate = Completer<void>();
  }

  @override
  Future<ChatbotResponse> sendMessage({
    required String message,
    String? sessionId,
    ChatbotAction? action,
  }) async {
    await _gate.future;
    return super.sendMessage(message: message, sessionId: sessionId);
  }
}

class _RecordingChatbotRepository extends _ScreenChatbotRepository {
  final sent = <ChatbotAction?>[];

  @override
  Future<ChatbotResponse> sendMessage({
    required String message,
    String? sessionId,
    ChatbotAction? action,
  }) {
    sent.add(action);
    return super.sendMessage(
      message: message,
      sessionId: sessionId,
      action: action,
    );
  }
}

class _LongReplyRepository extends _ScreenChatbotRepository {
  @override
  Future<ChatbotResponse> sendMessage({
    required String message,
    String? sessionId,
    ChatbotAction? action,
  }) async => ChatbotResponse(
    sessionId: 'session-1',
    source: ChatbotSource.system,
    reply: List.filled(30, 'Dòng trả lời khá dài.').join('\n'),
    intent: 'ASK_INFO',
    state: 'IDLE',
    nextStep: 'NONE',
    confidence: 1,
    draft: const ChatBookingDraft(),
    results: const [],
    suggestedActions: const [],
  );
}

class _FakeVoice implements KunVoice {
  final spoken = <String>[];

  @override
  final ValueNotifier<String?> speaking = ValueNotifier(null);

  /// Giữ lại ở bước xin quyền; test tự gọi `ready` hoặc `done`.
  bool holdPermission = false;
  void Function()? ready;
  void Function(KunVoiceIssue? issue)? done;
  int settingsOpened = 0;

  @override
  Future<bool> openSettings() async {
    settingsOpened++;
    return true;
  }

  @override
  Future<bool> canSpeak() async => true;

  @override
  Future<void> listen({
    required void Function() onReady,
    required void Function(String text) onText,
    required void Function(KunVoiceIssue? issue) onDone,
  }) async {
    ready = onReady;
    done = onDone;
    if (holdPermission) return;
    onReady();
    onText('tôi còn phải trả gì');
  }

  @override
  Future<void> stopListening() async {}

  @override
  Future<void> speak(String id, String text) async {
    speaking.value = id;
    spoken.add(text);
  }

  @override
  Future<void> stopSpeaking() async => speaking.value = null;
}

void main() {
  testWidgets('nói chỉ điền ô nhập; bấm Nghe mới đọc câu trả lời', (
    tester,
  ) async {
    final voice = _FakeVoice();
    final repository = _RecordingChatbotRepository();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          fakeAuthOverride,
          chatbotVoiceProvider.overrideWithValue(voice),
          chatbotRepositoryProvider.overrideWithValue(repository),
        ],
        child: const MaterialApp(home: ChatbotScreen(initialPrompt: ' ')),
      ),
    );
    await tester.pumpAndSettle();
    final before = repository.sent.length;

    await tester.enterText(find.byType(TextField), 'cho hỏi');
    await tester.pump();
    // Có chữ rồi thì micro và nút gửi cùng có mặt.
    expect(find.byTooltip('Gửi tin nhắn'), findsOneWidget);
    await tester.tap(find.byTooltip('Nói để nhập'));
    await tester.pumpAndSettle();
    expect(find.byType(TextField), findsNothing);
    expect(find.text('cho hỏi tôi còn phải trả gì'), findsOneWidget);

    await tester.tap(find.text('Hủy'));
    await tester.pumpAndSettle();
    expect(find.widgetWithText(TextField, 'cho hỏi'), findsOneWidget);

    await tester.tap(find.byTooltip('Nói để nhập'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Xong'));
    await tester.pumpAndSettle();

    expect(
      find.widgetWithText(TextField, 'cho hỏi tôi còn phải trả gì'),
      findsOneWidget,
    );
    expect(repository.sent.length, before);
    expect(voice.spoken, isEmpty);

    await tester.tap(find.byTooltip('Gửi tin nhắn'));
    await tester.pumpAndSettle();
    expect(repository.sent.length, before + 1);
    expect(voice.spoken, isEmpty);
    await tester.tap(find.byTooltip('Nghe câu trả lời').last);
    await tester.pumpAndSettle();
    expect(voice.spoken, hasLength(1));
    expect(find.byTooltip('Dừng đọc câu trả lời'), findsOneWidget);
  });

  testWidgets('chờ cấp quyền thì chưa báo đang nghe; bị chặn thì mở Cài đặt', (
    tester,
  ) async {
    final voice = _FakeVoice()..holdPermission = true;
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          fakeAuthOverride,
          chatbotVoiceProvider.overrideWithValue(voice),
          chatbotRepositoryProvider.overrideWithValue(
            _RecordingChatbotRepository(),
          ),
        ],
        child: const MaterialApp(home: ChatbotScreen(initialPrompt: ' ')),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Nói để nhập'));
    await tester.pump();
    expect(find.byKey(const Key('chatbot-listening')), findsNothing);
    expect(find.textContaining('Đang mở micro'), findsOneWidget);

    voice.done!(KunVoiceIssue.denied);
    await tester.pumpAndSettle();
    expect(find.textContaining('Micro đang bị chặn'), findsOneWidget);
    await tester.tap(find.text('Mở Cài đặt'));
    expect(voice.settingsOpened, 1);
    await tester.pumpAndSettle();

    await tester.tap(find.byTooltip('Nói để nhập'));
    await tester.pump();
    voice.ready!();
    await tester.pump();
    expect(find.byKey(const Key('chatbot-listening')), findsOneWidget);
  });

  testWidgets('gửi xong hạ bàn phím và cuộn theo tin mới nhất', (tester) async {
    tester.view.physicalSize = const Size(390, 640);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          fakeAuthOverride,
          chatbotVoiceProvider.overrideWithValue(_FakeVoice()),
          chatbotRepositoryProvider.overrideWithValue(_LongReplyRepository()),
        ],
        child: const MaterialApp(home: ChatbotScreen(initialPrompt: ' ')),
      ),
    );
    await tester.pumpAndSettle();
    for (final question in ['mấy giờ mở cửa', 'có khám chủ nhật không']) {
      await tester.enterText(find.byType(TextField), question);
      await tester.pump();
      expect(tester.testTextInput.isVisible, isTrue);
      await tester.tap(find.byTooltip('Gửi tin nhắn'));
      await tester.pumpAndSettle();
      expect(tester.testTextInput.isVisible, isFalse);
      final position = tester
          .state<ScrollableState>(
            find
                .descendant(
                  of: find.byType(ListView),
                  matching: find.byType(Scrollable),
                )
                .first,
          )
          .position;
      expect(position.maxScrollExtent, greaterThan(0));
      expect(position.extentAfter, lessThan(1));
    }
  });

  testWidgets('đọc tin cũ thì hiện nút về cuối, có câu trả lời mới thì báo', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 640);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final repository = _WaitingRepository();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          fakeAuthOverride,
          chatbotVoiceProvider.overrideWithValue(_FakeVoice()),
          chatbotRepositoryProvider.overrideWithValue(repository),
        ],
        child: const MaterialApp(home: ChatbotScreen(initialPrompt: ' ')),
      ),
    );
    await tester.pumpAndSettle();
    final jump = find.byKey(const Key('chatbot-jump-latest'));
    Future<void> send(String question) async {
      await tester.enterText(find.byType(TextField), question);
      await tester.pump();
      await tester.tap(find.byTooltip('Gửi tin nhắn'));
      await tester.pump();
    }

    await send('mấy giờ mở cửa');
    repository.answer();
    await tester.pumpAndSettle();
    expect(jump, findsNothing);

    await send('có khám chủ nhật không');
    await tester.pump(const Duration(milliseconds: 400));
    await tester.drag(find.byType(ListView), const Offset(0, 250));
    await tester.pump(const Duration(milliseconds: 400));
    expect(jump, findsOneWidget);
    expect(find.text('Tin mới'), findsNothing);

    repository.answer();
    await tester.pumpAndSettle();
    expect(find.text('Tin mới'), findsOneWidget);
    await tester.tap(jump);
    await tester.pumpAndSettle();
    expect(jump, findsNothing);
  });

  testWidgets('thẻ tài khoản bấm được và có nút xem tất cả', (tester) async {
    final opened = <ChatbotAction>[];
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: ChatbotResultGroups(
            groups: [
              ChatbotResultGroup.fromJson({
                'type': 'records',
                'title': 'Chờ trả (5)',
                'total': 5,
                'limit': 3,
                'items': [
                  {
                    'type': 'record',
                    'id': 'inv-1',
                    'kind': 'invoice',
                    'title': '380.000 đ',
                    'subtitle': 'INV1 · 23/12/2026',
                  },
                ],
              }),
            ],
            disabled: true,
            onAction: opened.add,
          ),
        ),
      ),
    );

    await tester.tap(find.byKey(const Key('chatbot-record-inv-1')));
    await tester.tap(find.text('Xem tất cả 5 mục'));

    expect(opened.map((action) => action.type), ['OPEN_RECORD', 'OPEN_LIST']);
    expect(opened.first.payload, {'kind': 'invoice', 'id': 'inv-1'});
    expect(opened.last.payload, {'kind': 'invoice'});
  });

  testWidgets(
    'thẻ giờ khám: đủ thông tin, xem thêm tại chỗ, giữ bộ lọc khi xem lịch',
    (tester) async {
      // Máy hẹp và chữ lớn: thẻ phải tự xuống dòng, không tràn.
      tester.view.physicalSize = const Size(320, 900);
      tester.view.devicePixelRatio = 1;
      tester.platformDispatcher.textScaleFactorTestValue = 1.6;
      addTearDown(tester.view.reset);
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      Map<String, dynamic> slot(String time, {String doctor = 'doctor-1'}) => {
        'type': 'slot',
        'id': '$doctor-$time',
        'doctorId': doctor,
        'doctorName': doctor == 'doctor-1' ? 'BS Nguyễn An' : 'BS Trần Bình',
        'departmentId': 'tim-mach',
        'departmentName': 'Khoa Tim mạch',
        'date': '2026-12-18',
        'startTime': time,
        'endTime': '${time.substring(0, 2)}:30',
        if (doctor == 'doctor-1') ...{
          'experience': 12,
          'consultationFee': 200000,
        },
      };
      final selected = <ChatbotAction>[];
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              child: ChatbotResultGroups(
                groups: [
                  ChatbotResultGroup.fromJson({
                    'type': 'slots',
                    'title': 'Giờ khám gợi ý',
                    'scopeLabel': 'Khoa Tim mạch · 18/12/2026',
                    'slotMinutes': 30,
                    'total': 6,
                    'limit': 6,
                    // Ba giờ đầu là giờ gần với giờ người khám hỏi, phần sau mới tới giờ sớm hơn.
                    'items': [
                      for (final time in ['14:00', '15:00', '16:00', '13:00'])
                        slot(time),
                      slot('13:00', doctor: 'doctor-2'),
                    ],
                  }),
                ],
                actions: const [
                  ChatbotAction(
                    type: 'START_BOOKING',
                    label: 'Xem thêm giờ khám',
                    payload: {
                      'browseSlots': true,
                      'prefill': {
                        'packageId': 'goi-1',
                        'timePeriod': 'AFTERNOON',
                      },
                    },
                  ),
                ],
                disabled: false,
                onAction: selected.add,
              ),
            ),
          ),
        ),
      );
      // Khoa và ngày chỉ ghi một lần ở đầu nhóm.
      expect(
        find.text('Khoa Tim mạch · 18/12/2026 · Mỗi lượt khám 30 phút'),
        findsOneWidget,
      );
      expect(find.textContaining('Khoa Tim mạch'), findsOneWidget);
      expect(find.text('12 năm kinh nghiệm'), findsOneWidget);
      expect(find.textContaining('Phí khám'), findsOneWidget);
      // Chỉ bác sĩ còn giờ ẩn mới có nút; bấm thì mở ngay trong thẻ, theo thứ tự giờ.
      expect(find.text('13:00'), findsOneWidget);
      await tester.tap(find.text('Xem thêm\n(+1)'));
      await tester.pump();
      expect(find.textContaining('Xem thêm'), findsNothing);
      expect(find.text('13:00'), findsNWidgets(2));
      expect(selected, isEmpty);
      await tester.tap(find.text('13:00').first);
      expect(selected.last.payload['timeSlotId'], 'doctor-1-13:00');
      await tester.tap(find.byKey(const Key('chatbot-slot-doctor-doctor-1')));
      expect(selected.last.payload['prefill'], {
        'packageId': 'goi-1',
        'timePeriod': 'AFTERNOON',
        'departmentId': 'tim-mach',
        'doctorId': 'doctor-1',
        'date': '2026-12-18',
      });
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'nút xem tất cả mở đúng khoa, không ghi số mà màn đích không có',
    (tester) async {
      final opened = <ChatbotAction>[];
      ChatbotResultGroup group(String type, String item, String label) =>
          ChatbotResultGroup.fromJson({
            'type': type,
            'title': type,
            'total': 9,
            'limit': 1,
            'viewAll': {'label': label, 'departmentId': 'khoa-nhi'},
            'items': [
              {'type': item, 'id': '$item-1', 'departmentId': 'khoa-nhi'},
            ],
          });
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              child: ChatbotResultGroups(
                groups: [
                  group('doctors', 'doctor', 'Xem tất cả 9 bác sĩ Khoa nhi'),
                  group(
                    'packages',
                    'package',
                    'Xem tất cả 9 gói khám Khoa nhi',
                  ),
                ],
                disabled: false,
                onAction: opened.add,
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.byKey(const Key('chatbot-view-all-doctors')));
      expect(opened.last.payload, {
        'kind': 'doctor',
        'departmentId': 'khoa-nhi',
      });
      expect(find.text('Xem tất cả gói khám'), findsOneWidget);
    },
  );

  testWidgets('prefills context without sending it automatically', (
    tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          fakeAuthOverride,
          chatbotRepositoryProvider.overrideWithValue(
            _ScreenChatbotRepository(),
          ),
        ],
        child: const MaterialApp(
          home: ChatbotScreen(
            initialPrompt: 'Tôi muốn hỏi về bác sĩ Nguyễn Văn An.',
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(
      find.byKey(const Key('chatbot-context-prefill-notice')),
      findsOneWidget,
    );
    expect(
      find.widgetWithText(TextField, 'Tôi muốn hỏi về bác sĩ Nguyễn Văn An.'),
      findsOneWidget,
    );
    expect(find.text('Tôi đã tìm thấy chuyên khoa phù hợp.'), findsNothing);
  });

  testWidgets('sends a message and renders grounded chatbot results', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(900, 1600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          fakeAuthOverride,
          chatbotRepositoryProvider.overrideWithValue(
            _ScreenChatbotRepository(),
          ),
        ],
        child: const MaterialApp(home: ChatbotScreen()),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('chatbot-ready-dot')), findsOneWidget);
    expect(find.text('Kun giúp gì cho Quý khách?'), findsOneWidget);
    expect(find.text('Tìm khoa theo triệu chứng'), findsOneWidget);
    expect(find.byTooltip('Gửi tin nhắn'), findsNothing);
    await tester.enterText(find.byType(TextField), 'a' * 399);
    await tester.pump();
    expect(find.text('399/500'), findsNothing);
    await tester.enterText(find.byType(TextField), 'a' * 400);
    await tester.pump();
    expect(find.text('400/500'), findsOneWidget);
    await tester.enterText(find.byType(TextField), 'Tìm chuyên khoa tim mạch');
    await tester.pump();
    // Một dòng chữ nằm ngang hàng với micro và nút gửi.
    final textLine = tester.getCenter(find.byType(EditableText)).dy;
    for (final button in ['Nói để nhập', 'Gửi tin nhắn']) {
      expect(
        tester.getCenter(find.byTooltip(button)).dy,
        moreOrLessEquals(textLine, epsilon: 2),
      );
    }
    await tester.tap(find.byTooltip('Gửi tin nhắn'));
    await tester.pumpAndSettle();

    expect(find.text('Tìm chuyên khoa tim mạch'), findsOneWidget);
    expect(find.text('Tôi đã tìm thấy chuyên khoa phù hợp.'), findsOneWidget);
    expect(find.text('Tim mạch'), findsOneWidget);
    expect(find.text('Chọn khoa'), findsOneWidget);
    expect(
      find.text('Không nhập OTP, mật khẩu hoặc thông tin quá nhạy cảm.'),
      findsOneWidget,
    );
  });

  testWidgets('thẻ hiện đủ thông tin có thật và bỏ dòng thiếu', (tester) async {
    final actions = <ChatbotAction>[];
    Widget card(Map<String, dynamic> json) => MaterialApp(
      home: MediaQuery(
        data: const MediaQueryData(textScaler: TextScaler.linear(1.6)),
        child: Scaffold(
          body: SingleChildScrollView(
            child: ChatbotCatalogCard(
              item: ChatbotResultItem.fromJson(json),
              disabled: false,
              onAction: actions.add,
            ),
          ),
        ),
      ),
    );

    await tester.pumpWidget(
      card({
        'type': 'doctor',
        'id': 'd1',
        'fullName': 'Nguyễn Văn An',
        'departmentName': 'Khoa Tim mạch',
        'experience': 12,
        'expertise': ['Tăng huyết áp'],
        'consultationFee': 200000,
        'rating': {'average': 4.8, 'count': 25},
      }),
    );
    expect(find.textContaining('12 năm kinh nghiệm'), findsOneWidget);
    expect(find.textContaining('25 đánh giá'), findsOneWidget);
    expect(find.text('Tăng huyết áp'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await tester.tap(find.text('Xem hồ sơ'));
    expect(actions.last.type, 'OPEN_RECORD');
    expect(actions.last.payload, {'kind': 'doctor', 'id': 'd1'});

    await tester.pumpWidget(
      card({'type': 'doctor', 'id': 'd2', 'fullName': 'Trần Bình'}),
    );
    expect(find.textContaining('đánh giá'), findsNothing);
    expect(find.textContaining('kinh nghiệm'), findsNothing);
    expect(find.textContaining('Phí khám'), findsNothing);

    await tester.pumpWidget(
      card({
        'type': 'article',
        'id': 'a1',
        'name': 'Ngủ đủ giấc',
        'slug': 'ngu-du-giac',
      }),
    );
    await tester.tap(find.text('Tóm tắt'));
    expect(actions.last.type, 'SUMMARIZE_ARTICLE');
    expect(actions.last.payload, {'articleSlug': 'ngu-du-giac'});
  });

  testWidgets('mở từ bài viết thì gửi yêu cầu tóm tắt đúng bài, một lần', (
    tester,
  ) async {
    final repository = _RecordingChatbotRepository();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          fakeAuthOverride,
          chatbotRepositoryProvider.overrideWithValue(repository),
        ],
        child: const MaterialApp(
          home: ChatbotScreen(summarizeSlug: 'bao-ve-tim-mach'),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(repository.sent, hasLength(1));
    expect(repository.sent.single?.type, 'SUMMARIZE_ARTICLE');
    expect(repository.sent.single?.payload['articleSlug'], 'bao-ve-tim-mach');
  });
}
