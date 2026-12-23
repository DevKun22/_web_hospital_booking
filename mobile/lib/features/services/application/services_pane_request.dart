import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Yêu cầu mở tab Dịch vụ ở mục Tiện ích; màn Dịch vụ nhận rồi xóa cờ.
class ServicesUtilitiesRequest extends Notifier<bool> {
  @override
  bool build() => false;

  void open() => state = true;

  void done() => state = false;
}

final servicesUtilitiesRequestProvider =
    NotifierProvider<ServicesUtilitiesRequest, bool>(
      ServicesUtilitiesRequest.new,
    );
