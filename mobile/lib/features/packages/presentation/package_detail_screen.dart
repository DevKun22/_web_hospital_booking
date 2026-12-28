import 'package:hospital_booking_mobile/core/widgets/app_load_failure.dart';
import 'package:hospital_booking_mobile/core/widgets/app_detail.dart';
import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/app_topic_mark.dart';
import 'package:hospital_booking_mobile/core/widgets/resized_network_image.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/app/navigation/booking_navigation.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/core/widgets/kun_floating_button.dart';
import 'package:hospital_booking_mobile/features/packages/application/package_providers.dart';
import 'package:hospital_booking_mobile/features/packages/domain/medical_package.dart';
import 'package:hospital_booking_mobile/features/chatbot/domain/chatbot_entry_context.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';

class PackageDetailScreen extends ConsumerWidget {
  const PackageDetailScreen({required this.slug, super.key});

  final String slug;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final detail = ref.watch(packageDetailProvider(slug));
    return AppRouteBackScope(
      fallbackLocation: '/home',
      child: Scaffold(
        appBar: detail.hasValue
            ? null
            : AppBar(
                leading: const AppRouteBackButton(fallbackLocation: '/home'),
                title: const Text('Chi tiết gói khám'),
              ),
        body: detail.when(
          loading: () => const _PackageDetailLoading(),
          error: (error, _) => AppLoadFailure(
            error: error,
            title: 'Không tải được gói khám',
            onRetry: () => ref.invalidate(packageDetailProvider(slug)),
          ),
          data: (packageItem) => _PackageDetailBody(packageItem: packageItem),
        ),
        floatingActionButton: detail.hasValue
            ? KunFloatingButton(
                onTap: () => context.push(
                  chatbotLocationForContext(
                    kind: ChatbotEntryKind.medicalPackage,
                    displayName: detail.requireValue.name,
                  ),
                ),
              )
            : null,
        bottomNavigationBar: detail.when(
          loading: () => null,
          error: (_, _) => null,
          data: (packageItem) => AppDetailBar(
            priceLabel: 'Giá trọn gói',
            price: formatVnd(packageItem.finalPrice),
            primaryLabel: 'Chọn gói',
            onPrimary: () => openBookingFromCurrentRoute(
              context,
              _bookingLocation(packageItem),
            ),
          ),
        ),
      ),
    );
  }
}

class _PackageDetailBody extends StatelessWidget {
  const _PackageDetailBody({required this.packageItem});

