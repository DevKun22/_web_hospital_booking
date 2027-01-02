import 'package:hospital_booking_mobile/core/widgets/app_topic_mark.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/widgets/booking_for_person.dart';
import 'package:hospital_booking_mobile/app/navigation/booking_navigation.dart';
import 'dart:async';
import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/widgets/booking_day_strip.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/core/formatters/display_formatters.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_controller.dart';
import 'package:hospital_booking_mobile/features/booking/application/booking_flow_controller.dart';
import 'package:hospital_booking_mobile/features/booking/application/booking_submission_controller.dart';
import 'package:hospital_booking_mobile/features/booking/domain/booking_catalog.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/widgets/booking_journey_indicator.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/widgets/booking_calendar_dialog.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/widgets/booking_pick_row.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/widgets/booking_doctor_picker.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/widgets/booking_package_picker.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/widgets/booking_slot_picker.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/widgets/booking_service_widgets.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/widgets/booking_summary_widgets.dart';

import 'package:hospital_booking_mobile/core/lifecycle/foreground_poller.dart';

class BookingStartScreen extends ConsumerStatefulWidget {
  const BookingStartScreen({
    super.key,
    this.packageId,
    this.departmentId,
    this.doctorId,
    this.date,
    this.timeSlotId,
    this.timePeriod,
    this.browseSlots = false,
    this.continueKun = false,
    this.returnTo,
    this.dependentId,
    this.followUpRecordId,
  });

  /// Đọc ý định đặt lịch từ đường dẫn.
  BookingStartScreen.fromQuery(
    Map<String, String> query, {
    super.key,
    this.returnTo,
  }) : packageId = query['packageId'],
       departmentId = query['departmentId'],
       doctorId = query['doctorId'],
       date = query['date'],
       timeSlotId = query['timeSlotId'],
       timePeriod = query['timePeriod'],
       dependentId = query['dependentId'],
       followUpRecordId = query['followUpRecordId'],
       browseSlots = query['browseSlots'] == '1',
       continueKun = query['continueKun'] == '1';

  final String? packageId;
  final String? departmentId;
  final String? doctorId;
  final String? date;
  final String? timeSlotId;
  final String? timePeriod;
  final bool browseSlots;
  final bool continueKun;
  final String? returnTo;

  /// Người thân được đặt lịch hộ, mang từ màn Người thân.
  final String? dependentId;

  /// Hồ sơ có lời hẹn tái khám, mang từ nút "Đặt lịch tái khám".
  final String? followUpRecordId;

  @override
  ConsumerState<BookingStartScreen> createState() => _BookingStartScreenState();
}

class _BookingStartScreenState extends ConsumerState<BookingStartScreen> {
  static const _slotPollInterval = Duration(seconds: 30);
  late final ForegroundPoller _slotPoller = ForegroundPoller(
    interval: _slotPollInterval,
    onTick: _pollSlotsIfVisible,
  );

  final _slotKey = GlobalKey();
  String? _timePeriod;
  SelectedSlotValidation? _kunSlotResult;

  /// Đang mở lại phần chọn hình thức, gói và bác sĩ; chọn xong bác sĩ thì phần này thu thành một thẻ.
  bool _changingChoice = false;
  int _presetVersion = 0;

  @override
  void initState() {
    super.initState();
    _timePeriod = widget.timePeriod;
    _applyRoutePreset();
    _slotPoller.start();
  }

