import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';
import 'package:hospital_booking_mobile/features/chatbot/application/chatbot_controller.dart';
import 'package:hospital_booking_mobile/features/chatbot/domain/chatbot_models.dart';
import 'package:hospital_booking_mobile/features/chatbot/presentation/widgets/chatbot_record_card.dart';
import 'package:hospital_booking_mobile/features/chatbot/presentation/widgets/chatbot_results.dart';

ChatbotAction _ask(String label, [String? question]) => ChatbotAction(
  type: 'ASK_QUESTION',
  label: label,
  payload: {'question': question ?? label},
);

final _capabilities = _ask('Bạn làm được gì?');

/// Khách: bốn lối vào để tìm nơi khám.
final chatbotGuestTiles = [
  (
    Icons.local_hospital_outlined,
    const ChatbotAction(
      type: 'VIEW_DEPARTMENTS',
      label: 'Tìm khoa theo triệu chứng',
    ),
  ),
  (
    Icons.person_outline_outlined,
    const ChatbotAction(type: 'VIEW_DOCTORS', label: 'Tìm bác sĩ'),
  ),
  (
    Icons.health_and_safety_outlined,
    const ChatbotAction(type: 'VIEW_PACKAGES', label: 'Gói khám và giá'),
  ),
  (
    Icons.calendar_month_outlined,
    const ChatbotAction(
      type: 'START_BOOKING',
      label: 'Xem giờ trống',
      payload: {'browseSlots': true},
    ),
  ),
];

/// Đã đăng nhập: việc của mình đứng trước.
final chatbotAccountTiles = [
  (Icons.receipt_long_outlined, _ask('Hóa đơn')),
  (Icons.medication_outlined, _ask('Đơn thuốc')),
  (Icons.description_outlined, _ask('Kết quả khám')),
  (
    Icons.local_hospital_outlined,
    const ChatbotAction(type: 'VIEW_DEPARTMENTS', label: 'Tìm khoa'),
  ),
];

final chatbotGuestChips = [
  _capabilities,
  _ask('Khám trẻ em', 'Khám cho trẻ em thì nên chọn chuyên khoa nào?'),
];

final chatbotAccountChips = [_capabilities, _ask('Lịch hẹn')];

/// Tiêu đề màn mở: nói ngay có bao nhiêu việc đang chờ.
String chatbotHomeTitle(ChatMessage? overview) {
  final waiting = (overview?.results ?? const <ChatbotResultGroup>[]).fold(
    0,
    (sum, group) => sum + group.total,
  );
  return waiting > 0
      ? 'Chào Quý khách, có $waiting việc đang chờ'
      : 'Kun giúp gì cho Quý khách?';
}

/// Màn mở của Kun khi chưa trò chuyện. Đã đăng nhập thì việc đang chờ đứng đầu; khách thì có lời mời đăng nhập và số cấp cứu.
class ChatbotHome extends StatefulWidget {
  const ChatbotHome({
    super.key,
    required this.signedIn,
    required this.loading,
    required this.disabled,
    required this.onAction,
    this.overview,
  });

  final bool signedIn;

  /// Đang tải việc đang chờ.
  final bool loading;
  final bool disabled;
  final ChatMessage? overview;
  final ValueChanged<ChatbotAction> onAction;

  @override
  State<ChatbotHome> createState() => _ChatbotHomeState();
}

class _ChatbotHomeState extends State<ChatbotHome> {
  bool _expanded = false;

  bool get signedIn => widget.signedIn;
  bool get disabled => widget.disabled;
  ChatMessage? get overview => widget.overview;
  ValueChanged<ChatbotAction> get onAction => widget.onAction;

