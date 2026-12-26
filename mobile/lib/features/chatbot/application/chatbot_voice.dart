import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:speech_to_text/speech_to_text.dart';

/// Vì sao lượt nghe kết thúc mà không có chữ nào.
enum KunVoiceIssue { denied, unsupported, nothingHeard, failed }

/// Giọng nói: nghe để điền ô nhập của Kun, đọc câu trả lời và bài viết. Dùng bộ nhận giọng và bộ đọc cài sẵn
/// trên máy; chỉ chạy khi người dùng bấm, app không lưu âm thanh, máy chủ chỉ nhận chữ người dùng tự gửi.
abstract class KunVoice {
  /// Nội dung đang được đọc, null khi im lặng. Mỗi lúc chỉ đọc một thứ, mọi nút "Nghe" cùng theo giá trị này.
  ValueListenable<String?> get speaking;

  /// Máy có giọng đọc tiếng Việt không. Gọi sớm khi mở màn để lúc bấm "Nghe" máy đọc được ngay.
  Future<bool> canSpeak();

  /// `onReady` chạy khi micro đã mở thật (sau khi được cấp quyền). `onDone` kèm lý do nếu không nghe được gì.
  Future<void> listen({
    required void Function() onReady,
    required void Function(String text) onText,
    required void Function(KunVoiceIssue? issue) onDone,
  });

  /// Mở trang cài đặt của app để cấp lại quyền micro.
  Future<bool> openSettings();

  Future<void> stopListening();

  Future<void> speak(String id, String text);

  Future<void> stopSpeaking();
}

const _locale = 'vi-VN';
const _settingsChannel = MethodChannel('dev.ngoloi.devkuncare/settings');

/// Chọn giọng có sẵn trên máy và phản hồi nhanh nhất: giọng cần mạng phải tải âm thanh về mới đọc được.
/// Máy chỉ có giọng cần mạng thì trả null để dùng giọng mặc định.
Map<String, String>? pickLocalVoice(Iterable<Object?> voices) {
  const speeds = ['very low', 'low', 'normal', 'high', 'very high'];
  int rank(Map<Object?, Object?> voice) {
    final index = speeds.indexOf('${voice['latency']}');
    return index < 0 ? speeds.length : index;
  }

  final local =
      voices
          .whereType<Map<Object?, Object?>>()
          .where(
            (voice) =>
                '${voice['locale']}'.toLowerCase() == _locale.toLowerCase() &&
                '${voice['network_required']}' != '1' &&
                !'${voice['features']}'.contains('notInstalled'),
          )
          .toList()
        ..sort((a, b) => rank(a).compareTo(rank(b)));
  if (local.isEmpty) return null;
  return {
    'name': '${local.first['name']}',
    'locale': '${local.first['locale']}',
  };
}

/// Tách câu trả lời thành từng câu để máy đọc ngay câu đầu, không phải chuẩn bị cả đoạn.
/// Chỉ tách sau chữ thường nên "BS. Minh" hay "TP. Hồ Chí Minh" không bị ngắt giữa chừng.
List<String> splitForSpeech(String text) => text
    .split(RegExp(r'\n+|(?<=[\p{Ll})][.!?…])\s+', unicode: true))
    .map((part) => part.trim())
    .where((part) => part.contains(RegExp(r'[\p{L}\p{N}]', unicode: true)))
    .toList(growable: false);

class _VoiceSession {
  _VoiceSession(this.onReady, this.onText, this.onDone);

  final void Function() onReady;
  final void Function(String text) onText;
  final void Function(KunVoiceIssue? issue) onDone;
  bool heard = false;
}

class DeviceKunVoice implements KunVoice {
  final _speech = SpeechToText();
  final _tts = FlutterTts();
  _VoiceSession? _session;
  Future<void>? _prepared;
  final _speaking = ValueNotifier<String?>(null);
  int _speakVersion = 0;

  @override
  ValueListenable<String?> get speaking => _speaking;

  @override
  Future<bool> canSpeak() async {
    try {
      if (await _tts.isLanguageAvailable(_locale) != true) return false;
      // Chọn giọng sẵn khi mở khung chat để lúc bấm "Nghe" máy đọc được ngay.
      await _prepare();
      return true;
    } catch (_) {
      return false;
    }
  }

