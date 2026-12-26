import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'helpers/fake_auth_controller.dart';
import 'package:hospital_booking_mobile/features/chatbot/presentation/widgets/chatbot_home.dart';
import 'package:hospital_booking_mobile/features/chatbot/application/chatbot_controller.dart';
import 'package:hospital_booking_mobile/features/chatbot/data/chatbot_repository.dart';
import 'package:hospital_booking_mobile/features/chatbot/domain/chatbot_models.dart';
import 'package:hospital_booking_mobile/features/chatbot/presentation/widgets/chatbot_follow_ups.dart';
import 'package:hospital_booking_mobile/features/chatbot/presentation/widgets/chatbot_messages.dart';

class _RecordingRepository extends ChatbotRepository {
  _RecordingRepository() : super(Dio(), Dio());

  String? lastMessage;
  ChatbotAction? lastAction;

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
  }) async {
    lastMessage = message;
    lastAction = action;
    return const ChatbotResponse(
      sessionId: 'session-1',
      source: ChatbotSource.ai,
      reply: 'Gói Tổng Quát gồm xét nghiệm máu và siêu âm.',
      intent: 'GENERAL_HOSPITAL_INFO',
      state: 'BOOKING_GUIDE',
      nextStep: 'END',
      confidence: 0.9,
      draft: ChatBookingDraft(
        focus: ChatFocus(type: 'package', id: 'p1', name: 'Gói Tổng Quát'),
      ),
      results: [],
      suggestedActions: [
        ChatbotAction(type: 'VIEW_PACKAGE', label: 'Chọn gói này'),
      ],
      sources: [ChatbotSourceRef(id: 's1', title: 'Gói Tổng Quát')],
    );
  }
}

