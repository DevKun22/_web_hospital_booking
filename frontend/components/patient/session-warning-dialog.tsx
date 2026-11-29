"use client";

import { useRef } from "react";
import { Dialog } from "radix-ui";

// Cảnh báo sắp tự đăng xuất vì không thao tác. Dùng Dialog của Radix nên tiêu điểm được chuyển vào hộp, bị khóa trong hộp và trả về
// nơi cũ; Esc là "Tiếp tục sử dụng" (hành động an toàn, không bao giờ là đăng xuất). Bấm ra ngoài không đóng.
// Hộp được vẽ ra ngoài `.public-site` (Portal), nên bọc lại để nhận đúng token màu của trang công khai, cả chế độ tối.
export function SessionWarningDialog({
  open,
  onContinue,
  onLogout,
}: {
  open: boolean;
  onContinue: () => void;
  onLogout: () => void;
}) {
  const continueRef = useRef<HTMLButtonElement>(null);

  return (
    <Dialog.Root open={open} onOpenChange={(next) => (next ? undefined : onContinue())}>
      <Dialog.Portal>
        <div className="public-site">
          <Dialog.Overlay className="fixed inset-0 z-[var(--z-alert)] bg-[var(--scrim)]" />
          <Dialog.Content
            className="fixed inset-x-4 bottom-4 z-[calc(var(--z-alert)+1)] mx-auto w-auto max-w-md rounded-2xl border border-[var(--public-border)] bg-[var(--public-surface)] p-6 text-[var(--public-ink)] sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2"
            onInteractOutside={(event) => event.preventDefault()}
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              continueRef.current?.focus();
            }}
          >
            <Dialog.Title className="text-lg font-bold">Phiên sắp tự động đăng xuất</Dialog.Title>
            <Dialog.Description className="mt-2 text-sm leading-6 text-[var(--public-text-soft)]">
              Bạn không thao tác trong một thời gian. Phiên sẽ kết thúc sau khoảng 2 phút để bảo vệ thông tin sức khỏe.
            </Dialog.Description>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={onLogout}
                className="public-button-secondary inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-semibold"
              >
                Đăng xuất ngay
              </button>
              <button
                ref={continueRef}
                type="button"
                onClick={onContinue}
                className="public-button-primary inline-flex min-h-11 items-center justify-center rounded-lg px-5 text-sm font-bold"
              >
                Tiếp tục sử dụng
              </button>
            </div>
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
