import { prisma } from "../../config/prisma.js";
import { logger } from "../../observability/logger.js";
import { AppError } from "../../utils/appError.js";
import { getVietnamNowParts } from "../../utils/time.js";
import SiteSettingsService from "../siteSettings.service.js";
import ChatbotNLUService from "./ai/nlu.service.js";
import type { NLUResult } from "./ai/nlu.schema.js";
import ChatbotActionService from "./chatbot.actions.js";
import ChatbotContextService, { type ChatbotContext } from "./chatbot.context.js";
import { buildDraftSummary } from "./chatbot.summary.js";
import ChatbotSettingsService from "./chatbot.settings.js";
import { appendHistory, openChatSession, saveChatSession, type ChatSessionState, type PendingAction } from "./chatbot.session.js";
import { createTrace, type ChatbotTrace, type OperationSource } from "./chatbot.trace.js";
import AccountFlow from "./account/account.flow.js";
import { isAccountTopic, type AccountTopic } from "./account/account.topics.js";
import AppointmentFlow from "./flows/appointment.flow.js";
import CountFlow, { countedSubject, soundsLikeCounting } from "./flows/count.flow.js";
import DoctorFilterFlow from "./flows/doctor-filter.flow.js";
import ArticleSummaryFlow from "./flows/article-summary.flow.js";
import BookingFlow from "./flows/booking.flow.js";
import { applyFocus, withFocusName } from "./flows/follow-up.js";
import SideAnswersFlow, { SIDE_SUBJECTS } from "./flows/side-answers.flow.js";
import SiteFactsFlow from "./flows/site-facts.flow.js";
import { clarifyNameOutput, impossibleDateOutput, vagueSymptomOutput } from "./flows/clarify-name.js";
import InfoFlow, { isNoInformationOutput, noInformationOutput, noInformationRepeatOutput, acceptedRewrite, withConversationTopic } from "./flows/info.flow.js";
import {
  capabilitiesOutput,
  emergencyOutput,
  fallbackOutput,
  greetingOutput, medicineRefusalOutput, personalDataOutput, withHiddenNote, keepAppointmentOutput, keepChoiceOutput,
  resetOutput,
  resumeBookingAction,
  screenNotFoundOutput,
  screenOutput,
  withDoctorGenderNote,
} from "./flows/system.replies.js";
import { asksWhereToStart, isSymptomOnly, saidSymptoms } from "./language/symptoms.js";
import TriageFlow from "./flows/triage.flow.js";
import { intentSpecOf } from "./intent/intent.spec.js";
import type { SubjectKey } from "./language/lexicon.js";
import { isDescription, isSaid, isVagueSymptom, isYes, readNames, strangeWords, withoutNames, type Mention } from "./language/name-reader.js";
import { isKeepingChoice, isOnlyChanging, mayChange, readChange, readPick, type ChangeRequest } from "./language/change-request.js";
import { asksForSlot, decide, isKeepingAppointment, understand, settleDoctorOrSlot } from "./language/understand.js";
import { impossibleDate, parseVietnameseDateTime, type ParsedDateTime } from "./nlu/datetime.parser.js";
import { buildDoctorResults } from "./flows/booking.builders.js";
import ChatbotEntityResolver, { type UnclearName } from "./retrieval/entity.resolver.js";
import { hasEmergencySignal } from "./rules/emergency-detector.js";
import { asksForMedicine } from "./rules/medicine-request.js";
import { confirmOutput, judge } from "./workflow/verdict.js";
import { readPersonalData } from "./rules/pii-masker.js";
import { chatbotReplies } from "./chatbot.responses.js";
import { sanitizeReplyText } from "./rules/reply-sanitizer.js";
import { foldVietnamese, normalizeMessage } from "./rules/text-normalizer.js";
import ChatbotDraftReducer from "./workflow/draft.reducer.js";
import { operationFromAction, operationToIntent } from "./workflow/operation.js";
import type {
  AIChatbotOutput,
  ChatbotActor,
  ChatBookingDraft,
  ChatbotRequestInput,
  ChatbotResponse,
  ChatbotResponseSource,
  ChatOperation,
  SuggestedAction,
} from "./chatbot.types.js";

// Bộ điều phối một tin nhắn. Mỗi bước chỉ chạy khi bước trước chưa trả lời được; bước rẻ và an toàn đi trước:
//   1. Quy tắc cố định (tóm tắt bài viết).        2. Rào an toàn: dấu hiệu cấp cứu → 115, không qua AI.
//   3. Nút bấm (UI action) → thao tác rõ ràng, không cần AI.   4. Quy tắc chào/hỏi chức năng/làm lại.
//   5. Ngữ cảnh: trạng thái phiên do MÁY CHỦ giữ, vài lượt gần nhất, ngày giờ phân tích xác định.
//   6. AI phân tích ý định (một lần) → 7. đối chiếu thực thể với DB → 8. định tuyến theo đặc tả ý định (intent.spec.ts)
//   9. Luồng xử lý: INFO (RAG), BOOKING (máy trạng thái đặt lịch), APPOINTMENT (lịch cá nhân, cần đăng nhập), SYSTEM, FALLBACK
//  10. Kiểm nút gợi ý với DB → 11. lưu phiên (khóa lạc quan) và nhật ký kèm vết đã làm sạch.
// Danh tính người gửi (actor) chỉ đến từ token đã xác thực ở middleware; không lấy từ tin nhắn, body hay mã phiên.

const emptyNLUResult = (): NLUResult => ({
  operation: "UNKNOWN",
  secondaryOperation: null,
  entities: {
    departmentName: null,
    packageName: null,
    doctorName: null,
    accountTopics: [],
    accountStatuses: [],
    screen: null,
    date: null,
    timePeriod: null,
    preferredTime: null,
    appointmentRef: null,
    symptoms: [],
    bodyParts: [],
    duration: null,
    severity: null,
    associatedSymptoms: [],
    reason: null,
  },
  triage: { summary: null, clarificationQuestion: null, missingDetails: [] },
  correction: { clearFields: [] },
  confidence: 0,
});

const BOOKING_CODE = /\bBK\d{14}\b/i;
/** Nội dung lưu thay cho câu trả lời có thông tin lịch hẹn cá nhân (phiên và nhật ký không giữ chi tiết lịch). */
const PERSONAL_REPLY_PLACEHOLDER = "[Câu trả lời chứa thông tin cá nhân, không lưu nội dung]";
const PERSONAL_HISTORY_PLACEHOLDER = "[yêu cầu về dữ liệu cá nhân]";

const hasSelection = (draft: ChatBookingDraft) => Boolean(draft.departmentId || draft.packageId || draft.doctorId || draft.timeSlotId);

/** Ngày giờ phân tích bằng quy tắc được ưu tiên hơn ngày giờ AI đoán (AI dễ tính sai thứ trong tuần, "ngày kia"...). */
const withDeterministicDateTime = (nlu: NLUResult, parsed: ParsedDateTime): NLUResult => ({
  ...nlu,
  entities: {
    ...nlu.entities,
    date: parsed.date ?? nlu.entities.date ?? null,
    timePeriod: parsed.timePeriod ?? nlu.entities.timePeriod ?? null,
    preferredTime: parsed.preferredTime ?? nlu.entities.preferredTime ?? null,
  },
});

