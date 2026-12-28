import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';

/// Từ khóa trong tên khoa hoặc chủ đề bài viết, dòng trên được xét trước.
/// Web dùng cùng danh sách ở `frontend/components/public/topic-mark.tsx`: đổi một nơi thì đổi cả hai.
const _topics = <(List<String>, IconData, AppZone)>[
  (['cấp cứu'], Icons.emergency_outlined, AppZone.danger),
  (['dinh dưỡng'], Icons.restaurant_outlined, AppZone.success),
  (['lối sống'], Icons.directions_run_outlined, AppZone.success),
  (['khám sức khỏe'], Icons.assignment_turned_in_outlined, AppZone.primary),
  (['tim mạch'], Icons.monitor_heart_outlined, AppZone.primary),
  (['cơ xương khớp'], Icons.accessibility_new_outlined, AppZone.primary),
  (['tai mũi họng'], Icons.hearing_outlined, AppZone.primary),
  (['nội tiết'], Icons.water_drop_outlined, AppZone.primary),
  (['da liễu'], Icons.back_hand_outlined, AppZone.primary),
  (['sản', 'thai', 'nhi'], Icons.child_care_outlined, AppZone.primary),
  (['mắt'], Icons.visibility_outlined, AppZone.primary),
];

/// Biểu tượng và tông màu thay ảnh của gói khám, bài viết khi quản trị chưa tải ảnh.
({IconData icon, AppZone zone}) topicMark(
  String? topic, {
  required IconData fallback,
}) {
  final words = ' ${(topic ?? '').toLowerCase()} ';
  for (final (keys, icon, zone) in _topics) {
    if (keys.any((key) => words.contains(' $key '))) {
      return (icon: icon, zone: zone);
    }
  }
  return (icon: fallback, zone: AppZone.primary);
}

/// Biểu tượng của gói khám theo khoa; khoa chưa có biểu tượng riêng thì dùng ống nghe.
IconData packageIcon(String? departmentName) =>
    topicMark(departmentName, fallback: Icons.medical_services_outlined).icon;
