import 'dart:async';

import 'package:flutter/material.dart';
import 'package:hospital_booking_mobile/core/widgets/app_sheet.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';
import 'package:hospital_booking_mobile/core/errors/api_exception.dart';
import 'package:hospital_booking_mobile/core/widgets/app_error_banner.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/doctor/application/doctor_records_controller.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_record.dart';
import 'package:hospital_booking_mobile/features/doctor/presentation/widgets/doctor_tone.dart';

/// Mở bảng chọn thuốc trong danh mục kho (tìm theo tên, mã, hoạt chất). Trả thuốc được chọn, hoặc null khi đóng bảng.
Future<DoctorMedicineOption?> showDoctorMedicinePicker(BuildContext context) =>
    showAppSheet<DoctorMedicineOption>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => const _MedicinePicker(),
    );

class _MedicinePicker extends ConsumerStatefulWidget {
  const _MedicinePicker();

  @override
  ConsumerState<_MedicinePicker> createState() => _MedicinePickerState();
}

class _MedicinePickerState extends ConsumerState<_MedicinePicker> {
  final _search = TextEditingController();
  Timer? _debounce;
  List<DoctorMedicineOption> _items = const [];
  bool _loading = true;
  ApiException? _error;

  @override
  void initState() {
    super.initState();
    unawaited(_load(''));
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  Future<void> _load(String query) async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final items = await ref
          .read(doctorPrescriptionsRepositoryProvider)
          .medicineOptions(query);
      // Bỏ kết quả của lần gõ cũ khi bác sĩ đã gõ tiếp.
      if (mounted && query == _search.text.trim()) {
        setState(() => _items = items);
      }
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _onChanged(String value) {
    setState(() {});
    _debounce?.cancel();
    _debounce = Timer(
      const Duration(milliseconds: 350),
      () => unawaited(_load(value.trim())),
    );
  }

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final colors = context.colors;
    return Padding(
      padding: EdgeInsets.only(
        bottom: MediaQuery.viewInsetsOf(context).bottom,
        left: AppSpacing.page,
        right: AppSpacing.page,
      ),
      child: SizedBox(
        height: MediaQuery.sizeOf(context).height * 0.7,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Chọn thuốc trong kho', style: text.titleMedium),
            const SizedBox(height: AppSpacing.sm),
            AppSearchField(
              key: const Key('medicine-search'),
              controller: _search,
              hintText: 'Tên thuốc, mã hoặc hoạt chất',
              onChanged: _onChanged,
              onClear: () {
                _search.clear();
                _onChanged('');
              },
            ),
            const SizedBox(height: AppSpacing.sm),
            if (_error != null)
              AppErrorBanner(error: _error!, onRetry: () => _load(_search.text))
            else if (_loading && _items.isEmpty)
              const Center(child: CircularProgressIndicator())
            else if (_items.isEmpty)
              Padding(
                padding: const EdgeInsets.only(top: AppSpacing.lg),
                child: Text(
                  'Không có thuốc phù hợp. Bạn vẫn kê được thuốc ngoài danh mục bằng cách nhập tên thuốc.',
                  style: text.bodyMedium?.copyWith(color: colors.muted),
                ),
              )
            else
              Expanded(
                child: ListView.separated(
                  itemCount: _items.length,
                  separatorBuilder: (_, _) => const Divider(height: 1),
                  itemBuilder: (context, index) {
                    final item = _items[index];
                    return ListTile(
                      key: Key('medicine-${item.id}'),
                      contentPadding: EdgeInsets.zero,
                      title: Text(item.name),
                      subtitle: item.detail.isEmpty ? null : Text(item.detail),
                      trailing: AppStatusBadge(
                        label: item.availabilityLabel,
                        tone: appTone(item.availabilityTone),
                      ),
                      onTap: () => Navigator.of(context).pop(item),
                    );
                  },
                ),
              ),
          ],
        ),
      ),
    );
  }
}