/** Hai yêu cầu trong một câu: chỉ ghép khi một bên hỏi thông tin và bên kia thuộc luồng đặt lịch (cặp hay gặp, ghép an toàn). */
const isCombinable = (primary: ChatOperation, secondary: ChatOperation | null | undefined) => {
  if (!secondary || secondary === primary) return false;
  const handlers = new Set([intentSpecOf(primary).handler, intentSpecOf(secondary).handler]);
  return handlers.has("INFO") && handlers.has("BOOKING") && handlers.size === 2;
};

/** Tên AI đọc được trong câu nhưng danh mục không có mục nào khớp. */
const unresolvedName = (entities: NLUResult["entities"], patch: Partial<ChatBookingDraft>, names: Mention[], message: string): UnclearName | null => {
  const missing = (kind: "doctor" | "department", name: string | null | undefined, id: unknown) =>
    name && !id && !names.some((item) => item.kind === kind) && isSaid(name, message) ? { kind, heard: name, status: "UNKNOWN" as const, items: [] } : null;
  return missing("doctor", entities.doctorName, patch.doctorId) ?? missing("department", entities.departmentName, patch.departmentId);
};

type Outcome = {
  output: AIChatbotOutput;
  source: ChatbotResponseSource;
  sourceIds?: string[];
  pendingAction?: PendingAction | null;
  personal?: boolean;
};

/** Vừa bỏ một khoa, bác sĩ hoặc gói thì không đưa lại chính mục đó. */
const withoutLeft = (context: ChatbotContext, leftId?: string): ChatbotContext =>
  leftId
    ? {
        departments: context.departments.filter((item) => item.id !== leftId),
        packages: context.packages.filter((item) => item.id !== leftId),
        doctors: context.doctors.filter((item) => item.id !== leftId),
        availableSlots: context.availableSlots.filter((slot) => slot.doctorId !== leftId),
      }
    : context;

const leftReply = async (leftId: string, context: ChatbotContext, draft: ChatBookingDraft): Promise<string | null> => {
  const names = await ChatbotContextService.getNames();
  const nameOf = (items: { id: string; name: string }[], id?: string) => items.find((item) => item.id === id)?.name;
  const [department, doctor, pack] = [names.department, names.doctor, names.package].map((items) => nameOf(items, leftId));
  if (department) return context.departments.length ? chatbotReplies.leftDepartment(department, context.departments.map((item) => item.name)) : null;
  if (doctor) return chatbotReplies.leftDoctor(doctor, context.doctors.some((item) => !draft.departmentId || item.departmentId === draft.departmentId), nameOf(names.department, draft.departmentId));
  return pack && context.packages.length ? chatbotReplies.leftPackage(pack) : null;
};

const ASKING_WORDS = new Set(["khong", "bao", "nhieu", "may"]);

