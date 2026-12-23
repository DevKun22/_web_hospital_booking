import 'dart:async';

import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';

/// Nút "Thử lại"; khi máy chủ yêu cầu chờ thì khóa và đếm ngược đúng số giây đó.
class AppRetryButton extends StatefulWidget {
  const AppRetryButton({required this.onPressed, this.waitSeconds, super.key});

  final VoidCallback onPressed;
  final int? waitSeconds;

  @override
  State<AppRetryButton> createState() => _AppRetryButtonState();
}

class _AppRetryButtonState extends State<AppRetryButton> {
  Timer? _timer;
  int _left = 0;

  @override
  void initState() {
    super.initState();
    _start();
  }

  @override
  void didUpdateWidget(AppRetryButton oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.waitSeconds != widget.waitSeconds) _start();
  }

  void _start() {
    _timer?.cancel();
    _left = widget.waitSeconds ?? 0;
    if (_left <= 0) return;
    _timer = Timer.periodic(const Duration(seconds: 1), (timer) {
      setState(() => _left--);
      if (_left <= 0) timer.cancel();
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AppPrimaryButton(
    icon: Icons.refresh_outlined,
    label: _left > 0 ? 'Thử lại ($_left)' : 'Thử lại',
    onPressed: _left > 0 ? null : widget.onPressed,
  );
}
