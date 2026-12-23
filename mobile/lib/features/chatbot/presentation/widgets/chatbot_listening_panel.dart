import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';

/// Thay ô nhập khi đang nghe: sóng chuyển động, chữ nghe được hiện to để dễ kiểm. "Xong" giữ chữ, "Hủy" bỏ đi; không tự gửi.
class ChatbotListeningPanel extends StatelessWidget {
  const ChatbotListeningPanel({
    super.key,
    required this.text,
    required this.onCancel,
    required this.onDone,
  });

  final String text;
  final VoidCallback onCancel;
  final VoidCallback onDone;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context).textTheme;
    return Column(
      key: const Key('chatbot-listening'),
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const ExcludeSemantics(child: _ListeningWave()),
        const SizedBox(height: AppSpacing.xs),
        ConstrainedBox(
          constraints: const BoxConstraints(maxHeight: 120),
          child: SingleChildScrollView(
            reverse: true,
            child: Text(
              text,
              textAlign: TextAlign.center,
              style: theme.titleMedium?.copyWith(
                fontWeight: AppFontWeight.strong,
              ),
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.xxs),
        Text(
          'Đang nghe… Nói xong, Quý khách xem lại rồi bấm gửi.',
          textAlign: TextAlign.center,
          style: theme.bodySmall?.copyWith(
            color: Theme.of(context).colorScheme.onSurfaceVariant,
          ),
        ),
        const SizedBox(height: AppSpacing.xs),
        Wrap(
          alignment: WrapAlignment.center,
          spacing: AppSpacing.xs,
          children: [
            OutlinedButton(
              style: OutlinedButton.styleFrom(
                minimumSize: const Size(96, AppSize.controlHeight),
              ),
              onPressed: onCancel,
              child: const Text('Hủy'),
            ),
            FilledButton(
              style: FilledButton.styleFrom(
                minimumSize: const Size(96, AppSize.controlHeight),
              ),
              onPressed: onDone,
              child: const Text('Xong'),
            ),
          ],
        ),
      ],
    );
  }
}

class _ListeningWave extends StatefulWidget {
  const _ListeningWave();

  @override
  State<_ListeningWave> createState() => _ListeningWaveState();
}

class _ListeningWaveState extends State<_ListeningWave>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1100),
    value: 0.5,
  );

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context) || !AppMotion.ambientEnabled) {
      _controller.stop();
    } else if (!_controller.isAnimating) {
      _controller.repeat();
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => SizedBox(
    height: AppSpacing.xxl,
    child: AnimatedBuilder(
      animation: _controller,
      builder: (context, _) => Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          for (var i = 0; i < 7; i++)
            Container(
              width: AppSpacing.xxs,
              // Mỗi vạch lệch pha một chút để thành sóng.
              height:
                  AppSpacing.xs +
                  AppSpacing.lg *
                      (1 - ((_controller.value + i * 0.27) % 1 * 2 - 1).abs()),
              margin: const EdgeInsets.symmetric(horizontal: AppSpacing.hair),
              decoration: BoxDecoration(
                color: Theme.of(context).colorScheme.primary,
                borderRadius: BorderRadius.circular(AppRadius.pill),
              ),
            ),
        ],
      ),
    ),
  );
}