class ChatbotService {
  async handleMessage(rawInput: ChatbotRequestInput, actor: ChatbotActor = null): Promise<ChatbotResponse> {
    // Số điện thoại, email, số giấy tờ, số thẻ, địa chỉ riêng người dùng gõ vào khung chat được bỏ ngay từ đầu: không lưu, không gửi cho dịch vụ AI.
    const personal = readPersonalData(rawInput.message);
    // Mã lịch hẹn gõ thiếu chữ BK vẫn là mã lịch hẹn.
    const input: ChatbotRequestInput = { ...rawInput, message: personal.rest.replace(/(?<![\p{L}\d])20\d{12}(?!\d)/gu, "BK$&") };
    const startedAt = Date.now();
    const runtimeSetting = await ChatbotSettingsService.getRuntimeSettings();
    if (!runtimeSetting.isActive) {
      throw new AppError("Chatbot đang tạm tắt. Vui lòng gửi yêu cầu tư vấn để nhân viên hỗ trợ.", 503);
    }
    const settings = runtimeSetting.value;

    // Trạng thái chuẩn là của máy chủ: bản nháp client gửi kèm bị bỏ qua (chỉ còn trong hợp đồng để client cũ không lỗi).
    const session = await openChatSession(input.sessionId, actor, settings.sessionExpiresDays);
    const trace = createTrace({ sessionBinding: session.binding, authenticated: Boolean(actor), stateBefore: session.lastState });
    const mark = (stage: string) => {
      trace.stages[stage] = Date.now() - startedAt;
    };
    // "Đúng rồi" sau câu "ý Quý khách là Khoa tim mạch phải không": như bấm nút xác nhận. Câu khác thì bỏ mục vừa hỏi.
    const asked = session.draft.focus?.asked ? session.draft.focus : null;
    if (asked && !input.action && isYes(input.message)) {
      input.action = { type: `VIEW_${asked.type.toUpperCase()}`, payload: { [`${asked.type}Id`]: asked.id, departmentId: asked.type === "department" ? asked.id : asked.departmentId } };
    }
    if (session.draft.askedQuestion && !input.action && isYes(input.message)) input.message = session.draft.askedQuestion;
    let held: ChatBookingDraft = { ...session.draft, askedQuestion: undefined, ...(asked ? { focus: undefined } : {}) };
    // "Khoa khác", "đổi bác sĩ", "không khám khoa nhi nữa": làm đúng như bấm nút đổi lựa chọn, không chờ AI đoán.
    const change = input.action ? null : await this.changeOf(input.message, held, session.lastState);
    if (change) {
      held = change.held;
      input.action = change.action;
    }
    const baseDraft = ChatbotDraftReducer.reduceAction(held, input.action);
    const leftId = change?.leftId ?? (input.action?.type === "CHANGE_DOCTOR" ? session.draft.doctorId : undefined);

    let asksDoctorGender = false;
    const hotlineOf = async (key: "hotline" | "emergencyHotline") => {
      const site = await SiteSettingsService.get().catch(() => null);
      return (site?.value as Partial<Record<typeof key, string | null>> | null)?.[key]?.trim() || null;
    };
    const finish = async (outcome: Outcome) => {
      let output = asksDoctorGender ? withDoctorGenderNote(outcome.output) : outcome.output;
      // Câu cấp cứu giữ nguyên, không chen thêm lời nhắn nào.
      if (personal.kinds.length && !personal.only && outcome.source !== "EMERGENCY") output = withHiddenNote(output, personal, personal.wantsCallback ? await hotlineOf("hotline") : null);
      return this.finish({ input, storedMessage: personal.text, actor, session, trace, outcome: { ...outcome, output }, settings, startedAt });
    };

    // 1. Tóm tắt bài viết (nút ở trang bài viết): đúng bài đó, không qua định tuyến và truy hồi.
    if (input.action?.type === "SUMMARIZE_ARTICLE") {
      trace.handler = "ARTICLE";
      const slug = input.action.payload?.articleSlug;
      const summary =
        typeof slug === "string" && slug.trim()
          ? await ArticleSummaryFlow.summarize({ slug: slug.trim(), draft: baseDraft, aiEnabled: settings.aiEnabled, model: settings.model })
          : null;
      mark("summary");
      return finish(summary ? { output: summary.output, source: summary.source } : { output: noInformationOutput(baseDraft), source: "SYSTEM" });
    }

    // 2. Rào an toàn: luôn trước mọi thứ khác, kể cả khi đang chờ xác nhận hủy lịch. Xét câu gốc để phần đã ẩn không che mất dấu hiệu.
    if (!input.action && hasEmergencySignal(normalizeMessage(rawInput.message))) {
      trace.handler = "SAFETY";
      trace.operationSource = "SAFETY";
      return finish({ output: emergencyOutput(baseDraft, await hotlineOf("emergencyHotline")), source: "EMERGENCY" });
    }

    // Rào thuốc: nhờ kê đơn, chọn thuốc, hỏi liều thì từ chối ngay, không để tùy AI.
    if (!input.action && asksForMedicine(input.message)) {
      trace.handler = "SAFETY";
      trace.operationSource = "SAFETY";
      return finish({ output: this.withResume(medicineRefusalOutput(baseDraft), baseDraft), source: "SYSTEM" });
    }

    if (!input.action && personal.only) {
      trace.handler = "SYSTEM";
      trace.operationSource = "RULE";
      return finish({ output: this.withResume(personalDataOutput(baseDraft, personal, personal.wantsCallback ? await hotlineOf("hotline") : null), baseDraft), source: "SYSTEM" });
    }

    // 3–4. Nút bấm và quy tắc: không tốn AI.
    let operation: ChatOperation | null = operationFromAction(input.action);
    let operationSource: OperationSource | null = operation ? "ACTION" : null;
    // Hiểu câu bằng từ điển chung. Chắc thì làm luôn; không chắc thì giữ lại để bổ sung cho AI hoặc thay AI khi AI lỗi.
    const heard = understand(input.action ? "" : input.message);
    asksDoctorGender = heard.doctorGender;
    const rule = decide(heard);
    const ruleTopics = rule?.subjects.filter(isAccountTopic) ?? [];
    if (!operation && rule?.sure) {
      operation = rule.operation;
      operationSource = "RULE";
    }

    if (!operation && change) {
      operation = "SEARCH_SLOT";
      operationSource = "RULE";
    }

    if (!input.action && !change && mayChange(input.message)) {
      const catalog = await ChatbotContextService.getNames();
      if (isKeepingChoice(input.message, readNames(input.message, catalog), baseDraft)) {
        trace.operationSource = "RULE";
        trace.handler = "SYSTEM";
        const kept = [
          catalog.department.find((item) => item.id === baseDraft.departmentId)?.name,
          catalog.package.find((item) => item.id === baseDraft.packageId)?.name,
          catalog.doctor.find((item) => item.id === baseDraft.doctorId)?.name,
        ].flatMap((name, index) => (name ? [index === 2 ? `bác sĩ ${name}` : name] : []));
        return finish({ output: this.withResume(keepChoiceOutput(baseDraft, kept), baseDraft), source: "SYSTEM" });
      }
    }

    if (!input.action && isKeepingAppointment(heard)) {
      trace.operationSource = "RULE";
      trace.handler = "SYSTEM";
      return finish({ output: this.withResume(keepAppointmentOutput(baseDraft), baseDraft), source: "SYSTEM", pendingAction: null });
    }

    const counted = input.action ? null : await CountFlow.answer(heard, baseDraft);
    if (counted) {
      trace.operation = rule?.operation ?? null;
      trace.operationSource = "RULE";
      trace.handler = "BOOKING";
      return finish({ output: this.withResume(counted, baseDraft), source: "SYSTEM" });
    }

    // Giờ làm việc, địa chỉ: đọc thẳng từ thông tin cơ sở, không qua AI.
    const siteFacts = input.action || !settings.faqEnabled ? null : await SiteFactsFlow.answer(heard, baseDraft, input.message);
    if (siteFacts) {
      trace.operation = "ASK_INFORMATION";
      trace.operationSource = "RULE";
      trace.handler = "INFO";
      return finish({ output: this.withResume(siteFacts.output, baseDraft), source: "SYSTEM", sourceIds: siteFacts.sourceIds });
    }

    // 5. Ngữ cảnh hội thoại.
    const today = getVietnamNowParts().date;
    // Tên khoa, bác sĩ, gói đọc thẳng từ chữ người dùng nói; ngày giờ đọc trong phần còn lại để không lẫn với tên.
    const names = input.action ? [] : readNames(input.message, await ChatbotContextService.getNames());
    const said = names.length ? withoutNames(input.message, names) : input.message;
    const parsed = input.action ? {} : parseVietnameseDateTime(said, today, names.length > 0);
    const asksTime = Boolean(parsed.date || parsed.preferredTime || parsed.timePeriod);
    // Lọc bác sĩ theo kinh nghiệm, giá khám, số sao: đọc từ hồ sơ bác sĩ. Có ngày giờ thì để luồng giờ trống trả lời.
    const criteria = input.action || asksTime || heard.available ? null : DoctorFilterFlow.read(heard, input.message);
    const filtered = criteria && (await DoctorFilterFlow.answer(criteria, baseDraft));
    if (filtered) {
      trace.operation = "SEARCH_DOCTOR";
      trace.operationSource = "RULE";
      trace.handler = "BOOKING";
      return finish({ output: this.withResume(filtered, baseDraft), source: "SYSTEM" });
    }
    const bookingCode = input.action ? null : input.message.match(BOOKING_CODE)?.[0] ?? null;
    trace.deterministic = { date: Boolean(parsed.date), time: Boolean(parsed.preferredTime), period: Boolean(parsed.timePeriod), bookingCode: Boolean(bookingCode) };
    // Câu không có chữ nào ("???", "2", biểu tượng) mà cũng không phải ngày giờ: hỏi lại, không để AI đoán theo màn đang xem.
    // Đang chọn ngày hoặc giờ thì một con số có thể là câu trả lời nên vẫn đọc tiếp.
    const answersTime = /\d/.test(input.message) && /^CHOOSING_(DATE|SLOT)/.test(session.lastState ?? "");
    if (!input.action && !/\p{L}/u.test(input.message) && !asksTime && !answersTime && !impossibleDate(input.message)) {
      trace.operationSource = "RULE";
      trace.handler = "FALLBACK";
      return finish({ output: this.withResume(fallbackOutput(baseDraft, false), baseDraft), source: "FALLBACK" });
    }
    const question = withFocusName(
      withConversationTopic(input.message, { message: session.lastMessage, intent: session.lastIntent }),
      baseDraft.focus,
      foldVietnamese,
    );

    // Ngoài tên ra, phần còn lại của câu đã hiểu hết thì tra lịch luôn, không cần AI.
    const wrongDay = input.action ? null : impossibleDate(input.message);
    const rest = names.length ? understand(said) : heard;
    const place = names.length > 0 || hasSelection(baseDraft);
    const asksSlot = place && asksForSlot(rest, asksTime || Boolean(wrongDay), SIDE_SUBJECTS);
    // "Còn giờ không, khám bao nhiêu tiền", "mấy giờ mở cửa": câu có ý phụ thì chữ dùng để hỏi ý đó không phải chữ lạ.
    const asksMore = rest.subjects.some((key) => SIDE_SUBJECTS.includes(key));
    const notUnderstood = strangeWords(asksMore ? rest.unknown.filter((word) => !ASKING_WORDS.has(word)) : rest.unknown);
    if (!operation && asksSlot && !notUnderstood.length && names.every((item) => item.kind !== "package" && !(item.kind === "doctor" && item.status === "UNKNOWN" && isDescription(item)))) {
      operation = "SEARCH_SLOT";
      operationSource = "RULE";
    }
    const priced = input.action ? null : await SideAnswersFlow.prices(names, heard, said, baseDraft);
    if (priced) {
      trace.operation = "SEARCH_DOCTOR";
      trace.operationSource = "RULE";
      trace.handler = "BOOKING";
      return finish({ output: this.withResume(priced, baseDraft), source: "SYSTEM" });
    }
    if (!operation && isVagueSymptom(input.message)) {
      trace.operation = "SEARCH_DEPARTMENT";
      trace.operationSource = "RULE";
      trace.handler = "BOOKING";
      return finish({ output: vagueSymptomOutput(baseDraft), source: "SYSTEM" });
    }
    // Hỏi về một khoa không có ("có khoa thần kinh không"): nói rõ ngay, không để kho tri thức trả lời chung chung.
    const missing = !operation && !rest.acts.length && !rest.general && !strangeWords(rest.unknown).length && rest.subjects.every((key) => key === "DOCTOR" || key === "DEPARTMENT" || key === "PACKAGE")
      ? names.find((item) => item.kind === "department" && item.status === "UNKNOWN") : undefined;
    // "Đổi sang khoa răng", "đổi sang hoa tiêm": tên chưa rõ thì hỏi lại, vẫn giữ nơi đang chọn.
    const wanted = !operation && names.length === 1 && names[0].status !== "CLEAR" && isOnlyChanging(said) ? names[0] : undefined;
    if (wanted && wanted.status !== "CLEAR") {
      trace.operation = "CHANGE_SELECTION";
      trace.operationSource = "RULE";
      trace.handler = "BOOKING";
      const asking = await this.askName({ ...wanted, status: wanted.status }, baseDraft);
      return finish({ output: { ...asking, draft: { ...baseDraft, focus: asking.draft.focus } }, source: "SYSTEM" });
    }
    if (missing && names.length === 1) {
      trace.operation = "SEARCH_DEPARTMENT";
      trace.operationSource = "RULE";
      trace.handler = "BOOKING";
      return finish({ output: await this.askName({ ...missing, status: "UNKNOWN" }, baseDraft), source: "SYSTEM" });
    }

    // Câu hỏi thông tin đã trả lời gần đây (bộ nhớ đệm): trả ngay, khỏi gọi AI. Không áp cho câu nhắc lịch hẹn cá nhân.
    if (!operation && settings.faqEnabled && settings.aiEnabled && !bookingCode) {
      const hit = InfoFlow.cached({ message: question, draft: baseDraft, aiEnabled: true, model: settings.model });
      if (hit) {
        trace.operation = "ASK_INFORMATION";
        trace.operationSource = "RULE";
        trace.handler = "INFO";
        trace.retrieval = hit.retrieval;
        return finish({ output: this.withResume(hit.output, baseDraft), source: hit.source, sourceIds: hit.sourceIds });
      }
    }

    // 6. AI phân tích ý định với vài lượt gần nhất và trạng thái hiện tại.
    let nlu = emptyNLUResult();
    let aiUnavailable = false;
    if (operation) {
      nlu.operation = operation;
      nlu.confidence = 1;
      nlu.entities.accountTopics = ruleTopics;
    } else if (settings.aiEnabled) {
      const nluStartedAt = Date.now();
      try {
        nlu = await ChatbotNLUService.extract({
          message: question,
          draft: baseDraft,
          catalog: await ChatbotContextService.loadNLUCatalog(),
          history: session.history.map((turn) => ({ user: turn.user, operation: turn.operation })),
          state: session.lastState,
          topic: baseDraft.focus?.name,
          model: settings.model,
        });
        trace.aiCalls.push({ purpose: "NLU", ok: true, ms: Date.now() - nluStartedAt });
        operationSource = "NLU";
      } catch (error) {
        trace.aiCalls.push({ purpose: "NLU", ok: false, ms: Date.now() - nluStartedAt });
        aiUnavailable = true;
        logger.warn("[CHATBOT] Không phân tích được ý định bằng AI, dùng đường lùi:", error instanceof Error ? error.message : "lỗi không rõ");
        if (!settings.fallbackEnabled) throw new AppError("AI không thể phân tích yêu cầu", 502);
      }
    } else {
      aiUnavailable = true;
    }
    if (aiUnavailable && !operation) {
      // AI không dùng được: câu kể triệu chứng vẫn đi đường gợi ý khoa có căn cứ.
      const symptoms = rule || heard.general ? [] : saidSymptoms(await ChatbotContextService.getDepartments(), input.message, true);
      if (symptoms.length) {
        nlu.operation = "SEARCH_DEPARTMENT";
        nlu.entities.symptoms = symptoms;
        nlu.confidence = 0.6;
        operationSource = "HEURISTIC";
      }
      // Còn lại làm theo kết quả hiểu câu bằng từ điển, dù chưa thật chắc.
      if (rule) {
        nlu.entities.accountTopics = ruleTopics;
        nlu.operation = rule.operation;
        nlu.confidence = 0.6;
        operationSource = "HEURISTIC";
      }
      if (nlu.operation === "UNKNOWN" && asksSlot) {
        nlu.operation = "SEARCH_SLOT";
        nlu.confidence = 0.6;
        operationSource = "HEURISTIC";
      }
    } else if (operationSource === "NLU" && nlu.operation === "LOOKUP_ACCOUNT" && ruleTopics.length) {
      // Mục gọi đúng tên trong câu thì tin từ điển hơn AI.
      nlu.entities.accountTopics = ruleTopics;
    }
    mark("nlu");
    nlu = withDeterministicDateTime(nlu, parsed);
    // Câu ngắn chỉ có ngày giờ ("9 giờ được không", "chiều mai") khi đang đặt lịch dở là hỏi lịch trống, không phải câu vô nghĩa.
    if (nlu.operation === "UNKNOWN" && (parsed.date || parsed.preferredTime || parsed.timePeriod) && (hasSelection(baseDraft) || session.lastState?.startsWith("CHOOSING"))) {
      nlu.operation = "SEARCH_SLOT";
    }
    if (nlu.operation === "UNKNOWN" && bookingCode) nlu.operation = "LOOKUP_APPOINTMENT";
    // AI xếp ý chính là xã giao còn ý phụ mới là tra dữ liệu: làm theo ý tra dữ liệu.
    const secondaryHandler = nlu.secondaryOperation ? intentSpecOf(nlu.secondaryOperation).handler : null;
    const primaryHandler = intentSpecOf(nlu.operation).handler;
    if ((primaryHandler === "SYSTEM" || primaryHandler === "FALLBACK") && (secondaryHandler === "ACCOUNT" || secondaryHandler === "APPOINTMENT") && nlu.operation !== "RESET_FLOW") {
      nlu.operation = nlu.secondaryOperation as ChatOperation;
    }
    // AI hiểu là tìm khoa nhưng không tách được triệu chứng: tự đối chiếu câu nói với dữ liệu của khoa.
    if (operationSource === "NLU" && (nlu.operation === "SEARCH_DEPARTMENT" || nlu.operation === "UNKNOWN") && !nlu.entities.symptoms.length && !nlu.entities.departmentName && !heard.general) {
      const symptoms = saidSymptoms(await ChatbotContextService.getDepartments(), input.message, false);
      if (symptoms.length) nlu = { ...nlu, operation: "SEARCH_DEPARTMENT", entities: { ...nlu.entities, symptoms } };
    }
    // Hỏi cách chuẩn bị hay việc nên làm nói chung, không phải tìm khoa hay xem dữ liệu của mình: tra kho tri thức.
    if (operationSource === "NLU" && heard.general && !heard.aboutMe && ["SEARCH_DEPARTMENT", "LOOKUP_ACCOUNT"].includes(nlu.operation) && !nlu.entities.symptoms.length) {
      nlu = { ...nlu, operation: "ASK_INFORMATION", secondaryOperation: null };
    }
    if (isSymptomOnly(nlu, heard.general)) nlu = { ...nlu, operation: "SEARCH_DEPARTMENT", secondaryOperation: null };
    if (operationSource === "NLU") {
      nlu.operation = settleDoctorOrSlot(nlu.operation, heard, { time: asksTime, doctorName: Boolean(nlu.entities.doctorName) });
    }
    // Kể triệu chứng rồi hỏi luôn giờ trống mà chưa có khoa: phải gợi ý khoa trước, không đưa lịch của mọi khoa.
    if (nlu.operation === "SEARCH_SLOT" && !input.action && !names.length && !hasSelection(baseDraft) && !nlu.entities.departmentName && !nlu.entities.doctorName) {
      const symptoms = nlu.entities.symptoms.length ? nlu.entities.symptoms : saidSymptoms(await ChatbotContextService.getDepartments(), input.message, false);
      if (symptoms.length) nlu = { ...nlu, operation: "SEARCH_DEPARTMENT", entities: { ...nlu.entities, symptoms } };
    }
    operation = nlu.operation;
    const context = [...session.history.map((turn) => turn.user), baseDraft.focus?.name ?? ""].filter(Boolean);
    const rewritten = acceptedRewrite(nlu.standaloneQuestion, input.message, context);
    let verdict = judge(operation, operationSource, heard, { message: input.message, topics: nlu.entities.accountTopics, bookingCode: Boolean(bookingCode), state: session.lastState });
    // Đang hỏi thông tin rồi hỏi tiếp mà AI đoán sang việc riêng tư: câu nối tiếp chuyện vừa hỏi, tra kho tri thức trước rồi mới hỏi lại.
    const doubted = verdict === "CONFIRM" && rewritten && session.lastIntent === "GENERAL_HOSPITAL_INFO" ? confirmOutput(baseDraft, operation, nlu.entities.accountTopics) : null;
    if (doubted) {
      nlu = { ...nlu, operation: "ASK_INFORMATION", secondaryOperation: null };
      operation = nlu.operation;
      verdict = "DO";
    }
    if (verdict !== "DO") {
      trace.operation = operation;
      trace.operationSource = operationSource;
      trace.handler = "SYSTEM";
      if (verdict === "KEEP") return finish({ output: this.withResume(keepAppointmentOutput(baseDraft), baseDraft), source: "SYSTEM", pendingAction: null });
      return finish({ output: confirmOutput(baseDraft, operation, nlu.entities.accountTopics), source: "SYSTEM" });
    }
    // Mở màn: ưu tiên mục đọc được chắc chắn, rồi tới mục AI chọn trong danh sách; không có mục nào thì coi như không tìm thấy.
    const screens: SubjectKey[] = operation !== "OPEN_SCREEN" ? [] : operationSource === "RULE" ? (rule?.subjects ?? []) : nlu.entities.screen ? [nlu.entities.screen] : [];
    const asksMissingScreen = (operation === "OPEN_SCREEN" && !screens.length) || (operation === "UNKNOWN" && rule?.operation === "OPEN_SCREEN");
    trace.operation = operation;
    trace.operationSource = operationSource;
    trace.secondaryOperation = nlu.secondaryOperation ?? null;

    const spec = intentSpecOf(operation);
    trace.handler = spec.handler;

    if (criteria && !nlu.entities.doctorName && (operation === "SEARCH_DOCTOR" || operation === "SEARCH_SLOT" || operation === "ASK_INFORMATION")) {
      return finish({ output: this.withResume(await DoctorFilterFlow.fallback(criteria, nlu.entities.departmentName, baseDraft), baseDraft), source: "SYSTEM" });
    }

    // 8a. Câu cố định.
    if (operation === "RESET_FLOW") return finish({ output: resetOutput(), source: "SYSTEM", pendingAction: null });
    if (operation === "GREETING") return finish({ output: greetingOutput(baseDraft, Boolean(actor)), source: "SYSTEM" });
    if (operation === "ASK_CAPABILITIES") return finish({ output: capabilitiesOutput(baseDraft, Boolean(actor)), source: "SYSTEM" });

    if (screens.length) {
      // Nút người dùng vừa xin đứng trước, nút quay lại đặt lịch đứng sau.
      const opened = screenOutput(baseDraft, screens, Boolean(actor));
      // Hỏi bài viết thì cho xem luôn vài bài mới nhất, không chỉ đưa nút.
      const articles = screens.includes("ARTICLE") ? await ChatbotContextService.getLatestArticles() : [];
      const output = this.withResume(
        articles.length ? { ...opened, reply: screens.length === 1 ? "Đây là các bài viết mới nhất, Quý khách đọc bài hoặc nhờ Kun tóm tắt nhé." : opened.reply, results: articles } : opened,
        baseDraft,
      );
      const asked = output.suggestedActions.filter((action) => action.type !== "RESUME_BOOKING");
      return finish({ output: { ...output, suggestedActions: [...asked, ...output.suggestedActions.filter((action) => action.type === "RESUME_BOOKING")] }, source: "SYSTEM" });
    }

    // Lịch hẹn có kèm trạng thái, thời gian hoặc "của người thân" là câu lọc danh sách, do bộ tra cứu tài khoản trả.
    const filtersAppointments =
      operation === "LOOKUP_APPOINTMENT" &&
      !input.action &&
      !bookingCode &&
      Boolean(heard.statuses.some((status) => status.subject === "APPOINTMENT") || heard.period || heard.relative);
    if (spec.handler === "ACCOUNT" || (filtersAppointments && actor)) {
      const topics: AccountTopic[] = filtersAppointments ? ["APPOINTMENT"] : input.action ? ["TODO"] : nlu.entities.accountTopics;
      const result = await AccountFlow.handle({ actor, topics, statuses: nlu.entities.accountStatuses, heard, draft: baseDraft });
      mark("account");
      return finish({ output: result.output, source: "SYSTEM", personal: result.personal });
    }

    // 8b. Lịch hẹn cá nhân: không qua đối chiếu thực thể đặt lịch, không qua RAG, không gọi AI thêm.
    if (spec.handler === "APPOINTMENT") {
      const result = await AppointmentFlow.handle({
        operation,
        action: input.action,
        actor,
        session,
        draft: baseDraft,
        message: input.message,
        appointmentRef: nlu.entities.appointmentRef ?? bookingCode,
      });
      trace.mutated = Boolean(result.mutated);
      mark("appointment");
      return finish({ output: result.output, source: "SYSTEM", pendingAction: result.pendingAction, personal: result.personal });
    }

    // 7. Tên đọc từ câu và tên AI đưa ra được gộp rồi đối chiếu với DB, chỉ giữ phần xác minh được.
    const settled = ChatbotEntityResolver.reconcile(nlu.entities, names, input.message, heard.reference);
    nlu = { ...nlu, entities: settled.entities };
    const resolved = operationSource === "ACTION" || nlu.confidence < 0.25 ? { patch: {} } : await ChatbotEntityResolver.resolve(nlu);
    // Ngày giờ phân tích xác định luôn được áp, kể cả khi AI không chạy hoặc kém chắc chắn. Nói buổi/ngày mới mà không nêu giờ
    // thì bỏ giờ cụ thể cũ, để "chiều mai" sau "9 giờ" không còn tìm 9 giờ.
    const dateTimePatch: Partial<ChatBookingDraft> = {
      date: nlu.entities.date ?? undefined,
      timePeriod: nlu.entities.timePeriod ?? undefined,
      preferredTime: nlu.entities.preferredTime ?? undefined,
    };
    const draftBeforeReduce =
      (dateTimePatch.date || dateTimePatch.timePeriod) && !dateTimePatch.preferredTime ? { ...baseDraft, preferredTime: undefined } : baseDraft;
    let draft = ChatbotDraftReducer.reduce(draftBeforeReduce, { ...resolved.patch, ...dateTimePatch }, nlu.correction);
    // Phần yếu nhất của câu quyết định cách trả lời: tên chưa chắc hoặc ngày sai thì hỏi lại, không lờ đi và không lấy lựa chọn cũ thay vào.
    if (operationSource !== "ACTION" && (spec.handler === "BOOKING" || spec.handler === "FALLBACK")) {
      if (settled.unclear && !(settled.unclear.status === "UNKNOWN" && (spec.handler === "FALLBACK" || nlu.entities.symptoms.length))) {
        const asked = await this.askName(settled.unclear, draft);
        const each = settled.unclear.status === "SEVERAL" && operation === "SEARCH_SLOT" ? await this.slotsOfEach(settled.unclear, draft, nlu, input.message) : "";
        return finish({ output: await SideAnswersFlow.add(each ? { ...asked, reply: `${each}\n\n${asked.reply}` } : asked, heard), source: "SYSTEM" });
      }
      // Kiểm tra cuối trước khi đưa lịch: người dùng có gọi một nơi hay một người mà chưa tìm ra thì hỏi lại, không lặng lẽ đưa lịch của tất cả.
      const lost = unresolvedName(nlu.entities, resolved.patch, names, input.message);
      if (lost && spec.handler === "BOOKING" && !nlu.entities.symptoms.length) return finish({ output: await this.askName(lost, draft), source: "SYSTEM" });
      if (wrongDay && !parsed.date) return finish({ output: impossibleDateOutput(wrongDay, applyFocus(draft, operation, resolved.patch)), source: "SYSTEM" });
    }
    // Câu mới có gọi tên thì không lấy chủ đề của câu trước.
    if (names.length) draft = { ...draft, focus: undefined };
    if (operationSource !== "ACTION") draft = applyFocus(draft, operation, resolved.patch);
    const repeated = session.lastMessage !== null && foldVietnamese(session.lastMessage) === foldVietnamese(input.message);

    // 8c. Thông tin → RAG. UNKNOWN cũng thử kho tri thức trước khi trả lời dự phòng.
    const wantsInfo =
      operationSource !== "ACTION" && settings.faqEnabled && (spec.handler === "INFO" || spec.handler === "FALLBACK" || asksMissingScreen || isCombinable(operation, nlu.secondaryOperation));
    // Số lượng bác sĩ, gói khám, khoa chỉ lấy từ danh mục, không để AI đếm trên vài đoạn tài liệu tìm được.
    const asksCount = input.action ? null : countedSubject(heard);
    if (wantsInfo && asksCount) return finish({ output: this.withResume(await CountFlow.fallback(asksCount, nlu.entities.departmentName, draft), draft), source: "SYSTEM" });
    let infoOutcome: Outcome | null = null;
    let nearby: SuggestedAction[] = [];
    if (wantsInfo) {
      trace.rewritten = Boolean(rewritten);
      const info = await InfoFlow.answer({ message: rewritten ?? question, draft, aiEnabled: settings.aiEnabled, model: settings.model });
      mark("info");
      if (info && "noAnswer" in info) {
        // Có đoạn gần nghĩa nhưng không trả lời được: giữ vết truy hồi và đưa vài câu hỏi gần nhất vào câu "chưa có thông tin".
        trace.retrieval = info.retrieval;
        trace.numericRejected = info.numericRejected;
        if (info.ai) trace.aiCalls.push({ purpose: "RAG_ANSWER", ok: info.ai.ok, ms: info.ai.ms });
        nearby = info.nearby;
        if (info.countSubject && soundsLikeCounting(input.message)) return finish({ output: this.withResume(await CountFlow.fallback(info.countSubject, nlu.entities.departmentName, draft), draft), source: "SYSTEM" });
      } else if (info) {
        trace.retrieval = info.retrieval;
        trace.numericRejected = Boolean(info.numericRejected);
        if (info.ai) trace.aiCalls.push({ purpose: "RAG_ANSWER", ok: info.ai.ok, ms: info.ai.ms });
        infoOutcome = { output: this.withResume(info.output, draft), source: info.source, sourceIds: info.sourceIds };
      }
      const secondaryIsBooking = isCombinable(operation, nlu.secondaryOperation);
      if (!secondaryIsBooking) {
        if (infoOutcome) return finish(infoOutcome);
        if (doubted) return finish({ output: doubted, source: "SYSTEM" });
        if (spec.handler === "INFO") {
          const none = repeated ? noInformationRepeatOutput(draft) : noInformationOutput(draft, nearby);
          return finish({ output: this.withResume(none, draft), source: "SYSTEM" });
        }
      }
    }

    // 8d. Đặt lịch (cả khi thao tác chính là thông tin nhưng câu còn kèm yêu cầu đặt lịch).
    const bookingOperation: ChatOperation =
      spec.handler === "BOOKING" ? operation : isCombinable(operation, nlu.secondaryOperation) ? (nlu.secondaryOperation as ChatOperation) : operation;
    // Xin một nút hay trang không có trong hệ thống: nói thẳng, không rẽ sang hỏi triệu chứng.
    if (asksMissingScreen) {
      return finish({ output: this.withResume(screenNotFoundOutput(draft, rule?.operation === "OPEN_SCREEN" ? rule.subjects : [], Boolean(actor)), draft), source: "FALLBACK" });
    }
    const booking = await this.runBooking({ input, draft, nlu: { ...nlu, operation: bookingOperation }, operationSource, asksTime: asksTime || heard.available, aiUnavailable, model: settings.model, trace, leftId });
    mark("booking");

    if (booking && infoOutcome) {
      // Câu hai ý: trả lời phần thông tin trước, rồi bước đặt lịch; nút và kết quả theo luồng đặt lịch.
      return finish({
        output: { ...booking.output, reply: `${infoOutcome.output.reply}\n\n${booking.output.reply}`, sources: infoOutcome.output.sources },
        source: infoOutcome.source,
        sourceIds: infoOutcome.sourceIds,
      });
    }
    if (booking) {
      const described = names.find((item) => item.kind === "doctor" && item.status === "UNKNOWN");
      const output = described ? { ...booking.output, reply: `Kun chưa lọc được theo “${described.heard}”. ${booking.output.reply}` } : booking.output;
      return finish({ ...booking, output: input.action ? output : await SideAnswersFlow.add(output, heard) });
    }
    if (infoOutcome) return finish(infoOutcome);
    const fallback = repeated ? noInformationRepeatOutput(draft) : fallbackOutput(draft, aiUnavailable, input.message);
    return finish({ output: this.withResume(fallback, draft), source: "FALLBACK" });
  }

