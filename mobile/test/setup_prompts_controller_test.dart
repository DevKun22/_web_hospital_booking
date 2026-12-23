import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/features/home/application/setup_prompts_controller.dart';

void main() {
  final now = DateTime(2026, 12, 23, 9);

  test('chưa tải xong hoặc mới hỏi thì chưa hỏi', () {
    expect(const SetupPromptsState().due(SetupStep.values, now), isNull);
    final recent = SetupPromptsState(
      isLoaded: true,
      lastAskedAt: now.subtract(const Duration(minutes: 10)),
    );
    expect(recent.due(SetupStep.values, now), isNull);
  });

  test('đến lượt thì hỏi bước còn tắt và được hỏi ít hơn', () {
    const state = SetupPromptsState(
      isLoaded: true,
      asks: {SetupStep.notifications: 1},
    );
    expect(state.due(SetupStep.values, now), SetupStep.lock);
    expect(state.due([SetupStep.notifications], now), SetupStep.notifications);
    expect(state.due(const [], now), isNull);
  });
}
