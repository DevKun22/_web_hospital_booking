import 'package:hospital_booking_mobile/core/network/connection_status.dart';
import 'package:hospital_booking_mobile/features/catalog/domain/catalog_entities.dart';
import 'dart:async';

import 'package:hospital_booking_mobile/core/formatters/vietnam_time.dart';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/errors/swallowed_error.dart';
import 'package:hospital_booking_mobile/core/providers/app_providers.dart';
import 'package:hospital_booking_mobile/features/booking/data/booking_catalog_repository.dart';
import 'package:hospital_booking_mobile/features/booking/data/booking_selection_store.dart';
import 'package:hospital_booking_mobile/features/booking/domain/booking_catalog.dart';
import 'package:hospital_booking_mobile/features/packages/domain/medical_package.dart';

final bookingSelectionStoreProvider = Provider<BookingSelectionStore>(
  (ref) => SharedBookingSelectionStore(),
);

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

/// Ngày còn giờ trống của bác sĩ trong 14 ngày đặt được; dùng đánh dấu trên lịch tháng.
final doctorAvailableDatesProvider = FutureProvider.autoDispose
    .family<Map<String, int>, String>((ref, doctorId) {
      final today = vietnamToday();
      final from = DateTime(today.year, today.month, today.day);
      final openDays =
          ref.watch(bookingOpenDaysProvider).value ?? bookingWindowDays;
      final to = from.add(Duration(days: openDays - 1));
      return ref
          .watch(bookingCatalogRepositoryProvider)
          .fetchAvailableDates(
            doctorId: doctorId,
            from: formatApiDate(from),
            to: formatApiDate(to),
          );
    });

/// Số ngày tính từ hôm nay (gồm hôm nay) app cho chọn ngày khám. Máy chủ không đặt hạn ngày đặt, chỉ cho hỏi ngày còn giờ
/// tối đa 62 ngày một lần; ngày nào hết giờ trống thì lịch không đánh dấu.
/// Trần số ngày chọn được khi chưa biết cơ sở mở đặt bao lâu (máy chủ vẫn chặn đúng).
const bookingWindowDays = 60;

/// Số ngày cơ sở đang mở đặt trực tuyến (tính cả hôm nay).
final bookingOpenDaysProvider = FutureProvider.autoDispose<int>(
  (ref) => ref.watch(bookingCatalogRepositoryProvider).fetchOpenDays(),
);

final bookingFlowControllerProvider =
    NotifierProvider<BookingFlowController, BookingFlowState>(
      BookingFlowController.new,
    );

enum SelectedSlotValidation { available, unavailable, failed }

class BookingFlowState {
  const BookingFlowState({
    this.departments = const [],
    this.doctors = const [],
    this.packages = const [],
    this.slots = const [],
    this.selection = const BookingSelection(),
    this.error,
    this.isCatalogLoading = false,
    this.isSlotsLoading = false,
  });

  final List<CatalogDepartment> departments;
  final List<CatalogDoctor> doctors;
  final List<MedicalPackage> packages;
  final List<BookingSlot> slots;
  final BookingSelection selection;
  final ApiException? error;
  final bool isCatalogLoading;
  final bool isSlotsLoading;

  List<CatalogDoctor> get visibleDoctors {
    final departmentId = selection.departmentId;
    if (departmentId == null) return doctors;
    return doctors
        .where((doctor) => doctor.departmentId == departmentId)
        .toList(growable: false);
  }

  MedicalPackage? get selectedPackage =>
      _firstWhereOrNull(packages, (item) => item.id == selection.packageId);

  CatalogDepartment? get selectedDepartment => _firstWhereOrNull(
    departments,
    (item) => item.id == selection.departmentId,
  );

  CatalogDoctor? get selectedDoctor =>
      _firstWhereOrNull(doctors, (item) => item.id == selection.doctorId);

  BookingSlot? get selectedSlot =>
      _firstWhereOrNull(slots, (item) => item.id == selection.slotId);
}