  /** Đọc lời xin đổi lựa chọn. Câu cấp cứu và câu hỏi thuốc luôn để rào an toàn xử lý trước. */
  private async changeOf(message: string, draft: ChatBookingDraft, lastState: string | null): Promise<(ChangeRequest & { held: ChatBookingDraft }) | null> {
    const picking = /^(SUGGESTING_|CHOOSING_DOCTOR)/.test(lastState ?? "") && message.length < 60;
    if ((!picking && !mayChange(message)) || hasEmergencySignal(normalizeMessage(message)) || asksForMedicine(message)) return null;
    const catalog = await ChatbotContextService.getNames();
    const names = readNames(message, catalog);
    const time = parseVietnameseDateTime(names.length ? withoutNames(message, names) : message, getVietnamNowParts().date, names.length > 0);
    const saysTime = Boolean(time.date || time.preferredTime || time.timePeriod);
    const change = readChange(message, names, draft, saysTime, /^(CHOOSING_|SUGGESTING_PACKAGE|READY_TO_BOOK)/.test(lastState ?? "")) ?? (picking ? readPick(message, names) : null);
    if (!change) return null;
    if (!change.leftId && !change.action) return null;
    // Kể thêm triệu chứng thì để bước gợi ý khoa trả lời.
    if (!names.length && change.action && saidSymptoms(await ChatbotContextService.getDepartments(), message, true).length) return null;
    let held: ChatBookingDraft = saysTime ? { ...draft, ...time, timeSlotId: undefined } : draft;
    if (!change.action) held = ChatbotDraftReducer.reduce(held, {}, { clearFields: ["doctor"] });
    // Khoa đang chọn chỉ có đúng gói vừa bỏ: cho xem gói của các khoa khác.
    if (change.action?.type === "VIEW_PACKAGES" && !catalog.package.some((item) => item.id !== change.leftId && item.departmentId === held.departmentId)) {
      held = ChatbotDraftReducer.reduce(held, {}, { clearFields: ["department"] });
    }
    return { ...change, held };
  }

