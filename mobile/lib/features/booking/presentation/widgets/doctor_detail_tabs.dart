import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/catalog/domain/catalog_entities.dart';

/// Ba tab của hồ sơ bác sĩ.
enum DoctorDetailTab {
  info('Thông tin'),
  schedule('Lịch làm việc'),
  reviews('Đánh giá');

  const DoctorDetailTab(this.label);

  final String label;
}

/// Thanh tab gạch chân: tab đang chọn tô màu chính và có vạch dưới, các tab còn lại màu phụ.
class DoctorTabStrip extends StatelessWidget {
  const DoctorTabStrip({
    required this.selected,
    required this.onChanged,
    super.key,
  });

  final DoctorDetailTab selected;
  final ValueChanged<DoctorDetailTab> onChanged;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    return DecoratedBox(
      decoration: BoxDecoration(
        border: Border(bottom: BorderSide(color: colors.border)),
      ),
      child: Row(
        children: [
          for (final tab in DoctorDetailTab.values)
            Expanded(
              child: Semantics(
                button: true,
                selected: tab == selected,
                label: tab.label,
                child: ExcludeSemantics(
                  child: InkWell(
                    key: ValueKey('doctor-tab-${tab.name}'),
                    onTap: () => onChanged(tab),
                    child: DecoratedBox(
                      decoration: BoxDecoration(
                        border: Border(
                          bottom: BorderSide(
                            color: tab == selected
                                ? colors.primary
                                : Colors.transparent,
                            width: 2,
                          ),
                        ),
                      ),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          vertical: AppSpacing.sm,
                        ),
                        child: Text(
                          tab.label,
                          textAlign: TextAlign.center,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: text.labelLarge?.copyWith(
                            color: tab == selected
                                ? colors.primary
                                : colors.muted,
                            fontWeight: tab == selected
                                ? AppFontWeight.strong
                                : AppFontWeight.medium,
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// Thế mạnh chuyên môn: danh sách có dấu tích. Không hiện gì khi bác sĩ chưa có nội dung này.
class DoctorExpertiseList extends StatelessWidget {
  const DoctorExpertiseList({required this.items, super.key});

  final List<String> items;

  @override
  Widget build(BuildContext context) {
    if (items.isEmpty) return const SizedBox.shrink();
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Thế mạnh chuyên môn', style: text.titleMedium),
        const SizedBox(height: AppSpacing.xs),
        for (final item in items)
          Padding(
            padding: const EdgeInsets.only(bottom: AppSpacing.xs),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(
                  Icons.check_outlined,
                  size: AppIconSize.md,
                  color: colors.primary,
                ),
                const SizedBox(width: AppSpacing.xs),
                Expanded(
                  child: Text(
                    item,
                    style: text.bodyMedium?.copyWith(color: colors.textSoft),
                  ),
                ),
              ],
            ),
          ),
      ],
    );
  }
}

const _weekOrder = [1, 2, 3, 4, 5, 6, 0];

String _dayLabel(int dayOfWeek) =>
    dayOfWeek == 0 ? 'Chủ nhật' : 'Thứ ${dayOfWeek + 1}';

/// Lịch làm việc theo tuần: mỗi ngày một dòng với các ca và nơi khám; ngày không có ca thì không hiện.
class DoctorScheduleTab extends StatelessWidget {
  const DoctorScheduleTab({required this.shifts, super.key});

  final List<DoctorWeeklyShift> shifts;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final byDay = <int, List<DoctorWeeklyShift>>{};
    for (final shift in shifts) {
      byDay.putIfAbsent(shift.dayOfWeek, () => []).add(shift);
    }
    final days = _weekOrder.where(byDay.containsKey).toList();
    if (days.isEmpty) {
      return Text(
        'Bác sĩ chưa có lịch làm việc cố định. Hãy chọn ngày còn giờ trống khi đặt lịch.',
        style: text.bodyMedium?.copyWith(color: colors.muted),
      );
    }
    return AppSurfaceCard(
      padding: EdgeInsets.zero,
      child: Column(
        children: [
          for (var i = 0; i < days.length; i++) ...[
            if (i > 0) Divider(height: 1, color: colors.divider),
            Padding(
              padding: const EdgeInsets.all(AppSpacing.sm),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  SizedBox(
                    width: 84,
                    child: Text(_dayLabel(days[i]), style: text.titleSmall),
                  ),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        for (final shift in byDay[days[i]]!)
                          Padding(
                            padding: const EdgeInsets.only(
                              bottom: AppSpacing.xxs,
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  formatTimeRange(
                                    shift.startTime,
                                    shift.endTime,
                                  ),
                                  style: text.bodyMedium?.copyWith(
                                    color: colors.primaryDark,
                                    fontWeight: AppFontWeight.strong,
                                  ),
                                ),
                                if (shift.facilityName != null)
                                  Text(
                                    shift.facilityName!,
                                    style: text.bodySmall?.copyWith(
                                      color: colors.muted,
                                    ),
                                  ),
                              ],
                            ),
                          ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// Hàng năm sao: số sao đủ tô màu sao, phần còn lại màu viền nhạt.
class _Stars extends StatelessWidget {
  const _Stars({required this.value, this.size = AppIconSize.md});

  final int value;
  final double size;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      for (var i = 1; i <= 5; i++)
        Icon(
          Icons.star_outlined,
          size: size,
          color: i <= value ? AppPalette.star : context.colors.border,
        ),
    ],
  );
}

/// Đánh giá công khai: điểm trung bình và số lượt, rồi các nhận xét gần nhất có lời bình.
class DoctorReviewsTab extends StatelessWidget {
  const DoctorReviewsTab({required this.doctor, super.key});

  final CatalogDoctor doctor;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    if (doctor.reviewCount == 0 && doctor.reviews.isEmpty) {
      return Text(
        'Bác sĩ chưa có đánh giá. Đánh giá hiện sau khi người khám hoàn tất lượt khám.',
        style: text.bodyMedium?.copyWith(color: colors.muted),
      );
    }
    final average = doctor.averageRating
        .toStringAsFixed(1)
        .replaceAll('.', ',');
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.center,
          children: [
            Text(average, style: text.headlineMedium),
            const SizedBox(width: AppSpacing.sm),
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _Stars(value: doctor.averageRating.round()),
                Text(
                  '${doctor.reviewCount} đánh giá',
                  style: text.bodySmall?.copyWith(color: colors.muted),
                ),
              ],
            ),
          ],
        ),
        const SizedBox(height: AppSpacing.md),
        if (doctor.reviews.isEmpty)
          Text(
            'Chưa có nhận xét bằng lời.',
            style: text.bodyMedium?.copyWith(color: colors.muted),
          )
        else
          for (final review in doctor.reviews)
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.sm),
              child: AppSurfaceCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        _Stars(value: review.rating, size: AppIconSize.sm),
                        const Spacer(),
                        if (review.createdAt != null)
                          Text(
                            formatDateVi(
                              review.createdAt!.toIso8601String().substring(
                                0,
                                10,
                              ),
                            ),
                            style: text.labelMedium?.copyWith(
                              color: colors.muted,
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: AppSpacing.xs),
                    Text(
                      review.comment,
                      style: text.bodyMedium?.copyWith(color: colors.textSoft),
                    ),
                  ],
                ),
              ),
            ),
      ],
    );
  }
}
