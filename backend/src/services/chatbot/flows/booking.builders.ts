import { chatbotReplies } from "../chatbot.responses.js";
import type { ChatbotContext } from "../chatbot.context.js";
import { getVietnamNowParts } from "../../../utils/time.js";
import { minutesOf, slotCardsOf } from "./slot-cards.js";
import { sanitizeBookingDraft } from "../rules/draft-sanitizer.js";
import type {
  AIChatbotOutput,
  ChatBookingDraft,
  ChatbotResultGroup,
  SuggestedAction,
} from "../chatbot.types.js";

// Dựng kết quả (thẻ khoa, gói, bác sĩ, khung giờ) và nút gợi ý của luồng đặt lịch từ dữ liệu DB đã nạp.
// Chỉ có hàm thuần, không gọi DB hay AI.

export const createOutput = (
  output: Omit<AIChatbotOutput, "confidence"> & { confidence?: number },
): AIChatbotOutput => {
  const resultActionTypes = new Set<string>(
    (output.results || []).map((group) => {
      if (group.type === "departments") return "VIEW_DEPARTMENT";
      if (group.type === "packages") return "VIEW_PACKAGE";
      if (group.type === "doctors") return "VIEW_DOCTOR";
      return "VIEW_AVAILABLE_SLOTS";
    }),
  );

  return {
    confidence: output.confidence ?? 0.82,
    ...output,
    // Result cards own item selection; actions only offer alternate paths.
    suggestedActions: output.suggestedActions.filter(
      (action) => !resultActionTypes.has(action.type),
    ),
  };
};

export const formatDateLabel = (value: string) => {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return value;

  return `${match[3]}/${match[2]}/${match[1]}`;
};

const WEEKDAYS = ["Chủ nhật", "thứ Hai", "thứ Ba", "thứ Tư", "thứ Năm", "thứ Sáu", "thứ Bảy"];

/** "thứ Hai 28/12/2026": kèm thứ để người dùng nhận ra ngay ngày nghỉ. */
export const formatDayLabel = (value: string) => {
  const day = new Date(`${value}T00:00:00Z`).getUTCDay();
  return Number.isNaN(day) ? value : `${WEEKDAYS[day]} ${formatDateLabel(value)}`;
};

/** Nơi khám đã hiểu được, để câu trả lời luôn nhắc lại cho người dùng kiểm: bác sĩ nếu đã chọn, không thì khoa. */
export const placeOf = (context: ChatbotContext, draft: ChatBookingDraft): string | null => {
  const [first] = context.availableSlots;
  if (draft.doctorId) return first?.doctorName ? `Bác sĩ ${first.doctorName}` : null;
  return draft.departmentId ? (first?.departmentName ?? null) : null;
};

/**
 * Câu trả lời khi đã biết khoa hoặc bác sĩ, và ngày: ngày đó còn giờ hay không, và ngày gần nhất còn giờ.
 * Nói kèm buổi nếu người dùng hỏi theo buổi, vì chỉ các giờ của buổi đó được tìm.
 */
export const dayAvailabilityReply = (context: ChatbotContext, draft: ChatBookingDraft): string | null => {
  const [first] = context.availableSlots;
  const place = placeOf(context, draft);
  if (!draft.date || !first || !place) return null;
  const period = draft.timePeriod ? `${PERIOD_LABELS[draft.timePeriod].toLowerCase()} ` : "";
  const day = `${period}${formatDayLabel(draft.date)}`;
  return hasExactDateSlot(context, draft)
    ? chatbotReplies.slotsOnDate(place, day)
    : chatbotReplies.noSlotsOnDate(place, day, formatDayLabel(first.date));
};

export const findDepartment = (
  context: ChatbotContext,
  _message: string,
  draft: ChatBookingDraft,
) => {
  if (draft.departmentId) {
    return context.departments.find(
      (department) => department.id === draft.departmentId,
    );
  }

  if (draft.departmentSlug) {
    return context.departments.find(
      (department) => department.slug === draft.departmentSlug,
    );
  }

  return undefined;
};