  /** Hỏi giờ của vài khoa hoặc bác sĩ trong một câu: nói luôn nơi nào còn chỗ, rồi mới mời chọn. */
  private async slotsOfEach(unclear: UnclearName, draft: ChatBookingDraft, nlu: NLUResult, message: string): Promise<string> {
    const lines = await Promise.all(
      unclear.items.slice(0, 3).map(async (item) => {
        const own = ChatbotDraftReducer.reduce(draft, {}, { clearFields: ["department"] });
        const place = unclear.kind === "doctor" ? { ...own, doctorId: item.id, departmentId: item.departmentId } : { ...own, departmentId: item.id };
        const context = await ChatbotContextService.load("AVAILABLE_SLOT_LOOKUP", place);
        const output = BookingFlow.resolve({ message, detectedIntent: "AVAILABLE_SLOT_LOOKUP", context, draft: place, nlu });
        // Bỏ lời mời chọn giờ ở cuối vì các giờ chưa được bày ra.
        return output?.state === "CHOOSING_SLOT" ? `• ${output.reply.replace(/[.,]?\s*Quý khách (chọn|xem)[^]*$/, "")}.` : "";
      }),
    );
    return lines.every(Boolean) ? lines.join("\n") : "";
  }

  /** Hỏi lại tên chưa chắc; nhiều bác sĩ trùng tên thì đưa thẻ để phân biệt theo khoa. */
  private async askName(unclear: UnclearName, draft: ChatBookingDraft): Promise<AIChatbotOutput> {
    if (unclear.kind !== "doctor" || unclear.items.length < 2) return clarifyNameOutput(unclear, draft);
    const context = await ChatbotContextService.load("DOCTOR_LIST", {});
    const ids = new Set(unclear.items.map((item) => item.id));
    return clarifyNameOutput(unclear, draft, buildDoctorResults({ ...context, doctors: context.doctors.filter((doctor) => ids.has(doctor.id)) }));
  }

