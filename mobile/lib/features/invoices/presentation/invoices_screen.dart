import 'package:hospital_booking_mobile/core/widgets/app_record_card.dart';
import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/visit_code.dart';
import 'package:hospital_booking_mobile/core/widgets/app_route_back_scope.dart';
import 'package:hospital_booking_mobile/core/widgets/app_tab_pager.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/features/invoices/presentation/invoice_status_visuals.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/core/widgets/app_filter_tabs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/invoices/application/invoices_controller.dart';
import 'package:hospital_booking_mobile/features/invoices/domain/patient_invoice.dart';

enum _InvoiceFilter {
  due('Cần thanh toán'),
  paid('Đã thanh toán'),
  all('Tất cả');

  const _InvoiceFilter(this.label);

  final String label;

  /// Khóa phần trên đường dẫn (?tab=), dùng chung với web; phần hủy và hoàn của web nằm trong "Tất cả" ở app.
  static _InvoiceFilter? fromTab(String? tab) => switch (tab) {
    'pending' => due,
    'paid' => paid,
    'other' => all,
    _ => null,
  };

  bool matches(PatientInvoice invoice) => switch (this) {
    _InvoiceFilter.due => invoice.isDue,
    _InvoiceFilter.paid =>
      invoice.status == PatientInvoiceStatus.paid && !invoice.isDue,
    _InvoiceFilter.all => true,
  };
}

/// Hóa đơn: khung tổng tiền còn phải trả, ba bộ lọc và thẻ hóa đơn có vạch màu theo trạng thái.
class InvoicesScreen extends ConsumerStatefulWidget {
  const InvoicesScreen({super.key, this.initialTab});

  final String? initialTab;

  @override
  ConsumerState<InvoicesScreen> createState() => _InvoicesScreenState();
}

class _InvoicesScreenState extends ConsumerState<InvoicesScreen> {
  late _InvoiceFilter? _filter = _InvoiceFilter.fromTab(widget.initialTab);
  late final _pager = AppTabPagerController(initialPage: _filter?.index ?? 0);

