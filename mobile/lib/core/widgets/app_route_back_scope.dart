import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

/// Keeps content/detail routes inside the app when they were opened without a
/// previous route (for example from a deep link or a restored process).
class AppRouteBackScope extends StatelessWidget {
  const AppRouteBackScope({
    required this.fallbackLocation,
    required this.child,
    super.key,
  });

  final String fallbackLocation;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return BackButtonListener(
      onBackButtonPressed: () async {
        if (context.canPop()) return false;
        context.go(fallbackLocation);
        return true;
      },
      child: child,
    );
  }
}

/// Nút quay lại ở góc trên bên trái của mọi màn không phải tab gốc: về màn trước, hoặc về [fallbackLocation] khi được mở thẳng.
class AppRouteBackButton extends StatelessWidget {
  const AppRouteBackButton({required this.fallbackLocation, super.key});

  final String fallbackLocation;

  @override
  Widget build(BuildContext context) => IconButton(
    tooltip: 'Quay lại',
    icon: const Icon(Icons.arrow_back_outlined),
    onPressed: () async {
      if (!context.canPop()) return context.go(fallbackLocation);
      // maybePop để màn đang giữ nội dung chưa lưu được hỏi trước khi rời.
      final handled = await Navigator.of(context).maybePop();
      if (!handled && context.mounted) context.pop();
    },
  );
}