export const getDepartmentActions = (context: ChatbotContext, department?: ChatbotContext["departments"][number]) => {
  if (department) {
    return [
      {
        type: "VIEW_DEPARTMENT",
        label: `Xem ${department.name}`,
        payload: {
          departmentId: department.id,
          departmentSlug: department.slug,
        },
      },
    ] satisfies SuggestedAction[];
  }

  return context.departments.slice(0, 3).map((item) => ({
    type: "VIEW_DEPARTMENT" as const,
    label: item.name,
    payload: {
      departmentId: item.id,
      departmentSlug: item.slug,
    },
  }));
};

export const buildDepartmentResults = (
  context: ChatbotContext,
  department?: ChatbotContext["departments"][number],
  // Khung chat nhỏ: chỉ hiện vài khoa đầu; Kun hỏi triệu chứng trước để gợi ý đúng khoa thay vì đổ cả danh mục.
  limit = 4,
): ChatbotResultGroup[] => {
  const departments = department ? [department] : context.departments.slice(0, limit);
  if (!departments.length) return [];

  return [
    {
      type: "departments",
      title: department ? "Chuyên khoa phù hợp" : "Danh sách chuyên khoa",
      description: department
        ? "Quý khách có thể mở chuyên khoa để xem bác sĩ, gói khám và lịch phù hợp."
        : "Chọn một chuyên khoa để tiếp tục xem gói khám, bác sĩ và lịch trống.",
      items: departments.map((item) => ({
        type: "department" as const,
        id: item.id,
        name: item.name,
        slug: item.slug,
        description: item.description,
        image: item.image,
        doctorCount: item.doctorCount,
        packageCount: item.packageCount,
        minFee: item.minFee,
        rating: item.rating,
      })),
      total: department ? 1 : context.departments.length,
      limit,
    },
  ];
};

/** Nút xem đủ danh sách: cả danh sách cùng một khoa thì nhãn ghi tên khoa và mở đúng khoa đó, không mở mọi khoa. */
const viewAllOf = (list: { departmentId: string | null; departmentName: string | null }[], noun: string) => {
  const { departmentId, departmentName } = list[0];
  return departmentId && list.every((item) => item.departmentId === departmentId)
    ? { label: `Xem tất cả ${list.length} ${noun} ${departmentName ?? ""}`.trim(), departmentId }
    : { label: `Xem tất cả ${list.length} ${noun}` };
};

export const buildPackageResults = (
  context: ChatbotContext,
  departmentId?: string,
  limit = 6,
): ChatbotResultGroup[] => {
  const all = context.packages.filter((item) => !departmentId || item.departmentId === departmentId);
  const packages = all.slice(0, limit);
  if (!packages.length) return [];

  return [
    {
      type: "packages",
      title: "Gói khám phù hợp",
      description: "Quý khách có thể xem nhanh gói khám trước khi chọn bác sĩ và khung giờ.",
      items: packages.map((item) => ({
        type: "package" as const,
        id: item.id,
        name: item.name,
        slug: item.slug,
        departmentId: item.departmentId,
        departmentName: item.departmentName,
        summary: item.summary,
        image: item.image,
        itemCount: item.itemCount,
        resultTime: item.resultTime,
        supportsInsurance: item.supportsInsurance,
        finalPrice: item.finalPrice,
      })),
      total: all.length,
      limit,
      viewAll: viewAllOf(all, "gói khám"),
    },
  ];
};

export const buildDoctorResults = (
  context: ChatbotContext,
  departmentId?: string,
  limit = 6,
): ChatbotResultGroup[] => {
  const all = context.doctors.filter((doctor) => !departmentId || doctor.departmentId === departmentId);
  const doctors = all.slice(0, limit);
  if (!doctors.length) return [];

  return [
    {
      type: "doctors",
      title: "Danh sách bác sĩ",
      description: "Chọn bác sĩ để xem lịch trống và tiếp tục đặt khám.",
      items: doctors.map((doctor) => ({
        type: "doctor" as const,
        id: doctor.id,
        fullName: doctor.fullName,
        title: doctor.title,
        specialization: doctor.specialization,
        slug: doctor.slug,
        avatar: doctor.avatar,
        experience: doctor.experience,
        expertise: doctor.expertise?.slice(0, 3),
        rating: doctor.rating,
        departmentId: doctor.departmentId,
        departmentName: doctor.departmentName,
        consultationFee: doctor.consultationFee,
      })),
      total: all.length,
      limit,
      viewAll: viewAllOf(all, "bác sĩ"),
    },
  ];
};
export const getPackageActions = (
  context: ChatbotContext,
  departmentId?: string,
) =>
  context.packages
    .filter((item) => !departmentId || item.departmentId === departmentId)
    .slice(0, 3)
    .map((item) => ({
      type: "VIEW_PACKAGE" as const,
      label: item.name,
      payload: {
        packageId: item.id,
        packageSlug: item.slug,
      },
    }));

