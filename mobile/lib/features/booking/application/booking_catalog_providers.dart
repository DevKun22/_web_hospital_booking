import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/formatters/vietnam_time.dart';
import 'package:hospital_booking_mobile/core/network/connection_status.dart';
import 'package:hospital_booking_mobile/core/providers/app_providers.dart';
import 'package:hospital_booking_mobile/features/booking/data/booking_catalog_repository.dart';
import 'package:hospital_booking_mobile/features/catalog/domain/catalog_entities.dart';

final bookingCatalogRepositoryProvider = Provider<BookingCatalogRepository>(
  (ref) => BookingCatalogRepository(ref.watch(authDioProvider)),
);

final doctorDetailProvider = FutureProvider.autoDispose
    .family<CatalogDoctor, String>(
      (ref, doctorId) => reloadOnReconnect(
        ref,
        () => ref.watch(bookingCatalogRepositoryProvider).fetchDoctor(doctorId),
      ),
    );

/// Ngày còn giờ trống trong phạm vi mở đặt lịch, dùng để đánh dấu trên lịch tháng.
final doctorAvailableDatesProvider = FutureProvider.autoDispose
    .family<Map<String, int>, String>((ref, doctorId) {
      final today = vietnamToday();
      final from = DateTime(today.year, today.month, today.day);
      final openDays =
          ref.watch(bookingOpenDaysProvider).value ?? bookingWindowDays;
      final to = from.add(Duration(days: openDays - 1));
      return reloadOnReconnect(
        ref,
        () => ref
            .watch(bookingCatalogRepositoryProvider)
            .fetchAvailableDates(
              doctorId: doctorId,
              from: formatApiDate(from),
              to: formatApiDate(to),
            ),
      );
    });

/// Giới hạn ngày chọn ở app khi chưa tải cấu hình. Máy chủ áp dụng giới hạn thực tế.
const bookingWindowDays = 60;

/// Số ngày cơ sở đang mở đặt trực tuyến (tính cả hôm nay).
final bookingOpenDaysProvider = FutureProvider.autoDispose<int>(
  (ref) => reloadOnReconnect(
    ref,
    () => ref.watch(bookingCatalogRepositoryProvider).fetchOpenDays(),
  ),
);
