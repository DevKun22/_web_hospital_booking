import 'package:shared_preferences/shared_preferences.dart';

/// Các từ khóa vừa tìm, chỉ lưu trên máy: mới nhất đứng đầu, tối đa năm từ (cùng quy tắc với web).
abstract interface class HomeSearchHistoryStore {
  Future<List<String>> read();
  Future<void> remember(String keyword);
  Future<void> forget(String keyword);
  Future<void> clear();
}

const _maxItems = 5;

/// Đưa từ khóa lên đầu, bỏ bản trùng không phân biệt hoa thường; từ dưới hai chữ thì không lưu.
List<String> _withKeyword(List<String> current, String keyword) {
  final value = keyword.trim();
  if (value.length < 2) return current;
  return [
    value,
    ...current.where((item) => item.toLowerCase() != value.toLowerCase()),
  ].take(_maxItems).toList();
}

class SharedHomeSearchHistoryStore implements HomeSearchHistoryStore {
  SharedHomeSearchHistoryStore({SharedPreferencesAsync? preferences})
    : _preferences = preferences ?? SharedPreferencesAsync();

  static const _storageKey = 'home_search_keywords';

  /// Bản trước lưu các mục đã mở; dọn khỏi máy ở lần đọc đầu.
  static const _oldKey = 'home_search_history_v1';
  final SharedPreferencesAsync _preferences;

  @override
  Future<List<String>> read() async {
    await _preferences.remove(_oldKey);
    return await _preferences.getStringList(_storageKey) ?? const [];
  }

  @override
  Future<void> remember(String keyword) async =>
      _write(_withKeyword(await read(), keyword));

  @override
  Future<void> forget(String keyword) async =>
      _write((await read()).where((item) => item != keyword).toList());

  @override
  Future<void> clear() async {
    await _preferences.remove(_oldKey);
    await _preferences.remove(_storageKey);
  }

  Future<void> _write(List<String> items) =>
      _preferences.setStringList(_storageKey, items);
}

class MemoryHomeSearchHistoryStore implements HomeSearchHistoryStore {
  MemoryHomeSearchHistoryStore([this.entries = const []]);

  List<String> entries;

  @override
  Future<List<String>> read() async => entries;

  @override
  Future<void> remember(String keyword) async =>
      entries = _withKeyword(entries, keyword);

  @override
  Future<void> forget(String keyword) async =>
      entries = entries.where((item) => item != keyword).toList();

  @override
  Future<void> clear() async => entries = const [];
}