  /// Mỗi nhóm một thẻ đầu để mục hỏi nhanh không bị đẩy khỏi màn; bấm "Xem thêm" thì hiện đủ các nhóm.
  List<Widget> _waiting(List<ChatbotResultGroup> groups) {
    final shown = groups.where((group) => group.items.isNotEmpty).toList();
    final more =
        shown.fold(0, (sum, group) => sum + group.total) - shown.length;
    if (_expanded) {
      return [
        ChatbotResultGroups(
          groups: shown,
          disabled: disabled,
          onAction: onAction,
        ),
      ];
    }
    return [
      for (final group in shown)
        Padding(
          padding: const EdgeInsets.only(bottom: AppSpacing.xs),
          child: ChatbotRecordCard(item: group.items.first, onAction: onAction),
        ),
      if (more > 0)
        Align(
          alignment: Alignment.centerLeft,
          child: TextButton(
            key: const Key('chatbot-home-more'),
            onPressed: () => setState(() => _expanded = true),
            child: Text('Xem thêm $more việc'),
          ),
        ),
      if (shown.isNotEmpty) const SizedBox(height: AppSpacing.xs),
    ];
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final text = Theme.of(context).textTheme;
    // Tiêu đề đã nói có việc đang chờ nên bỏ câu mở đầu trùng ý, giữ phần còn lại như số thông báo chưa đọc.
    final note = overview?.content
        .replaceFirst('Đây là việc đang chờ Quý khách.', '')
        .trim();
    final muted = text.bodyMedium?.copyWith(color: scheme.onSurfaceVariant);
    final tiles = signedIn ? chatbotAccountTiles : chatbotGuestTiles;
    return Column(
      key: const Key('chatbot-home'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          chatbotHomeTitle(overview),
          style: text.titleLarge?.copyWith(fontWeight: AppFontWeight.strong),
        ),
        const SizedBox(height: AppSpacing.xxs),
        if (widget.loading || note == null || note.isNotEmpty)
          Text(
            widget.loading
                ? 'Kun đang xem việc đang chờ…'
                : note ?? 'Chọn một mục hoặc nhập câu hỏi ở ô bên dưới.',
            style: muted,
          ),
        const SizedBox(height: AppSpacing.md),
        if (overview != null) ..._waiting(overview!.results),
        if (overview != null) ...[
          Text(
            'Hỏi nhanh',
            style: text.labelLarge?.copyWith(fontWeight: AppFontWeight.strong),
          ),
          const SizedBox(height: AppSpacing.xs),
        ],
        for (var i = 0; i < tiles.length; i += 2)
          Padding(
            padding: const EdgeInsets.only(bottom: AppSpacing.xs),
            child: IntrinsicHeight(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Expanded(child: _tile(context, tiles[i])),
                  const SizedBox(width: AppSpacing.xs),
                  Expanded(child: _tile(context, tiles[i + 1])),
                ],
              ),
            ),
          ),
        Wrap(
          spacing: AppSpacing.xs,
          children: [
            for (final action
                in signedIn ? chatbotAccountChips : chatbotGuestChips)
              ActionChip(
                shape: const StadiumBorder(),
                label: Text(action.label),
                onPressed: disabled ? null : () => onAction(action),
              ),
          ],
        ),
        if (!signedIn) ...[
          const SizedBox(height: AppSpacing.xs),
          _HomeCard(
            icon: Icons.login_outlined,
            label: 'Đăng nhập để xem lịch hẹn, hóa đơn của mình',
            trailing: true,
            onTap: () => onAction(
              const ChatbotAction(type: 'LOGIN_REQUIRED', label: 'Đăng nhập'),
            ),
          ),
        ],
        const SizedBox(height: AppSpacing.xs),
        Align(
          alignment: Alignment.centerLeft,
          child: TextButton.icon(
            key: const Key('chatbot-home-emergency'),
            style: TextButton.styleFrom(foregroundColor: scheme.error),
            onPressed: () => onAction(
              const ChatbotAction(
                type: 'EMERGENCY_ADVICE',
                label: 'Gọi 115',
                payload: {'phone': '115'},
              ),
            ),
            icon: const Icon(Icons.call_outlined),
            label: const Text('Trường hợp cấp cứu, gọi 115'),
          ),
        ),
      ],
    );
  }

  Widget _tile(BuildContext context, (IconData, ChatbotAction) tile) =>
      _HomeCard(
        icon: tile.$1,
        label: tile.$2.label,
        onTap: disabled ? null : () => onAction(tile.$2),
      );
}

class _HomeCard extends StatelessWidget {
  const _HomeCard({
    required this.icon,
    required this.label,
    required this.onTap,
    this.trailing = false,
  });

  final IconData icon;
  final String label;
  final bool trailing;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Material(
      color: scheme.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppRadius.md),
        side: BorderSide(color: scheme.outlineVariant),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: AppSize.fieldHeight),
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.sm),
            child: Row(
              children: [
                Icon(icon, size: AppIconSize.md, color: scheme.primary),
                const SizedBox(width: AppSpacing.xs),
                Expanded(
                  child: Text(
                    label,
                    style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                      fontWeight: AppFontWeight.medium,
                    ),
                  ),
                ),
                if (trailing)
                  Icon(
                    Icons.chevron_right_outlined,
                    size: AppIconSize.md,
                    color: scheme.onSurfaceVariant,
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
