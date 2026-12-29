import { chatbotReplies } from "../chatbot.responses.js";
import type { AIChatbotOutput, ChatBookingDraft, SuggestedAction } from "../chatbot.types.js";
import { subjectOf, type SubjectKey } from "../language/lexicon.js";
import type { PersonalData } from "../rules/pii-masker.js";
import { vary } from "../rules/variants.js";

/** Người đã đăng nhập: việc cá nhân đứng trước. */
const accountActions = (): SuggestedAction[] =>
  ["Việc cần làm", "Hóa đơn", "Đơn thuốc", "Lịch hẹn"].map((label) => ({ type: "ASK_QUESTION", label, payload: { question: label } }));

/** Mở đầu cuộc trò chuyện: các tình huống người khám hay gặp, mỗi nút dẫn tới một hướng khác nhau. */
const starterActions = (): SuggestedAction[] => [
  { type: "VIEW_DEPARTMENTS", label: "Tìm khoa theo triệu chứng", payload: {} },
  { type: "VIEW_PACKAGES", label: "Khám sức khỏe định kỳ", payload: {} },
  { type: "ASK_QUESTION", label: "Khám cho trẻ em", payload: { question: "Khám cho trẻ em thì nên chọn chuyên khoa nào?" } },
  { type: "LOOKUP_APPOINTMENT", label: "Tra cứu lịch hẹn", payload: {} },
];

const loginAction = (): SuggestedAction => ({ type: "LOGIN_REQUIRED", label: "Đăng nhập", payload: {} });

// Câu trả lời cố định của hệ thống: chào, giới thiệu chức năng, làm lại, cấp cứu, và dự phòng khi không hiểu yêu cầu.
// Không cần AI nên luôn dùng được, kể cả khi AI hoặc kho tri thức lỗi.

export const greetingOutput = (draft: ChatBookingDraft, signedIn = false): AIChatbotOutput => ({
  reply: signedIn
    ? "Chào Quý khách, Kun đây. Quý khách muốn xem việc đang chờ, hóa đơn, đơn thuốc, lịch hẹn hay đặt lịch khám mới?"
    : vary([
    "Chào Quý khách, Kun là trợ lý ảo của DevKunCare. Quý khách đang cần tìm bác sĩ, chọn gói khám hay xem lịch trống? Chọn một hướng bên dưới hoặc cứ nhắn cho Kun nhé.",
    "Xin chào, Kun đây. Kun giúp Quý khách tìm chuyên khoa, bác sĩ, gói khám, xem lịch trống và đặt lịch. Quý khách muốn bắt đầu từ đâu?",
  ]),
  intent: "GENERAL_HOSPITAL_INFO",
  state: "BOOKING_GUIDE",
  nextStep: "SHOW_BOOKING_GUIDE",
  confidence: 1,
  draft,
  suggestedActions: signedIn ? accountActions() : starterActions(),
});

const PUBLIC_ABILITIES =
  "gợi ý chuyên khoa từ triệu chứng, tìm bác sĩ và gói khám, xem lịch trống rồi giúp Quý khách đặt lịch, trả lời về giá, giờ làm việc và chính sách kèm nguồn";

export const capabilitiesOutput = (draft: ChatBookingDraft, signedIn = false): AIChatbotOutput => ({
  reply: signedIn
    ? `Với tài khoản của Quý khách, Kun cho biết việc đang chờ, tra hóa đơn và tiền hoàn, đơn thuốc, kết quả khám, thông báo, xem và hủy lịch hẹn (luôn hỏi xác nhận). Kun cũng ${PUBLIC_ABILITIES}. Kun không chẩn đoán hay kê đơn thay bác sĩ.`
    : `Kun có thể ${PUBLIC_ABILITIES}. Kun không chẩn đoán hay kê đơn thay bác sĩ. Đăng nhập thì Kun tra thêm được lịch hẹn, hóa đơn, đơn thuốc và kết quả khám của Quý khách.`,
  intent: "GENERAL_HOSPITAL_INFO",
  state: "BOOKING_GUIDE",
  nextStep: "SHOW_BOOKING_GUIDE",
  confidence: 1,
  draft,
  // Lời giới thiệu có mời đăng nhập nên phải kèm nút; nút này thay cho "Tra cứu lịch hẹn".
  suggestedActions: signedIn ? accountActions() : [loginAction(), ...starterActions().filter((action) => action.type !== "LOOKUP_APPOINTMENT")],
});