class BookingFlowController extends Notifier<BookingFlowState> {
  int _catalogRequestVersion = 0;
  int _slotRequestVersion = 0;
  String? _presetPackageId;
  String? _presetDepartmentId;
  String? _presetDoctorId;
  String? _presetDate;
  String? _presetTimeSlotId;
  bool _presetBrowseSlots = false;
  void Function(SelectedSlotValidation)? _onKunSlotChecked;

  @override
  BookingFlowState build() {
    Future<void>.microtask(load);
    return const BookingFlowState(isCatalogLoading: true);
  }

  Future<void> load() async {
    final requestVersion = ++_catalogRequestVersion;
    _slotRequestVersion += 1;
    state = BookingFlowState(
      departments: state.departments,
      doctors: state.doctors,
      packages: state.packages,
      slots: state.slots,
      selection: state.selection,
      isCatalogLoading: true,
    );

    BookingSelection stored = const BookingSelection();
    try {
      stored = await ref.read(bookingSelectionStoreProvider).read() ?? stored;
    } catch (error) {
      logSwallowedError('booking_flow_controller', error);
      // Local persistence must not prevent loading the live catalog.
    }

    try {
      final catalog = await ref
          .read(bookingCatalogRepositoryProvider)
          .fetchCatalog();
      if (requestVersion != _catalogRequestVersion) return;

      final selection = _validatedSelection(stored, catalog);
      state = BookingFlowState(
        departments: catalog.departments,
        doctors: catalog.doctors,
        packages: catalog.packages,
        selection: selection,
      );
      await _persist(selection);

      if (_hasPreset) {
        await _applyPresetToLoadedCatalog();
      } else {
        final restoredSelection = state.selection;
        if (restoredSelection.doctorId != null &&
            restoredSelection.date != null) {
          await _loadSlots(
            restoredSelection.doctorId!,
            restoredSelection.date!,
          );
        }
      }
    } on ApiException catch (error) {
      if (requestVersion != _catalogRequestVersion) return;
      state = BookingFlowState(
        departments: state.departments,
        doctors: state.doctors,
        packages: state.packages,
        slots: state.slots,
        selection: state.selection,
        error: error,
      );
    }
  }

  bool get _hasPreset =>
      _presetPackageId != null ||
      _presetDepartmentId != null ||
      _presetDoctorId != null ||
      _presetDate != null ||
      _presetTimeSlotId != null ||
      _presetBrowseSlots;

  Future<void> applyPreset({
    String? packageId,
    String? departmentId,
    String? doctorId,
    String? date,
    String? timeSlotId,
    bool browseSlots = false,
    void Function(SelectedSlotValidation)? onKunSlotChecked,
  }) async {
    _presetPackageId = packageId;
    _presetDepartmentId = departmentId;
    _presetDoctorId = doctorId;
    _presetDate = date;
    _presetTimeSlotId = timeSlotId;
    _presetBrowseSlots = browseSlots;
    _onKunSlotChecked = onKunSlotChecked;
    if (!state.isCatalogLoading && state.departments.isNotEmpty) {
      await _applyPresetToLoadedCatalog();
    }
  }

