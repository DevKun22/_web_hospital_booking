import 'package:hospital_booking_mobile/core/state/related_records.dart';
import 'package:hospital_booking_mobile/core/formatters/professional_name_formatter.dart';

import 'package:hospital_booking_mobile/core/network/json_readers.dart';
import 'package:hospital_booking_mobile/core/state/patient_list_page.dart';
import 'package:hospital_booking_mobile/features/invoices/domain/patient_payment.dart';

enum PatientInvoiceStatus {
  unpaid('UNPAID'),
  paid('PAID'),
  cancelled('CANCELLED'),
  refunded('REFUNDED'),
  unknown('UNKNOWN');

  const PatientInvoiceStatus(this.apiValue);

  factory PatientInvoiceStatus.fromApi(dynamic value) {
    final normalized = value?.toString().toUpperCase();
    return PatientInvoiceStatus.values.firstWhere(
      (status) => status.apiValue == normalized,
      orElse: () => PatientInvoiceStatus.unknown,
    );
  }

  final String apiValue;

  String get label => switch (this) {
    PatientInvoiceStatus.unpaid => 'Chưa thanh toán',
    PatientInvoiceStatus.paid => 'Đã thanh toán',
    PatientInvoiceStatus.cancelled => 'Đã hủy',
    PatientInvoiceStatus.refunded => 'Đã hoàn tiền',
    PatientInvoiceStatus.unknown => 'Đang cập nhật',
  };

  String get guidance => switch (this) {
    PatientInvoiceStatus.unpaid =>
      'Vui lòng thanh toán theo hướng dẫn của cơ sở khám.',
    PatientInvoiceStatus.paid => 'Hóa đơn đã được ghi nhận thanh toán.',
    PatientInvoiceStatus.cancelled => 'Hóa đơn này không còn hiệu lực.',
    PatientInvoiceStatus.refunded =>
      'Khoản thanh toán đã được xử lý hoàn tiền.',
    PatientInvoiceStatus.unknown => 'Trạng thái hóa đơn đang được đồng bộ.',
  };

  String get amountLabel => switch (this) {
    PatientInvoiceStatus.unpaid => 'Cần thanh toán',
    PatientInvoiceStatus.paid => 'Đã thanh toán',
    PatientInvoiceStatus.refunded => 'Đã hoàn tiền',
    PatientInvoiceStatus.cancelled ||
    PatientInvoiceStatus.unknown => 'Giá trị hóa đơn',
  };
}

enum PatientPaymentMethod {
  cash('CASH', 'Tiền mặt'),
  card('CARD', 'Thẻ'),
  bankTransfer('BANK_TRANSFER', 'Chuyển khoản'),
  vnpay('VNPAY', 'VNPay'),
  other('OTHER', 'Khác');

  const PatientPaymentMethod(this.apiValue, this.label);

  factory PatientPaymentMethod.fromApi(dynamic value) =>
      PatientPaymentMethod.values.firstWhere(
        (method) => method.apiValue == value?.toString().toUpperCase(),
        orElse: () => PatientPaymentMethod.other,
      );

  final String apiValue;
  final String label;
}

enum PatientInsuranceRoute {
  rightRoute('RIGHT_ROUTE', 'Đúng tuyến'),
  wrongRoute('WRONG_ROUTE', 'Trái tuyến'),
  referral('REFERRAL', 'Chuyển tuyến'),
  emergency('EMERGENCY', 'Cấp cứu'),
  service('SERVICE', 'Dịch vụ');

  const PatientInsuranceRoute(this.apiValue, this.label);

  factory PatientInsuranceRoute.fromApi(dynamic value) =>
      PatientInsuranceRoute.values.firstWhere(
        (route) => route.apiValue == value?.toString().toUpperCase(),
        orElse: () => PatientInsuranceRoute.service,
      );

  final String apiValue;
  final String label;
}

