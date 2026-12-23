import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/errors/swallowed_error.dart';
import 'package:hospital_booking_mobile/core/providers/app_providers.dart';

/// Bảng hỏi bật thông báo và khóa vân tay chỉ hiện một lần trên mỗi máy; về sau bật trong tab Tài khoản.
final setupPromptsControllerProvider =
    NotifierProvider<SetupPromptsController, SetupPromptsState>(
      SetupPromptsController.new,
    );

class SetupPromptsState {
  const SetupPromptsState({this.isLoaded = false, this.isDone = false});

  final bool isLoaded;
  final bool isDone;
}

class SetupPromptsController extends Notifier<SetupPromptsState> {
  @override
  SetupPromptsState build() {
    Future<void>.microtask(_load);
    return const SetupPromptsState();
  }

  Future<void> _load() async {
    var done = false;
    try {
      done =
          await ref.read(appPreferencesProvider).setupPromptsDismissedAt() !=
          null;
    } catch (error) {
      logSwallowedError('setup_prompts_controller', error);
    }
    state = SetupPromptsState(isLoaded: true, isDone: done);
  }

  Future<void> markDone() async {
    state = const SetupPromptsState(isLoaded: true, isDone: true);
    try {
      await ref
          .read(appPreferencesProvider)
          .dismissSetupPrompts(DateTime.now());
    } catch (error) {
      logSwallowedError('setup_prompts_controller', error);
    }
  }
}