  @override
  void dispose() {
    _pager.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(invoicesControllerProvider);
    final controller = ref.read(invoicesControllerProvider.notifier);
    final unpaid = state.items
        .where((invoice) => invoice.isDue)
        .toList(growable: false);
    // Mặc định xem hóa đơn cần trả nếu có, không thì xem tất cả.
    final filter =
        _filter ??
        (unpaid.isNotEmpty ? _InvoiceFilter.due : _InvoiceFilter.all);
    // Một trang của bộ chọn: tổng tiền còn phải trả rồi danh sách đã lọc theo [pageFilter], cuộn và kéo làm mới riêng.
    Widget page(_InvoiceFilter pageFilter) {
      final pageVisible = state.items
          .where(pageFilter.matches)
          .toList(growable: false);
      return RefreshIndicator(
        onRefresh: controller.refresh,
        child: CustomScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          slivers: [
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.page,
                AppSpacing.xs,
                AppSpacing.page,
                AppSpacing.sm,
              ),
              sliver: SliverList.list(
                children: [
                  // Chưa có hóa đơn nào thì chỉ hiện trạng thái trống, không cần tổng tiền và bộ lọc.
                  if (state.hasItems) ...[
                    _DueSummary(unpaid: unpaid, partial: state.hasNextPage),
                    const SizedBox(height: AppSpacing.sm),
                  ],
                  if (state.error != null) ...[
                    const SizedBox(height: AppSpacing.sm),
                    AppErrorBanner(
                      error: state.error!,
                      onDismiss: controller.dismissError,
                      onRetry: state.isRefreshing ? null : controller.refresh,
                    ),
                  ],
                  if (state.isRefreshing) ...[
                    const SizedBox(height: AppSpacing.xs),
                    const LinearProgressIndicator(minHeight: 2),
                  ],
                ],
              ),
            ),
            if (!state.hasItems)
              const SliverFillRemaining(
                hasScrollBody: false,
                child: AppEmptyState(
                  icon: Icons.receipt_long_outlined,
                  title: 'Chưa có hóa đơn',
                  message:
                      'Hóa đơn sẽ xuất hiện sau khi cơ sở khám hoàn tất chi phí khám.',
                ),
              )
            else if (pageVisible.isEmpty)
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.all(AppSpacing.xl),
                  child: Text(
                    pageFilter == _InvoiceFilter.due
                        ? 'Bạn không có hóa đơn nào cần thanh toán.'
                        : 'Chưa có hóa đơn nào ở mục này.',
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                      color: context.colors.muted,
                    ),
                  ),
                ),
              )
            else
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.page,
                  0,
                  AppSpacing.page,
                  AppSpacing.md,
                ),
                sliver: SliverList.separated(
                  itemCount: pageVisible.length,
                  separatorBuilder: (_, _) =>
                      const SizedBox(height: AppSpacing.sm),
                  itemBuilder: (context, index) {
                    final invoice = pageVisible[index];
                    return _InvoiceCard(
                      invoice: invoice,
                      onTap: () => context.push('/invoices/${invoice.id}'),
                    );
                  },
                ),
              ),
            if (state.hasNextPage)
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.page,
                  0,
                  AppSpacing.page,
                  AppSpacing.xxl,
                ),
                sliver: SliverToBoxAdapter(
                  child: OutlinedButton.icon(
                    onPressed: state.isLoadingMore ? null : controller.loadMore,
                    icon: state.isLoadingMore
                        ? const SizedBox.square(
                            dimension: 18,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Icon(Icons.expand_more_outlined),
                    label: Text(
                      state.isLoadingMore
                          ? 'Đang tải thêm…'
                          : 'Xem thêm hóa đơn',
                    ),
                  ),
                ),
              ),
          ],
        ),
      );
    }

    return Scaffold(
      appBar: AppBar(
        leading: const AppRouteBackButton(fallbackLocation: '/profile'),
        title: const Text('Hóa đơn'),
        actions: [
          IconButton(
            tooltip: 'Làm mới',
            onPressed: state.isRefreshing ? null : controller.refresh,
            icon: const Icon(Icons.refresh_outlined),
          ),
        ],
      ),
      body: SafeArea(
        child: (state.isInitialLoading || state.isRefreshing) && !state.hasItems
            ? const _InvoicesLoading()
            : !state.hasItems && state.error != null
            ? AppListErrorState(
                title: 'Chưa tải được hóa đơn',
                message: state.error!.message,
                onRetry: controller.refresh,
              )
            : state.hasItems
            ? Column(
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(
                      AppSpacing.page,
                      AppSpacing.xs,
                      AppSpacing.page,
                      0,
                    ),
                    child: AppFilterTabs<_InvoiceFilter>(
                      items: _InvoiceFilter.values,
                      selected: filter,
                      labelOf: (item) => item.label,
                      onChanged: (value) => setState(() => _filter = value),
                      scroll: _pager.scroll,
                      position: _pager.position,
                    ),
                  ),
                  Expanded(
                    child: AppTabPager<_InvoiceFilter>(
                      controller: _pager,
                      items: _InvoiceFilter.values,
                      selected: filter,
                      onChanged: (value) => setState(() => _filter = value),
                      pageBuilder: (context, item) => page(item),
                    ),
                  ),
                ],
              )
            : page(filter),
      ),
    );
  }
}

/// Tổng tiền còn phải trả của các hóa đơn đã tải; xanh lá khi không còn khoản nào.
class _DueSummary extends StatelessWidget {
  const _DueSummary({required this.unpaid, required this.partial});

  final List<PatientInvoice> unpaid;