class PatientInvoiceItem {
  const PatientInvoiceItem({
    required this.id,
    required this.description,
    required this.quantity,
    required this.unitPrice,
    required this.amount,
  });

  factory PatientInvoiceItem.fromJson(Map<String, dynamic> json) =>
      PatientInvoiceItem(
        id: jsonText(json['id']),
        description: jsonText(json['description']),
        quantity: jsonInt(json['quantity']),
        unitPrice: jsonInt(json['unitPrice']),
        amount: jsonInt(json['amount']),
      );

  final String id;
  final String description;
  final int quantity;
  final int unitPrice;
  final int amount;
}

/// Một dòng tiền thuốc không được cấp: đang chờ hoàn (chưa có [refundedAt]) hoặc đã hoàn.
class PatientInvoiceRefundLine {
  const PatientInvoiceRefundLine({
    this.id = '',
    required this.description,
    required this.amount,
    this.reason,
    this.refundedAt,
  });

  factory PatientInvoiceRefundLine.fromJson(Map<String, dynamic> json) =>
      PatientInvoiceRefundLine(
        id: jsonText(json['id']),
        description: jsonText(json['description']),
        amount: jsonInt(json['amount']),
        reason: jsonNullableString(json['reason']),
        refundedAt: jsonDateTime(json['refundedAt']),
      );

  /// Trùng mã của dòng thuốc trên hóa đơn.
  final String id;
  final String description;
  final int amount;
  final String? reason;
  final DateTime? refundedAt;

  String get reasonLabel => switch (reason) {
    'OUTSIDE' => 'bạn tự mua thuốc',
    'OUT_OF_STOCK' => 'kho hết thuốc',
    _ => 'bác sĩ hủy đơn thuốc',
  };
}

/// Tiền thuốc phát sinh sau khi hóa đơn chính đã thanh toán; chỉ thu tại quầy.
class PatientInvoiceSupplement {
  const PatientInvoiceSupplement({
    this.id = '',
    required this.supplementCode,
    required this.amount,
    required this.isUnpaid,
    required this.items,
  });

  factory PatientInvoiceSupplement.fromJson(Map<String, dynamic> json) =>
      PatientInvoiceSupplement(
        id: jsonText(json['id']),
        supplementCode: jsonText(json['supplementCode']),
        amount: jsonInt(json['amount']),
        isUnpaid: jsonText(json['status']) == 'UNPAID',
        items: _itemsFrom(json['items']),
      );

  final String id;
  final String supplementCode;
  final int amount;
  final bool isUnpaid;
  final List<PatientInvoiceItem> items;
}

List<PatientInvoiceItem> _itemsFrom(dynamic value) => value is List
    ? value
          .whereType<Map>()
          .map(
            (item) =>
                PatientInvoiceItem.fromJson(Map<String, dynamic>.from(item)),
          )
          .toList(growable: false)
    : const <PatientInvoiceItem>[];

class PatientInvoice {
  const PatientInvoice({
    this.related,
    required this.id,
    required this.invoiceCode,
    required this.totalAmount,
    required this.bhytDiscount,
    required this.finalAmount,
    required this.insuranceEligibleAmount,
    required this.insuranceCoverageRate,
    required this.items,
    required this.status,
    required this.appointmentId,
    required this.bookingCode,
    required this.appointmentDate,
    required this.startTime,
    required this.endTime,
    required this.doctorName,
    required this.departmentName,
    this.insuranceRouteType,
    this.paymentMethod,
    this.paymentReference,
    this.paidAt,
    this.refundReason,
    this.refundReference,
    this.refundedAt,
    this.createdAt,
    this.packageName,
    this.patientName,
    this.dependentProfileId,
    this.supplementDue = 0,
    this.supplements = const [],
    this.refundPending = 0,
    this.refundInProgress,
    this.refundLines = const [],
    this.onlinePayment,
    this.surplusPayments = const [],
  });

