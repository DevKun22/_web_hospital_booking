import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/widgets/app_toast.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/chatbot/application/chatbot_voice.dart';

/// Nút "Nghe" cho câu trả lời của Kun và bài viết. Nút luôn hiện; máy thiếu giọng tiếng Việt thì bấm vào mới báo.
/// Màn chứa nút lo việc ngừng đọc khi rời đi, vì nút có thể bị cuộn khuất trong lúc đang đọc.
class KunListenButton extends ConsumerWidget {
  const KunListenButton({
    required this.id,
    required this.text,
    this.article = false,
    super.key,
  });

  final String id;
  final String text;

  /// Nút có viền ở đầu bài viết; mặc định là nút chữ dưới câu trả lời.
  final bool article;

  Future<void> _toggle(BuildContext context, KunVoice voice) async {
    final stop = voice.speaking.value == id;
    await voice.stopListening();
    await voice.stopSpeaking();
    if (stop) return;
    final ready = await voice.canSpeak();
    if (!context.mounted) return;
    if (ready) {
      unawaited(voice.speak(id, text));
      return;
    }
    showAppToast(
      context,
      'Điện thoại chưa có giọng đọc tiếng Việt. Quý khách cài thêm trong phần Chuyển văn bản sang lời nói của máy nhé.',
      tone: AppStatusTone.warning,
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final voice = ref.watch(chatbotVoiceProvider);
    return ValueListenableBuilder(
      valueListenable: voice.speaking,
      builder: (context, current, _) {
        final active = current == id;
        void onPressed() => unawaited(_toggle(context, voice));
        final icon = Icon(
          active ? Icons.stop_circle_outlined : Icons.volume_up_outlined,
        );
        if (article) {
          return OutlinedButton.icon(
            onPressed: onPressed,
            icon: icon,
            label: Text(active ? 'Dừng đọc' : 'Nghe bài này'),
          );
        }
        return TextButton.icon(
          onPressed: onPressed,
          // Thẳng lề trái với chữ của câu trả lời.
          style: TextButton.styleFrom(
            padding: const EdgeInsets.only(right: AppSpacing.sm),
          ),
          icon: icon,
          label: Text(active ? 'Dừng' : 'Nghe'),
        );
      },
    );
  }
}
