import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:speech_to_text/speech_to_text.dart';

/// Giọng nói trong khung chat: nghe để điền ô nhập và đọc lại câu trả lời. Dùng bộ nhận giọng và bộ đọc cài sẵn
/// trên máy; chỉ chạy khi người dùng bấm, app không lưu âm thanh, máy chủ chỉ nhận chữ người dùng tự gửi.
abstract class KunVoice {
  /// Máy có giọng đọc tiếng Việt không; không có thì ẩn nút "Nghe".
  Future<bool> canSpeak();

  /// Trả về false khi máy không nhận giọng được hoặc người dùng không cấp quyền micro.
  Future<bool> listen({
    required void Function(String text) onText,
    required void Function() onDone,
  });

  Future<void> stopListening();

  Future<void> speak(String text, {required void Function() onDone});

  Future<void> stopSpeaking();
}

const _locale = 'vi-VN';

class DeviceKunVoice implements KunVoice {
  final _speech = SpeechToText();
  final _tts = FlutterTts();
  void Function()? _listenDone;

  @override
  Future<bool> canSpeak() async {
    try {
      return await _tts.isLanguageAvailable(_locale) == true;
    } catch (_) {
      return false;
    }
  }

  @override
  Future<bool> listen({
    required void Function(String text) onText,
    required void Function() onDone,
  }) async {
    _listenDone = onDone;
    try {
      final ready = await _speech.initialize(
        onStatus: (status) {
          if (status == SpeechToText.doneStatus) _listenDone?.call();
        },
        onError: (_) => _listenDone?.call(),
      );
      if (!ready) return false;
      await _speech.listen(
        onResult: (result) => onText(result.recognizedWords),
        listenOptions: SpeechListenOptions(
          localeId: _locale,
          pauseFor: const Duration(seconds: 3),
          listenFor: const Duration(seconds: 30),
        ),
      );
      return true;
    } catch (_) {
      return false;
    }
  }

  @override
  Future<void> stopListening() async {
    _listenDone = null;
    try {
      await _speech.stop();
    } catch (_) {
      // Máy không có bộ nhận giọng: không có gì để dừng.
    }
  }

  @override
  Future<void> speak(String text, {required void Function() onDone}) async {
    try {
      await _tts.setLanguage(_locale);
      _tts.setCompletionHandler(onDone);
      _tts.setErrorHandler((_) => onDone());
      await _tts.speak(text);
    } catch (_) {
      onDone();
    }
  }

  @override
  Future<void> stopSpeaking() async {
    try {
      await _tts.stop();
    } catch (_) {
      // Máy không có bộ đọc: không có gì để dừng.
    }
  }
}

final chatbotVoiceProvider = Provider<KunVoice>((ref) => DeviceKunVoice());
