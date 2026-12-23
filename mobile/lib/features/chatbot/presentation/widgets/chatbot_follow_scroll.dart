import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';

/// Cuộn theo tin mới nhất, trừ khi người dùng đang đọc tin cũ (giống web).
class ChatbotFollowScroll {
  final controller = ScrollController();

  /// Gắn vào tin mới nhất trong danh sách.
  final latestKey = GlobalKey();

  /// Đang theo tin mới nhất; chỉ thôi khi người dùng tự kéo lên đọc tin cũ.
  bool _following = true;
  bool _atBottom = false;

  static const _duration = Duration(milliseconds: 220);

  void dispose() => controller.dispose();

  /// `fromUser`: vừa gửi tin thì luôn cuộn. `showTop`: trả lời dài (danh sách thẻ) thì đưa phần đầu lên để đọc từ đầu
  /// thay vì bị cuốn xuống cuối danh sách.
  void toLatest({required bool fromUser, required bool showTop}) {
    if (!controller.hasClients) return;
    if (fromUser) _following = true;
    if (!_following) return;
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
    _atBottom = true;
    unawaited(
      controller.animateTo(
        controller.position.maxScrollExtent,
        duration: _duration,
        curve: Curves.easeOut,
      ),
    );
  }

  Widget wrap(Widget list) => NotificationListener<UserScrollNotification>(
    onNotification: _onUserScroll,
    child: NotificationListener<ScrollMetricsNotification>(
      onNotification: _onMetricsChanged,
      child: list,
    ),
  );

  /// Người dùng tự kéo: lên trên là muốn đọc tin cũ, về đáy là theo tin mới trở lại.
  bool _onUserScroll(UserScrollNotification notification) {
    if (notification.direction == ScrollDirection.forward) {
      _following = false;
      _atBottom = false;
    } else if (notification.metrics.extentAfter < 64) {
      _following = true;
      _atBottom = true;
    }
    return false;
  }

  /// Bàn phím mở hoặc đóng, tin vừa dựng xong làm chiều cao đổi: đang ở cuối thì giữ nguyên ở cuối.
  bool _onMetricsChanged(ScrollMetricsNotification notification) {
    if (_atBottom && notification.metrics.extentAfter > 0) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!_atBottom || !controller.hasClients) return;
        controller.jumpTo(controller.position.maxScrollExtent);
      });
    }
    return false;
  }
}
