import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/design/app_design_tokens.dart';

enum _JumpButton { hidden, arrow, newMessage }

/// Cuộn theo tin mới nhất, trừ khi người dùng đang đọc tin cũ (giống web).
class ChatbotFollowScroll {
  final controller = ScrollController();

  /// Gắn vào tin mới nhất trong danh sách.
  final latestKey = GlobalKey();

  /// Đang theo tin mới nhất; chỉ thôi khi người dùng tự kéo lên đọc tin cũ.
  bool _following = true;
  bool _atBottom = false;

  /// Có câu trả lời mới trong lúc đang đọc tin cũ.
  bool _unread = false;
  final _jump = ValueNotifier(_JumpButton.hidden);

  static const _duration = Duration(milliseconds: 220);

  void dispose() {
    controller.dispose();
    _jump.dispose();
  }

  /// Cuộc trò chuyện mới: quên vị trí đang đọc của cuộc cũ.
  void reset() {
    _following = true;
    _atBottom = false;
    _unread = false;
    _jump.value = _JumpButton.hidden;
  }

  /// `fromUser`: vừa gửi tin thì luôn cuộn. `showTop`: trả lời dài (danh sách thẻ) thì đưa phần đầu lên để đọc từ đầu
  /// thay vì bị cuốn xuống cuối danh sách.
  /// `answered`: Kun vừa trả lời xong, đang đọc tin cũ thì báo có tin mới thay vì cuộn.
  void toLatest({
    required bool fromUser,
    required bool showTop,
    required bool answered,
  }) {
    if (!controller.hasClients) return;
    if (fromUser) _following = true;
    if (!_following) {
      if (answered) _unread = true;
      _updateJump(controller.position);
      return;
    }
    final target = latestKey.currentContext;
    if (showTop && target != null) {
      _atBottom = false;
      unawaited(
        Scrollable.ensureVisible(
          target,
          duration: _duration,
          curve: Curves.easeOut,
          alignment: 0,
        ),
      );
      return;
    }
    _toEnd();
  }

  void _toEnd() {
    if (!controller.hasClients) return;
    _following = true;
    _atBottom = true;
    _unread = false;
    _jump.value = _JumpButton.hidden;
    unawaited(
      controller.animateTo(
        controller.position.maxScrollExtent,
        duration: _duration,
        curve: Curves.easeOut,
      ),
    );
  }

  /// Bọc danh sách tin: theo dõi việc cuộn và đặt nút về tin mới nhất ngay trên ô nhập.
  Widget wrap(Widget list) => Stack(
    children: [
      Positioned.fill(
        child: NotificationListener<ScrollNotification>(
          onNotification: (notification) {
            if (notification is UserScrollNotification) {
              _onUserScroll(notification);
            }
            _updateJump(notification.metrics);
            return false;
          },
          child: NotificationListener<ScrollMetricsNotification>(
            onNotification: _onMetricsChanged,
            child: list,
          ),
        ),
      ),
      Positioned(
        left: 0,
        right: 0,
        bottom: AppSpacing.sm,
        child: Center(
          heightFactor: 1,
          child: ValueListenableBuilder(
            valueListenable: _jump,
            builder: (context, jump, _) => _JumpToLatest(jump, onTap: _toEnd),
          ),
        ),
      ),
    ],
  );

  /// Đang tự cuộn xuống cuối (`_atBottom`) thì không chớp nút.
  void _updateJump(ScrollMetrics metrics) {
    final away = metrics.extentAfter >= 64 && !_atBottom;
    if (!away) _unread = false;
    _jump.value = !away
        ? _JumpButton.hidden
        : _unread
        ? _JumpButton.newMessage
        : _JumpButton.arrow;
  }

  /// Người dùng tự kéo: lên trên là muốn đọc tin cũ, về đáy là theo tin mới trở lại.
  void _onUserScroll(UserScrollNotification notification) {
    if (notification.direction == ScrollDirection.forward) {
      _following = false;
      _atBottom = false;
    } else if (notification.metrics.extentAfter < 64) {
      _following = true;
      _atBottom = true;
    }
  }

  /// Bàn phím mở hoặc đóng, tin vừa dựng xong làm chiều cao đổi: đang ở cuối thì giữ nguyên ở cuối.
  bool _onMetricsChanged(ScrollMetricsNotification notification) {
    if (_atBottom && notification.metrics.extentAfter > 0) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!_atBottom || !controller.hasClients) return;
        controller.jumpTo(controller.position.maxScrollExtent);
      });
    }
    _updateJump(notification.metrics);
    return false;
  }
}

class _JumpToLatest extends StatelessWidget {
  const _JumpToLatest(this.jump, {required this.onTap});

  final _JumpButton jump;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final isNew = jump == _JumpButton.newMessage;
    return AnimatedSwitcher(
      duration: AppMotion.responsive(context, AppMotion.standard),
      child: jump == _JumpButton.hidden
          ? const SizedBox.shrink()
          : Semantics(
              key: ValueKey(jump),
              button: true,
              label: isNew
                  ? 'Tin mới, cuộn xuống tin mới nhất'
                  : 'Cuộn xuống tin mới nhất',
              excludeSemantics: true,
              onTap: onTap,
              child: Material(
                color: isNew ? colors.primary : colors.surface,
                elevation: 2,
                shape: StadiumBorder(side: BorderSide(color: colors.primary)),
                clipBehavior: Clip.antiAlias,
                child: InkWell(
                  key: const Key('chatbot-jump-latest'),
                  onTap: onTap,
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(
                      minWidth: 48,
                      minHeight: 48,
                    ),
                    child: Padding(
                      padding: EdgeInsets.symmetric(
                        horizontal: isNew ? AppSpacing.md : 0,
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Icon(
                            Icons.arrow_downward_outlined,
                            size: 22,
                            color: isNew ? colors.onPrimary : colors.primary,
                          ),
                          if (isNew) ...[
                            const SizedBox(width: AppSpacing.xs),
                            Text(
                              'Tin mới',
                              style: Theme.of(context).textTheme.labelLarge
                                  ?.copyWith(color: colors.onPrimary),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
    );
  }
}
