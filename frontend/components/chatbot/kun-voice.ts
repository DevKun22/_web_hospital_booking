import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

// Giọng nói trong khung chat: nghe để điền ô nhập và đọc lại câu trả lời. Dùng bộ nhận giọng và giọng đọc có sẵn của trình duyệt;
// chỉ chạy khi người dùng bấm, website không ghi hay lưu âm thanh, máy chủ chỉ nhận chữ người dùng tự gửi.
const LANG = "vi-VN";

type RecognitionResultEvent = { results: ArrayLike<ArrayLike<{ transcript: string }>> };
type Recognition = {
  lang: string;
  interimResults: boolean;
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

const LISTEN_ERRORS: Record<string, string> = {
  "not-allowed": "Trình duyệt chưa được phép dùng micro. Quý khách cấp quyền rồi thử lại, hoặc gõ câu hỏi.",
  "audio-capture": "Chưa tìm thấy micro. Quý khách kiểm tra thiết bị hoặc gõ câu hỏi.",
  "no-speech": "Kun chưa nghe thấy gì. Quý khách bấm micro và nói lại nhé.",
};

/** Nói để nhập: lời nói đổ dần vào ô nhập qua `onText`, không tự gửi. */
export function useDictation(onText: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");
  const onTextRef = useRef(onText);
  useEffect(() => { onTextRef.current = onText; }, [onText]);

  const cancel = useCallback(() => {
    cancelListening();
    setListening(false);
  }, []);

  const start = useCallback(() => {
    const Recognizer = recognitionClass();
    if (!Recognizer) return;
    stopReading();
    cancelListening();
    const recognition = new Recognizer();
    recognition.lang = LANG;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      if (activeRecognition !== recognition) return;
      onTextRef.current(Array.from(event.results, (result) => result[0].transcript).join("").trim());
    };
    recognition.onerror = (event) => {
      if (activeRecognition === recognition && event.error !== "aborted") setError(LISTEN_ERRORS[event.error] ?? "Chưa nghe được. Quý khách thử lại hoặc gõ câu hỏi nhé.");
    };
    recognition.onend = () => {
      // Lượt đã bị thay hoặc hủy thì không động vào trạng thái của lượt mới.
      if (activeRecognition && activeRecognition !== recognition) return;
      activeRecognition = null;
      setListening(false);
    };
    activeRecognition = recognition;
    setError("");
    setListening(true);
    try {
      recognition.start();
    } catch {
      cancel();
      setError("Chưa nghe được. Quý khách thử lại hoặc gõ câu hỏi nhé.");
    }
  }, [cancel]);

  // Bấm dừng thì vẫn giữ những chữ đã nghe được.
  const stop = useCallback(() => activeRecognition?.stop(), []);

  // Đóng khung chat hoặc rời thẻ trình duyệt thì tắt micro.
  useEffect(() => {
    const onHide = () => { if (document.hidden) cancel(); };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      cancelListening();
    };
  }, [cancel]);

  return { supported: Boolean(recognitionClass()), listening, error, start, stop, cancel };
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

function read(id: string, text: string) {
  stopReading();
  cancelListening();
  const voice = vietnameseVoice();
  const parts = splitForReading(text);
  if (!voice || !parts.length) return;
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
}

/** Đọc hoặc dừng đọc một câu trả lời; mỗi lúc chỉ đọc một câu. `available` sai khi trình duyệt không có giọng tiếng Việt. */
export function useReadAloud(id: string, text: string) {
  const available = useSyncExternalStore(subscribeVoices, () => Boolean(vietnameseVoice()), () => false);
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
  return { available, active, toggle: () => (active ? stopReading() : read(id, text)) };
}
