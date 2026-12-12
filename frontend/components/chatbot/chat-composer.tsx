import { Send } from "lucide-react";
import { FormEvent, KeyboardEvent, forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";

const MAX_LENGTH = 500;
const MAX_HEIGHT_PX = 96;

// Ô nhập tin đa dòng tự giãn. Cỡ chữ 16px trên điện thoại để iOS không tự phóng to khi chạm vào.
export const ChatComposer = forwardRef<HTMLTextAreaElement, { placeholder: string; disabled?: boolean; sending?: boolean; onSend: (text: string) => void }>(
  function ChatComposer({ placeholder, disabled, sending, onSend }, ref) {
    const [text, setText] = useState("");
    const innerRef = useRef<HTMLTextAreaElement | null>(null);
    useImperativeHandle(ref, () => innerRef.current as HTMLTextAreaElement);

    useEffect(() => {
      const el = innerRef.current;
      if (!el) return;
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT_PX)}px`;
    }, [text]);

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

    return (
      <form className="px-3 pb-3" onSubmit={submit} aria-describedby="kun-privacy-note">
        <div className="flex items-end gap-2">
          <textarea
            ref={innerRef}
            rows={1}
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            disabled={disabled}
            maxLength={MAX_LENGTH}
            className="ui-field min-h-11 min-w-0 flex-1 resize-none overflow-y-auto px-3 py-2.5 text-base leading-5 disabled:bg-[var(--public-surface-muted)] disabled:text-[var(--public-muted)] sm:text-sm"
            aria-label="Nhập tin nhắn cho Kun"
          />
          <button
            type="submit"
            disabled={disabled || sending || !text.trim()}
            className="public-button-primary inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-white transition active:scale-95 disabled:opacity-60"
            aria-label="Gửi"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="mt-1.5 flex items-start justify-between gap-2 text-[11px] leading-4 text-[var(--public-muted)]">
          <p id="kun-privacy-note">Kun không chẩn đoán hay kê đơn. Đừng nhập số điện thoại hay số giấy tờ vào đây.</p>
          {text.length >= 400 ? <span className="shrink-0 tabular-nums">{text.length}/{MAX_LENGTH}</span> : null}
        </div>
      </form>
    );
  },
);
