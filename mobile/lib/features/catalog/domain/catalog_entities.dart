import 'package:hospital_booking_mobile/core/formatters/professional_name_formatter.dart';
import 'package:hospital_booking_mobile/core/network/json_readers.dart';

class CatalogDepartment {
  const CatalogDepartment({
    required this.id,
    required this.name,
    this.slug,
    this.description,
    this.triageDescription,
    this.symptomKeywords = const [],
    this.image,
    this.doctorCount = 0,
    this.packageCount = 0,
    this.availableSlotCount = 0,
  });

  factory CatalogDepartment.fromJson(Map<String, dynamic> json) =>
      CatalogDepartment(
        id: jsonString(json['id']),
        name: jsonString(json['name']),
        slug: jsonNullableString(json['slug']),
        description: jsonNullableString(json['description']),
        triageDescription: jsonNullableString(json['triageDescription']),
        symptomKeywords: [
          for (final item in json['symptomKeywords'] as List? ?? const [])
            jsonString(item),
        ],
        image: jsonNullableString(json['image']),
        doctorCount: jsonInt(json['doctorCount']),
        packageCount: jsonInt(json['packageCount']),
        availableSlotCount: jsonInt(json['availableSlotCount']),
      );

  final String id;
  final String name;
  final String? slug;
  final String? description;
  final String? triageDescription;
  final List<String> symptomKeywords;
  final String? image;

  /// Vài dấu hiệu hay gặp để người khám tự nhận ra khoa cần tới; khoa chưa nhập thì dùng mô tả.
  /// Web dùng cùng quy tắc ở `frontend/lib/department-signs.ts`.
  String get signs {
    final keywords = symptomKeywords.where((item) => item.isNotEmpty).take(3);
    final text = keywords.isNotEmpty
        ? keywords.join(', ')
        : triageDescription ?? description ?? '';
    return text.isEmpty ? '' : text[0].toUpperCase() + text.substring(1);
  }

  /// Ba số dưới đây chỉ có ở danh mục `/departments/catalog`; nơi khác để 0.
  final int doctorCount;
  final int packageCount;
  final int availableSlotCount;

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'slug': slug,
    'description': description,
    'triageDescription': triageDescription,
    'symptomKeywords': symptomKeywords,
    'image': image,
  };
}

/// Một mốc trong quá trình công tác của bác sĩ.
class DoctorCareerEntry {
  const DoctorCareerEntry({
    required this.period,
    required this.place,
    this.role,
  });

  factory DoctorCareerEntry.fromJson(Map<String, dynamic> json) =>
      DoctorCareerEntry(
        period: jsonString(json['period']),
        place: jsonString(json['place']),
        role: jsonNullableString(json['role']),
      );

  final String period;
  final String place;
  final String? role;
}

class CatalogDoctor {
  const CatalogDoctor({
    required this.id,
    required this.fullName,
    required this.departmentName,
    required this.consultationFee,
    this.departmentId = '',
    this.title,
    this.bio,
    this.specialization,
    this.avatar,
    this.experience,
    this.averageRating = 0,
    this.reviewCount = 0,
    this.todayAvailableSlots = const [],
    this.expertise = const [],
    this.schedules = const [],
    this.reviews = const [],
    this.motto,
    this.career = const [],
    this.memberships = const [],
    this.profileReviewerName,
    this.profileUpdatedAt,
  });

  factory CatalogDoctor.fromJson(Map<String, dynamic> json) {
    final user = jsonMap(json['user']);
    final department = jsonMap(json['department']);
    final reviewSummary = jsonMap(json['reviewSummary']);
    return CatalogDoctor(
      id: jsonString(json['id']),
      fullName: jsonString(user['fullName']),
      departmentId: jsonString(department['id']),
      departmentName: jsonString(department['name']),
      consultationFee: jsonNumber(json['consultationFee']),
      title: jsonNullableString(json['title']),
      bio: jsonNullableString(json['bio']),
      specialization: jsonNullableString(json['specialization']),
      avatar: jsonNullableString(user['avatar']),
      experience: jsonNullableInt(json['experience']),
      averageRating: jsonNumber(reviewSummary['averageRating']),
      reviewCount: jsonNullableInt(reviewSummary['count']) ?? 0,
      todayAvailableSlots: decodeJsonList(
        json['todayAvailableSlots'],
        CatalogDoctorSlot.fromJson,
      ),
      expertise: json['expertise'] is List
          ? [
              for (final item in json['expertise'] as List<dynamic>)
                if (jsonNullableString(item) != null) jsonString(item),
            ]
          : const [],
      schedules: decodeJsonList(json['schedules'], DoctorWeeklyShift.fromJson),
      reviews: decodeJsonList(
        json['publicReviews'],
        DoctorPublicReview.fromJson,
      ),
      motto: jsonNullableString(json['motto']),
      career: decodeJsonList(
        json['careerTimeline'],
        DoctorCareerEntry.fromJson,
      ).where((e) => e.period.isNotEmpty && e.place.isNotEmpty).toList(),
      memberships: json['memberships'] is List
          ? [
              for (final item in json['memberships'] as List<dynamic>)
                if (jsonNullableString(item) != null) jsonString(item),
            ]
          : const [],
      profileReviewerName: jsonNullableString(json['profileReviewerName']),
      profileUpdatedAt: DateTime.tryParse(
        jsonString(json['profileUpdatedAt']),
      )?.toLocal(),
    );
  }

