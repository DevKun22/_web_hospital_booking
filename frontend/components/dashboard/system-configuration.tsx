"use client";

import Link from "next/link";
import { DsPageHeader, DsPanel } from "@/components/ds";
import { PolicyPanel } from "@/components/dashboard/policy-panel";
import { useAuth } from "@/lib/auth";
import { can } from "@/lib/permissions";

export function SystemConfiguration() {
  const { user } = useAuth();

  return (
    <>
      <DsPageHeader title="Cấu hình hệ thống" description="Xem giá trị đang áp dụng và điều chỉnh tham số theo từng nhóm." />
      <div className="grid gap-4">
        {can(user, "settings.view") ? <PolicyPanel canEdit={can(user, "settings.edit")} /> : null}
        <DsPanel title="Cấu hình theo chức năng">
          <div className="grid gap-4 md:grid-cols-3">
            {can(user, "schedule.view") ? <div>
              <Link className="font-semibold underline" href="/dashboard/schedules">Lịch bác sĩ</Link>
              <p className="ds-hint">Thời lượng khung giờ, ngày làm việc và cơ sở áp dụng theo từng ca.</p>
            </div> : null}
            {can(user, "chatbot.view") ? <div>
              <Link className="font-semibold underline" href="/dashboard/chatbot?tab=settings">Trợ lý Kun</Link>
              <p className="ds-hint">Bật tắt Kun, AI, kho tri thức và thời hạn phiên trò chuyện.</p>
            </div> : null}
            {can(user, "rbac.manage") ? <div>
              <Link className="font-semibold underline" href="/dashboard/permissions">Phân quyền</Link>
              <p className="ds-hint">Chọn quyền truy cập và thao tác của từng vai trò.</p>
            </div> : null}
          </div>
        </DsPanel>
      </div>
    </>
  );
}
