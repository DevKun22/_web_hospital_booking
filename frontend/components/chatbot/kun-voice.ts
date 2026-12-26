import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

// Giọng nói: nghe để điền ô nhập của Kun, đọc câu trả lời và bài viết. Dùng bộ nhận giọng và giọng đọc có sẵn của trình duyệt;
// chỉ chạy khi người dùng bấm, website không ghi hay lưu âm thanh, máy chủ chỉ nhận chữ người dùng tự gửi.
const LANG = "vi-VN";

type RecognitionResultEvent = { results: ArrayLike<ArrayLike<{ transcript: string }>> };
type Recognition = {
  lang: string;
  interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((event: RecognitionResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type RecognitionWindow = Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };

const recognitionClass = () => {
  if (typeof window === "undefined") return undefined;
  const source = window as RecognitionWindow;
  return source.SpeechRecognition ?? source.webkitSpeechRecognition;
};

let activeRecognition: Recognition | null = null;

/** Bỏ lượt nghe đang chạy, không nhận thêm chữ nào từ nó. */
function cancelListening() {
  const current = activeRecognition;
  activeRecognition = null;
  current?.abort();
}

const NOT_ALLOWED = "Micro đang bị chặn. Quý khách bấm biểu tượng cạnh địa chỉ trang, cho phép Micro rồi bấm lại, hoặc gõ câu hỏi.";
const NOT_SUPPORTED = "Trình duyệt này chưa nhận được giọng nói. Quý khách mở bằng Chrome hoặc gõ câu hỏi nhé.";
const TRY_AGAIN = "Chưa nghe được. Quý khách thử lại hoặc gõ câu hỏi nhé.";
const LISTEN_ERRORS: Record<string, string> = {
  "audio-capture": "Chưa tìm thấy micro. Quý khách kiểm tra thiết bị hoặc gõ câu hỏi.",
  "no-speech": "Kun chưa nghe thấy gì. Quý khách bấm micro và nói lại nhé.",
  network: "Chưa kết nối được bộ nhận giọng nói. Quý khách thử lại hoặc gõ câu hỏi nhé.",
};
/** Chờ người dùng trả lời hộp xin quyền; và chờ lời nói đầu tiên sau khi micro đã mở. */
const PERMISSION_WAIT_MS = 30_000;
const SILENCE_WAIT_MS = 10_000;

const queryMicrophone = async () => {
  try {
    return await navigator.permissions.query({ name: "microphone" as PermissionName });
  } catch {
    // Trình duyệt không cho hỏi trạng thái quyền.
    return null;
  }
};

/** `starting`: đang xin quyền, micro chưa mở. Chỉ `listening` mới là đang nghe thật. */
type DictationStatus = "idle" | "starting" | "listening";

/** Nói để nhập: lời nói đổ dần vào ô nhập qua `onText`, không tự gửi. */
export function useDictation(onText: (text: string) => void) {
  const [status, setStatus] = useState<DictationStatus>("idle");
  const [error, setError] = useState("");
  const [denied, setDenied] = useState(false);
  const [unusable, setUnusable] = useState(false);
  const timerRef = useRef<number | undefined>(undefined);
  const onTextRef = useRef(onText);
  useEffect(() => { onTextRef.current = onText; }, [onText]);

  const cancel = useCallback(() => {
    window.clearTimeout(timerRef.current);
    cancelListening();
    setStatus("idle");
  }, []);

  // Theo dõi quyền micro: bị chặn thì báo ngay, người dùng vừa cho phép lại thì tự gỡ thông báo.
  useEffect(() => {
    let permission: PermissionStatus | null = null;
    let active = true;
    const sync = () => {
      const blocked = permission?.state === "denied";
      setDenied(blocked);
      if (!blocked) setError((current) => (current === NOT_ALLOWED ? "" : current));
    };
    void queryMicrophone().then((result) => {
      if (!active || !result) return;
      permission = result;
      sync();
      permission.addEventListener("change", sync);
    });
    return () => {
      active = false;
      permission?.removeEventListener("change", sync);
    };
  }, []);

  const start = useCallback(() => {
    const Recognizer = recognitionClass();
    if (!Recognizer) return;
    if (denied) {
      setError(NOT_ALLOWED);
      return;
    }
    stopReading();
    cancelListening();
    const recognition = new Recognizer();
    const isCurrent = () => activeRecognition === recognition;
    const giveUpAfter = (ms: number, message: string) => {
      window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        if (!isCurrent()) return;
        cancel();
        setError(message);
      }, ms);
    };
    recognition.lang = LANG;
    recognition.interimResults = true;
    recognition.onstart = () => {
      if (!isCurrent()) return;
      setStatus("listening");
      giveUpAfter(SILENCE_WAIT_MS, LISTEN_ERRORS["no-speech"]);
    };
    recognition.onresult = (event) => {
      if (!isCurrent()) return;
      window.clearTimeout(timerRef.current);
      setStatus("listening");
      onTextRef.current(Array.from(event.results, (result) => result[0].transcript).join("").trim());
    };
    recognition.onerror = (event) => {
      if (!isCurrent() || event.error === "aborted") return;
      if (event.error !== "not-allowed" && event.error !== "service-not-allowed") {
        setError(LISTEN_ERRORS[event.error] ?? TRY_AGAIN);
        return;
      }
      // Cùng một mã lỗi cho hai chuyện: người dùng chưa cho phép, hoặc đã cho phép mà trình duyệt không có bộ nhận giọng.
      void queryMicrophone().then((permission) => {
        const unsupported = event.error === "service-not-allowed" || permission?.state === "granted";
        setUnusable(unsupported);
        setError(unsupported ? NOT_SUPPORTED : NOT_ALLOWED);
      });
    };
    recognition.onend = () => {
      // Lượt đã bị thay hoặc hủy thì không động vào trạng thái của lượt mới.
      if (activeRecognition && !isCurrent()) return;
      window.clearTimeout(timerRef.current);
      activeRecognition = null;
      setStatus("idle");
    };
    activeRecognition = recognition;
    setError("");
    setStatus("starting");
    giveUpAfter(PERMISSION_WAIT_MS, TRY_AGAIN);
    try {
      recognition.start();
    } catch {
      cancel();
      setError(TRY_AGAIN);
    }
  }, [cancel, denied]);

  // Bấm dừng thì vẫn giữ những chữ đã nghe được.
  const stop = useCallback(() => activeRecognition?.stop(), []);

  // Đóng khung chat hoặc rời thẻ trình duyệt thì tắt micro.
  useEffect(() => {
    const onHide = () => { if (document.hidden) cancel(); };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.clearTimeout(timerRef.current);
      cancelListening();
    };
  }, [cancel]);

  return { supported: Boolean(recognitionClass()) && !unusable, status, denied, error, start, stop, cancel };
}