/** Nút mở một màn. Màn cá nhân mà chưa đăng nhập thì là nút đăng nhập, xong quay lại đúng màn đó. */
export const screenAction = (key: SubjectKey, signedIn: boolean, tab?: string): SuggestedAction | null => {
  const { title, screen, signIn } = subjectOf(key);
  if (key === "LOGIN") return signedIn ? null : loginAction();
  if (!screen) return null;
  if (signIn && !signedIn) return { type: "LOGIN_REQUIRED", label: `Đăng nhập để xem ${title.toLowerCase()}`, payload: { next: screen.web } };
  if (key === "BOOKING") return { type: "START_BOOKING", label: title, payload: {} };
  if (key === "SUPPORT") return { type: "CONTACT_STAFF", label: "Liên hệ hỗ trợ", payload: {} };
  return { type: "OPEN_LIST", label: `Mở ${title.toLowerCase()}`, payload: { ...screen, ...(tab ? { tab } : {}) } };
};

const MAX_SCREENS = 3;
const screenActions = (keys: SubjectKey[], signedIn: boolean) =>
  keys.slice(0, MAX_SCREENS).map((key) => screenAction(key, signedIn)).filter((action): action is SuggestedAction => Boolean(action));

/** Người dùng xin một nút hoặc một trang có trong hệ thống. Kun không đăng nhập thay vì cần mã gửi về email của họ. */
export const screenOutput = (draft: ChatBookingDraft, keys: SubjectKey[], signedIn = false): AIChatbotOutput => {
  const login = !signedIn && keys.some((key) => key === "LOGIN" || subjectOf(key).signIn);
  const names = keys.map((key) => subjectOf(key).title.toLowerCase()).join(", ");
  const alreadyIn = signedIn && keys.every((key) => key === "LOGIN");
  return {
    reply: alreadyIn
      ? "Quý khách đang đăng nhập rồi. Quý khách muốn xem mục nào?"
      : keys.includes("LOGIN")
        ? "Quý khách bấm Đăng nhập bên dưới rồi nhập email để nhận mã. Đăng nhập xong, Quý khách quay lại hỏi Kun về lịch hẹn, hóa đơn, đơn thuốc hay kết quả khám nhé."
        : login
          ? `Mục ${names} là thông tin riêng nên Quý khách cần đăng nhập trước. Quý khách bấm nút bên dưới nhé.`
          : `Quý khách bấm nút bên dưới để mở mục ${names} nhé.`,
    intent: "GENERAL_HOSPITAL_INFO",
    state: login ? "LOGIN_REQUIRED" : "BOOKING_GUIDE",
    nextStep: login ? "LOGIN" : "SHOW_BOOKING_GUIDE",
    confidence: 1,
    draft,
    suggestedActions: alreadyIn ? accountActions() : screenActions(keys, signedIn),
  };
};

/** Xin một nút không có trong từ điển: nói thẳng, không hỏi sang triệu chứng, và đưa mục gần nhất cùng nhân viên hỗ trợ. */
export const screenNotFoundOutput = (draft: ChatBookingDraft, nearest: SubjectKey[], signedIn = false): AIChatbotOutput => ({
  reply: nearest.length
    ? "Kun không tìm thấy đúng mục Quý khách cần trong hệ thống. Mục gần nhất ở bên dưới, hoặc Quý khách nhờ nhân viên hỗ trợ nhé."
    : "Kun không tìm thấy mục này trong hệ thống. Quý khách chọn một mục bên dưới hoặc nhờ nhân viên hỗ trợ nhé.",
  intent: "UNKNOWN",
  state: "BOOKING_GUIDE",
  nextStep: "SHOW_BOOKING_GUIDE",
  confidence: 0.3,
  draft,
  suggestedActions: [...screenActions(nearest.length ? nearest.slice(0, 2) : ["DEPARTMENT", "BOOKING"], signedIn), { type: "CONTACT_STAFF", label: "Liên hệ hỗ trợ", payload: {} }],
});

export const resetOutput = (): AIChatbotOutput => ({
  reply:
    "Kun đã xóa các lựa chọn trước đó. Quý khách chọn một chuyên khoa hoặc kể cho Kun nghe nhu cầu khám nhé.",
  intent: "BOOKING_START",
  state: "BOOKING_GUIDE",
  nextStep: "CHOOSE_DEPARTMENT",
  confidence: 1,
  draft: {},
  suggestedActions: [
    { type: "VIEW_DEPARTMENTS", label: "Xem chuyên khoa", payload: {} },
    { type: "VIEW_PACKAGES", label: "Xem gói khám", payload: {} },
  ],
});