  /** Luồng đặt lịch: gợi ý khoa theo triệu chứng nếu cần, rồi máy trạng thái đặt lịch dựng bước kế tiếp từ DB. */
  private async runBooking(input: {
    input: ChatbotRequestInput;
    draft: ChatBookingDraft;
    nlu: NLUResult;
    operationSource: OperationSource | null;
    /** Câu này có nói ngày, giờ, buổi hoặc hỏi còn chỗ. */
    asksTime: boolean;
    aiUnavailable: boolean;
    model?: string;
    trace: ChatbotTrace;
    leftId?: string;
  }): Promise<Outcome | null> {
    let draft = input.draft;
    const fromAction = input.operationSource === "ACTION";
    const wantsTriage = !fromAction && input.nlu.operation === "SEARCH_DEPARTMENT" &&
      (Boolean(draft.symptoms?.length) || (!input.nlu.entities.departmentName && asksWhereToStart(input.input.message)));
    // Triệu chứng của lượt này; lượt chỉ bổ sung chi tiết ("3 ngày rồi") thì dùng triệu chứng đã kể trước đó.
    const symptoms = input.nlu.entities.symptoms.length ? input.nlu.entities.symptoms : (draft.symptoms ?? []);
    const recommended = wantsTriage ? await TriageFlow.recommend(input.input.message, symptoms) : null;
    // Người dùng tự gọi tên một khoa khác thì theo khoa đó, không gắn lời gợi ý của khoa này vào.
    const choseOther = Boolean(input.nlu.entities.departmentName && draft.departmentId && draft.departmentId !== recommended?.departmentId);
    const triage = choseOther ? null : recommended;
    if (triage && draft.departmentId !== triage.departmentId) {
      draft = ChatbotDraftReducer.reduce(draft, { departmentId: triage.departmentId, departmentSlug: triage.departmentSlug || undefined }, { clearFields: [] });
    }

    // Xin khám mà đã biết khoa hoặc bác sĩ và ngày giờ: tra giờ trống luôn, để biết ngay ngày đó còn chỗ hay không.
    const knowsPlace = Boolean(draft.departmentId || draft.doctorId) && !draft.packageId;
    // Bấm chọn khoa khi đã nói ngày: cũng đưa giờ trống của ngày đó, không bắt nói lại.
    const choseForDay = fromAction && Boolean(draft.departmentId && draft.date) && ["VIEW_DEPARTMENT", "SELECT_DEPARTMENT"].includes(input.input.action?.type ?? "");
    const asksDay = choseForDay || !fromAction && knowsPlace && (input.nlu.operation === "START_BOOKING" ? input.asksTime || Boolean(draft.date) : input.nlu.operation === "SEARCH_DEPARTMENT" && input.asksTime);
    const intent = triage ? "SYMPTOM_TRIAGE" : asksDay ? "AVAILABLE_SLOT_LOOKUP" : operationToIntent(input.nlu.operation, draft, input.nlu);
    const loaded = await ChatbotContextService.load(intent, draft);
    const context = withoutLeft(loaded, input.leftId);
    const output = BookingFlow.resolve({
      message: input.input.message,
      detectedIntent: intent,
      context,
      draft,
      action: choseForDay ? undefined : input.input.action,
      nlu: input.nlu,
      triageRecommendation: triage,
    });
    if (!output) return null;
    output.draft = { ...output.draft, focus: undefined };
    if (fromAction && input.leftId) output.reply = await leftReply(input.leftId, context, draft) ?? output.reply;

    const suggested = triage && output.intent === "SYMPTOM_TRIAGE" && output.state === "SUGGESTING_DEPARTMENT" ? triage : null;
    if (suggested) output.sources = [await TriageFlow.sourceOf(suggested)];
    if (suggested && input.asksTime) {
      // Kể triệu chứng kèm ngày: gợi ý khoa trước, rồi giờ trống của khoa đó.
      const day = BookingFlow.resolve({
        message: input.input.message,
        detectedIntent: "AVAILABLE_SLOT_LOOKUP",
        context: await ChatbotContextService.load("AVAILABLE_SLOT_LOOKUP", output.draft),
        draft: output.draft,
        nlu: input.nlu,
      });
      if (day?.state === "CHOOSING_SLOT") {
        output.reply = `${output.reply}\n\n${day.reply}`;
        output.results = day.results;
        output.suggestedActions = day.suggestedActions;
      }
    }
    return { output, source: "SYSTEM" };
  }

