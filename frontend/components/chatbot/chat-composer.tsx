import { ArrowUp, Mic } from "lucide-react";
import { FormEvent, KeyboardEvent, forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { useDictation } from "@/components/chatbot/kun-voice";

const MAX_LENGTH = 500;
const COUNTER_FROM = 400;
const MAX_HEIGHT_PX = 96;

// Ô nhập tin đa dòng tự giãn, micro và nút gửi nằm bên trong. Cỡ chữ 16px trên điện thoại để iOS không tự phóng to khi chạm vào.
export const ChatComposer = forwardRef<HTMLTextAreaElement, { placeholder: string; disabled?: boolean; sending?: boolean; onSend: (text: string) => void }>(
  function ChatComposer({ placeholder, disabled, sending, onSend }, ref) {
    const [text, setText] = useState("");
    const innerRef = useRef<HTMLTextAreaElement | null>(null);
    // Lời nói nối vào sau chữ đã gõ; "Hủy" trả lại đúng phần chữ này.
    const typedRef = useRef("");
    const voice = useDictation((heard) => setText([typedRef.current.trimEnd(), heard].filter(Boolean).join(" ").slice(0, MAX_LENGTH)));
    const { listening } = voice;
    const wasListening = useRef(false);
    useImperativeHandle(ref, () => innerRef.current as HTMLTextAreaElement);

    useEffect(() => {
      const el = innerRef.current;
      if (!el) return;
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT_PX)}px`;
    }, [text, listening]);

    // Nghe xong thì đưa con trỏ về ô nhập để sửa hoặc gửi ngay.
    useEffect(() => {
      if (wasListening.current && !listening) innerRef.current?.focus({ preventScroll: true });
      wasListening.current = listening;
    }, [listening]);

    const sendCurrent = () => {
      if (!text.trim() || sending || disabled) return;
      onSend(text);
      setText("");
    };

    const submit = (event: FormEvent) => {
      event.preventDefault();
      sendCurrent();
    };

    const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
      if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
        event.preventDefault();
        sendCurrent();
      }
    };

    if (listening) {
      return (
        <div className="px-3 pb-3 text-center" role="group" aria-label="Đang nghe Quý khách nói">
          <div className="kun-wave" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /></div>
          <p className="mt-2 max-h-24 min-h-6 overflow-y-auto text-base font-semibold leading-6 text-[var(--public-ink)]" aria-live="polite">{text}</p>
          <p className="mt-1 text-xs text-[var(--public-muted)]">Đang nghe. Nói xong, Quý khách xem lại rồi bấm gửi. Kun không lưu âm thanh.</p>
          <div className="mt-2 flex justify-center gap-2">
            <button
              type="button"
              onClick={() => { voice.cancel(); setText(typedRef.current); }}
              className="public-button-secondary min-h-11 rounded-full px-5 text-sm font-semibold"
            >
              Hủy
            </button>
            <button type="button" autoFocus onClick={voice.stop} className="public-button-primary min-h-11 rounded-full px-5 text-sm font-semibold text-white">Xong</button>
          </div>
        </div>
      );
    }

    return (
      <form className="px-3 pb-3" onSubmit={submit} aria-describedby="kun-privacy-note">
        <div className={`flex items-end gap-1 rounded-3xl border border-[var(--public-border)] py-1 pl-4 pr-1 transition focus-within:border-[var(--public-primary)] focus-within:shadow-[0_0_0_3px_var(--focus-ring)] ${disabled ? "bg-[var(--public-surface-muted)]" : "bg-[var(--public-surface)]"}`}>
          <textarea
            ref={innerRef}
            rows={1}
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            disabled={disabled}
            maxLength={MAX_LENGTH}
            className="min-h-11 min-w-0 flex-1 resize-none overflow-y-auto bg-transparent py-3 text-base leading-5 text-[var(--public-ink)] !outline-none disabled:text-[var(--public-muted)] sm:text-sm"
            aria-label="Nhập tin nhắn cho Kun"
          />
          {voice.supported ? (
            <button
              type="button"
              onClick={() => { typedRef.current = text; voice.start(); }}
              disabled={disabled || sending}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--public-text-soft)] transition hover:bg-[var(--public-primary-soft)] hover:text-[var(--public-primary)] disabled:opacity-60"
              aria-label="Nói để nhập"
              title="Nói để nhập"
            >
              <Mic className="h-5 w-5" aria-hidden="true" />
            </button>
          ) : null}
          {text.trim() || !voice.supported ? (
            <button
              type="submit"
              disabled={disabled || sending || !text.trim()}
              className="public-button-primary flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white transition active:scale-95 disabled:opacity-60"
              aria-label="Gửi"
              title="Gửi"
            >
              <ArrowUp className="h-5 w-5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
        {voice.error ? <p className="mt-1.5 text-xs text-[var(--public-danger)]" role="alert">{voice.error}</p> : null}
        <div className="mt-1.5 flex items-start justify-between gap-2 px-1 text-[11px] leading-4 text-[var(--public-muted)]">
          <p id="kun-privacy-note">Kun không chẩn đoán hay kê đơn. Đừng nhập số điện thoại hay số giấy tờ vào đây.</p>
          {text.length >= COUNTER_FROM ? <span className="shrink-0 tabular-nums">{text.length}/{MAX_LENGTH}</span> : null}
        </div>
      </form>
    );
  },
);
