"use client";

import * as React from "react";
import { DsDialog } from "@/components/ds/dialog";
import { cn } from "@/lib/utils";

// Danh sách và chi tiết: danh sách luôn rộng cả trang, chọn một mục thì chi tiết mở thành hộp thoại phía trên,
// nên bảng không bị ép cột và chỗ nhập liệu đủ rộng.
export function DsSplit({ list, pane }: { list: React.ReactNode; /** null: chưa chọn gì. */ pane: React.ReactNode | null }) {
  return (
    <>
      <div style={{ display: "flex", flexDirection: "column", gap: 20, minWidth: 0 }}>{list}</div>
      {pane}
    </>
  );
}

export function DsPane({
  title,
  badge,
  onClose,
  footer,
  wide = false,
  bodyClassName,
  children,
}: {
  title: string;
  badge?: React.ReactNode;
  onClose: () => void;
  footer?: React.ReactNode;
  /** Khung làm việc nhiều cột: hộp thoại rộng hơn. */
  wide?: boolean;
  /** Ghi đè lớp của phần thân (ví dụ bỏ đệm để bên trong tự chia cột). */
  bodyClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <DsDialog
      open
      size={wide ? "wide" : "lg"}
      dismissOnOutsideClick={false}
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={title}
      badge={badge}
      footer={footer}
      bodyClassName={bodyClassName ?? "ds-pane__body"}
    >
      {children}
    </DsDialog>
  );
}

// Các bước của một quy trình (ví dụ hồ sơ, kết quả, đơn thuốc) với trạng thái và nút đi tới bước đó.
export function DsStepList({
  steps,
}: {
  steps: { id: string; title: string; detail: string; done?: boolean; action?: React.ReactNode }[];
}) {
  return (
    <ol className="ds-steps">
      {steps.map((step, index) => (
        <li key={step.id} className="ds-step">
          <span className={cn("ds-step__n", step.done && "is-done")} aria-hidden="true">
            {step.done ? "✓" : index + 1}
          </span>
          <div className="ds-step__text">
            <strong>{step.title}</strong>
            <small>{step.detail}</small>
          </div>
          {step.action}
        </li>
      ))}
    </ol>
  );
}