export const getDoctorActions = (
  context: ChatbotContext,
  departmentId?: string,
) =>
  context.doctors
    .filter((doctor) => !departmentId || doctor.departmentId === departmentId)
    .slice(0, 3)
    .map((doctor) => ({
      type: "VIEW_DOCTOR" as const,
      label: `${doctor.title || ""} ${doctor.fullName}`.trim(),
      payload: {
        doctorId: doctor.id,
        departmentId: doctor.departmentId,
      },
    }));

export const getSlotActions = (
  context: ChatbotContext,
  doctorId?: string,
) =>
  context.availableSlots
    .filter((slot) => !doctorId || slot.doctorId === doctorId)
    .slice(0, 2)
    .map((slot) => {
      const doctor = context.doctors.find((item) => item.id === slot.doctorId);
      const doctorName = doctor ? `${doctor.title || ""} ${doctor.fullName}`.trim() : "";

      return {
        type: "VIEW_AVAILABLE_SLOTS" as const,
        label: doctorId || !doctorName
          ? `${formatDateLabel(slot.date)} ${slot.startTime}-${slot.endTime}`
          : `${doctorName} - ${formatDateLabel(slot.date)} ${slot.startTime}-${slot.endTime}`,
        payload: {
          doctorId: slot.doctorId,
          date: slot.date,
          timeSlotId: slot.id,
        },
      };
    });

const PERIOD_LABELS = { MORNING: "Buổi sáng", AFTERNOON: "Buổi chiều", EVENING: "Buổi tối" } as const;

const getMatchingSlots = (
  context: ChatbotContext,
  doctorId?: string,
) => context.availableSlots.filter((slot) => !doctorId || slot.doctorId === doctorId);

export const buildSlotResults = (
  context: ChatbotContext,
  draft: ChatBookingDraft,
): ChatbotResultGroup[] => {
  const slots = slotCardsOf(getMatchingSlots(context, draft.doctorId), draft).flat();
  if (!slots.length) return [];

  const items = slots.map((slot) => {
    const doctor = context.doctors.find((item) => item.id === slot.doctorId);

    return {
      type: "slot" as const,
      id: slot.id,
      doctorId: slot.doctorId,
      doctorName: slot.doctorName ?? (doctor ? `${doctor.title || ""} ${doctor.fullName}`.trim() : undefined),
      departmentId: slot.departmentId ?? doctor?.departmentId ?? draft.departmentId,
      departmentName: slot.departmentName ?? doctor?.departmentName,
      date: slot.date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      ...(doctor ? { avatar: doctor.avatar, experience: doctor.experience, rating: doctor.rating } : {}),
      ...(doctor && !draft.packageId && !draft.packageSlug ? { consultationFee: doctor.consultationFee } : {}),
    };
  });
  const lengths = new Set(items.map((item) => minutesOf(item.endTime) - minutesOf(item.startTime)));
  const [slotMinutes] = lengths;
  const department = items[0].departmentName;
  const day = items[0].date;
  const period = !draft.preferredTime && !missedPeriod(context, draft) ? draft.timePeriod : undefined;
  const periodLabel = period && PERIOD_LABELS[period];
  const scopeLabel = [
    items.every((item) => item.departmentName === department) ? department : undefined,
    periodLabel,
    items.every((item) => item.date === day) ? `${day === getVietnamNowParts().date ? "Hôm nay, " : ""}${formatDateLabel(day)}` : undefined,
  ].filter(Boolean).join(" · ");

  return [
    {
      type: "slots",
      title: "Giờ khám gợi ý",
      scopeLabel: scopeLabel || undefined,
      ...(lengths.size === 1 && slotMinutes > 0 ? { slotMinutes } : {}),
      items,
      total: items.length,
      limit: items.length,
    },
  ];
};

