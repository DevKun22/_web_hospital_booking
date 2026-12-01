import 'package:file_picker/file_picker.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hospital_booking_mobile/features/doctor/domain/doctor_attachment.dart';
import 'package:image_picker/image_picker.dart';

/// Chọn tệp đính kèm cho xét nghiệm: chụp ảnh phiếu, chọn ảnh trong máy hoặc chọn tệp PDF. Tách thành giao diện để test
/// không cần mở bộ chọn thật của hệ điều hành.
abstract interface class DoctorFilePicker {
  Future<DoctorAttachment?> pickPhoto({required bool camera});
  Future<DoctorAttachment?> pickDocument();
}

final doctorFilePickerProvider = Provider<DoctorFilePicker>(
  (ref) => PluginDoctorFilePicker(),
);

class PluginDoctorFilePicker implements DoctorFilePicker {
  final _images = ImagePicker();

  @override
  Future<DoctorAttachment?> pickPhoto({required bool camera}) async {
    // Giảm cỡ ảnh chụp để dưới giới hạn 10 MB mà vẫn đọc rõ chữ trên phiếu.
    final file = await _images.pickImage(
      source: camera ? ImageSource.camera : ImageSource.gallery,
      maxWidth: 2400,
      imageQuality: 85,
    );
    if (file == null) return null;
    return DoctorAttachment(name: file.name, bytes: await file.readAsBytes());
  }

  @override
  Future<DoctorAttachment?> pickDocument() async {
    final file = await FilePicker.pickFile(
      type: FileType.custom,
      allowedExtensions: const ['pdf', 'jpg', 'jpeg', 'png', 'webp'],
    );
    if (file == null) return null;
    return DoctorAttachment(name: file.name, bytes: await file.readAsBytes());
  }
}
