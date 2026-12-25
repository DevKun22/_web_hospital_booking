import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/core/widgets/app_filter_tabs.dart';
import 'package:hospital_booking_mobile/core/widgets/app_load_failure.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_records_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_workspace_provider.dart';
import 'package:hospital_booking_mobile/features/doctor/data/doctor_records_repository.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_bell_action.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_record_card.dart';

/// Tab Hồ sơ: hồ sơ khám của bác sĩ theo ba cách xem (Chưa công bố, Đã công bố, Lưu trữ) và ô tìm theo tên, mã hồ sơ hoặc mã lịch.
/// Danh sách tải theo trang và chỉ dựng các thẻ đang gần vùng nhìn.
class DoctorRecordsScreen extends ConsumerStatefulWidget {
  const DoctorRecordsScreen({super.key});

  @override
  ConsumerState<DoctorRecordsScreen> createState() =>
      _DoctorRecordsScreenState();
}

class _DoctorRecordsScreenState extends ConsumerState<DoctorRecordsScreen> {
  final _search = TextEditingController();
  Timer? _debounce;

  @override
  void initState() {
    super.initState();
    Future<void>.microtask(() {
      if (mounted) {
        unawaited(ref.read(doctorRecordsControllerProvider.notifier).load());
      }
    });
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  void _onSearch(String value) {
    setState(() {});
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () {
      if (mounted) {
        unawaited(
          ref.read(doctorRecordsControllerProvider.notifier).load(query: value),
        );
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(doctorRecordsControllerProvider);
    final controller = ref.read(doctorRecordsControllerProvider.notifier);
    final workspace = ref.watch(doctorWorkspaceProvider).value;
    final drafts = workspace?.draftRecordCount ?? 0;
    final unfinished = workspace?.unfinishedCount ?? 0;
    final views = <(DoctorRecordView, String)>[
      (
        DoctorRecordView.unfinished,
        unfinished == 0 ? 'Còn dở' : 'Còn dở $unfinished',
      ),
      (
        DoctorRecordView.draft,
        drafts == 0 ? 'Chưa công bố' : 'Chưa công bố $drafts',
      ),
      (DoctorRecordView.published, 'Đã công bố'),
      (DoctorRecordView.archived, 'Lưu trữ'),
    ];
    return Scaffold(
      appBar: AppBar(
        title: const Text('Hồ sơ khám'),
        actions: const [DoctorBellAction()],
      ),
      body: SafeArea(
        child: AppCatalogScaffold(
          embedded: true,
          title: 'Hồ sơ khám',
          onRefresh: () => controller.load(),
          onLoadMore: controller.loadMore,
          pageStorageKey: const PageStorageKey('doctor-records-list'),
          itemCount: state.items.length,
          itemBuilder: (context, index) => Padding(
            padding: const EdgeInsets.only(bottom: AppSpacing.sm),
            child: DoctorRecordCard(record: state.items[index]),
          ),
          footer: state.isLoadingMore
              ? const Padding(
                  padding: EdgeInsets.symmetric(vertical: AppSpacing.lg),
                  child: Center(child: CircularProgressIndicator()),
                )
              : null,
          children: [
            const SizedBox(height: AppSpacing.xs),
            AppSearchField(
              key: const Key('doctor-records-search'),
              controller: _search,
              hintText: 'Tên, mã hồ sơ hoặc mã lịch',
              onChanged: _onSearch,
              onClear: () {
                _search.clear();
                setState(() {});
                unawaited(controller.load(query: ''));
              },
            ),
            const SizedBox(height: AppSpacing.sm),
            Wrap(
              spacing: AppSpacing.xs,
              runSpacing: AppSpacing.xs,
              children: [
                for (final (view, label) in views)
                  AppFilterChip(
                    label: label,
                    selected: state.filter == view,
                    onTap: () => unawaited(controller.load(filter: view)),
                  ),
              ],
            ),
            if (state.error != null && state.items.isNotEmpty) ...[
              const SizedBox(height: AppSpacing.md),
              AppErrorBanner(
                error: state.error!,
                onDismiss: controller.dismissError,
                onRetry: controller.load,
              ),
            ],
            if (state.isLoading && state.items.isNotEmpty) ...[
              const SizedBox(height: AppSpacing.sm),
              const LinearProgressIndicator(minHeight: 2),
            ],
            if (state.total > 0)
              Padding(
                padding: const EdgeInsets.only(
                  top: AppSpacing.md,
                  bottom: AppSpacing.sm,
                ),
                child: Text(
                  '${state.total} hồ sơ',
                  style: Theme.of(context).textTheme.titleSmall?.copyWith(
                    color: context.colors.textSoft,
                  ),
                ),
              )
            else
              const SizedBox(height: AppSpacing.md),
            if (state.isLoading && state.items.isEmpty)
              ...List.generate(
                4,
                (_) => const Padding(
                  padding: EdgeInsets.only(bottom: AppSpacing.sm),
                  child: AppLoadingSkeleton(height: 110),
                ),
              )
            else if (state.items.isEmpty && state.error != null)
              AppLoadFailure(
                inline: true,
                error: state.error!,
                onRetry: controller.load,
              )
            else if (state.items.isEmpty)
              AppEmptyState(
                icon: Icons.folder_open_outlined,
                title: switch (state.filter) {
                  DoctorRecordView.draft => 'Không có hồ sơ chưa công bố',
                  DoctorRecordView.archived => 'Chưa lưu trữ hồ sơ nào',
                  _ => 'Không có hồ sơ',
                },
                message: state.filter == DoctorRecordView.archived
                    ? 'Hồ sơ bạn lưu trữ sẽ nằm ở đây.'
                    : 'Hồ sơ được tạo khi bạn bắt đầu khám một lịch hẹn. Thử đổi cách xem hoặc từ khóa tìm kiếm.',
              ),
          ],
        ),
      ),
    );
  }
}
