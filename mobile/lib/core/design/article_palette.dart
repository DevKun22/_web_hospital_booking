import 'package:flutter/material.dart';

/// Màu chữ, tô nền và bảng trong bài viết, trùng với website (`frontend/app/globals.css`).
/// Chọn sẵn để luôn dễ đọc ở nền sáng và nền tối; dấu lạ trả về null.
abstract final class ArticlePalette {
  static const _text = {
    'c-xanh': (light: Color(0xFF1D4ED8), dark: Color(0xFF93C5FD)),
    'c-la': (light: Color(0xFF166534), dark: Color(0xFF86EFAC)),
    'c-cam': (light: Color(0xFF9A3412), dark: Color(0xFFFDBA74)),
    'c-do': (light: Color(0xFFB91C1C), dark: Color(0xFFFCA5A5)),
  };
  static const _highlight = {
    'n-vang': (light: Color(0xFFFEF3C7), dark: Color(0xFF4A3A0C)),
    'n-xanh': (light: Color(0xFFDBEAFE), dark: Color(0xFF1C3A63)),
    'n-la': (light: Color(0xFFDCFCE7), dark: Color(0xFF12402A)),
    'n-do': (light: Color(0xFFFEE2E2), dark: Color(0xFF571D1D)),
  };
  static const _tableHead = (light: Color(0xFF0C4A6E), dark: Color(0xFF11304F));
  static const onTableHead = Color(0xFFFFFFFF);

  static Color? text(String tag, Brightness brightness) =>
      _pick(_text[tag], brightness);
  static Color? highlight(String tag, Brightness brightness) =>
      _pick(_highlight[tag], brightness);
  static Color tableHead(Brightness brightness) =>
      _pick(_tableHead, brightness)!;

  static Color? _pick(
    ({Color light, Color dark})? color,
    Brightness brightness,
  ) => brightness == Brightness.dark ? color?.dark : color?.light;
}
