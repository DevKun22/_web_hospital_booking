/// Cách dùng thuốc trong đơn: đọc, tự tính số lượng và dựng câu gửi máy chủ. Cùng quy tắc với web
/// (frontend/lib/prescription-dosing.ts); sửa một bên thì sửa cả bên kia.
library;

typedef DosingPreset = ({String id, String label, int perDay});

const List<DosingPreset> dosingPresets = [
  (id: '1', label: '1 lần/ngày', perDay: 1),
  (id: '2', label: '2 lần/ngày', perDay: 2),
  (id: '3', label: '3 lần/ngày', perDay: 3),
  (id: '4', label: '4 lần/ngày', perDay: 4),
  (id: 'q8', label: 'Mỗi 8 giờ', perDay: 3),
  (id: 'q12', label: 'Mỗi 12 giờ', perDay: 2),
  (id: 'prn', label: 'Khi cần', perDay: 0),
];

const customFrequency = 'custom';

num? parseDoseNumber(String text) {
  final value = num.tryParse(text.trim().replaceAll(',', '.'));
  return value != null && value.isFinite ? value : null;
}

String formatDoseNumber(num value) {
  final rounded = (value * 100).round() / 100;
  final text = rounded == rounded.roundToDouble()
      ? rounded.toInt().toString()
      : rounded.toString();
  return text.replaceAll('.', ',');
}

class PrescriptionDosing {
  const PrescriptionDosing({
    this.dose = '',
    this.unit = '',
    this.stockUnit = '',
    this.frequencyId = '',
    this.customText = '',
    this.customPerDay = '',
    this.days = '',
    this.doseRaw = '',
    this.daysRaw = '',
  });

  /// Đọc lại các chuỗi đã lưu. Giá trị cũ không đọc được thành số thì giữ nguyên ở [doseRaw], [daysRaw].
  factory PrescriptionDosing.parse({
    String? dosage,
    String? frequency,
    String? duration,
    String? unit,
    bool fromStock = false,
  }) {
    final savedUnit = unit ?? '';
    final savedDose = (dosage ?? '').trim();
    final doseMatch = RegExp(
      r'^(\d+(?:[.,]\d+)?)\s*(.*)$',
    ).firstMatch(savedDose);
    final rest = doseMatch?.group(2) ?? '';
    final otherUnit =
        fromStock &&
        !_sameUnit(rest, savedUnit) &&
        RegExp(r'^\D{1,20}$').hasMatch(rest);
    final readable =
        doseMatch != null &&
        (rest.isEmpty || _sameUnit(rest, savedUnit) || otherUnit);
    final savedFrequency = (frequency ?? '').trim();
    final preset = dosingPresets
        .where(
          (item) => item.label.toLowerCase() == savedFrequency.toLowerCase(),
        )
        .firstOrNull;
    final savedDays = (duration ?? '').trim();
    final daysMatch = RegExp(
      r'^(\d+)\s*ngày$',
      caseSensitive: false,
    ).firstMatch(savedDays);
    return PrescriptionDosing(
      unit: otherUnit ? rest : savedUnit,
      stockUnit: fromStock ? savedUnit : '',
      dose: readable ? doseMatch.group(1)!.replaceAll('.', ',') : '',
      doseRaw: readable ? '' : savedDose,
      frequencyId:
          preset?.id ?? (savedFrequency.isEmpty ? '' : customFrequency),
      customText: preset == null ? savedFrequency : '',
      days: daysMatch?.group(1) ?? '',
      daysRaw: daysMatch == null ? savedDays : '',
    );
  }

  final String dose;

  /// Đơn vị của liều mỗi lần.
  final String unit;

  /// Đơn vị kho cấp (gói, chai...); rỗng với thuốc ngoài danh mục.
  final String stockUnit;

  /// Mã gợi ý trong [dosingPresets], [customFrequency] hoặc rỗng khi chưa chọn.
  final String frequencyId;
  final String customText;

  /// Ghi tay: tổng số đơn vị dùng mỗi ngày, đã gồm liều từng lần.
  final String customPerDay;
  final String days;
  final String doseRaw;
  final String daysRaw;

  bool get isCustom => frequencyId == customFrequency;

  DosingPreset? get _preset =>
      dosingPresets.where((item) => item.id == frequencyId).firstOrNull;

  num? get _dose {
    final value = parseDoseNumber(dose);
    return value != null && value > 0 ? value : null;
  }

  num? get _days {
    final value = parseDoseNumber(days);
    return value != null && value >= 1 ? value : null;
  }

  /// Liều ghi theo đơn vị khác với đơn vị kho cấp, ví dụ liều 10 ml của thuốc cấp theo chai.
  bool get unitsDiffer =>
      stockUnit.isNotEmpty &&
      unit.trim().isNotEmpty &&
      !_sameUnit(unit, stockUnit);

  /// Số lượng cần cấp = liều mỗi lần x số lần mỗi ngày x số ngày, làm tròn lên; null khi chưa đủ dữ kiện, "Khi cần"
  /// hoặc hai đơn vị khác nhau.
  int? get autoQuantity {
    if (unitsDiffer) return null;
    final perDay = isCustom ? parseDoseNumber(customPerDay) : _preset?.perDay;
    final dayCount = _days;
    if (perDay == null || perDay <= 0 || dayCount == null) return null;
    if (isCustom) return (perDay * dayCount - 1e-9).ceil();
    final each = _dose;
    return each == null ? null : (each * perDay * dayCount - 1e-9).ceil();
  }

  String? get dosageText {
    final value = _dose;
    if (value == null) return _orNull(doseRaw);
    return [
      formatDoseNumber(value),
      if (unit.trim().isNotEmpty) unit.trim(),
    ].join(' ');
  }

  String? get frequencyText => isCustom ? _orNull(customText) : _preset?.label;

  String? get durationText {
    final value = _days;
    return value == null ? _orNull(daysRaw) : '${value.round()} ngày';
  }

  /// Câu người khám sẽ thấy, ví dụ "Mỗi lần 1 viên, 2 lần/ngày, trong 7 ngày."
  String preview(String extra) {
    final dosage = dosageText;
    final parts = [
      if (dosage != null)
        _dose == null ? dosage.toLowerCase() : 'mỗi lần $dosage',
      ?frequencyText?.toLowerCase(),
      if (durationText != null) 'trong $durationText',
    ];
    final sentence = parts.join(', ');
    return [
      if (sentence.isNotEmpty)
        '${sentence[0].toUpperCase()}${sentence.substring(1)}.',
      if (extra.trim().isNotEmpty) extra.trim(),
    ].join(' ');
  }

  String? get doseError => _dose == null && doseRaw.trim().isEmpty
      ? 'Nhập liều mỗi lần, lớn hơn 0.'
      : null;

  String? get daysError =>
      _days == null && daysRaw.trim().isEmpty && frequencyId != 'prn'
      ? 'Nhập số ngày, từ 1 trở lên.'
      : null;

  String? get frequencyError =>
      frequencyId.isEmpty ? 'Chọn số lần dùng hoặc ghi tay.' : null;

  String? get customTextError => isCustom && customText.trim().isEmpty
      ? 'Ghi cách dùng, ví dụ: sáng 1 viên, tối 2 viên.'
      : null;

  String? get customPerDayError =>
      isCustom && (parseDoseNumber(customPerDay) ?? 0) <= 0
      ? 'Nhập tổng mỗi ngày.'
      : null;
}

bool _sameUnit(String a, String b) =>
    a.trim().toLowerCase() == b.trim().toLowerCase();

String? _orNull(String value) => value.trim().isEmpty ? null : value.trim();
