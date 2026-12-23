import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/kun_mark.dart';
import 'package:hospital_booking_mobile/core/widgets/app_dialogs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/app/navigation/booking_navigation.dart';
import 'package:hospital_booking_mobile/features/support/application/support_action_launcher.dart';
import 'package:hospital_booking_mobile/features/chatbot/application/chatbot_controller.dart';
import 'package:hospital_booking_mobile/features/chatbot/domain/chatbot_models.dart';
import 'package:hospital_booking_mobile/features/chatbot/application/chatbot_voice.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_controller.dart';

import 'package:hospital_booking_mobile/features/chatbot/presentation/widgets/chatbot_composer.dart';
import 'package:hospital_booking_mobile/features/chatbot/presentation/widgets/chatbot_home.dart';
import 'package:hospital_booking_mobile/features/chatbot/presentation/widgets/chatbot_messages.dart';
import 'package:hospital_booking_mobile/features/chatbot/presentation/widgets/chatbot_selection_strip.dart';

enum _MicStatus { idle, starting, listening }

class ChatbotScreen extends ConsumerStatefulWidget {
  const ChatbotScreen({super.key, this.initialPrompt, this.summarizeSlug});

  final String? initialPrompt;

  /// Mở từ một bài viết: nhờ Kun tóm tắt đúng bài đó ngay khi trợ lý sẵn sàng.
  final String? summarizeSlug;

  @override
  ConsumerState<ChatbotScreen> createState() => _ChatbotScreenState();
}

class _ChatbotScreenState extends ConsumerState<ChatbotScreen> {
  late final TextEditingController _inputController;
  final _scrollController = ScrollController();
  final _latestMessageKey = GlobalKey();
  late bool _showPrefillNotice;
  bool _summaryRequested = false;
  late final KunVoice _voice;
  late final AppLifecycleListener _lifecycle;
  bool _canSpeak = false;
  _MicStatus _mic = _MicStatus.idle;

  /// Đang theo tin mới nhất; chỉ thôi khi người dùng tự kéo lên đọc tin cũ.
  bool _following = true;
  bool _atBottom = false;

  /// Chữ đã gõ trước khi bấm micro: lời nói nối vào sau, "Hủy" trả lại đúng phần này.
  String _typedText = '';
  String? _speakingId;

