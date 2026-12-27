import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/network/connection_status.dart';
import 'package:hospital_booking_mobile/features/home/application/home_content_controller.dart';
import 'package:hospital_booking_mobile/features/home/domain/home_search_result.dart';

/// Tìm trên máy chủ bằng cùng quy tắc với web: không phân biệt dấu, tìm trong toàn bộ danh mục. Kèm loại thì chỉ tìm trong loại đó.
final homeSearchProvider = FutureProvider.autoDispose
    .family<HomeSearchResults, (String, HomeSearchKind?)>(
      (ref, query) => reloadOnReconnect(
        ref,
        () =>
            ref.watch(homeRepositoryProvider).search(query.$1, kind: query.$2),
      ),
    );