  /** Đổi chủ đề giữa lúc đặt lịch (hỏi giá, hỏi chính sách): bản nháp vẫn giữ, kèm nút quay lại đặt lịch. */
  private withResume(output: AIChatbotOutput, draft: ChatBookingDraft): AIChatbotOutput {
    const resume = resumeBookingAction(draft).filter((action) => !output.suggestedActions.some((item) => item.type === action.type));
    // Nút quay lại đứng đầu: danh sách nút bị giới hạn (maxSuggestedActions), không được để nó bị cắt mất.
    return { ...output, draft: { ...draft, ...output.draft }, suggestedActions: [...resume, ...output.suggestedActions] };
  }

  private async finish(input: {
    input: ChatbotRequestInput;
    /** Câu đã che thông tin cá nhân, dùng cho nhật ký. */
    storedMessage: string;
    actor: ChatbotActor;
    session: ChatSessionState;
    trace: ChatbotTrace;
    outcome: Outcome;
    settings: { maxSuggestedActions: number; sessionExpiresDays: number };
    startedAt: number;
  }): Promise<ChatbotResponse> {
    const { outcome, session, trace } = input;
    const output = outcome.output;
    const suggestedActions = await ChatbotActionService.validateActions(output.suggestedActions, output.draft, input.settings.maxSuggestedActions);
    // undefined: luồng không đụng tới thao tác chờ → giữ nguyên (nhưng bỏ nếu đã hết hạn).
    const pendingAction =
      outcome.pendingAction !== undefined
        ? outcome.pendingAction
        : session.pendingAction && new Date(session.pendingAction.expiresAt).getTime() > Date.now()
          ? session.pendingAction
          : null;

    const response: ChatbotResponse = {
      contractVersion: 2,
      traceId: trace.traceId,
      sessionId: session.id,
      source: outcome.source,
      ...output,
      reply: sanitizeReplyText(output.reply),
      suggestedActions,
      draftSummary: await buildDraftSummary(output.draft),
      pendingAction: pendingAction ? { type: pendingAction.type, expiresAt: pendingAction.expiresAt } : null,
    };
    trace.stateAfter = response.state;
    trace.latencyMs = Date.now() - input.startedAt;

    const storedReply = outcome.personal ? PERSONAL_REPLY_PLACEHOLDER : response.reply;
    // Lưu phiên trước (để vết biết lượt này có bị xung đột không), rồi nhật ký. Lỗi ghi không được làm mất câu trả lời đã có.
    const saved = await saveChatSession(session, {
      response,
      message: input.input.message,
      // Lượt về lịch hẹn cá nhân không lưu nguyên văn vào lịch sử (lịch sử được gửi cho AI ở các lượt sau).
      history: appendHistory(session.history, outcome.personal ? PERSONAL_HISTORY_PLACEHOLDER : input.input.message, trace.operation),
      pendingAction,
      storedReply,
      sessionExpiresDays: input.settings.sessionExpiresDays,
    }).catch((error) => {
      logger.warn("[CHATBOT] Không lưu được phiên trò chuyện:", error instanceof Error ? error.message : "lỗi không rõ");
      return true;
    });
    if (!saved) {
      trace.conflict = true;
      logger.warn("[CHATBOT] Phiên vừa được một yêu cầu khác cập nhật; lượt này không ghi đè trạng thái.", JSON.stringify({ traceId: trace.traceId, mutated: trace.mutated }));
      // Trạng thái của lượt này không được lưu: không trả câu trả lời như thể đã lưu (client sẽ hiện bản nháp, nút không khớp máy chủ).
      // Riêng lượt đã thay đổi dữ liệu thật (hủy lịch đã xong) thì kết quả là sự thật, vẫn phải báo cho người dùng.
      if (!trace.mutated) {
        logger.info("[CHATBOT_TRACE]", JSON.stringify(trace));
        throw new AppError("Kun đang trả lời tin trước. Quý khách đợi một chút rồi gửi lại nhé.", 409, "CHATBOT_CONFLICT");
      }
    }
    const messageId = await this.saveLog({
      sessionId: session.id,
      userId: input.actor?.userId ?? null,
      message: input.storedMessage,
      response: storedReply,
      intent: response.intent,
      sourceIds: outcome.sourceIds ?? [],
      noInformation: isNoInformationOutput(output, outcome.source),
      trace,
    }).catch((error) => {
      logger.warn("[CHATBOT] Không ghi được nhật ký trò chuyện:", error instanceof Error ? error.message : "lỗi không rõ");
      return undefined;
    });
    response.messageId = messageId;
    logger.info("[CHATBOT_TRACE]", JSON.stringify(trace));
    return response;
  }

