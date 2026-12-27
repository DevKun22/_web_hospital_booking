import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/features/home/data/home_search_history_store.dart';

void main() {
  test('giữ năm từ mới nhất, không trùng, bỏ được từng từ', () async {
    final store = MemoryHomeSearchHistoryStore();
    for (final word in ['tim', 'da liễu', 'nhi', 'mắt', 'răng', 'huyết áp']) {
      await store.remember(word);
    }
    await store.remember(' NHI ');
    await store.remember('a');
    expect(await store.read(), ['NHI', 'huyết áp', 'răng', 'mắt', 'da liễu']);

    await store.forget('răng');
    expect(await store.read(), ['NHI', 'huyết áp', 'mắt', 'da liễu']);
  });
}
