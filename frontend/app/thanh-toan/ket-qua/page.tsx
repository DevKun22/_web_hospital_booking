import { ArrowRight, Check, Clock, Smartphone, X } from "lucide-react";
import Link from "next/link";

type PaymentReturnPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const firstValue = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function PaymentReturnPage({ searchParams }: PaymentReturnPageProps) {
  const params = await searchParams;
  const orderId = firstValue(params.orderId)?.slice(0, 80);
  // Mở đúng hóa đơn vừa trả; mã lạ thì về danh sách. Giao dịch bắt đầu từ app thì ưu tiên quay lại app.
  const invoiceId = firstValue(params.invoice);
  const invoicePath = invoiceId && /^[0-9a-f-]{36}$/i.test(invoiceId) ? `/${invoiceId}` : "";
  const fromApp = firstValue(params.app) === "1";
  // Trạng thái do backend gắn vào sau khi đã xác thực chữ ký cổng thanh toán.
  // Đây chỉ là gợi ý hiển thị; trạng thái chuẩn nằm ở mục Hóa đơn.
  const status = firstValue(params.status);
  // Tham số trên đường dẫn ai cũng dựng được nên trang này không khẳng định "đã thanh toán": chỉ nói cổng báo gì và dẫn tới Hóa đơn,
  // nơi có trạng thái chính thức.
  const heading =
    status === "success" ? "Cổng thanh toán báo giao dịch thành công" : status === "surplus" ? "Bạn đã trả thừa một khoản" : status === "failed" ? "Thanh toán chưa thành công" : status === "review" ? "Giao dịch đang được kiểm tra" : status === "error" ? "Chưa xác nhận được giao dịch" : "Đã quay lại từ cổng thanh toán";
  const description =
    status === "success"
      ? "Hóa đơn sẽ được cập nhật sau khi hệ thống đối soát xong. Bạn xem trạng thái chính thức trong mục Hóa đơn."
      : status === "surplus"
        ? "Hóa đơn không nhận khoản này vì đã được trả hoặc đã thay đổi. Cơ sở khám sẽ hoàn lại; bạn xem tình trạng trong mục Hóa đơn."
      : status === "failed"
        ? "Giao dịch bị hủy hoặc bị từ chối. Bạn có thể thử lại trong mục Hóa đơn."
        : status === "review"
          ? "Ngân hàng có thể đã trừ tiền nhưng VNPay chưa xác nhận. Bạn chưa thanh toán lại; cần gấp hãy liên hệ quầy thu ngân và đọc mã bên dưới."
        : status === "error"
          ? "Vui lòng kiểm tra lại trạng thái trong mục Hóa đơn sau ít phút."
          : "Hệ thống đang đối soát kết quả trực tiếp với nhà cung cấp.";
  const tone = status === "success" ? "text-[var(--public-success)]" : status === "failed" || status === "error" ? "text-[var(--public-danger)]" : "text-[var(--public-ink)]";
  // Biểu tượng theo trạng thái: tích xanh (thành công), dấu X đỏ (chưa thành công hoặc lỗi), đồng hồ (đang đối soát).
  const Icon = status === "success" ? Check : status === "failed" || status === "error" ? X : Clock;
  const iconTone = status === "success" ? "bg-[var(--public-success-soft)] text-[var(--public-success)]" : status === "failed" || status === "error" ? "bg-[var(--public-danger-soft)] text-[var(--public-danger)]" : "bg-[var(--public-primary-soft)] text-[var(--public-primary-dark)]";

  return (
    <main className="public-site flex min-h-screen items-start justify-center bg-[var(--public-canvas)] px-4 py-10 text-[var(--public-ink)] sm:items-center">
      <section className="w-full max-w-md rounded-2xl border border-[var(--public-border)] bg-[var(--public-surface)] p-6 text-center sm:p-8" aria-live="polite">
        <span className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${iconTone}`} aria-hidden="true">
          <Icon className="h-7 w-7" />
        </span>
        <h1 className={`mt-4 text-2xl font-bold sm:text-3xl ${tone}`}>{heading}</h1>
        <p className="mt-2 text-base leading-7 text-[var(--public-text-soft)]">{description}</p>

        {orderId ? (
          <p className="mt-4 text-sm text-[var(--public-muted)]">
            Mã tham chiếu: <strong className="font-semibold text-[var(--public-ink)]">{orderId}</strong>
          </p>
        ) : null}

        <div className="mt-6 grid gap-3">
          {fromApp ? (
            <a href={`devkuncare://app/invoices${invoicePath}`} className="public-button-primary inline-flex min-h-12 items-center justify-center gap-2 rounded-lg px-4 text-base font-semibold">
              <Smartphone className="h-5 w-5" aria-hidden="true" />
              Quay lại ứng dụng
            </a>
          ) : (
            <Link href={`/tai-khoan/hoa-don${invoicePath}`} className="public-button-primary inline-flex min-h-12 items-center justify-center gap-2 rounded-lg px-4 text-base font-semibold">
              Xem hóa đơn
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>

        <p className="mt-6 border-t border-[var(--public-divider)] pt-4 text-sm leading-6 text-[var(--public-muted)]">
          Chỉ dữ liệu có chữ ký hợp lệ từ cổng thanh toán mới cập nhật hóa đơn. Nếu trạng thái chưa đổi, chờ vài giây rồi làm mới hóa đơn và không thanh toán lại khi giao dịch còn chờ xác nhận.
        </p>
      </section>
    </main>
  );
}