  final RelatedRecords? related;

  factory PatientInvoice.fromJson(Map<String, dynamic> json) {
    final appointment = jsonMap(json['appointment']);
    final doctor = jsonMap(appointment['doctor']);
    final doctorUser = jsonMap(doctor['user']);
    final department = jsonMap(appointment['department']);
    final package = jsonMap(appointment['package']);
    return PatientInvoice(
      related: RelatedRecords.fromJson(json['related']),
      id: jsonText(json['id']),
      invoiceCode: jsonText(json['invoiceCode']),
      totalAmount: jsonInt(json['totalAmount']),
      bhytDiscount: jsonInt(json['bhytDiscount']),
      finalAmount: jsonInt(json['finalAmount']),
      insuranceEligibleAmount: jsonInt(json['insuranceEligibleAmount']),
      insuranceCoverageRate: jsonInt(json['insuranceCoverageRate']),
      items: _itemsFrom(json['items']),
      supplementDue: jsonInt(json['supplementDue']),
      supplements: json['supplements'] is List
          ? (json['supplements'] as List<dynamic>)
                .whereType<Map>()
                .map(
                  (item) => PatientInvoiceSupplement.fromJson(
                    Map<String, dynamic>.from(item),
                  ),
                )
                .toList(growable: false)
          : const [],
      refundPending: jsonInt(json['refundPending']),
      refundInProgress: json['refundInProgress'] is Map
          ? PatientRefundInProgress.fromJson(jsonMap(json['refundInProgress']))
          : null,
      refundLines: json['refundLines'] is List
          ? (json['refundLines'] as List<dynamic>)
                .whereType<Map>()
                .map(
                  (item) => PatientInvoiceRefundLine.fromJson(
                    Map<String, dynamic>.from(item),
                  ),
                )
                .toList(growable: false)
          : const [],
      surplusPayments: [
        if (json['surplusPayments'] case final List<dynamic> payments)
          for (final payment in payments.whereType<Map>())
            PatientSurplusPayment.fromJson(jsonMap(payment)),
      ],
      onlinePayment: json['onlinePayment'] is Map
          ? PatientPaymentTransaction.fromJson(jsonMap(json['onlinePayment']))
          : null,
      insuranceRouteType: json['insuranceRouteType'] == null
          ? null
          : PatientInsuranceRoute.fromApi(json['insuranceRouteType']),
      status: PatientInvoiceStatus.fromApi(json['status']),
      paymentMethod: json['paymentMethod'] == null
          ? null
          : PatientPaymentMethod.fromApi(json['paymentMethod']),
      paymentReference: jsonNullableString(json['paymentReference']),
      paidAt: jsonDateTime(json['paidAt']),
      refundReason: jsonNullableString(json['refundReason']),
      refundReference: jsonNullableString(json['refundReference']),
      refundedAt: jsonDateTime(json['refundedAt']),
      createdAt: jsonDateTime(json['createdAt']),
      appointmentId: jsonText(appointment['id']),
      bookingCode: jsonText(appointment['bookingCode']),
      patientName: jsonNullableString(appointment['patientName']),
      dependentProfileId: jsonNullableString(appointment['dependentProfileId']),
      appointmentDate: jsonDateOnly(appointment['appointmentDate']),
      startTime: jsonText(appointment['startTime']),
      endTime: jsonText(appointment['endTime']),
      doctorName: formatProfessionalName(
        title: jsonNullableString(doctor['title']),
        fullName: jsonText(doctorUser['fullName']),
      ),
      departmentName: jsonNullableString(department['name']) ?? '',
      packageName: jsonNullableString(package['name']),
    );
  }

