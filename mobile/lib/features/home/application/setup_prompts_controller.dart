import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/errors/swallowed_error.dart';
import 'package:hospital_booking_mobile/core/providers/app_providers.dart';

enum SetupStep { notifications, lock }

/// Hỏi lại cách lần trước ít nhất chừng này. Để ngắn trong giai đoạn phát triển; bản phát hành nên tính theo ngày.
const setupPromptInterval = Duration(minutes: 30);

/// Mỗi thứ hỏi tối đa chừng này lần, sau đó chỉ còn bật trong tab Tài khoản.
const setupPromptMaxAsks = 3;

final setupClockProvider = Provider<DateTime Function()>((ref) => DateTime.now);

/// Lịch hỏi bật thông báo và khóa vân tay trên máy này.
final setupPromptsControllerProvider =
    NotifierProvider<SetupPromptsController, SetupPromptsState>(
      SetupPromptsController.new,
    );

class SetupPromptsState {
  const SetupPromptsState({
    this.isLoaded = false,
    this.lastAskedAt,
    this.asks = const {},
  });

  final bool isLoaded;
  final DateTime? lastAskedAt;
  final Map<SetupStep, int> asks;

  /// Bước cần hỏi lúc [now] trong các bước còn tắt, hoặc null khi chưa đến lượt. Mỗi lần chỉ một bước: bước được hỏi ít
  /// hơn đi trước, bằng nhau thì thông báo trước.
  SetupStep? due(Iterable<SetupStep> missing, DateTime now) {
    if (!isLoaded) return null;
    final last = lastAskedAt;
    if (last != null && now.difference(last) < setupPromptInterval) return null;
    SetupStep? best;
    for (final step in SetupStep.values) {
      if (!missing.contains(step)) continue;
      final count = asks[step] ?? 0;
      if (count >= setupPromptMaxAsks) continue;
      if (best == null || count < (asks[best] ?? 0)) best = step;
    }
    return best;
  }
}

class SetupPromptsController extends Notifier<SetupPromptsState> {
  @override
  SetupPromptsState build() {
    Future<void>.microtask(_load);
    return const SetupPromptsState();
  }

  Future<void> _load() async {
    DateTime? last;
    final asks = <SetupStep, int>{};
    try {
      final preferences = ref.read(appPreferencesProvider);
      last = await preferences.setupPromptsDismissedAt();
      for (final step in SetupStep.values) {
        asks[step] = await preferences.setupPromptAsks(step.name);
      }
    } catch (error) {
      logSwallowedError('setup_prompts_controller', error);
    }
    state = SetupPromptsState(isLoaded: true, lastAskedAt: last, asks: asks);
  }

  /// Ghi ngay khi mở hộp hỏi: đóng kiểu nào cũng tính một lần.
  Future<void> markAsked(SetupStep step) async {
    final now = ref.read(setupClockProvider)();
    final count = (state.asks[step] ?? 0) + 1;
    state = SetupPromptsState(
      isLoaded: true,
      lastAskedAt: now,
      asks: {...state.asks, step: count},
    );
    try {
      final preferences = ref.read(appPreferencesProvider);
      await preferences.dismissSetupPrompts(now);
      await preferences.setSetupPromptAsks(step.name, count);
    } catch (error) {
      logSwallowedError('setup_prompts_controller', error);
    }
  }
}