  Future<void> _applyPresetToLoadedCatalog() async {
    final packageId = _presetPackageId;
    final departmentId = _presetDepartmentId;
    final doctorId = _presetDoctorId;
    final date = _presetDate;
    final timeSlotId = _presetTimeSlotId;
    final browseSlots = _presetBrowseSlots;
    final onKunSlotChecked = _onKunSlotChecked;
    _presetPackageId = null;
    _presetDepartmentId = null;
    _presetDoctorId = null;
    _presetDate = null;
    _presetTimeSlotId = null;
    _presetBrowseSlots = false;
    _onKunSlotChecked = null;

    // Mở đặt lịch kèm gói, khoa hoặc bác sĩ (từ Kun, trang bác sĩ…) là một ý định mới: dựng bản nháp lại từ đầu
    // theo đúng những gì đường dẫn nêu. Không ghép với bản nháp cũ, kẻo ngày giờ của lần trước còn sót khi cùng bác sĩ.
    if (browseSlots ||
        packageId != null ||
        departmentId != null ||
        doctorId != null) {
      _slotRequestVersion += 1;
      final selection = BookingSelection(
        serviceMode: packageId != null
            ? BookingServiceMode.package
            : BookingServiceMode.doctor,
      );
      state = BookingFlowState(
        departments: state.departments,
        doctors: state.doctors,
        packages: state.packages,
        selection: selection,
      );
      await _persist(selection);
    }
    if (packageId != null &&
        state.packages.any((item) => item.id == packageId)) {
      await selectPackage(packageId);
    }
    if (departmentId != null &&
        state.departments.any((item) => item.id == departmentId)) {
      await selectDepartment(departmentId);
    }
    if (doctorId != null && state.doctors.any((item) => item.id == doctorId)) {
      final doctor = state.doctors.firstWhere((item) => item.id == doctorId);
      final fixedDepartmentId = state.selectedPackage?.departmentId;
      if (fixedDepartmentId == null ||
          fixedDepartmentId == doctor.departmentId) {
        if (state.selection.departmentId != doctor.departmentId) {
          await selectDepartment(doctor.departmentId);
        }
        await selectDoctor(doctorId);
      }
    }
    if (date != null) {
      await selectDate(date);
    }
    if (onKunSlotChecked != null) {
      if (state.error != null) {
        onKunSlotChecked(SelectedSlotValidation.failed);
      } else if (timeSlotId != null &&
          doctorId != null &&
          date != null &&
          state.selection.doctorId == doctorId &&
          state.selection.date == date &&
          state.selection.packageId == packageId &&
          state.slots.any(
            (slot) => slot.id == timeSlotId && slot.date.startsWith(date),
          )) {
        await selectSlot(timeSlotId);
        onKunSlotChecked(
          state.selection.slotId == timeSlotId
              ? SelectedSlotValidation.available
              : SelectedSlotValidation.unavailable,
        );
      } else {
        onKunSlotChecked(SelectedSlotValidation.unavailable);
      }
      return;
    }
    if (!browseSlots &&
        timeSlotId != null &&
        state.slots.any((slot) => slot.id == timeSlotId)) {
      await selectSlot(timeSlotId);
    }
  }

  Future<void> selectServiceMode(BookingServiceMode mode) async {
    if (state.selection.serviceMode == mode) return;
    _slotRequestVersion += 1;
    final selection = BookingSelection(serviceMode: mode);
    state = BookingFlowState(
      departments: state.departments,
      doctors: state.doctors,
      packages: state.packages,
      selection: selection,
    );
    await _persist(selection);
  }

  Future<void> selectPackage(String packageId) async {
    final packageItem = _firstWhereOrNull(
      state.packages,
      (item) => item.id == packageId,
    );
    if (packageItem == null) return;
    if (state.selection.serviceMode == BookingServiceMode.package &&
        state.selection.packageId == packageId) {
      return;
    }
    _slotRequestVersion += 1;
    final selection = BookingSelection(
      serviceMode: BookingServiceMode.package,
      packageId: packageItem.id,
      departmentId: packageItem.departmentId,
    );
    state = BookingFlowState(
      departments: state.departments,
      doctors: state.doctors,
      packages: state.packages,
      selection: selection,
    );
    await _persist(selection);
  }

  Future<void> clearPackage() async {
    if (state.selection.serviceMode != BookingServiceMode.package ||
        state.selection.packageId == null) {
      return;
    }
    _slotRequestVersion += 1;
    const selection = BookingSelection(serviceMode: BookingServiceMode.package);
    state = BookingFlowState(
      departments: state.departments,
      doctors: state.doctors,
      packages: state.packages,
      selection: selection,
    );
    await _persist(selection);
  }