// ---- Đọc câu trả lời ----

let reading: { id: string; queue: SpeechSynthesisUtterance[] } | null = null;
const readingListeners = new Set<() => void>();

function setReading(next: typeof reading) {
  reading = next;
  readingListeners.forEach((listener) => listener());
}

function stopReading() {
  if (!reading) return;
  setReading(null);
  window.speechSynthesis.cancel();
}

const vietnameseVoice = () =>
  typeof window !== "undefined" && "speechSynthesis" in window
    ? window.speechSynthesis.getVoices().find((voice) => voice.lang.toLowerCase().startsWith("vi"))
    : undefined;

function subscribeVoices(listener: () => void) {
  if (!("speechSynthesis" in window)) return () => undefined;
  // Trình duyệt nạp danh sách giọng sau khi trang mở.
  window.speechSynthesis.addEventListener("voiceschanged", listener);
  return () => window.speechSynthesis.removeEventListener("voiceschanged", listener);
}

function subscribeReading(listener: () => void) {
  readingListeners.add(listener);
  return () => { readingListeners.delete(listener); };
}

/** Chia thành từng câu: Chrome tự ngắt giữa chừng khi một đoạn đọc quá dài. */
export const splitForReading = (text: string) =>
  text
    .replace(/[•*]/g, "")
    .split(/\n+|(?<=[.!?…])\s+/)
    .map((part) => part.trim())
    .filter(Boolean);

/** Trả về false khi trình duyệt không có giọng tiếng Việt. */
function read(id: string, text: string) {
  const voice = vietnameseVoice();
  if (!voice) return false;
  stopReading();
  cancelListening();
  const parts = splitForReading(text);
  if (!parts.length) return true;
  const queue = parts.map((part) => {
    const utterance = new SpeechSynthesisUtterance(part);
    utterance.lang = LANG;
    utterance.voice = voice;
    return utterance;
  });
  const current = { id, queue };
  const finish = () => { if (reading === current) setReading(null); };
  queue[queue.length - 1].onend = finish;
  queue.forEach((utterance) => { utterance.onerror = finish; });
  setReading(current);
  queue.forEach((utterance) => window.speechSynthesis.speak(utterance));
  return true;
}

/** Đọc hoặc dừng đọc một nội dung; mỗi lúc chỉ đọc một thứ. `missingVoice`: đã bấm mà trình duyệt chưa có giọng tiếng Việt. */
export function useReadAloud(id: string, text: string) {
  // Theo dõi danh sách giọng ngay từ đầu: trình duyệt chỉ nạp giọng sau khi có nơi hỏi tới.
  const available = useSyncExternalStore(subscribeVoices, () => Boolean(vietnameseVoice()), () => false);
  const [refused, setRefused] = useState(false);
  const active = useSyncExternalStore(subscribeReading, () => reading?.id === id, () => false);
  // Đóng khung chat, rời thẻ trình duyệt hoặc tải lại trang thì ngừng đọc.
  useEffect(() => {
    const stop = () => { if (reading?.id === id) stopReading(); };
    const onHide = () => { if (document.hidden) stop(); };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      stop();
    };
  }, [id]);
  return { missingVoice: refused && !available, active, toggle: () => (active ? stopReading() : setRefused(!read(id, text))) };
}
