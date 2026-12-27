/// Kiểm hình thức mã thẻ BHYT, cùng quy tắc với máy chủ (backend/src/utils/healthInsurance.ts) và web.
/// Đúng hình thức chưa có nghĩa là thẻ dùng được: quầy tiếp nhận mới đối chiếu thẻ thật.
library;

const insuranceCodeMessage =
    'Mã thẻ BHYT gồm 2 chữ và 13 số (ví dụ DN4010123456789), hoặc 10 hay 12 số. '
    'Vui lòng xem lại trên thẻ.';

const insuranceCodeHint =
    'Nhập như trên thẻ. Quầy tiếp nhận sẽ đối chiếu thẻ khi bạn đến khám.';

final _codePattern = RegExp(r'^(?:[A-Z]{2}[1-5]\d{12}|\d{10}|\d{12})$');

String normalizeInsuranceCode(String value) =>
    value.replaceAll(RegExp(r'[\s.\-]'), '').toUpperCase();

/// Lỗi của ô mã thẻ; null là hợp lệ.
String? insuranceCodeError(String? value) {
  final code = normalizeInsuranceCode(value ?? '');
  if (code.isEmpty) return 'Vui lòng nhập mã thẻ BHYT.';
  return _codePattern.hasMatch(code) ? null : insuranceCodeMessage;
}

/// Câu người khám đọc về thẻ của mình, giống trên web.
String patientInsuranceText(String? status, String? rejectReason) =>
    switch (status) {
      'VERIFIED' => 'Đã đối chiếu thẻ, được áp dụng',
      'REJECTED' => 'Không áp dụng: ${rejectReason ?? 'xem lại tại quầy'}',
      _ => 'Đã khai, mang thẻ hoặc mở VssID để quầy đối chiếu',
    };