  Future<void> selectDepartment(String departmentId) async {
    final fixedDepartmentId = state.selectedPackage?.departmentId;
    if (fixedDepartmentId != null && fixedDepartmentId != departmentId) return;
    if (state.selection.departmentId == departmentId) return;
    _slotRequestVersion += 1;
    final selection = BookingSelection(
      serviceMode: state.selection.serviceMode,
      packageId: state.selection.packageId,
      departmentId: departmentId,
    );
    state = BookingFlowState(
      departments: state.departments,
      doctors: state.doctors,
      packages: state.packages,
      selection: selection,
    );
    await _persist(selection);
    // Chuyên khoa chỉ có một bác sĩ thì chọn sẵn để bớt một thao tác.
    final visible = state.visibleDoctors;
    if (visible.length == 1) await selectDoctor(visible.single.id);
  }

  Future<void> selectDoctor(String doctorId) async {
    final doctor = _firstWhereOrNull(
      state.doctors,
      (item) => item.id == doctorId,
    );
    if (doctor == null) return;
    final fixedDepartmentId = state.selectedPackage?.departmentId;
    if (fixedDepartmentId != null && fixedDepartmentId != doctor.departmentId) {
      return;
    }
    if (state.selection.doctorId == doctorId) return;
    final pendingDate = state.selection.doctorId == null
        ? state.selection.date
        : null;
    _slotRequestVersion += 1;
    final selection = BookingSelection(
      serviceMode: state.selection.serviceMode,
      packageId: state.selection.packageId,
      departmentId: doctor.departmentId,
      doctorId: doctor.id,
    );
    state = BookingFlowState(
      departments: state.departments,
      doctors: state.doctors,
      packages: state.packages,
      selection: selection,
    );
    await _persist(selection);
    if (pendingDate != null && state.selection.doctorId == doctorId) {
      await selectDate(pendingDate);
    }
  }

  Future<void> selectDate(String date) async {
    final doctorId = state.selection.doctorId;
    if (!_isSelectableDate(date)) return;
    final selection = BookingSelection(
      serviceMode: state.selection.serviceMode,
      packageId: state.selection.packageId,
      departmentId: state.selection.departmentId,
      doctorId: doctorId,
      date: date,
    );
    state = BookingFlowState(
      departments: state.departments,
      doctors: state.doctors,
      packages: state.packages,
      selection: selection,
      isSlotsLoading: doctorId != null,
    );
    await _persist(selection);
    if (doctorId != null) await _loadSlots(doctorId, date);
  }

  Future<void> selectSlot(String slotId) async {
    if (!state.slots.any((slot) => slot.id == slotId)) return;
    final selection = BookingSelection(
      serviceMode: state.selection.serviceMode,
      packageId: state.selection.packageId,
      departmentId: state.selection.departmentId,
      doctorId: state.selection.doctorId,
      date: state.selection.date,
      slotId: slotId,
    );
    state = BookingFlowState(
      departments: state.departments,
      doctors: state.doctors,
      packages: state.packages,
      slots: state.slots,
      selection: selection,
    );
    await _persist(selection);
  }

  Future<void> refreshSlots() async {
    final doctorId = state.selection.doctorId;
    final date = state.selection.date;
    if (doctorId == null || date == null || state.isSlotsLoading) return;
    await _loadSlots(doctorId, date);
  }

  Future<SelectedSlotValidation> revalidateSelectedSlot() async {
    final selectedSlotId = state.selection.slotId;
    final doctorId = state.selection.doctorId;
    final date = state.selection.date;
    if (selectedSlotId == null || doctorId == null || date == null) {
      return SelectedSlotValidation.unavailable;
    }

    await _loadSlots(doctorId, date);
    if (state.error != null) return SelectedSlotValidation.failed;
    return state.selection.slotId == selectedSlotId &&
            state.slots.any((slot) => slot.id == selectedSlotId)
        ? SelectedSlotValidation.available
        : SelectedSlotValidation.unavailable;
  }

  Future<void> clearSelection() async {
    _slotRequestVersion += 1;
    state = BookingFlowState(
      departments: state.departments,
      doctors: state.doctors,
      packages: state.packages,
    );
    try {
      await ref.read(bookingSelectionStoreProvider).clear();
    } catch (error) {
      logSwallowedError('booking_flow_controller', error);
      // The in-memory reset remains authoritative for the current session.
    }
  }