void main() {
  sourceReviewTests();
  test('đọc nguồn, chủ đề và câu hỏi của nút hỏi thêm từ phản hồi', () {
    final response = ChatbotResponse.fromJson({
      'sessionId': 's',
      'reply': 'ok',
      'draft': {
        'focus': {
          'type': 'doctor',
          'id': 'd1',
          'name': 'BS An',
          'departmentId': 'k1',
        },
      },
      'suggestedActions': [
        {
          'type': 'ASK_QUESTION',
          'label': 'Gói này gồm gì?',
          'payload': {'question': '  Gói Tổng Quát gồm những gì?  '},
        },
        {
          'type': 'ASK_QUESTION',
          'label': 'Rỗng',
          'payload': {'question': ' '},
        },
      ],
      'sources': [
        {'id': 'a', 'title': 'Hồ sơ BS An', 'url': '/bac-si/an'},
        {'id': 'b', 'title': ''},
      ],
    });
    expect(response.draft.focus?.id, 'd1');
    expect(response.draft.focus?.departmentId, 'k1');
    expect(
      response.suggestedActions[0].question,
      'Gói Tổng Quát gồm những gì?',
    );
    expect(response.suggestedActions[1].question, isNull);
    expect(response.sources.single.title, 'Hồ sơ BS An');
    // Chủ đề đi theo bản nháp gửi lại cho máy chủ; loại chủ đề lạ bị bỏ.
    expect(response.draft.toJson()['focus'], containsPair('id', 'd1'));
    expect(
      ChatFocus.tryParse({'type': 'hacker', 'id': 'x', 'name': 'y'}),
      isNull,
    );
  });

  test(
    'nút hỏi thêm gửi câu đầy đủ, hiện nhãn ngắn và gắn gợi ý vào tin trả lời',
    () async {
      final repository = _RecordingRepository();
      final container = ProviderContainer(
        overrides: [
          chatbotRepositoryProvider.overrideWithValue(repository),
          fakeAuthOverride,
        ],
      );
      addTearDown(container.dispose);
      final controller = container.read(chatbotControllerProvider.notifier);
      for (var i = 0; i < 100; i++) {
        if (container.read(chatbotControllerProvider).availability ==
            ChatbotAvailability.ready) {
          break;
        }
        await Future<void>.delayed(const Duration(milliseconds: 2));
      }

      final sent = await controller.sendAction(
        const ChatbotAction(
          type: 'ASK_QUESTION',
          label: 'Gói này gồm gì?',
          payload: {'question': 'Gói Tổng Quát gồm những hạng mục nào?'},
        ),
      );
      expect(sent, isTrue);
      expect(repository.lastMessage, 'Gói Tổng Quát gồm những hạng mục nào?');
      expect(repository.lastAction, isNull);

      final state = container.read(chatbotControllerProvider);
      expect(state.messages[1].role, ChatMessageRole.user);
      expect(state.messages[1].content, 'Gói này gồm gì?');
      expect(state.messages.last.actions.single.type, 'VIEW_PACKAGE');
      expect(state.messages.last.sources.single.title, 'Gói Tổng Quát');
      expect(state.draft?.focus?.name, 'Gói Tổng Quát');
    },
  );

  test(
    'màn mở có câu hỏi trợ lý làm được gì cho cả khách và người đã đăng nhập',
    () {
      expect(const ChatbotState().isHome, isTrue);
      expect(chatbotGuestChips.first.question, 'Bạn làm được gì?');
      expect(chatbotAccountChips.first.question, 'Bạn làm được gì?');
    },
  );

  testWidgets('màn mở: việc đang chờ đứng đầu, không vỡ khi chữ rất lớn', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(360, 740);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final picked = <ChatbotAction>[];
    final overview = ChatMessage(
      id: 'overview',
      role: ChatMessageRole.assistant,
      content: 'Đây là việc đang chờ Quý khách.',
      isOverview: true,
      results: [
        ChatbotResultGroup.fromJson({
          'type': 'records',
          'title': 'Chờ trả (1)',
          'total': 1,
          'limit': 3,
          'items': [
            {
              'type': 'record',
              'id': 'inv-1',
              'kind': 'invoice',
              'title': '100.000 đ',
              'subtitle': 'INV1 · 23/12/2026',
              'statusLabel': 'Chờ trả',
              'tone': 'TODO',
            },
          ],
        }),
        ChatbotResultGroup.fromJson({
          'type': 'records',
          'title': 'Đơn thuốc chờ cấp (2)',
          'total': 2,
          'limit': 3,
          'items': [
            for (final id in ['don-1', 'don-2'])
              {
                'type': 'record',
                'id': id,
                'kind': 'prescription',
                'title': 'Đơn thuốc ngày 23/12/2026',
                'subtitle': 'MÃ-$id',
                'statusLabel': 'Chờ cấp',
                'tone': 'TODO',
              },
          ],
        }),
      ],
    );
    for (final signedIn in [true, false]) {
      await tester.pumpWidget(
        MaterialApp(
          home: MediaQuery(
            data: const MediaQueryData(
              size: Size(360, 740),
              textScaler: TextScaler.linear(2),
            ),
            child: Scaffold(
              body: SingleChildScrollView(
                child: ChatbotHome(
                  signedIn: signedIn,
                  loading: false,
                  disabled: false,
                  overview: signedIn ? overview : null,
                  onAction: picked.add,
                ),
              ),
            ),
          ),
        ),
      );
      expect(tester.takeException(), isNull);
      if (signedIn) {
        expect(find.text('Chào Quý khách, có 3 việc đang chờ'), findsOneWidget);
        expect(find.text('Đây là việc đang chờ Quý khách.'), findsNothing);
        // Mỗi nhóm một thẻ, phần còn lại nằm sau "Xem thêm".
        expect(find.text('Chờ cấp'), findsOneWidget);
        expect(find.text('MÃ-don-2'), findsNothing);
        await tester.ensureVisible(find.text('Xem thêm 1 việc'));
        await tester.tap(find.text('Xem thêm 1 việc'));
        await tester.pump();
        expect(tester.takeException(), isNull);
        expect(find.text('MÃ-don-2'), findsOneWidget);
        await tester.ensureVisible(
          find.byKey(const Key('chatbot-record-inv-1')),
        );
        await tester.tap(find.byKey(const Key('chatbot-record-inv-1')));
        expect(picked.single.type, 'OPEN_RECORD');
      }
    }
    expect(
      find.text('Đăng nhập để xem lịch hẹn, hóa đơn của mình'),
      findsOneWidget,
    );
  });

  testWidgets(
    'chỉ tin mới nhất hiện gợi ý; bấm gợi ý gọi onAction; nguồn hiện dạng thẻ',
    (tester) async {
      ChatbotAction? picked;
      const message = ChatMessage(
        id: 'assistant-1',
        role: ChatMessageRole.assistant,
        content: 'Câu trả lời',
        actions: [
          ChatbotAction(type: 'START_BOOKING', label: 'Đặt lịch ngay'),
          ChatbotAction(type: 'EMERGENCY_ADVICE', label: 'Bị lọc'),
        ],
        sources: [ChatbotSourceRef(id: 's', title: 'Hồ sơ BS An')],
      );

      Widget host({required bool latest}) => MaterialApp(
        home: Scaffold(
          body: ChatbotMessageBubble(
            message: message,
            disabled: false,
            isLatest: latest,
            onAction: (action) => picked = action,
          ),
        ),
      );

      await tester.pumpWidget(ProviderScope(child: host(latest: false)));
      expect(find.text('Đặt lịch ngay'), findsNothing);
      expect(find.text('Hồ sơ BS An'), findsOneWidget);

      await tester.pumpWidget(ProviderScope(child: host(latest: true)));
      expect(find.text('Bị lọc'), findsNothing);
      await tester.tap(find.text('Đặt lịch ngay'));
      expect(picked?.type, 'START_BOOKING');
    },
  );

  test('gợi ý trùng với thẻ kết quả đang hiện thì bị bỏ', () {
    final visible = visibleChatbotActions(
      const [
        ChatbotAction(type: 'VIEW_DOCTOR', label: 'Chọn bác sĩ'),
        ChatbotAction(type: 'CHANGE_DATE', label: 'Xem ngày khác'),
      ],
      const [
        ChatbotResultGroup(
          type: 'doctors',
          title: 'Bác sĩ',
          items: [],
          total: 0,
          limit: 4,
        ),
      ],
    );
    expect(visible.map((action) => action.type), ['CHANGE_DATE']);
  });
}

