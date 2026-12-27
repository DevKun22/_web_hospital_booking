import { SmartImage } from "@/components/ui/smart-image";

// Xem trước banner đúng cách trang chủ web và app sẽ hiện: ảnh bị cắt chỗ nào thì thấy ngay trước khi lưu.
function PreviewCopy({ title, subtitle, action }: { title: string; subtitle: string; action?: string }) {
  return (
    <div style={{ minWidth: 0, display: "grid", gap: 4, alignContent: "center", justifyItems: "start" }}>
      <strong style={{ overflowWrap: "anywhere" }}>{title || "Tiêu đề"}</strong>
      {subtitle ? <span style={{ fontSize: 13, overflowWrap: "anywhere" }}>{subtitle}</span> : null}
      {action ? <span style={{ marginTop: 4, padding: "4px 10px", borderRadius: 8, background: "#fff", color: "#07549c", fontSize: 13, fontWeight: 600 }}>{action}</span> : null}
    </div>
  );
}

const frame = { background: "linear-gradient(120deg,#07549c,#0a6f86)", color: "#fff", borderRadius: 12, overflow: "hidden" } as const;
const empty = { width: "100%", height: "100%", display: "grid", placeItems: "center", background: "rgba(255,255,255,0.18)", fontSize: 13 } as const;

export function BannerPreview({ title, subtitle, image, action }: { title: string; subtitle: string; image: string; action?: string }) {
  const picture = (label: string) => (image ? <SmartImage src={image} alt={label} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} /> : <span style={empty}>Chưa có ảnh</span>);
  return (
    <div style={{ display: "grid", gap: 8, alignContent: "start" }}>
      <span className="ds-hint">Trên web</span>
      <div style={{ ...frame, padding: 14, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <PreviewCopy title={title} subtitle={subtitle} action={action} />
        <div style={{ aspectRatio: "16 / 9", borderRadius: 8, overflow: "hidden", alignSelf: "center" }}>{picture("Ảnh xem trước trên web")}</div>
      </div>
      <span className="ds-hint">Trên app</span>
      <div style={{ ...frame, maxWidth: 340, height: 168, display: "grid", gridTemplateColumns: "3fr 2fr" }}>
        <div style={{ padding: 14, display: "grid" }}><PreviewCopy title={title} subtitle={subtitle} action={action} /></div>
        <div style={{ minHeight: 0, overflow: "hidden" }}>{picture("Ảnh xem trước trên app")}</div>
      </div>
    </div>
  );
}
