import 'dart:typed_data';

/// Tệp bác sĩ chọn để đính kèm vào kết quả xét nghiệm (PDF hoặc ảnh), đã đọc vào bộ nhớ để tải lên.
class DoctorAttachment {
  const DoctorAttachment({required this.name, required this.bytes});

  final String name;
  final Uint8List bytes;

  /// Loại tệp suy từ đuôi tên tệp; null khi đuôi không được hỗ trợ.
  String? get mimeType => doctorAttachmentMimeOf(name);

  int get size => bytes.length;

  bool get isImage => mimeType?.startsWith('image/') ?? false;

  /// Lỗi bằng tiếng Việt khi tệp không đính kèm được (sai loại, rỗng, quá dung lượng); null khi hợp lệ.
  String? get problem {
    if (mimeType == null) {
      return 'Chỉ đính kèm được tệp PDF, JPG, PNG hoặc WEBP.';
    }
    if (size == 0) return 'Tệp không có dữ liệu.';
    if (size > doctorAttachmentMaxBytes) {
      return 'Tệp quá lớn. Dung lượng tối đa là 10 MB.';
    }
    return null;
  }
}

/// Giới hạn dung lượng tệp đính kèm, khớp với máy chủ.
const doctorAttachmentMaxBytes = 10 * 1024 * 1024;

String? doctorAttachmentMimeOf(String fileName) {
  final dot = fileName.lastIndexOf('.');
  if (dot < 0) return null;
  return switch (fileName.substring(dot + 1).toLowerCase()) {
    'pdf' => 'application/pdf',
    'jpg' || 'jpeg' => 'image/jpeg',
    'png' => 'image/png',
    'webp' => 'image/webp',
    _ => null,
  };
}

/// "1,2 MB", "340 KB": dung lượng ngắn gọn cho dòng tệp đã chọn.
String formatAttachmentSize(int bytes) {
  if (bytes >= 1024 * 1024) {
    return '${(bytes / (1024 * 1024)).toStringAsFixed(1).replaceAll('.', ',')} MB';
  }
  return '${(bytes / 1024).ceil()} KB';
}