  Future<void> _prepare() => _prepared ??= () async {
    final voices = await _tts.getVoices;
    final voice = pickLocalVoice(voices is List ? voices : const []);
    if (voice == null || await _tts.setVoice(voice) != 1) {
      await _tts.setLanguage(_locale);
    }
    // 1: các câu nối tiếp nhau thay vì câu sau cắt câu trước.
    await _tts.setQueueMode(1);
  }();

  @override
  Future<void> listen({
    required void Function() onReady,
    required void Function(String text) onText,
    required void Function(KunVoiceIssue? issue) onDone,
  }) async {
    final session = _VoiceSession(onReady, onText, onDone);
    _session = session;
    try {
      // Lần đầu bấm micro, máy hỏi quyền ngay trong bước này.
      final ready = await _speech.initialize(
        onStatus: (status) {
          if (status == SpeechToText.listeningStatus) _session?.onReady();
          if (status == SpeechToText.doneStatus) _finish(_session, null);
        },
        onError: (error) => _finish(_session, switch (error.errorMsg) {
          'error_permission' => KunVoiceIssue.denied,
          'error_no_match' ||
          'error_speech_timeout' => KunVoiceIssue.nothingHeard,
          _ => KunVoiceIssue.failed,
        }),
      );
      // Người dùng đã hủy trong lúc máy hỏi quyền: không mở micro nữa.
      if (_session != session) return;
      if (!ready) {
        _finish(
          session,
          await _speech.hasPermission
              ? KunVoiceIssue.unsupported
              : KunVoiceIssue.denied,
        );
        return;
      }
      await _speech.listen(
        onResult: (result) {
          if (_session != session || result.recognizedWords.isEmpty) return;
          session.heard = true;
          onText(result.recognizedWords);
        },
        listenOptions: SpeechListenOptions(
          localeId: _locale,
          pauseFor: const Duration(seconds: 3),
          listenFor: const Duration(seconds: 30),
        ),
      );
    } catch (_) {
      _finish(session, KunVoiceIssue.failed);
    }
  }

  void _finish(_VoiceSession? session, KunVoiceIssue? issue) {
    if (session == null || _session != session) return;
    _session = null;
    session.onDone(session.heard ? null : issue ?? KunVoiceIssue.nothingHeard);
  }

  @override
  Future<bool> openSettings() async {
    try {
      return await _settingsChannel.invokeMethod<bool>('openAppSettings') ??
          false;
    } on PlatformException {
      return false;
    } on MissingPluginException {
      return false;
    }
  }

  @override
  Future<void> stopListening() async {
    _session = null;
    try {
      await _speech.stop();
    } catch (_) {
      // Máy không có bộ nhận giọng: không có gì để dừng.
    }
  }

  @override
  Future<void> speak(String id, String text) async {
    final version = ++_speakVersion;
    _speaking.value = id;
    final parts = splitForSpeech(text);
    var left = parts.length;
    void finish() {
      if (version != _speakVersion) return;
      _speakVersion++;
      _speaking.value = null;
    }

    if (parts.isEmpty) return finish();
    try {
      await _prepare();
      _tts.setCompletionHandler(() {
        if (version == _speakVersion && --left == 0) finish();
      });
      _tts.setErrorHandler((_) {
        if (version != _speakVersion) return;
        // Bộ đọc hỏng: bỏ các câu còn chờ và chọn lại giọng ở lần sau.
        _prepared = null;
        unawaited(_tts.stop());
        finish();
      });
      for (final part in parts) {
        if (version != _speakVersion) return;
        await _tts.speak(part);
      }
    } catch (_) {
      _prepared = null;
      finish();
    }
  }

  @override
  Future<void> stopSpeaking() async {
    final version = ++_speakVersion;
    try {
      await _tts.stop();
    } catch (_) {
      // Máy không có bộ đọc: không có gì để dừng.
    }
    // Đổi trạng thái sau lệnh dừng: hàm này được gọi cả lúc màn hình đang đóng. Đã đọc nội dung khác thì giữ nguyên.
    if (version == _speakVersion) _speaking.value = null;
  }
}

final chatbotVoiceProvider = Provider<KunVoice>((ref) => DeviceKunVoice());