  @override
  void initState() {
    super.initState();
    _voice = ref.read(chatbotVoiceProvider);
    // Ra khỏi app thì tắt micro và ngừng đọc.
    _lifecycle = AppLifecycleListener(onPause: _stopVoice);
    unawaited(
      _voice.canSpeak().then((value) {
        if (mounted && value) setState(() => _canSpeak = true);
      }),
    );
    final prompt = widget.initialPrompt?.trim();
    _inputController = TextEditingController(
      text: prompt?.isNotEmpty == true ? prompt : null,
    );
    _showPrefillNotice = prompt?.isNotEmpty == true;
    final slug = widget.summarizeSlug?.trim();
    if (prompt?.isNotEmpty != true && slug?.isNotEmpty != true) {
      var overviewRequested = false;
      ref.listenManual(
        chatbotControllerProvider.select((value) => value.canSend),
        (_, canSend) {
          if (!canSend || overviewRequested || !_signedIn) return;
          overviewRequested = true;
          Future<void>.microtask(() {
            if (!mounted) return;
            ref.read(chatbotControllerProvider.notifier).showAccountOverview();
          });
        },
        fireImmediately: true,
      );
    }
    if (slug != null && slug.isNotEmpty) {
      ref.listenManual(
        chatbotControllerProvider.select((value) => value.canSend),
        (_, canSend) {
          if (!canSend || _summaryRequested) return;
          _summaryRequested = true;
          // Gửi sau khi dựng xong khung hình: không đổi trạng thái giữa lúc đang build.
          Future<void>.microtask(() {
            if (!mounted) return;
            ref
                .read(chatbotControllerProvider.notifier)
                .sendAction(
                  ChatbotAction(
                    type: 'SUMMARIZE_ARTICLE',
                    label: 'Tóm tắt bài viết này giúp mình',
                    payload: {'articleSlug': slug},
                  ),
                );
          });
        },
        fireImmediately: true,
      );
    }
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    unawaited(_voice.stopListening());
    unawaited(_voice.stopSpeaking());
    _inputController.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  bool get _signedIn => ref.read(authControllerProvider).user != null;

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(chatbotControllerProvider);
    final controller = ref.read(chatbotControllerProvider.notifier);
    final signedIn = ref.watch(
      authControllerProvider.select((auth) => auth.user != null),
    );
    ref.listen(
      chatbotControllerProvider.select(
        (value) => (value.messages.length, value.isSending),
      ),
      (_, _) => _scrollToLatest(),
    );

    return Scaffold(
      appBar: AppBar(
        automaticallyImplyLeading: false,
        title: Row(
          children: [
            const KunMark(size: 28),
            const SizedBox(width: AppSpacing.xs),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('Trợ lý Kun'),
                  Row(
                    children: [
                      if (state.availability == ChatbotAvailability.ready) ...[
                        Semantics(
                          label: 'Đang sẵn sàng',
                          child: Container(
                            key: const Key('chatbot-ready-dot'),
                            width: AppSpacing.xs,
                            height: AppSpacing.xs,
                            decoration: BoxDecoration(
                              color: context.colors.success,
                              shape: BoxShape.circle,
                            ),
                          ),
                        ),
                        const SizedBox(width: AppSpacing.xxs),
                      ],
                      Flexible(
                        child: Text(
                          'Trợ lý ảo, không thay bác sĩ',
                          overflow: TextOverflow.ellipsis,
                          style: Theme.of(context).textTheme.bodySmall,
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
        actions: [
          IconButton(
            tooltip: 'Xóa cuộc trò chuyện và bắt đầu lại',
            onPressed: state.isSending ? null : _confirmReset,
            icon: const Icon(Icons.refresh_outlined),
          ),
          const SizedBox(width: AppSpacing.xs),
        ],
      ),
      body: SafeArea(
        child: Column(
          children: [
            ChatbotAvailabilityBar(state: state),
            if (state.flowStatus != null && !state.isHome)
              ChatbotSelectionStrip(
                status: state.flowStatus!,
                summary: state.summary,
              ),
            Expanded(
              child: state.isHome
                  ? SingleChildScrollView(
                      padding: const EdgeInsets.all(AppSpacing.md),
                      child: ChatbotHome(
                        signedIn: signedIn,
                        loading: state.isSending,
                        disabled: !state.canSend,
                        overview: state.messages.length > 1
                            ? state.messages.last
                            : null,
                        onAction: _sendAction,
                      ),
                    )
                  : NotificationListener<UserScrollNotification>(
                      onNotification: _onUserScroll,
                      child: NotificationListener<ScrollMetricsNotification>(
                        onNotification: _onMetricsChanged,
                        child: ListView.builder(
                          controller: _scrollController,
                          padding: const EdgeInsets.fromLTRB(
                            AppSpacing.md,
                            AppSpacing.md,
                            AppSpacing.md,
                            AppSpacing.lg,
                          ),
                          itemCount:
                              state.messages.length + (state.isSending ? 1 : 0),
                          itemBuilder: (context, index) {
                            if (index == state.messages.length) {
                              return const ChatbotTypingIndicator();
                            }
                            final message = state.messages[index];
                            return Padding(
                              key: index == state.messages.length - 1
                                  ? _latestMessageKey
                                  : null,
                              padding: const EdgeInsets.only(
                                bottom: AppSpacing.sm,
                              ),
                              child: ChatbotMessageBubble(
                                message: message,
                                disabled: !state.canSend,
                                isLatest:
                                    index == state.messages.length - 1 &&
                                    !state.isSending,
                                onAction: _sendAction,
                                onRate: _rate,
                                speaking: _speakingId == message.id,
                                onSpeak:
                                    _canSpeak &&
                                        message.id != 'welcome' &&
                                        message.role != ChatMessageRole.user
                                    ? () => _toggleSpeak(message)
                                    : null,
                              ),
                            );
                          },
                        ),
                      ),
                    ),
            ),
            if (_showPrefillNotice)
              Container(
                key: const Key('chatbot-context-prefill-notice'),
                width: double.infinity,
                margin: const EdgeInsets.fromLTRB(
                  AppSpacing.md,
                  0,
                  AppSpacing.md,
                  AppSpacing.xs,
                ),
                padding: const EdgeInsets.symmetric(
                  horizontal: AppSpacing.sm,
                  vertical: AppSpacing.xs,
                ),
                decoration: BoxDecoration(
                  color: Theme.of(context).colorScheme.primaryContainer,
                  borderRadius: BorderRadius.circular(AppRadius.md),
                ),
                child: Row(
                  children: [
                    Icon(
                      Icons.edit_note_outlined,
                      size: 19,
                      color: Theme.of(context).colorScheme.primary,
                    ),
                    const SizedBox(width: AppSpacing.xs),
                    const Expanded(
                      child: Text(
                        'Đã điền câu hỏi theo nội dung Quý khách vừa xem. Quý khách có thể chỉnh sửa trước khi gửi.',
                      ),
                    ),
                  ],
                ),
              ),
            ChatbotComposer(
              starting: _mic == _MicStatus.starting,
              listening: _mic == _MicStatus.listening,
              onMic: _startListening,
              onVoiceDone: _stopVoice,
              onVoiceCancel: () {
                _stopVoice();
                _setInput(_typedText);
              },
              state: state,
              inputController: _inputController,
              onSend: _sendText,
              onRetry: state.lastFailedRequest == null
                  ? null
                  : controller.retryLast,
              onDismissError: controller.dismissError,
            ),
          ],
        ),
      ),
    );
  }

  void _stopVoice() {
    unawaited(_voice.stopListening());
    unawaited(_voice.stopSpeaking());
    if (mounted) {
      setState(() {
        _mic = _MicStatus.idle;
        _speakingId = null;
      });
    }
  }

  void _setInput(String text) => _inputController.value = TextEditingValue(
    text: text,
    selection: TextSelection.collapsed(offset: text.length),
  );

  Future<void> _startListening() async {
    _stopVoice();
    // Hạ bàn phím để thấy màn nghe; nghe xong cũng không tự bật lại.
    FocusManager.instance.primaryFocus?.unfocus();
    _typedText = _inputController.text;
    setState(() => _mic = _MicStatus.starting);
    await _voice.listen(
      onReady: () {
        if (mounted && _mic == _MicStatus.starting) {
          setState(() => _mic = _MicStatus.listening);
        }
      },
      // Chỉ điền vào ô nhập: người dùng xem lại rồi tự bấm gửi.
      onText: (text) {
        if (!mounted || _mic == _MicStatus.idle) return;
        final full = [
          _typedText.trimRight(),
          text,
        ].where((part) => part.isNotEmpty).join(' ');
        _setInput(full.characters.take(chatbotMaxMessageLength).toString());
      },
      onDone: (issue) {
        if (!mounted) return;
        setState(() => _mic = _MicStatus.idle);
        if (issue != null) _showVoiceIssue(issue);
      },
    );
  }

  void _showVoiceIssue(KunVoiceIssue issue) {
    final denied = issue == KunVoiceIssue.denied;
    showAppToast(
      context,
      switch (issue) {
        KunVoiceIssue.denied =>
          'Micro đang bị chặn. Quý khách cho phép Micro trong Cài đặt rồi bấm lại, hoặc gõ câu hỏi.',
        KunVoiceIssue.unsupported =>
          'Điện thoại này chưa nhận được giọng nói. Quý khách gõ câu hỏi nhé.',
        KunVoiceIssue.nothingHeard =>
          'Kun chưa nghe thấy gì. Quý khách bấm micro và nói lại nhé.',
        KunVoiceIssue.failed =>
          'Chưa nghe được. Quý khách thử lại hoặc gõ câu hỏi nhé.',
      },
      tone: AppStatusTone.warning,
      actionLabel: denied ? 'Mở Cài đặt' : null,
      onAction: denied ? () => unawaited(_voice.openSettings()) : null,
    );
  }

  Future<void> _toggleSpeak(ChatMessage message) async {
    final stop = _speakingId == message.id;
    _stopVoice();
    if (stop) return;
    setState(() => _speakingId = message.id);
    // Chỉ đọc phần chữ trả lời, không đọc các thẻ có mã, số tiền từng khoản hay tên bác sĩ.
    await _voice.speak(
      message.content.replaceAll('•', ''),
      onDone: () {
        if (mounted && _speakingId == message.id) {
          setState(() => _speakingId = null);
        }
      },
    );
  }

  Future<void> _sendText() async {
    _stopVoice();
    final value = _inputController.text.trim();
    final state = ref.read(chatbotControllerProvider);
    if (value.isEmpty ||
        value.length > chatbotMaxMessageLength ||
        !state.canSend) {
      return;
    }
    FocusManager.instance.primaryFocus?.unfocus();
    _inputController.clear();
    if (_showPrefillNotice) {
      setState(() => _showPrefillNotice = false);
    }
    await ref.read(chatbotControllerProvider.notifier).sendMessage(value);
  }

  Future<void> _rate(String messageId, ChatbotFeedback value) async {
    final sent = await ref
        .read(chatbotControllerProvider.notifier)
        .rateMessage(messageId, value);
    if (!sent && mounted) {
      showAppToast(
        context,
        'Chưa gửi được đánh giá. Quý khách thử lại sau nhé.',
        tone: AppStatusTone.danger,
      );
    }
  }

  Future<void> _sendAction(ChatbotAction action) async {
    FocusManager.instance.primaryFocus?.unfocus();
    // Nút gọi cấp cứu (115, số của cơ sở): mở trình gọi điện ngay, không chờ máy chủ.
    if (action.type == 'EMERGENCY_ADVICE') {
      final phone = action.payload['phone']?.toString().trim();
      if (phone != null && phone.isNotEmpty) {
        unawaited(
          ref.read(supportActionLauncherProvider).openPhoneDialer(phone),
        );
        return;
      }
    }
    // Nút chỉ để chuyển trang thì chuyển ngay, không gửi vòng qua máy chủ (giống web).
    // /appointments là một tab của StatefulShellRoute: phải `go` (chuyển tab), KHÔNG `push` — push một nhánh của
    // thanh tab chồng lên màn trợ lý dựng ra vỏ tab thứ hai có thân trống (màn trắng, thấy trên máy thật).
    // Khách thì AuthGate của tab hiện lời mời đăng nhập rồi quay lại đúng tab.
    if (action.type == 'LOGIN_REQUIRED' ||
        action.type == 'LOOKUP_APPOINTMENT') {
      context.go('/appointments');
      return;
    }
    if (action.type == 'VIEW_APPOINTMENT') {
      final id = action.payload['appointmentId']?.toString();
      if (id != null && id.isNotEmpty) {
        unawaited(context.push('/appointments/${Uri.encodeComponent(id)}'));
      }
      return;
    }
    // Thẻ và nút "Xem tất cả" mở màn ngay trên máy, không hỏi lại máy chủ.
    if (action.type == 'OPEN_RECORD' || action.type == 'OPEN_LIST') {
      _openAccount(action);
      return;
    }
    if (action.type == 'CONTACT_STAFF') {
      unawaited(context.push('/support'));
      return;
    }
    // Đặt lịch với lựa chọn điền sẵn: mở form ngay (giống web), không phụ thuộc máy chủ chatbot đang bận hay lỗi.
    if (action.type == 'START_BOOKING') {
      openBookingFromCurrentRoute(
        context,
        _bookingLocation(action, ref.read(chatbotControllerProvider).draft),
      );
      return;
    }
    final succeeded = await ref
        .read(chatbotControllerProvider.notifier)
        .sendAction(action);
    if (!succeeded || !mounted) return;

    if (action.type == 'VIEW_PACKAGE') {
      final slug = action.payload['packageSlug']?.toString().trim();
      final packageId = action.payload['packageId']?.toString().trim();
      if (slug?.isNotEmpty == true) {
        unawaited(context.push('/packages/${Uri.encodeComponent(slug!)}'));
      } else if (packageId?.isNotEmpty == true) {
        openBookingFromCurrentRoute(
          context,
          '/booking?packageId=${Uri.encodeQueryComponent(packageId!)}&origin=chatbot',
        );
      }
    }
  }

  void _openAccount(ChatbotAction action) {
    final kind = action.payload['kind']?.toString();
    final id = Uri.encodeComponent(action.payload['id']?.toString() ?? '');
    final single = action.type == 'OPEN_RECORD';
    // Lịch hẹn dạng danh sách là một tab: phải chuyển tab thay vì chồng màn.
    if (kind == 'appointment' && !single) {
      context.go('/appointments');
      return;
    }
    final base = switch (kind) {
      'appointment' => '/appointments',
      'invoice' => '/invoices',
      'prescription' => '/prescriptions',
      'medical_record' => '/medical-records',
      'notification' => '/notifications',
      'department' => '/departments',
      'package' => '/packages',
      'doctor' => '/doctors',
      _ => null,
    };
    if (base == null) return;
    final departmentId = action.payload['departmentId']?.toString();
    final path = single && kind != 'notification'
        ? '$base/$id'
        : departmentId == null
        ? base
        : '$base?departmentId=${Uri.encodeQueryComponent(departmentId)}';
    unawaited(context.push(path));
  }

  Future<void> _confirmReset() async {
    final state = ref.read(chatbotControllerProvider);
    if (state.messages.length <= 1) {
      ref.read(chatbotControllerProvider.notifier).resetConversation();
      return;
    }
    final confirmed = await showAppConfirmDialog(
      context,
      title: 'Bắt đầu cuộc trò chuyện mới?',
      message:
          'Nội dung hiện tại chỉ lưu trong phiên này và sẽ được xóa khỏi màn hình.',
      confirmLabel: 'Tạo cuộc trò chuyện mới',
      cancelLabel: 'Tiếp tục trò chuyện',
    );
    if (confirmed && mounted) {
      ref.read(chatbotControllerProvider.notifier).resetConversation();
    }
  }

  /// Có tin mới thì cuộn theo, trừ khi người dùng đang đọc tin cũ (giống web).
  void _scrollToLatest() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || !_scrollController.hasClients) return;
      final state = ref.read(chatbotControllerProvider);
      if (state.isHome) return;
      final last = state.messages.last;
      if (last.role == ChatMessageRole.user) _following = true;
      if (!_following) return;
      final target = _latestMessageKey.currentContext;
      // Trả lời dài (danh sách thẻ): đưa đầu câu trả lời lên để người dùng
      // đọc từ đầu thay vì bị cuốn xuống cuối danh sách.
      if (!state.isSending &&
          last.role != ChatMessageRole.user &&
          last.results.isNotEmpty &&
          target != null) {
        _atBottom = false;
        unawaited(
          Scrollable.ensureVisible(
            target,
            duration: const Duration(milliseconds: 220),
            curve: Curves.easeOut,
            alignment: 0,
          ),
        );
        return;
      }
      _atBottom = true;
      unawaited(
        _scrollController.animateTo(
          _scrollController.position.maxScrollExtent,
          duration: const Duration(milliseconds: 220),
          curve: Curves.easeOut,
        ),
      );
    });
  }

  /// Người dùng tự kéo: lên trên là muốn đọc tin cũ, về đáy là theo tin mới trở lại.
  bool _onUserScroll(UserScrollNotification notification) {
    if (notification.direction == ScrollDirection.forward) {
      _following = false;
      _atBottom = false;
    } else if (notification.metrics.extentAfter < 64) {
      _following = true;
      _atBottom = true;
    }
    return false;
  }

  /// Bàn phím mở hoặc đóng, tin vừa dựng xong làm chiều cao đổi: đang ở cuối thì giữ nguyên ở cuối.
  bool _onMetricsChanged(ScrollMetricsNotification notification) {
    if (_atBottom && notification.metrics.extentAfter > 0) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted || !_atBottom || !_scrollController.hasClients) return;
        _scrollController.jumpTo(_scrollController.position.maxScrollExtent);
      });
    }
    return false;
  }
}

