import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/network/connection_status.dart';
import 'package:hospital_booking_mobile/core/paging/catalog_page.dart';
import 'package:hospital_booking_mobile/core/paging/paged_catalog_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_providers.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_notifications_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_notification.dart';

final doctorNotificationsRepositoryProvider =
    Provider<DoctorNotificationsRepository>(
      (ref) => DoctorNotificationsRepository(ref.watch(doctorDioProvider)),
    );

/// Số thông báo chưa đọc, hiện làm huy hiệu trên tab. Màn hình và bộ đếm định kỳ làm mới nó.
final doctorUnreadCountProvider = FutureProvider<int>(
  (ref) => reloadOnReconnect(
    ref,
    () => ref.watch(doctorNotificationsRepositoryProvider).unreadCount(),
  ),
);

typedef DoctorNotificationsState = PagedCatalogState<DoctorNotification, bool>;

final doctorNotificationsControllerProvider =
    NotifierProvider<DoctorNotificationsController, DoctorNotificationsState>(
      DoctorNotificationsController.new,
    );

/// Hộp thư của bác sĩ theo trang; bộ lọc là "chỉ chưa đọc".
class DoctorNotificationsController
    extends PagedCatalogController<DoctorNotification, bool> {
  @override
  bool get initialFilter => false;

  @override
  String idOf(DoctorNotification item) => item.id;

  @override
  Future<CatalogPage<DoctorNotification>> fetchPage({
    required String query,
    required bool filter,
    required int page,
    CancelToken? cancelToken,
  }) => ref
      .read(doctorNotificationsRepositoryProvider)
      .fetchPage(unreadOnly: filter, page: page, cancelToken: cancelToken);

  /// Đánh dấu đã đọc ngay trên danh sách rồi báo máy chủ; máy chủ lỗi thì trả về chưa đọc.
  Future<void> markRead(DoctorNotification item) async {
    if (item.isRead) return;
    _replace(item.id, (current) => current.asRead());
    try {
      await ref.read(doctorNotificationsRepositoryProvider).markRead(item.id);
      ref.invalidate(doctorUnreadCountProvider);
    } on Object {
      _replace(item.id, (_) => item);
      rethrow;
    }
  }

  Future<void> markAllRead() async {
    await ref.read(doctorNotificationsRepositoryProvider).markAllRead();
    state = state.copyWith(
      items: [for (final entry in state.items) entry.asRead()],
    );
    ref.invalidate(doctorUnreadCountProvider);
  }

  void _replace(
    String id,
    DoctorNotification Function(DoctorNotification) change,
  ) {
    state = state.copyWith(
      items: [
        for (final entry in state.items)
          if (entry.id == id) change(entry) else entry,
      ],
    );
  }
}
