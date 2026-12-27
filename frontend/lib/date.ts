const vietnamTimeZone = "Asia/Ho_Chi_Minh";

export const formatVietnamDate = (value?: string | null) => {
  if (!value) return "";

  // Chỉ ngày thì ghi thẳng; có kèm giờ thì phải đổi sang giờ Việt Nam, nếu không 00:00 ngày 29 sẽ thành ngày 28.
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: vietnamTimeZone,
  }).format(date);
};

export const formatVietnamDateTime = (value?: string | null) => {
  if (!value) return "";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: vietnamTimeZone,
  }).format(date);
};

export const getVietnamDateInput = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: vietnamTimeZone,
  }).formatToParts(date);

  const year = parts.find((part) => part.type === "year")?.value || "";
  const month = parts.find((part) => part.type === "month")?.value || "";
  const day = parts.find((part) => part.type === "day")?.value || "";

  return `${year}-${month}-${day}`;
};

export const toVietnamDateTimeInput = (value?: string | null) => {
  if (!value) return "";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const parts = new Intl.DateTimeFormat("en-CA", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: vietnamTimeZone,
  }).formatToParts(date);

  const year = parts.find((part) => part.type === "year")?.value || "";
  const month = parts.find((part) => part.type === "month")?.value || "";
  const day = parts.find((part) => part.type === "day")?.value || "";
  const hour = parts.find((part) => part.type === "hour")?.value || "";
  const minute = parts.find((part) => part.type === "minute")?.value || "";

  return `${year}-${month}-${day}T${hour}:${minute}`;
};

export const fromVietnamDateTimeInput = (value: string) => {
  if (!value) return null;

  const date = new Date(`${value}:00+07:00`);
  if (Number.isNaN(date.getTime())) return null;

  return date.toISOString();
};

export const getVietnamTimeInput = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: vietnamTimeZone,
  }).formatToParts(date);

  const hour = parts.find((part) => part.type === "hour")?.value || "";
  const minute = parts.find((part) => part.type === "minute")?.value || "";

  return `${hour}:${minute}`;
};

export const getVietnamYesterdayDateInput = () => {
  const now = new Date();
  now.setDate(now.getDate() - 1);

  return getVietnamDateInput(now);
};

export const isVietnamSlotStartInPast = (date: string, startTime: string) => {
  const today = getVietnamDateInput();
  const nowTime = getVietnamTimeInput();

  return date < today || (date === today && startTime <= nowTime);
};