String _bookingLocation(ChatbotAction action, ChatBookingDraft? draft) {
  final browseSlots = action.payload['browseSlots'] == true;
  final prefill = action.payload['prefill'];
  final values = prefill is Map
      ? Map<String, dynamic>.from(prefill)
      : const <String, dynamic>{};
  String? value(String key, String? fallback) {
    final raw = values[key];
    if (raw is String && raw.trim().isNotEmpty) return raw;
    return browseSlots ? null : fallback;
  }

  final doctorId = value('doctorId', draft?.doctorId);
  final date = value('date', draft?.date);
  final slotId = browseSlots ? null : value('timeSlotId', draft?.timeSlotId);
  final continueKun =
      !browseSlots &&
      values['timeSlotId'] == slotId &&
      doctorId != null &&
      date != null &&
      slotId != null;

  return Uri(
    path: '/booking',
    queryParameters: {
      'departmentId': ?value('departmentId', draft?.departmentId),
      'packageId': ?value('packageId', draft?.packageId),
      'doctorId': ?doctorId,
      'date': ?date,
      'timeSlotId': ?slotId,
      if (continueKun) 'continueKun': '1',
      if (browseSlots) 'browseSlots': '1',
      if (browseSlots) 'timePeriod': ?value('timePeriod', null),
      'origin': 'chatbot',
    },
  ).toString();
}