void sourceReviewTests() {
  test('dòng kiểm chứng của nguồn tính theo giờ Việt Nam', () {
    expect(
      ChatbotSourceRef.fromJson({
        'id': 'a',
        'title': 'Khoa tim mạch',
        'reviewedBy': 'TS.BS Trần Minh',
        'updatedAt': '2026-11-11T20:00:00.000Z',
      }).reviewLine,
      'Duyệt bởi TS.BS Trần Minh · cập nhật 12/11/2026',
    );
    expect(
      ChatbotSourceRef.fromJson({
        'id': 'b',
        'title': 'Bài viết',
        'updatedAt': '2026-11-12T03:00:00.000Z',
      }).reviewLine,
      'Cập nhật 12/11/2026',
    );
    expect(
      ChatbotSourceRef.fromJson({'id': 'c', 'title': 'Câu hỏi'}).reviewLine,
      isNull,
    );
  });

  test(
    'V2: đọc thẻ lịch hẹn cá nhân, mã vết; nút gọi cấp cứu chỉ hiện khi có số',
    () {
      final response = ChatbotResponse.fromJson({
        'sessionId': 's2',
        'traceId': 't1',
        'source': 'SYSTEM',
        'reply': 'Bạn muốn hủy lịch này?',
        'intent': 'APPOINTMENT_CANCEL',
        'state': 'AWAITING_CONFIRMATION',
        'nextStep': 'CONFIRM_ACTION',
        'confidence': 0.9,
        'draft': {},
        'results': [
          {
            'type': 'appointments',
            'title': 'Lịch sẽ hủy',
            'total': 1,
            'limit': 5,
            'items': [
              {
                'type': 'appointment',
                'id': 'a1',
                'bookingCode': 'BK20261124000001',
                'date': '2026-11-30',
                'startTime': '09:00',
                'endTime': '09:30',
                'status': 'CONFIRMED',
                'doctorName': 'BS. An',
                'departmentName': 'Tim mạch',
                'canCancel': true,
              },
            ],
          },
        ],
        'suggestedActions': [
          {
            'type': 'CONFIRM_CANCEL_APPOINTMENT',
            'label': 'Xác nhận hủy lịch',
            'payload': {'nonce': 'n1'},
          },
          {
            'type': 'EMERGENCY_ADVICE',
            'label': 'Gọi 115',
            'payload': {'phone': '115'},
          },
          {
            'type': 'EMERGENCY_ADVICE',
            'label': 'Đến cơ sở gần nhất',
            'payload': {},
          },
        ],
      });
      expect(response.traceId, 't1');
      final item = response.results.single.items.single;
      expect(item.type, ChatbotResultType.appointment);
      expect(item.displayName, 'BK20261124000001');
      expect(item.canCancel, isTrue);
      // Thẻ lịch hẹn có nút mở thẳng chi tiết lịch trong app (không gửi vòng qua máy chủ).
      expect(item.action?.type, 'VIEW_APPOINTMENT');
      expect(item.action?.payload['appointmentId'], item.id);
      final visible = visibleChatbotActions(
        response.suggestedActions,
        response.results,
      );
      expect(visible.map((action) => action.label), [
        'Xác nhận hủy lịch',
        'Gọi 115',
      ]);
    },
  );
}