  /**
   * Ghi nhận phản hồi hữu ích / chưa đúng của người dùng cho một câu trả lời; chỉ chấp nhận khi mã nhật ký thuộc đúng phiên đó.
   * Lời chê đổi hoặc bỏ (null) được; đã khen thì giữ nguyên.
   */
  async recordFeedback(input: { sessionId: string; messageId: string; value: "HELPFUL" | "NOT_HELPFUL" | null; reason?: string }) {
    const result = await prisma.chatbotLog.updateMany({
      where: { id: input.messageId, sessionId: input.sessionId, OR: [{ feedback: null }, { feedback: { not: "HELPFUL" } }] },
      data: { feedback: input.value, feedbackAt: input.value ? new Date() : null, feedbackReason: input.value === "NOT_HELPFUL" ? (input.reason ?? null) : null },
    });
    if (result.count) return;
    const liked = await prisma.chatbotLog.count({ where: { id: input.messageId, sessionId: input.sessionId } });
    if (!liked) throw new AppError("Không tìm thấy câu trả lời cần phản hồi", 404);
    // Bấm trùng lời khen thì coi như xong.
    if (input.value !== "HELPFUL") throw new AppError("Quý khách đã đánh giá câu trả lời này là hữu ích", 409, "FEEDBACK_LOCKED");
  }

  private async saveLog(input: {
    sessionId: string;
    userId: string | null;
    message: string;
    response: string;
    intent: string;
    sourceIds: string[];
    noInformation: boolean;
    trace: ChatbotTrace;
  }) {
    const log = await prisma.chatbotLog.create({
      data: {
        sessionId: input.sessionId,
        userId: input.userId,
        message: input.message,
        response: input.response,
        intent: input.intent,
        sourceIds: input.sourceIds,
        noInformation: input.noInformation,
        trace: JSON.parse(JSON.stringify(input.trace)),
      },
      select: { id: true },
    });
    return log.id;
  }
}

export default new ChatbotService();