  final String id;
  final String fullName;
  final String departmentId;
  final String departmentName;
  final double consultationFee;
  final String? title;
  final String? bio;
  final String? specialization;
  final String? avatar;
  final int? experience;
  final double averageRating;
  final int reviewCount;
  final List<CatalogDoctorSlot> todayAvailableSlots;

  /// Thế mạnh chuyên môn, ca khám theo tuần và đánh giá công khai: chỉ có ở hồ sơ chi tiết `/doctors/:id`.
  final List<String> expertise;
  final List<DoctorWeeklyShift> schedules;
  final List<DoctorPublicReview> reviews;

  /// Phần giới thiệu do bác sĩ soạn và quản trị đã duyệt: tâm niệm, quá trình công tác, hiệp hội, người duyệt.
  final String? motto;
  final List<DoctorCareerEntry> career;
  final List<String> memberships;
  final String? profileReviewerName;
  final DateTime? profileUpdatedAt;

  String get displayName =>
      formatProfessionalName(title: title, fullName: fullName);

  Map<String, dynamic> toJson() => {
    'id': id,
    'title': title,
    'bio': bio,
    'specialization': specialization,
    'experience': experience,
    'consultationFee': consultationFee,
    'reviewSummary': {'averageRating': averageRating, 'count': reviewCount},
    'todayAvailableSlots': todayAvailableSlots
        .map((slot) => slot.toJson())
        .toList(growable: false),
    'user': {'fullName': fullName, 'avatar': avatar},
    'department': {'id': departmentId, 'name': departmentName},
  };
}

/// Một ca khám trong tuần của bác sĩ. [dayOfWeek] theo máy chủ: 0 là Chủ nhật, 1 là Thứ 2.
class DoctorWeeklyShift {
  const DoctorWeeklyShift({
    required this.dayOfWeek,
    required this.startTime,
    required this.endTime,
    this.facilityName,
    this.facilityAddress,
  });

  factory DoctorWeeklyShift.fromJson(Map<String, dynamic> json) {
    final facility = jsonMap(json['facility']);
    return DoctorWeeklyShift(
      dayOfWeek: jsonInt(json['dayOfWeek']),
      startTime: jsonString(json['startTime']),
      endTime: jsonString(json['endTime']),
      facilityName: jsonNullableString(facility['name']),
      facilityAddress: jsonNullableString(facility['address']),
    );
  }

  final int dayOfWeek;
  final String startTime;
  final String endTime;
  final String? facilityName;
  final String? facilityAddress;
}

/// Đánh giá công khai của người khám về bác sĩ: số sao tổng và lời nhận xét.
class DoctorPublicReview {
  const DoctorPublicReview({
    required this.id,
    required this.rating,
    required this.comment,
    this.createdAt,
  });

  factory DoctorPublicReview.fromJson(Map<String, dynamic> json) =>
      DoctorPublicReview(
        id: jsonString(json['id']),
        rating: jsonInt(json['rating']),
        comment: jsonString(json['comment']),
        createdAt: jsonDateTime(json['createdAt']),
      );

  final String id;
  final int rating;
  final String comment;
  final DateTime? createdAt;
}

class CatalogDoctorSlot {
  const CatalogDoctorSlot({required this.startTime, required this.endTime});

  factory CatalogDoctorSlot.fromJson(Map<String, dynamic> json) =>
      CatalogDoctorSlot(
        startTime: jsonString(json['startTime']),
        endTime: jsonString(json['endTime']),
      );

  final String startTime;
  final String endTime;

  Map<String, dynamic> toJson() => {'startTime': startTime, 'endTime': endTime};
}

class CatalogMedicalPackage {
  const CatalogMedicalPackage({
    required this.id,
    required this.name,
    required this.finalPrice,
    required this.isPopular,
    required this.isBhytSupport,
    this.slug,
    this.summary,
    this.image,
    this.departmentName,
  });

  factory CatalogMedicalPackage.fromJson(Map<String, dynamic> json) =>
      CatalogMedicalPackage(
        id: jsonString(json['id']),
        name: jsonString(json['name']),
        finalPrice: jsonNumber(json['finalPrice']),
        isPopular: json['isPopular'] == true,
        isBhytSupport: json['isBHYTSupport'] == true,
        slug: jsonNullableString(json['slug']),
        summary:
            jsonNullableString(json['summary']) ??
            jsonNullableString(json['description']),
        image: jsonNullableString(json['image']),
        departmentName: jsonNullableString(jsonMap(json['department'])['name']),
      );

  final String id;
  final String name;
  final String? slug;
  final String? summary;
  final String? image;
  final String? departmentName;
  final double finalPrice;
  final bool isPopular;
  final bool isBhytSupport;

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'slug': slug,
    'summary': summary,
    'image': image,
    if (departmentName != null) 'department': {'name': departmentName},
    'finalPrice': finalPrice,
    'isPopular': isPopular,
    'isBHYTSupport': isBhytSupport,
  };
}