  /// Còn trang chưa tải: tổng và trạng thái "không có khoản" chưa chắc đúng.
  final bool partial;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final due = unpaid.isNotEmpty;
    final total = unpaid.fold<int>(0, (sum, item) => sum + item.amountDue);
    final background = due ? colors.warningContainer : colors.successContainer;
    final foreground = due ? colors.warning : colors.success;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(AppRadius.lg),
      ),
      child: Row(
        children: [
          Container(
            width: 44,
            height: 44,
            decoration: BoxDecoration(
              color: colors.surface,
              shape: BoxShape.circle,
            ),
            child: Icon(
              due
                  ? Icons.receipt_long_outlined
                  : Icons.check_circle_outline_outlined,
              color: foreground,
            ),
          ),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  due ? 'Cần thanh toán' : 'Không có khoản cần thanh toán',
                  style: text.labelMedium?.copyWith(color: foreground),
                ),
                if (due) ...[
                  Text(
                    formatVnd(total),
                    style: text.headlineSmall?.copyWith(color: colors.ink),
                  ),
                  Text(
                    '${unpaid.length} hóa đơn chưa thanh toán',
                    style: text.bodySmall?.copyWith(color: colors.ink),
                  ),
                ],
                if (partial)
                  Text(
                    'Mới tính các hóa đơn đã tải. Xem thêm để kiểm tra đủ.',
                    style: text.bodySmall?.copyWith(color: colors.ink),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _InvoiceCard extends StatelessWidget {
  const _InvoiceCard({required this.invoice, required this.onTap});

  final PatientInvoice invoice;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = Theme.of(context).textTheme;
    final unpaid = invoice.status == PatientInvoiceStatus.unpaid;
    return AppRecordCard(
      onTap: onTap,
      badge: AppStatusBadge(
        label: invoice.supplementDue > 0
            ? 'Trả tại quầy'
            : invoice.status.label,
        tone: invoice.supplementDue > 0
            ? PatientInvoiceStatus.unpaid.tone
            : invoice.status.tone,
      ),
      code: invoice.invoiceCode,
      title: invoice.doctorName.isEmpty ? 'Chi phí khám' : invoice.doctorName,
      subtitles: [if (invoice.careUnit.isNotEmpty) invoice.careUnit],
      meta: [
        if (invoice.isDependentInvoice && invoice.patientName != null)
          AppRecordMeta(
            Icons.family_restroom_outlined,
            'Người khám: ${invoice.patientName}',
          ),
      ],
      footer: AppRecordFooter(
        icon: Icons.receipt_long_outlined,
        label: formatVnd(
          invoice.supplementDue > 0
              ? invoice.supplementDue
              : invoice.finalAmount,
        ),
        trailing: Text(
          formatDateVi(invoice.appointmentDate),
          style: text.bodyMedium?.copyWith(color: colors.primaryDark),
        ),
      ),
      extra:
          invoice.bhytDiscount > 0 ||
              invoice.isDue ||
              invoice.refundPending > 0 ||
              invoice.refundInProgress != null
          ? Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (invoice.refundInProgress case final refund?)
                  Text(
                    'Đang xử lý hoàn ${formatVnd(refund.amount)}',
                    style: text.labelLarge?.copyWith(color: colors.success),
                  ),
                if (invoice.refundPending > 0)
                  Text(
                    'Chờ hoàn ${formatVnd(invoice.refundPending)}',
                    style: text.labelLarge?.copyWith(color: colors.success),
                  ),
                if (invoice.bhytDiscount > 0)
                  Text(
                    'BHYT giảm ${formatVnd(invoice.bhytDiscount)}',
                    style: text.bodySmall?.copyWith(color: colors.success),
                  ),
                if (unpaid)
                  Padding(
                    padding: EdgeInsets.only(
                      top: invoice.bhytDiscount > 0 ? AppSpacing.xs : 0,
                    ),
                    child: FilledButton(
                      onPressed: onTap,
                      child: const Text('Thanh toán'),
                    ),
                  ),
                if (invoice.isDue) ...[
                  const SizedBox(height: AppSpacing.xs),
                  VisitCodeButton(
                    counter: VisitCounter.cashier,
                    bookingCode: invoice.bookingCode,
                    patientName: invoice.patientName,
                    appointmentDate: invoice.appointmentDate,
                    startTime: invoice.startTime,
                  ),
                ],
              ],
            )
          : null,
    );
  }
}

class _InvoicesLoading extends StatelessWidget {
  const _InvoicesLoading();

  @override
  Widget build(BuildContext context) => ListView.separated(
    padding: const EdgeInsets.all(AppSpacing.page),
    itemCount: 4,
    separatorBuilder: (_, _) => const SizedBox(height: AppSpacing.sm),
    itemBuilder: (_, index) =>
        AppLoadingSkeleton(height: index == 0 ? 96 : 150),
  );
}
