import { GraduationCap, X } from "lucide-react";
import { PROJECT_NOTICE, projectNoticeStorageKey } from "@/lib/brand";

// Đã đóng thì script đầu trang gắn data-project-notice trước khi vẽ, nên dải không nháy lên rồi biến mất.
const dismiss = () => {
  document.documentElement.dataset.projectNotice = "closed";
  try {
    window.localStorage.setItem(projectNoticeStorageKey, "closed");
  } catch {
    // Trình duyệt chặn lưu trữ: dải chỉ ẩn tới lần tải trang sau.
  }
};

/** Dải báo đây là đồ án, đóng một lần thì không hiện lại trên trình duyệt đó. */
export function ProjectNoticeBar() {
  return (
    <aside aria-label="Thông báo đồ án" className="project-notice-bar bg-[var(--public-warning-soft)] text-[var(--public-warning)]">
      <div className="ui-container flex min-h-11 items-center gap-2 text-sm leading-5">
        <GraduationCap className="h-4 w-4 shrink-0" aria-hidden="true" />
        <p className="min-w-0 flex-1 py-1.5">
          {PROJECT_NOTICE}
          <span className="hidden sm:inline"> Vui lòng không nhập thông tin sức khỏe thật.</span>
        </p>
        <button type="button" onClick={dismiss} aria-label="Đóng thông báo đồ án" className="-mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-current">
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
