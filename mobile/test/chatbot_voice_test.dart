import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/features/chatbot/application/chatbot_voice.dart';

Map<String, String> _voice(String name, String network, String latency) => {
  'name': name,
  'locale': 'vi-VN',
  'network_required': network,
  'latency': latency,
  'features': '',
};

void main() {
  test('chọn giọng tiếng Việt có sẵn trên máy, bỏ giọng phải tải qua mạng', () {
    expect(
      pickLocalVoice([
        _voice('mang', '1', 'very low'),
        _voice('cham', '0', 'high'),
        _voice('nhanh', '0', 'low'),
        {..._voice('chua-tai', '0', 'very low'), 'features': 'notInstalled'},
        {..._voice('anh', '0', 'very low'), 'locale': 'en-US'},
      ]),
      {'name': 'nhanh', 'locale': 'vi-VN'},
    );
    expect(pickLocalVoice([_voice('mang', '1', 'low')]), isNull);
  });

  test('tách từng câu, không ngắt ở chức danh viết tắt', () {
    expect(
      splitForSpeech(
        'Bạn có 1 lịch với BS. Trần Minh. Nhớ đến sớm nhé!\n\n- Mang theo thẻ',
      ),
      [
        'Bạn có 1 lịch với BS. Trần Minh.',
        'Nhớ đến sớm nhé!',
        '- Mang theo thẻ',
      ],
    );
  });

  testWidgets('đọc nối tiếp từng câu, báo xong sau câu cuối; dừng thì im', (
    tester,
  ) async {
    const channel = MethodChannel('flutter_tts');
    final messenger = tester.binding.defaultBinaryMessenger;
    final calls = <MethodCall>[];
    messenger.setMockMethodCallHandler(channel, (call) async {
      calls.add(call);
      return switch (call.method) {
        'isLanguageAvailable' => true,
        'getVoices' => [_voice('nhanh', '0', 'low')],
        _ => 1,
      };
    });
    addTearDown(() => messenger.setMockMethodCallHandler(channel, null));
    Future<void> complete() => messenger.handlePlatformMessage(
      'flutter_tts',
      const StandardMethodCodec().encodeMethodCall(
        const MethodCall('speak.onComplete', true),
      ),
      (_) {},
    );

    final voice = DeviceKunVoice();
    expect(await voice.canSpeak(), isTrue);
    await voice.speak('bai-1', 'Câu một. Câu hai.');
    expect(calls.where((c) => c.method == 'speak'), hasLength(2));
    expect(calls.where((c) => c.method == 'setVoice'), hasLength(1));
    await complete();
    expect(voice.speaking.value, 'bai-1');
    await complete();
    expect(voice.speaking.value, isNull);

    await voice.speak('bai-1', 'Câu một.');
    await voice.stopSpeaking();
    expect(voice.speaking.value, isNull);

    // Chuyển sang đọc nội dung khác: lệnh dừng của nội dung cũ về muộn không tắt nội dung mới.
    await voice.speak('bai-1', 'Câu một.');
    final stopping = voice.stopSpeaking();
    await voice.speak('bai-2', 'Câu hai.');
    await stopping;
    expect(voice.speaking.value, 'bai-2');
  });
}
