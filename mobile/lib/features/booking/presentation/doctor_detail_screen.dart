import 'package:hospital_booking_mobile/features/catalog/domain/catalog_entities.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/app/navigation/booking_navigation.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:hospital_booking_mobile/core/widgets/app_detail.dart';
import 'package:hospital_booking_mobile/core/widgets/app_entity_row.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/core/widgets/resized_network_image.dart';
import 'package:hospital_booking_mobile/features/booking/application/booking_flow_controller.dart';
import 'package:hospital_booking_mobile/features/chatbot/domain/chatbot_entry_context.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';

class DoctorDetailScreen extends ConsumerWidget {
  const DoctorDetailScreen({required this.doctorId, super.key});

  final String doctorId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final doctor = ref.watch(doctorDetailProvider(doctorId));
    return AppRouteBackScope(
      fallbackLocation: '/home',
      child: Scaffold(
        appBar: doctor.hasValue
            ? null
            : AppBar(
                leading: const AppRouteBackButton(fallbackLocation: '/home'),
                title: const Text('Hồ sơ bác sĩ'),
              ),
        body: SafeArea(
          top: !doctor.hasValue,
          child: doctor.when(
            loading: () => const Padding(
              padding: EdgeInsets.all(AppSpacing.lg),
              child: Column(
                children: [
                  AppLoadingSkeleton(height: 220),
                  SizedBox(height: AppSpacing.sm),
                  AppLoadingSkeleton(height: 150),
                ],
              ),
            ),
            error: (error, _) {
              final message = error is ApiException
                  ? error.message
                  : 'Không tải được hồ sơ bác sĩ.';
              return AppEmptyState(
                icon: Icons.cloud_off_outlined,
                title: 'Chưa tải được hồ sơ',
                message: message,
                action: FilledButton.icon(
                  onPressed: () =>
                      ref.invalidate(doctorDetailProvider(doctorId)),
                  icon: const Icon(Icons.refresh_outlined),
                  label: const Text('Thử lại'),
                ),
              );
            },
            data: (doctor) => _DoctorDetailContent(doctor: doctor),
          ),
        ),
        bottomNavigationBar: doctor.when(
          loading: () => null,
          error: (_, _) => null,
          data: (doctor) => AppDetailBar(
            primaryLabel: 'Đặt lịch khám',
            primaryIcon: Icons.calendar_today_outlined,
            onPrimary: () =>
                openBookingFromCurrentRoute(context, _bookingLocation(doctor)),
            onAssistant: () => context.push(
              chatbotLocationForContext(
                kind: ChatbotEntryKind.doctor,
                displayName: doctor.displayName,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _DoctorDetailContent extends StatelessWidget {
  const _DoctorDetailContent({required this.doctor});

  final CatalogDoctor doctor;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final facts = <(String, String)>[
      (formatVnd(doctor.consultationFee), 'Phí khám'),
    ];
    const side = EdgeInsets.symmetric(horizontal: AppSpacing.md);
    return ListView(
      padding: const EdgeInsets.only(bottom: AppSpacing.xl),
      children: [
        AppDetailHero(
          onBack: () {
            if (context.canPop()) {
              context.pop();
            } else {
              context.go('/home');
            }
          },
          image: resizedNetworkImage(
            context,
            doctor.avatar,
            logicalWidth: 360,
            logicalHeight: 260,
          ),
        ),
        Padding(
          padding: side,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const SizedBox(height: AppSpacing.md),
              Text(doctor.displayName, style: text.headlineSmall),
              const SizedBox(height: AppSpacing.xxs),
              Text(
                'Chuyên khoa ${doctor.departmentName.replaceFirst(RegExp(r'^[Kk]hoa\s+'), '')}',
                style: text.bodyMedium?.copyWith(color: colors.textSoft),
              ),
              if (distinctSpecialization(
                    doctor.specialization,
                    doctor.departmentName,
                  ) !=
                  null)
                Padding(
                  padding: const EdgeInsets.only(top: AppSpacing.xxs),
                  child: Text(
                    distinctSpecialization(
                      doctor.specialization,
                      doctor.departmentName,
                    )!,
                    style: text.bodySmall?.copyWith(color: colors.muted),
                  ),
                ),
              Padding(
                padding: const EdgeInsets.only(top: AppSpacing.xs),
                child: AppRatingLine(
                  rating: doctor.averageRating,
                  count: doctor.reviewCount,
                  extra: doctor.experience != null
                      ? '${doctor.experience} năm kinh nghiệm'
                      : null,
                ),
              ),
              const SizedBox(height: AppSpacing.md),
              // Chỉ có tab Thông tin: Lịch làm việc và Đánh giá chờ mở rộng dữ liệu bác sĩ trên app.
              DecoratedBox(
                decoration: BoxDecoration(
                  border: Border(bottom: BorderSide(color: colors.border)),
                ),
                child: Align(
                  alignment: Alignment.centerLeft,
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      border: Border(
                        bottom: BorderSide(color: colors.primary, width: 2),
                      ),
                    ),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(
                        vertical: AppSpacing.xs,
                        horizontal: AppSpacing.xxs,
                      ),
                      child: Text(
                        'Thông tin',
                        style: text.labelLarge?.copyWith(
                          color: colors.primary,
                          fontWeight: AppFontWeight.strong,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
              const SizedBox(height: AppSpacing.md),
              Text('Giới thiệu', style: text.titleMedium),
              const SizedBox(height: AppSpacing.xs),
              Text(
                doctor.bio ??
                    'Bác sĩ đang công tác tại chuyên khoa ${doctor.departmentName}.',
                style: text.bodyMedium?.copyWith(color: colors.textSoft),
              ),
              const SizedBox(height: AppSpacing.md),
              AppDetailFacts(facts: facts),
              const SizedBox(height: AppSpacing.sm),
              AppSurfaceCard(
                onTap: () => context.push(
                  '/departments/${Uri.encodeComponent(doctor.departmentId)}',
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        doctor.departmentName.toLowerCase().startsWith('khoa')
                            ? 'Xem ${doctor.departmentName}'
                            : 'Xem chuyên khoa ${doctor.departmentName}',
                        style: text.labelLarge,
                      ),
                    ),
                    Icon(Icons.chevron_right_outlined, color: colors.muted),
                  ],
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

String _bookingLocation(CatalogDoctor doctor) => Uri(
  path: '/booking',
  queryParameters: {'departmentId': doctor.departmentId, 'doctorId': doctor.id},
).toString();