export const buildOpenBookingAction = (
  draft: ChatBookingDraft,
  date?: string,
): SuggestedAction => ({
  type: "START_BOOKING",
  label: "Xem thêm giờ khám",
  payload: {
    browseSlots: true,
    prefill: {
      departmentId: draft.departmentId,
      packageId: draft.packageId,
      doctorId: draft.doctorId,
      date: date || draft.date,
      timePeriod: draft.preferredTime ? undefined : draft.timePeriod,
    },
  },
});

export const hasExactDateSlot = (
  context: ChatbotContext,
  draft: ChatBookingDraft,
) =>
  Boolean(
    draft.date &&
      context.availableSlots.some((slot) =>
        slot.date === draft.date && (!draft.doctorId || slot.doctorId === draft.doctorId),
      ),
  );

/** Buổi người dùng hỏi không có giờ nào, các giờ tìm được thuộc buổi khác. */
export const missedPeriod = (context: ChatbotContext, draft: ChatBookingDraft) => {
  if (draft.preferredTime || !draft.timePeriod) return null;
  const [from, to] = { MORNING: ["00:00", "12:00"], AFTERNOON: ["12:00", "18:00"], EVENING: ["18:00", "24:00"] }[draft.timePeriod];
  const slots = getMatchingSlots(context, draft.doctorId);
  return slots.length && slots.every((slot) => slot.startTime < from || slot.startTime >= to) ? PERIOD_LABELS[draft.timePeriod] : null;
};

export const getNearestSlotDate = (
  context: ChatbotContext,
  doctorId?: string,
) =>
  context.availableSlots.find((slot) => !doctorId || slot.doctorId === doctorId)?.date;

export const resolveBookingDraft = (
  context: ChatbotContext,
  draft: ChatBookingDraft,
) => {
  const selectedDoctor = draft.doctorId
    ? context.doctors.find((doctor) => doctor.id === draft.doctorId)
    : undefined;
  const selectedSlot = draft.timeSlotId
    ? context.availableSlots.find((slot) => slot.id === draft.timeSlotId)
    : undefined;

  return sanitizeBookingDraft({
    ...draft,
    departmentId: draft.departmentId || selectedDoctor?.departmentId,
    doctorId: selectedDoctor?.id || selectedSlot?.doctorId || draft.doctorId,
    date: selectedSlot?.date || draft.date,
    timeSlotId: selectedSlot?.id || draft.timeSlotId,
  });
};

/**
 * Người dùng hỏi một giờ cụ thể: nói rõ giờ đó còn hay không, và nếu không thì các giờ trong kết quả là giờ gần nhất.
 * Chỉ dựa trên khung giờ đã tra trong DB; không bao giờ nói là đã giữ chỗ.
 */
export const preferredTimeReply = (context: ChatbotContext, draft: ChatBookingDraft): string | null => {
  if (!draft.preferredTime) return null;
  const slots = getMatchingSlots(context, draft.doctorId);
  if (!slots.length) return null;
  const exact = slots.find((slot) => slot.startTime === draft.preferredTime && (!draft.date || slot.date === draft.date));
  if (exact) {
    return `Khung ${exact.startTime} ngày ${formatDateLabel(exact.date)} còn trống. Quý khách chọn khung này rồi bấm đặt lịch để nhập thông tin và xác thực OTP; lịch chỉ được giữ sau bước đó.`;
  }
  const dateLabel = draft.date ? ` ngày ${formatDateLabel(draft.date)}` : "";
  const shownDate = slots[0].date !== draft.date ? ` Các giờ bên dưới thuộc ngày ${formatDateLabel(slots[0].date)}.` : "";
  return `Không còn khung đúng ${draft.preferredTime}${dateLabel}. Đây là các giờ còn trống gần nhất với giờ Quý khách muốn.${shownDate}`;
};