  @override
  void didUpdateWidget(covariant BookingStartScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.timePeriod != widget.timePeriod) {
      _timePeriod = widget.timePeriod;
    }
    if (oldWidget.packageId != widget.packageId ||
        oldWidget.departmentId != widget.departmentId ||
        oldWidget.doctorId != widget.doctorId ||
        oldWidget.date != widget.date ||
        oldWidget.timeSlotId != widget.timeSlotId ||
        oldWidget.browseSlots != widget.browseSlots ||
        oldWidget.continueKun != widget.continueKun) {
      _applyRoutePreset();
    }
  }

  String get _patientLocation {
    final query = {
      'dependentId': ?widget.dependentId,
      'followUpRecordId': ?widget.followUpRecordId,
    };
    return Uri(
      path: '/booking/patient',
      queryParameters: query.isEmpty ? null : query,
    ).toString();
  }

  /// Bỏ người thân đã chọn sẵn, giữ nguyên các lựa chọn khác.
  void _clearDependent() {
    final uri = GoRouterState.of(context).uri;
    final query = {...uri.queryParameters}
      ..remove('dependentId')
      ..remove('followUpRecordId');
    context.go(
      Uri(
        path: uri.path,
        queryParameters: query.isEmpty ? null : query,
      ).toString(),
    );
  }

  void _applyRoutePreset() {
    final version = ++_presetVersion;
    Future<void>.microtask(() async {
      if (!mounted || version != _presetVersion) return;
      if (widget.continueKun) {
        await ref
            .read(bookingSubmissionControllerProvider.notifier)
            .waitUntilRestored();
        if (!mounted ||
            version != _presetVersion ||
            ref.read(bookingSubmissionControllerProvider).pending != null) {
          return;
        }
        setState(() => _kunSlotResult = null);
      }
      await ref
          .read(bookingFlowControllerProvider.notifier)
          .applyPreset(
            packageId: widget.packageId,
            departmentId: widget.departmentId,
            doctorId: widget.doctorId,
            date: widget.date,
            timeSlotId: widget.timeSlotId,
            browseSlots: widget.browseSlots,
            onKunSlotChecked: widget.continueKun
                ? (result) {
                    if (!mounted || version != _presetVersion) return;
                    setState(() => _kunSlotResult = result);
                    if (result == SelectedSlotValidation.available &&
                        ref.read(bookingSubmissionControllerProvider).pending ==
                            null &&
                        GoRouter.of(
                              context,
                            ).routeInformationProvider.value.uri.path ==
                            '/booking') {
                      unawaited(context.push(_patientLocation));
                    } else {
                      _reveal(_slotKey);
                    }
                  }
                : null,
          );
    });
  }

  @override
  void dispose() {
    _slotPoller.stop();
    super.dispose();
  }

  /// Cuộn tới bước kế tiếp sau khi người dùng chọn xong một bước.
  void _reveal(GlobalKey key) {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final target = key.currentContext;
      if (!mounted || target == null) return;
      unawaited(
        Scrollable.ensureVisible(
          target,
          duration: const Duration(milliseconds: 260),
          curve: Curves.easeOutCubic,
          alignment: 0.04,
        ),
      );
    });
  }

  void _revealNextStep(BookingSelection? previous, BookingSelection next) {
    if (previous == null) return;
    if (_changingChoice && previous.doctorId != next.doctorId) {
      setState(() => _changingChoice = false);
    }
    if (next.date != null && previous.date != next.date) _reveal(_slotKey);
  }

  Future<void> _pickPackage(BookingFlowState state) async {
    final controller = ref.read(bookingFlowControllerProvider.notifier);
    await showBookingPackagePicker(
      context,
      packages: state.packages,
      pageSize: controller.listPageSize,
      selectedId: state.selection.packageId,
      onSelected: (id) {
        unawaited(
          controller.selectPackage(id).then((_) {
            if (!mounted) return;
            unawaited(_pickDoctor(ref.read(bookingFlowControllerProvider)));
          }),
        );
      },
    );
  }

  Future<void> _pickDoctor(BookingFlowState state) async {
    if (!mounted) return;
    final controller = ref.read(bookingFlowControllerProvider.notifier);
    await showBookingDoctorPicker(
      context,
      doctors: state.doctors,
      departments: state.departments,
      pageSize: controller.listPageSize,
      selectedId: state.selection.doctorId,
      initialDepartmentId: state.selection.departmentId,
      lockedDepartmentId: state.selectedPackage?.departmentId,
      inPackage: state.selectedPackage != null,
      onSelected: (id) {
        unawaited(
          controller.selectDoctor(id).then((_) {
            if (!mounted) return;
            final current = ref.read(bookingFlowControllerProvider);
            if (current.selection.date == null) {
              unawaited(_pickDate(current));
            }
          }),
        );
      },
    );
  }

  Future<void> _pickDate(BookingFlowState state) async {
    final doctorId = state.selection.doctorId;
    if (doctorId == null || !mounted) return;
    final value = await showBookingCalendar(
      context,
      doctorId: doctorId,
      selectedDate: state.selection.date,
    );
    if (value == null || !mounted) return;
    await ref.read(bookingFlowControllerProvider.notifier).selectDate(value);
  }

  void _pollSlotsIfVisible() {
    if (!mounted ||
        !TickerMode.of(context) ||
        ModalRoute.of(context)?.isCurrent != true) {
      return;
    }
    final state = ref.read(bookingFlowControllerProvider);
    if (state.selection.doctorId == null ||
        state.selection.date == null ||
        state.isSlotsLoading) {
      return;
    }
    unawaited(ref.read(bookingFlowControllerProvider.notifier).refreshSlots());
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(bookingFlowControllerProvider);
    final submission = ref.watch(bookingSubmissionControllerProvider);
    final controller = ref.read(bookingFlowControllerProvider.notifier);
    final periodLabel = switch (_timePeriod) {
      'MORNING' => 'Buổi sáng',
      'AFTERNOON' => 'Buổi chiều',
      'EVENING' => 'Buổi tối',
      _ => null,
    };
    final slots = state.slots
        .where(
          (slot) => switch (_timePeriod) {
            'MORNING' => slot.startTime.compareTo('12:00') < 0,
            'AFTERNOON' =>
              slot.startTime.compareTo('12:00') >= 0 &&
                  slot.startTime.compareTo('18:00') < 0,
            'EVENING' => slot.startTime.compareTo('18:00') >= 0,
            _ => true,
          },
        )
        .toList(growable: false);
    final isPackageMode =
        state.selection.serviceMode == BookingServiceMode.package;
    ref.listen(
      bookingFlowControllerProvider.select((value) => value.selection),
      (previous, next) => _revealNextStep(previous, next),
    );

    final content = Scaffold(
      appBar: AppBar(
        leading: widget.returnTo == null
            ? null
            : IconButton(
                tooltip: 'Quay lại',
                onPressed: () => returnFromBooking(context, widget.returnTo!),
                icon: const Icon(Icons.arrow_back_outlined),
              ),
        title: const Text('Đặt lịch khám'),
        actions: [
          if (state.selection.departmentId != null)
            TextButton(
              onPressed: controller.clearSelection,
              child: const Text('Làm lại'),
            ),
          const SizedBox(width: AppSpacing.xs),
        ],
      ),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: controller.load,
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(
              AppSpacing.lg,
              AppSpacing.xs,
              AppSpacing.lg,
              AppSpacing.xxl,
            ),
            children: [
              BookingJourneyIndicator(
                currentStep: state.selectedDoctor == null ? 0 : 1,
                finalStepLabel:
                    ref.watch(authControllerProvider).isAuthenticated
                    ? 'Hoàn tất'
                    : 'Xác thực',
              ),
              const SizedBox(height: AppSpacing.md),
              if (widget.dependentId != null)
                BookingForPerson(
                  dependentId: widget.dependentId!,
                  onClear: _clearDependent,
                ),
              if (submission.pending != null &&
                  submission.status != BookingSubmissionStatus.success) ...[
                const SizedBox(height: AppSpacing.md),
                BookingPendingCard(
                  bookingCode: submission.pending!.bookingCode,
                ),
              ],
              if (state.error != null) ...[
                const SizedBox(height: AppSpacing.md),
                AppErrorBanner(
                  error: state.error!,
                  onDismiss: controller.dismissError,
                ),
                const SizedBox(height: AppSpacing.xs),
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton.icon(
                    onPressed: _kunSlotResult == SelectedSlotValidation.failed
                        ? _applyRoutePreset
                        : state.selection.date == null
                        ? controller.load
                        : controller.refreshSlots,
                    icon: const Icon(Icons.refresh_outlined),
                    label: const Text('Thử lại'),
                  ),
                ),
              ],
              if (_kunSlotResult == SelectedSlotValidation.unavailable) ...[
                const SizedBox(height: AppSpacing.sm),
                const BookingInlineEmpty(
                  message:
                      'Giờ đã chọn trong Kun không còn khả dụng. Vui lòng chọn giờ khác.',
                ),
              ],
              const SizedBox(height: AppSpacing.lg),
              if (state.isCatalogLoading) ...[
                const AppLoadingSkeleton(height: 94),
                const SizedBox(height: AppSpacing.sm),
                const AppLoadingSkeleton(height: 190),
              ] else if (state.departments.isEmpty) ...[
                AppEmptyState(
                  icon: Icons.local_hospital_outlined,
                  title: 'Chưa có chuyên khoa khả dụng',
                  message: 'Kéo xuống để tải lại danh sách từ cơ sở khám.',
                  action: FilledButton.icon(
                    onPressed: controller.load,
                    icon: const Icon(Icons.refresh_outlined),
                    label: const Text('Tải lại'),
                  ),
                ),
              ] else ...[
                if (state.selectedDoctor case final doctor?
                    when !_changingChoice)
                  BookingPickRow(
                    key: const ValueKey('booking-choice'),
                    icon: Icons.person_search_outlined,
                    label: isPackageMode
                        ? state.selectedPackage?.name ?? 'Khám theo gói'
                        : 'Khám theo bác sĩ',
                    placeholder: '',
                    value: doctor.displayName,
                    detail:
                        '${doctor.departmentName} · ${formatVnd(isPackageMode ? state.selectedPackage?.finalPrice ?? 0 : doctor.consultationFee)}',
                    leading: BookingDoctorAvatar(doctor: doctor, radius: 20),
                    actionLabel: 'Đổi',
                    onTap: () => setState(() => _changingChoice = true),
                  )
                else ...[
                  BookingServiceModePicker(
                    selected: state.selection.serviceMode,
                    onSelected: controller.selectServiceMode,
                  ),
                  const SizedBox(height: AppSpacing.md),
                  if (isPackageMode) ...[
                    BookingPickRow(
                      key: const ValueKey('booking-pick-package'),
                      icon: packageIcon(state.selectedPackage?.departmentName),
                      label: 'Gói khám',
                      placeholder: 'Chọn gói khám',
                      value: state.selectedPackage?.name,
                      detail: state.selectedPackage == null
                          ? null
                          : formatVnd(state.selectedPackage!.finalPrice),
                      enabled: state.packages.isNotEmpty,
                      onTap: () => _pickPackage(state),
                    ),
                    const SizedBox(height: AppSpacing.sm),
                  ],
                  BookingPickRow(
                    key: const ValueKey('booking-pick-doctor'),
                    icon: Icons.person_search_outlined,
                    label: 'Bác sĩ',
                    placeholder: 'Chọn bác sĩ',
                    value: state.selectedDoctor?.displayName,
                    detail: state.selectedDoctor == null
                        ? (isPackageMode && state.selectedPackage == null
                              ? 'Chọn gói khám trước'
                              : null)
                        : '${state.selectedDoctor!.departmentName} · '
                              '${isPackageMode ? 'Đã gồm trong gói' : formatVnd(state.selectedDoctor!.consultationFee)}',
                    leading: state.selectedDoctor == null
                        ? null
                        : BookingDoctorAvatar(
                            doctor: state.selectedDoctor!,
                            radius: 20,
                          ),
                    enabled: !isPackageMode || state.selectedPackage != null,
                    onTap: () => _pickDoctor(state),
                  ),
                ],
                const SizedBox(height: AppSpacing.sm),
                if (state.selection.doctorId == null)
                  BookingPickRow(
                    key: const ValueKey('booking-pick-date-disabled'),
                    icon: Icons.calendar_month_outlined,
                    label: 'Ngày khám',
                    placeholder: 'Chọn ngày khám',
                    detail: 'Chọn bác sĩ trước',
                    enabled: false,
                    onTap: () {},
                  )
                else ...[
                  const SizedBox(height: AppSpacing.xs),
                  Wrap(
                    alignment: WrapAlignment.spaceBetween,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      Text(
                        'Ngày khám',
                        style: Theme.of(context).textTheme.titleMedium,
                      ),
                      TextButton.icon(
                        key: const ValueKey('booking-pick-date'),
                        onPressed: () => _pickDate(state),
                        icon: const Icon(Icons.calendar_month_outlined),
                        label: const Text('Xem lịch tháng'),
                      ),
                    ],
                  ),
                  BookingDayStrip(
                    doctorId: state.selection.doctorId!,
                    selectedDate: state.selection.date,
                    onSelected: controller.selectDate,
                  ),
                ],
                if (state.selection.doctorId != null &&
                    state.selection.date != null) ...[
                  const SizedBox(height: AppSpacing.lg),
                  Text(
                    'Giờ trống ngày ${formatDateVi(state.selection.date!)}',
                    key: _slotKey,
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  if (periodLabel != null)
                    Wrap(
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        Text(periodLabel),
                        TextButton(
                          onPressed: () => setState(() => _timePeriod = null),
                          child: const Text('Xem mọi giờ'),
                        ),
                      ],
                    ),
                  if (state.isSlotsLoading)
                    const AppLoadingSkeleton(height: 88)
                  else if (slots.isEmpty)
                    BookingInlineEmpty(
                      message: periodLabel != null && state.slots.isNotEmpty
                          ? 'Buổi này không còn giờ trống. Chọn “Xem mọi giờ” để xem các giờ khác.'
                          : 'Ngày này chưa còn giờ trống. Hãy chọn ngày khác.',
                    )
                  else
                    BookingSlotPicker(
                      items: slots,
                      selectedId: state.selection.slotId,
                      onSelected: controller.selectSlot,
                    ),
                ],
              ],
            ],
          ),
        ),
      ),
      bottomNavigationBar: state.selectedSlot == null
          ? null
          : BookingStickySummary(
              state: state,
              onContinue: () => context.push(_patientLocation),
            ),
    );
    final returnTo = widget.returnTo;
    if (returnTo == null) return content;
    return BackButtonListener(
      onBackButtonPressed: () async {
        // Tab đặt lịch vẫn được giữ khi đang xem màn khác: chỉ nhận thao tác lùi khi chính nó đang hiện.
        if (GoRouter.of(context).state.uri.path != '/booking') return false;
        returnFromBooking(context, returnTo);
        return true;
      },
      child: content,
    );
  }
}