const CALL_US = { type: "CONTACT_STAFF", label: "Liên hệ hỗ trợ", payload: {} } satisfies SuggestedAction;
const hiddenNote = ({ kinds, wantsCallback }: PersonalData, hotline: string | null) =>
  [
    `Kun đã ẩn ${kinds.join(", ").replace(/, ([^,]+)$/, " và $1")} Quý khách vừa gửi.`,
    ...(wantsCallback ? [`Kun chưa gọi lại hay nhắn tin cho Quý khách được, Quý khách ${hotline ? `gọi ${hotline}` : "bấm Liên hệ hỗ trợ"} để gặp nhân viên nhé.`] : []),
  ].join(" ");

/** Câu chỉ có thông tin cá nhân: trả lời ngay, không đưa cho AI đoán. */
export const personalDataOutput = (draft: ChatBookingDraft, personal: PersonalData, hotline: string | null): AIChatbotOutput => ({
  reply: `${hiddenNote(personal, hotline)} ${personal.wantsCallback ? "" : "Quý khách không cần gửi thông tin cá nhân ở đây. "}Quý khách cần Kun hỗ trợ gì ạ?`,
  intent: "GENERAL_HOSPITAL_INFO",
  state: "BOOKING_GUIDE",
  nextStep: "SHOW_BOOKING_GUIDE",
  confidence: 1,
  draft,
  suggestedActions: personal.wantsCallback ? [CALL_US] : starterActions(),
});

/** Câu có kèm thông tin cá nhân: trả lời yêu cầu như thường rồi báo đã ẩn. */
export const withHiddenNote = (output: AIChatbotOutput, personal: PersonalData, hotline: string | null): AIChatbotOutput => ({
  ...output,
  reply: `${output.reply}\n\n${hiddenNote(personal, hotline)}`,
  suggestedActions: personal.wantsCallback && !output.suggestedActions.some((action) => action.type === CALL_US.type) ? [CALL_US, ...output.suggestedActions] : output.suggestedActions,
});

/** Người dùng nói không muốn hủy hay đổi lịch: xác nhận là không làm gì, kèm lối xem lịch. */
export const keepAppointmentOutput = (draft: ChatBookingDraft): AIChatbotOutput => ({
  reply: "Kun không hủy hay đổi lịch nào cả, lịch hẹn của Quý khách vẫn giữ nguyên.",
  intent: "GENERAL_HOSPITAL_INFO",
  state: "BOOKING_GUIDE",
  nextStep: "END",
  confidence: 1,
  draft,
  suggestedActions: [{ type: "LOOKUP_APPOINTMENT", label: "Xem lịch hẹn", payload: {} }],
});

export const keepChoiceOutput = (draft: ChatBookingDraft, names: string[]): AIChatbotOutput => ({
  reply: chatbotReplies.keptChoice(names),
  intent: "GENERAL_HOSPITAL_INFO",
  state: "BOOKING_GUIDE",
  nextStep: "SHOW_BOOKING_GUIDE",
  confidence: 1,
  draft,
  suggestedActions: [],
});

/** Nhờ kê đơn, chọn thuốc hoặc hỏi liều: luôn từ chối và hướng tới bác sĩ, cùng một lời dù AI có hoạt động hay không. */
export const medicineRefusalOutput = (draft: ChatBookingDraft): AIChatbotOutput => ({
  reply:
    "Kun không kê đơn, không chọn thuốc và không tư vấn liều dùng, vì việc này cần bác sĩ khám trực tiếp. Nếu đang dùng thuốc theo đơn, Quý khách làm đúng lời dặn và hỏi bác sĩ hoặc dược sĩ trước khi đổi. Kun có thể giúp Quý khách tìm chuyên khoa và đặt lịch khám; triệu chứng nặng lên thì Quý khách đi khám ngay nhé.",
  intent: "GENERAL_HOSPITAL_INFO",
  state: "BOOKING_GUIDE",
  nextStep: "CHOOSE_DEPARTMENT",
  confidence: 1,
  draft,
  suggestedActions: [
    { type: "ASK_QUESTION", label: "Tôi có triệu chứng", payload: { question: "Tôi muốn mô tả triệu chứng để được gợi ý chuyên khoa" } },
    { type: "VIEW_DEPARTMENTS", label: "Xem chuyên khoa", payload: {} },
  ],
});

/** Số cấp cứu quốc gia; luôn có trong câu trả lời cấp cứu, không phụ thuộc dữ liệu cấu hình. */
export const NATIONAL_EMERGENCY_NUMBER = "115";

