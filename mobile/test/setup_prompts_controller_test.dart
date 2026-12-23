import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/core/providers/app_providers.dart';
import 'package:hospital_booking_mobile/core/storage/app_preferences.dart';
import 'package:hospital_booking_mobile/features/home/application/setup_prompts_controller.dart';

Future<SetupPromptsState> _loaded(ProviderContainer container) async {
  container.read(setupPromptsControllerProvider);
  for (var i = 0; i < 50; i += 1) {
    final state = container.read(setupPromptsControllerProvider);
    if (state.isLoaded) return state;
    await Future<void>.delayed(const Duration(milliseconds: 2));
  }
  fail('setup prompts did not load');
}

void main() {
  test('chưa hỏi thì isDone = false, hỏi rồi thì nhớ mãi', () async {
    final preferences = MemoryAppPreferences();
    final container = ProviderContainer(
      overrides: [appPreferencesProvider.overrideWithValue(preferences)],
    );
    addTearDown(container.dispose);

    expect((await _loaded(container)).isDone, isFalse);

    await container.read(setupPromptsControllerProvider.notifier).markDone();
    expect(container.read(setupPromptsControllerProvider).isDone, isTrue);
    expect(preferences.setupPromptsDismissed, isNotNull);
  });

  test('lần bỏ qua từ lâu cũng không hỏi lại', () async {
    final preferences = MemoryAppPreferences()
      ..setupPromptsDismissed = DateTime.now().subtract(
        const Duration(days: 90),
      );
    final container = ProviderContainer(
      overrides: [appPreferencesProvider.overrideWithValue(preferences)],
    );
    addTearDown(container.dispose);

    expect((await _loaded(container)).isDone, isTrue);
  });
}