  final MedicalPackage packageItem;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final included = packageItem.items
        .where((item) => item.included)
        .toList(growable: false);
    final extras = packageItem.items
        .where((item) => !item.included)
        .toList(growable: false);
    return AppDetailTabbedBody(
      keyPrefix: 'package',
      header: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          AppDetailHero(
            placeholderIcon: packageIcon(packageItem.departmentName),
            onBack: () => AppDetailHero.popOrGo(context, '/home'),
            image: resizedNetworkImage(
              context,
              packageItem.image,
              logicalWidth: 360,
              logicalHeight: 225,
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: AppDetailOverview(
              title: packageItem.name,
              subtitle: packageItem.summary,
              chips: [
                if (packageItem.isPopular)
                  const AppDetailChip(label: 'Nổi bật'),
                if (packageItem.isBhytSupport)
                  const AppDetailChip(label: 'Có BHYT'),
                if (packageItem.departmentName != null)
                  AppDetailChip(label: packageItem.departmentName!),
              ],
            ),
          ),
        ],
      ),
      tabs: [
        AppDetailTab(
          id: 'items',
          label: 'Gói gồm',
          children: [
            if (included.isNotEmpty) ...[
              AppDetailSection(
                title: 'Gồm ${included.length} dịch vụ',
                child: Column(
                  children: [
                    for (final item in included) _PackageItemRow(item: item),
                  ],
                ),
              ),
            ],
            if (extras.isNotEmpty) ...[
              const SizedBox(height: AppSpacing.sm),
              AppDetailSection(
                title: 'Dịch vụ tính thêm khi chọn',
                child: Column(
                  children: [
                    for (final item in extras) _PackageItemRow(item: item),
                  ],
                ),
              ),
            ],
          ],
        ),
        AppDetailTab(
          id: 'cost',
          label: 'Chi phí',
          children: [
            AppDetailSection(
              title: 'Chi phí',
              child: Column(
                children: [
                  _PriceRow(
                    label: 'Giá dịch vụ trong gói',
                    value: packageItem.basePrice,
                  ),
                  if (packageItem.serviceFee > 0)
                    _PriceRow(
                      label: 'Phí dịch vụ',
                      value: packageItem.serviceFee,
                    ),
                  const Divider(height: AppSpacing.lg),
                  _PriceRow(
                    label: 'Tổng dự kiến',
                    value: packageItem.finalPrice,
                    strong: true,
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Align(
                    alignment: Alignment.centerLeft,
                    child: Text(
                      packageItem.isBhytSupport
                          ? 'Gói có hỗ trợ BHYT; mức giảm thực tế được xác nhận khi tiếp nhận.'
                          : 'Chi phí thực tế được xác nhận lại khi cơ sở khám tiếp nhận.',
                      style: text.bodySmall?.copyWith(color: colors.muted),
                    ),
                  ),
                ],
              ),
            ),
            if (packageItem.note != null) ...[
              const SizedBox(height: AppSpacing.sm),
              DecoratedBox(
                decoration: BoxDecoration(
                  color: colors.warningContainer,
                  borderRadius: BorderRadius.circular(AppRadius.lg),
                ),
                child: Padding(
                  padding: const EdgeInsets.all(AppSpacing.md),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Icon(Icons.info_outline, color: colors.warning),
                      const SizedBox(width: AppSpacing.sm),
                      Expanded(
                        child: Text(
                          packageItem.note!,
                          style: text.bodyMedium?.copyWith(
                            color: colors.warning,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ],
        ),
        if (packageItem.description != null)
          AppDetailTab(
            id: 'intro',
            label: 'Giới thiệu',
            children: [
              if (packageItem.description != null) ...[
                AppDetailSection(
                  title: 'Thông tin gói khám',
                  child: Text(
                    packageItem.description!,
                    style: text.bodyMedium?.copyWith(color: colors.textSoft),
                  ),
                ),
              ],
            ],
          ),
      ],
    );
  }
}

String _bookingLocation(MedicalPackage packageItem) => Uri(
  path: '/booking',
  queryParameters: {
    'packageId': packageItem.id,
    'departmentId': ?packageItem.departmentId,
  },
).toString();

class _PriceRow extends StatelessWidget {
  const _PriceRow({
    required this.label,
    required this.value,
    this.strong = false,
  });

  final String label;
  final double value;
  final bool strong;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpacing.hair),
      child: Row(
        children: [
          Expanded(
            child: Text(
              label,
              style: strong
                  ? text.titleSmall
                  : text.bodyMedium?.copyWith(color: colors.textSoft),
            ),
          ),
          const SizedBox(width: AppSpacing.sm),
          Text(
            formatVnd(value),
            style: strong
                ? text.titleMedium?.copyWith(color: colors.primaryDark)
                : text.labelLarge,
          ),
        ],
      ),
    );
  }
}

class _PackageItemRow extends StatelessWidget {
  const _PackageItemRow({required this.item});

  final MedicalPackageItem item;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpacing.xxs),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(
            item.included
                ? Icons.check_circle_outlined
                : Icons.add_circle_outline_outlined,
            size: AppIconSize.md,
            color: item.included ? colors.success : colors.warning,
          ),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(item.name, style: text.titleSmall),
                if (item.description != null)
                  Text(
                    item.description!,
                    style: text.bodySmall?.copyWith(color: colors.muted),
                  ),
                if (!item.included && item.price > 0)
                  Text(
                    formatVnd(item.price),
                    style: text.labelMedium?.copyWith(color: colors.warning),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _PackageDetailLoading extends StatelessWidget {
  const _PackageDetailLoading();

  @override
  Widget build(BuildContext context) => const SafeArea(
    child: SingleChildScrollView(
      padding: EdgeInsets.all(AppSpacing.lg),
      child: Column(
        children: [
          AppLoadingSkeleton(height: 220),
          SizedBox(height: AppSpacing.md),
          AppLoadingSkeleton(height: 150),
          SizedBox(height: AppSpacing.md),
          AppLoadingSkeleton(height: 240),
        ],
      ),
    ),
  );
}