  final String id;
  final String invoiceCode;
  final int totalAmount;
  final int bhytDiscount;
  final int finalAmount;
  final int insuranceEligibleAmount;
  final int insuranceCoverageRate;
  final List<PatientInvoiceItem> items;
  final PatientInsuranceRoute? insuranceRouteType;
  final PatientInvoiceStatus status;
  final PatientPaymentMethod? paymentMethod;
  final String? paymentReference;
  final DateTime? paidAt;
  final String? refundReason;
  final String? refundReference;
  final DateTime? refundedAt;
  final DateTime? createdAt;
  final String appointmentId;
  final String bookingCode;
  final String? patientName;
  final String? dependentProfileId;
  final String appointmentDate;
  final String startTime;
  final String endTime;
  final String doctorName;
  final String departmentName;
  final String? packageName;

  /// Giao dịch online còn dở (đang chờ hoặc đang kiểm tra) do máy chủ cho biết; null là không có.
  final PatientPaymentTransaction? onlinePayment;

  /// Khoản trả thừa được hoàn riêng, hóa đơn không đổi trạng thái.
  final List<PatientSurplusPayment> surplusPayments;

  final int supplementDue;
  final List<PatientInvoiceSupplement> supplements;

  /// Tiền cơ sở khám đang phải hoàn lại cho người khám.
  final int refundPending;

  /// Yêu cầu hoàn toàn bộ đã gửi VNPay, chưa có kết quả; null là không có.
  final PatientRefundInProgress? refundInProgress;
  final List<PatientInvoiceRefundLine> refundLines;

  int get refunded => refundLines
      .where((line) => line.refundedAt != null)
      .fold(0, (sum, line) => sum + line.amount);

  /// Tổng đã trả, kể cả tiền thuốc bổ sung trả tại quầy.
  int get paidTotal =>
      finalAmount +
      supplements
          .where((item) => !item.isUnpaid)
          .fold(0, (sum, item) => sum + item.amount);

  PatientInvoiceRefundLine? refundOf(String itemId) =>
      refundLines.where((line) => line.id == itemId).firstOrNull;

  /// Số tiền còn phải trả: cả hóa đơn khi chưa thanh toán, hoặc phần bổ sung.
  int get amountDue =>
      status == PatientInvoiceStatus.unpaid ? finalAmount : supplementDue;
  bool get isDue => status == PatientInvoiceStatus.unpaid || supplementDue > 0;

  bool get hasInsuranceBenefit =>
      insuranceEligibleAmount > 0 ||
      insuranceCoverageRate > 0 ||
      bhytDiscount > 0 ||
      insuranceRouteType != null;

  String get careUnit => packageName ?? departmentName;
  bool get isDependentInvoice => dependentProfileId != null;
}

typedef InvoicePage = PatientListPage<PatientInvoice>;

class PatientRefundInProgress {
  const PatientRefundInProgress({
    required this.amount,
    required this.note,
    this.requestedAt,
  });

  factory PatientRefundInProgress.fromJson(Map<String, dynamic> json) =>
      PatientRefundInProgress(
        amount: jsonInt(json['amount']),
        note: jsonText(json['note']),
        requestedAt: jsonDateTime(json['requestedAt']),
      );

  final int amount;

  /// Câu giải thích do máy chủ soạn, web và app dùng chung.
  final String note;
  final DateTime? requestedAt;
}

/// Khoản cổng đã nhận nhưng không tính vào hóa đơn (trả trùng, không khớp); lời báo do máy chủ soạn, web dùng chung.
class PatientSurplusPayment {
  const PatientSurplusPayment({
    required this.transactionCode,
    required this.title,
    required this.note,
    this.refundedAt,
  });

  factory PatientSurplusPayment.fromJson(Map<String, dynamic> json) =>
      PatientSurplusPayment(
        transactionCode: json['transactionCode']?.toString() ?? '',
        title: json['title']?.toString() ?? '',
        note: json['note']?.toString() ?? '',
        refundedAt: jsonDateTime(json['refundedAt']),
      );

  final String transactionCode;
  final String title;
  final String note;
  final DateTime? refundedAt;
}
