/// Lịch hẹn, hóa đơn và phiếu khám của cùng một lần khám; máy chủ chỉ gửi ở màn chi tiết.
class RelatedRecords {
  const RelatedRecords({
    required this.appointmentId,
    this.invoiceId,
    this.invoiceUnpaid = false,
    this.recordId,
  });

  static RelatedRecords? fromJson(Object? json) {
    if (json is! Map) return null;
    final appointmentId = json['appointmentId'];
    if (appointmentId is! String) return null;
    return RelatedRecords(
      appointmentId: appointmentId,
      invoiceId: json['invoiceId'] as String?,
      invoiceUnpaid: json['invoiceStatus'] == 'UNPAID',
      recordId: json['recordId'] as String?,
    );
  }

  final String appointmentId;
  final String? invoiceId;
  final bool invoiceUnpaid;
  final String? recordId;
}