  void dismissError() => state = BookingFlowState(
    departments: state.departments,
    doctors: state.doctors,
    packages: state.packages,
    slots: state.slots,
    selection: state.selection,
  );

  Future<void> _loadSlots(String doctorId, String date) async {
    final requestVersion = ++_slotRequestVersion;
    state = BookingFlowState(
      departments: state.departments,
      doctors: state.doctors,
      packages: state.packages,
      slots: state.slots,
      selection: state.selection,
      isSlotsLoading: true,
    );
    try {
      final slots = await ref
          .read(bookingCatalogRepositoryProvider)
          .fetchAvailableSlots(doctorId: doctorId, date: date);
      if (requestVersion != _slotRequestVersion) return;
      final selectedSlotId =
          slots.any((slot) => slot.id == state.selection.slotId)
          ? state.selection.slotId
          : null;
      final selection = BookingSelection(
        serviceMode: state.selection.serviceMode,
        packageId: state.selection.packageId,
        departmentId: state.selection.departmentId,
        doctorId: state.selection.doctorId,
        date: state.selection.date,
        slotId: selectedSlotId,
      );
      state = BookingFlowState(
        departments: state.departments,
        doctors: state.doctors,
        packages: state.packages,
        slots: slots,
        selection: selection,
      );
      await _persist(selection);
    } on ApiException catch (error) {
      if (requestVersion != _slotRequestVersion) return;
      state = BookingFlowState(
        departments: state.departments,
        doctors: state.doctors,
        packages: state.packages,
        slots: state.slots,
        selection: state.selection,
        error: error,
      );
    }
  }

  BookingSelection _validatedSelection(
    BookingSelection value,
    BookingCatalog catalog,
  ) {
    final packageItem = value.serviceMode == BookingServiceMode.package
        ? _firstWhereOrNull(
            catalog.packages,
            (item) => item.id == value.packageId,
          )
        : null;
    if (value.serviceMode == BookingServiceMode.package &&
        packageItem == null) {
      return const BookingSelection(serviceMode: BookingServiceMode.package);
    }

    final departmentId = packageItem?.departmentId ?? value.departmentId;
    final departmentExists = catalog.departments.any(
      (item) => item.id == departmentId,
    );
    if (!departmentExists) {
      return BookingSelection(
        serviceMode: value.serviceMode,
        packageId: packageItem?.id,
      );
    }

    final doctor = _firstWhereOrNull(
      catalog.doctors,
      (item) => item.id == value.doctorId && item.departmentId == departmentId,
    );
    if (doctor == null) {
      return BookingSelection(
        serviceMode: value.serviceMode,
        packageId: packageItem?.id,
        departmentId: departmentId,
      );
    }
    final date = value.date != null && _isSelectableDate(value.date!)
        ? value.date
        : null;
    return BookingSelection(
      serviceMode: value.serviceMode,
      packageId: packageItem?.id,
      departmentId: departmentId,
      doctorId: value.doctorId,
      date: date,
      slotId: date == null ? null : value.slotId,
    );
  }

  Future<void> _persist(BookingSelection selection) async {
    try {
      await ref.read(bookingSelectionStoreProvider).write(selection);
    } catch (error) {
      logSwallowedError('booking_flow_controller', error);
      // A storage failure does not invalidate a live, server-verified choice.
    }
  }
}

T? _firstWhereOrNull<T>(Iterable<T> values, bool Function(T) test) {
  for (final value in values) {
    if (test(value)) return value;
  }
  return null;
}

bool _isSelectableDate(String value) {
  final parsed = DateTime.tryParse(value);
  if (parsed == null) return false;
  final vietnamToday = toVietnamTime(DateTime.now());
  final today = DateTime(
    vietnamToday.year,
    vietnamToday.month,
    vietnamToday.day,
  );
  final date = DateTime(parsed.year, parsed.month, parsed.day);
  final lastDate = today.add(const Duration(days: bookingWindowDays - 1));
  return !date.isBefore(today) && !date.isAfter(lastDate);
}