export const emergencyOutput = (draft: ChatBookingDraft, facilityHotline?: string | null): AIChatbotOutput => ({
  reply: [
    `Triệu chứng Quý khách kể có thể cần xử lý khẩn cấp. Quý khách hãy gọi ngay ${NATIONAL_EMERGENCY_NUMBER} (cấp cứu) hoặc đến cơ sở y tế gần nhất, đừng chờ đặt lịch khám.`,
    facilityHotline ? `Đường dây cấp cứu của cơ sở: ${facilityHotline}.` : null,
    "Nếu có người ở cạnh, hãy nhờ họ hỗ trợ Quý khách.",
  ]
    .filter(Boolean)
    .join(" "),
  intent: "SYMPTOM_TRIAGE",
  state: "EMERGENCY_CARE",
  nextStep: "EMERGENCY_CARE",
  confidence: 1,
  draft,
  suggestedActions: [
    { type: "EMERGENCY_ADVICE", label: `Gọi ${NATIONAL_EMERGENCY_NUMBER}`, payload: { phone: NATIONAL_EMERGENCY_NUMBER } },
    ...(facilityHotline ? [{ type: "EMERGENCY_ADVICE" as const, label: "Gọi cấp cứu của cơ sở", payload: { phone: facilityHotline } }] : []),
  ],
});

/** Đang đặt lịch dở (đã chọn khoa/bác sĩ/giờ) mà hỏi sang chuyện khác: luôn có nút quay lại đúng chỗ đang dừng. */
export const resumeBookingAction = (draft: ChatBookingDraft): SuggestedAction[] =>
  draft.departmentId || draft.packageId || draft.doctorId || draft.timeSlotId
    ? [{ type: "RESUME_BOOKING", label: "Tiếp tục đặt lịch", payload: {} }]
    : [];

export const fallbackOutput = (
  draft: ChatBookingDraft,
  aiUnavailable: boolean,
  retryMessage?: string,
): AIChatbotOutput => ({
  // Lỗi tạm thời của AI khác với "Kun chưa hiểu ý": nói rõ là do Kun đang bận và cho thử lại đúng câu vừa gửi.
  reply: aiUnavailable
    ? "Kun đang bận một chút nên chưa xử lý được câu này. Quý khách bấm \"Thử lại\" sau ít giây, hoặc chọn một hướng bên dưới nhé."
    : vary([
        "Kun chưa nắm rõ Quý khách cần gì. Quý khách muốn khám vì một triệu chứng, khám sức khỏe định kỳ, hay đã biết bác sĩ muốn gặp? Chọn một hướng bên dưới hoặc nói cụ thể hơn giúp Kun nhé.",
        "Quý khách nói rõ hơn một chút giúp Kun nhé: Quý khách đang gặp triệu chứng nào, muốn khám tổng quát, hay muốn đặt lịch với một bác sĩ cụ thể? Kun sẽ hỗ trợ đúng hướng.",
      ]),
  intent: "UNKNOWN",
  state: "BOOKING_GUIDE",
  nextStep: "CHOOSE_DEPARTMENT",
  confidence: 0.3,
  draft,
  suggestedActions: [
    ...(aiUnavailable && retryMessage?.trim()
      ? [{ type: "ASK_QUESTION" as const, label: "Thử lại", payload: { question: retryMessage.trim().slice(0, 500) } }]
      : []),
    ...resumeBookingAction(draft),
    { type: "ASK_QUESTION", label: "Tôi có triệu chứng", payload: { question: "Tôi muốn mô tả triệu chứng để được gợi ý chuyên khoa" } },
    { type: "VIEW_PACKAGES", label: "Khám sức khỏe định kỳ", payload: {} },
    { type: "VIEW_DEPARTMENTS", label: "Xem chuyên khoa", payload: {} },
  ],
});

/** Danh sách bác sĩ hoặc giờ trống không lọc theo giới tính: nói rõ trước khi đưa kết quả, kèm nút hỏi nhân viên. */
export const withDoctorGenderNote = (output: AIChatbotOutput): AIChatbotOutput =>
  output.intent !== "DOCTOR_LIST" && output.intent !== "AVAILABLE_SLOT_LOOKUP"
    ? output
    : {
        ...output,
        reply: `${chatbotReplies.doctorGenderUnknown} ${output.reply}`,
        suggestedActions: output.suggestedActions.some((action) => action.type === "CONTACT_STAFF")
          ? output.suggestedActions
          : [...output.suggestedActions, { type: "CONTACT_STAFF", label: "Hỏi nhân viên hỗ trợ", payload: {} }],
      };
