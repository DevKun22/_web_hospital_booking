import { vary } from "./rules/variants.js";

// Mọi câu cố định của Kun nằm ở đây và dùng một giọng: xưng "Kun", gọi người dùng là "Quý khách", nói chủ động ("Kun tìm được…") thay vì
// bị động ("đã được ghi nhận") và không nhắc "hệ thống". Test `chatbotTone` giữ quy ước này. Số liệu, giờ trống, giá không nằm trong
// các câu này: chúng đến từ dữ liệu thật (thẻ kết quả) hoặc từ AI có kiểm nguồn.

export const chatbotReplies = {
  changeDatePrompt: "Quý khách muốn khám ngày nào? Quý khách cứ nói tự nhiên, ví dụ \"ngày mai\", \"sáng thứ hai tuần sau\" hoặc \"10/6\".",

  departmentSelected: (departmentName?: string) =>
    departmentName
      ? `Kun chọn ${departmentName} cho Quý khách rồi. Quý khách muốn khám theo gói hay chọn thẳng một bác sĩ?`
      : "Kun ghi lại chuyên khoa Quý khách chọn rồi. Quý khách muốn khám theo gói hay chọn thẳng một bác sĩ?",

  get departmentListGuide() {
    return vary([
      "Quý khách đang gặp vấn đề gì? Cứ mô tả vài triệu chứng (ví dụ \"đau đầu, chóng mặt mấy ngày nay\"), Kun sẽ gợi ý chuyên khoa phù hợp. Nếu đã biết cần khám gì, Quý khách chọn nhanh một chuyên khoa bên dưới.",
      "Quý khách kể Kun nghe triệu chứng đang gặp nhé, ví dụ \"ho kéo dài, hay mệt\", Kun sẽ gợi ý chuyên khoa hợp lý. Còn nếu đã biết cần khám khoa nào thì Quý khách chọn ngay bên dưới.",
      "Kun có thể gợi ý chuyên khoa nếu Quý khách mô tả triệu chứng (bị từ bao giờ, ở đâu càng rõ càng tốt). Hoặc Quý khách chọn thẳng một chuyên khoa dưới đây.",
    ]);
  },

  packageList: (hasPackages: boolean) =>
    hasPackages
      ? vary([
          "Kun tìm được một số gói khám đang mở. Quý khách chọn gói phù hợp, Kun sẽ cho Quý khách xem bác sĩ và lịch trống.",
          "Đây là các gói khám đang mở. Quý khách chọn một gói để xem bác sĩ và lịch trống nhé.",
        ])
      : "Hiện chưa có gói khám phù hợp với chuyên khoa Quý khách chọn. Quý khách thử chuyên khoa khác, hoặc nhờ nhân viên hỗ trợ nhé.",

  packageSelected: (packageName?: string) =>
    packageName
      ? `Kun chọn ${packageName} cho Quý khách rồi. Giờ Quý khách chọn bác sĩ hoặc một khung giờ trống để tiếp tục nhé.`
      : "Kun ghi lại gói khám Quý khách chọn rồi. Giờ Quý khách chọn bác sĩ hoặc một khung giờ trống để tiếp tục nhé.",

  packageSelectedWithSlots: (packageName?: string) =>
    packageName
      ? `Kun chọn ${packageName} cho Quý khách rồi. Đây là những khung giờ gần nhất phù hợp với gói này.`
      : "Kun ghi lại gói khám Quý khách chọn rồi. Đây là những khung giờ gần nhất phù hợp.",

  doctorSlotFoundAfterDateMiss: (dateLabel: string, nearestDateLabel: string) =>
    vary([
      `Bác sĩ này chưa có giờ trống ngày ${dateLabel}. Lịch gần nhất là ngày ${nearestDateLabel}, Quý khách xem các giờ bên dưới nhé.`,
      `Ngày ${dateLabel} bác sĩ chưa còn giờ trống, Kun tìm được lịch sớm nhất vào ${nearestDateLabel}. Quý khách chọn giờ phù hợp nhé.`,
    ]),

  doctorSelectedWithSlots: (doctorName?: string) =>
    doctorName
      ? vary([
          `Kun đã chọn ${doctorName} cho Quý khách. Đây là các khung giờ còn trống, Quý khách chọn giờ thuận tiện nhé.`,
          `${doctorName} đang còn lịch vào những giờ này, Quý khách chọn giờ phù hợp nhé.`,
          `Đã chọn ${doctorName}. Quý khách xem các khung giờ còn trống bên dưới và chọn một giờ nhé.`,
        ])
      : "Kun ghi lại bác sĩ Quý khách chọn rồi. Đây là các khung giờ còn trống, Quý khách chọn một giờ nhé.",

  doctorSelectedNoSlots: (doctorName?: string) =>
    doctorName
      ? `Kun đã chọn ${doctorName}, nhưng bác sĩ chưa còn giờ trống phù hợp. Quý khách thử chọn ngày khác hoặc đổi bác sĩ nhé.`
      : "Kun ghi lại bác sĩ Quý khách chọn rồi, nhưng chưa còn giờ trống phù hợp. Quý khách thử chọn ngày khác hoặc đổi bác sĩ nhé.",

  get slotSelected() {
    return vary([
      "Quý khách đã chọn giờ. Giờ này chưa giữ chỗ. Bấm Tiếp tục đặt lịch để kiểm tra lại giờ.",
      "Kun đã ghi lại giờ Quý khách chọn. Giờ này chưa được giữ chỗ và sẽ được kiểm tra lại khi Quý khách tiếp tục đặt lịch.",
    ]);
  },

  doctorChange: (hasDoctors: boolean) =>
    hasDoctors
      ? "Đây là các bác sĩ phù hợp với chuyên khoa Quý khách chọn, Quý khách chọn một người nhé."
      : "Kun chưa tìm thấy bác sĩ phù hợp. Quý khách thử đổi chuyên khoa, hoặc nhờ nhân viên hỗ trợ nhé.",

  triageMatched: (departmentName: string, triageDescription?: string | null, evidence: string[] = []) =>
    [
      evidence.length
        ? `Dấu hiệu ${evidence.map((item) => `"${item}"`).join(", ")} nằm trong phạm vi khám của ${departmentName}, Quý khách có thể bắt đầu tại đây.`
        : `Quý khách có thể bắt đầu với ${departmentName} để được thăm khám ban đầu.`,
      triageDescription || undefined,
      "Đây chỉ là gợi ý định hướng, không thay thế chẩn đoán của bác sĩ.",
    ]
      .filter(Boolean)
      .join(" "),

  triageFallback: (departmentName: string, triageDescription?: string | null) =>
    [
      "Kun chưa đủ căn cứ để chọn một chuyên khoa cụ thể.",
      `Quý khách có thể bắt đầu tại ${departmentName} để được đánh giá ban đầu.`,
      triageDescription || undefined,
      "Đây chỉ là gợi ý định hướng, không thay thế chẩn đoán của bác sĩ.",
    ]
      .filter(Boolean)
      .join(" "),

  triageClarification: (question: string) => `Kun cần thêm một chút thông tin để gợi ý đúng hơn. ${question}`,

  triageNoMatch:
    "Kun chưa đủ thông tin để gợi ý chuyên khoa một cách an toàn. Quý khách xem danh sách chuyên khoa, hoặc nhờ nhân viên hỗ trợ nhé.",

  departmentSuggestion: (departmentName?: string) =>
    departmentName
      ? `Quý khách có thể bắt đầu với ${departmentName}. Quý khách xem khoa, chọn gói khám hoặc chọn bác sĩ để tiếp tục đặt lịch nhé.`
      : "Quý khách chọn một chuyên khoa trước nhé, Kun sẽ gợi ý gói khám, bác sĩ và lịch trống phù hợp.",

  packageSuggestion: (hasPackages: boolean) =>
    hasPackages
      ? "Kun tìm được vài gói khám phù hợp. Quý khách mở chi tiết gói để xem hạng mục và chọn đặt lịch nhé."
      : "Hiện chưa có gói khám phù hợp với điều Quý khách chọn. Quý khách thử chuyên khoa khác, hoặc nhờ nhân viên tư vấn nhé.",

  get readyToBook() {
    return vary([
      "Quý khách đã chọn bác sĩ và giờ khám. Giờ này chưa giữ chỗ. Bấm Tiếp tục đặt lịch để kiểm tra lại giờ.",
      "Giờ đã chọn chưa được giữ chỗ. Kun sẽ chuyển Quý khách sang bước nhập thông tin nếu giờ vẫn còn trống.",
    ]);
  },

  slotLookupAfterDateMiss: (dateLabel: string, nearestDateLabel: string) =>
    vary([
      `Ngày ${dateLabel} đã hết lịch trống rồi. Lịch gần nhất là ngày ${nearestDateLabel}, Quý khách xem các giờ bên dưới nhé.`,
      `Tiếc là ngày ${dateLabel} chưa còn giờ phù hợp. Kun tìm được lịch sớm nhất vào ${nearestDateLabel}, Quý khách chọn giờ nhé.`,
    ]),

  /** Đã biết nơi khám và ngày: nói rõ ngày đó còn giờ hay không, không để người dùng bấm vài bước mới biết. */
  // Vừa bỏ một lựa chọn theo lời người dùng: nói rõ đã bỏ gì và còn những gì để chọn.
  leftDepartment: (name: string, others: string[]) =>
    `Kun đã bỏ ${name}. Quý khách gõ tên khoa muốn khám hoặc chọn bên dưới nhé: ${others.join(", ")}.`,
  leftDoctor: (name: string, hasOthers: boolean, departmentName?: string) =>
    hasOthers
      ? `Kun đã bỏ bác sĩ ${name}. Đây là các bác sĩ khác${departmentName ? ` của ${departmentName}` : ""}, Quý khách chọn một người nhé.`
      : `${departmentName ?? "Chuyên khoa này"} hiện chỉ có bác sĩ ${name}. Quý khách thử đổi chuyên khoa, hoặc nhờ nhân viên hỗ trợ nhé.`,
  /** Người dùng xin giữ nguyên lựa chọn. */
  keptChoice: (names: string[]) => `Vâng, Kun giữ nguyên ${names.length ? names.join(", ") : "như cũ"}. Quý khách cần gì thêm cứ nhắn Kun nhé.`,
  leftPackage: (name: string) => `Kun đã bỏ ${name}. Đây là các gói khám khác đang mở, Quý khách chọn một gói nhé.`,
  slotsOnDate: (place: string, dayLabel: string) => `${place} còn giờ trống vào ${dayLabel}. Quý khách chọn giờ bên dưới để tiếp tục đặt lịch nhé.`,

  noSlotsOnDate: (place: string, dayLabel: string, nearestDayLabel: string) =>
    `${place} không còn giờ trống vào ${dayLabel}. Ngày gần nhất còn giờ là ${nearestDayLabel}, Quý khách xem các giờ bên dưới nhé.`,

  slotLookupAfterPeriodMiss: (periodLabel: string, nearestDateLabel: string) =>
    `${periodLabel} hiện không có giờ khám trống. Giờ trống gần nhất là ngày ${nearestDateLabel}, Quý khách xem các giờ bên dưới nhé.`,

  doctorGenderUnknown: "Hồ sơ bác sĩ trên hệ thống chưa ghi giới tính nên Kun chưa lọc được bác sĩ nam hay nữ.",

  doctorList: (departmentName?: string) =>
    departmentName
      ? `Đây là các bác sĩ của ${departmentName}. Quý khách mở thẻ để xem kinh nghiệm, đánh giá và giờ khám nhé.`
      : "Đây là các bác sĩ đang nhận lịch. Quý khách mở thẻ để xem kinh nghiệm, đánh giá và giờ khám nhé.",

  /** Luôn nhắc tên khoa hoặc bác sĩ đã hiểu, để người dùng thấy ngay nếu Kun hiểu nhầm. */
  slotsOfPlace: (place: string) => `${place} còn giờ trống trong những ngày tới. Quý khách chọn giờ bên dưới để tiếp tục đặt lịch nhé.`,

  get nearestSlotsFound() {
    return vary([
      "Đây là các lịch trống gần nhất, Quý khách chọn giờ phù hợp để tiếp tục đặt lịch nhé.",
      "Kun tìm được vài lịch còn trống sớm nhất, Quý khách xem và chọn giờ nhé.",
    ]);
  },

  noDoctorSlots: (hasDate: boolean) =>
    hasDate
      ? "Bác sĩ này chưa có giờ trống vào ngày Quý khách chọn. Quý khách thử đổi ngày khám, hoặc nhờ nhân viên hỗ trợ sắp lịch nhé."
      : "Bác sĩ này chưa có giờ trống gần đây. Quý khách thử chọn ngày khác, hoặc nhờ nhân viên hỗ trợ sắp lịch nhé.",

  chooseDoctorForSlots: (hasDate: boolean) =>
    hasDate
      ? "Kun chưa thấy giờ trống vào ngày Quý khách chọn. Quý khách thử chọn một bác sĩ để Kun kiểm tra kỹ hơn, hoặc đổi ngày khám nhé."
      : "Quý khách chọn một bác sĩ trước nhé, Kun sẽ cho Quý khách xem các giờ còn trống để đặt khám.",

  noMatchingDoctorOrSlot:
    "Kun chưa tìm thấy bác sĩ hoặc giờ trống phù hợp với điều Quý khách chọn. Quý khách thử đổi chuyên khoa, đổi ngày, hoặc nhờ nhân viên hỗ trợ nhé.",
};
