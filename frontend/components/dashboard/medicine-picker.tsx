"use client";

import { useId, useState, type KeyboardEvent } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { DsInput, DsStatusPill, type DsTone } from "@/components/ds";
import { apiRequest } from "@/lib/api";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import type { MedicineAvailability, MedicineOption } from "@/lib/types";

export const availabilityLabel: Record<MedicineAvailability, string> = {
  IN_STOCK: "Còn hàng",
  LOW: "Sắp hết",
  OUT: "Hết hàng",
};

export const availabilityTone: Record<MedicineAvailability, DsTone> = {
  IN_STOCK: "good",
  LOW: "warn",
  OUT: "bad",
};

export const medicineDisplayName = (option: Pick<MedicineOption, "name" | "strength">) =>
  // Nhiều thuốc đã ghi hàm lượng ngay trong tên.
  option.strength && !option.name.includes(option.strength) ? `${option.name} ${option.strength}` : option.name;

// Ô tìm thuốc khi kê đơn: gõ, chọn bằng phím mũi tên, Enter để thêm. Bác sĩ chỉ thấy mức khả dụng, không thấy số tồn hay giá.
// Dòng cuối luôn là "thêm ngoài danh mục" để gõ tay thuốc người khám tự mua.
export function MedicinePicker({ onPick, onCustom }: { onPick: (option: MedicineOption) => void; onCustom: (name: string) => void }) {
  const [search, setSearch] = useState("");
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const listId = useId();
  const typed = search.trim();
  const term = useDebouncedValue(typed);
  const options = useQuery({
    queryKey: ["dashboard", "prescriptions", "medicine-options", term],
    queryFn: () =>
      apiRequest<MedicineOption[]>("/dashboard/prescriptions/medicine-options", { query: { q: term || undefined, limit: 8 } }),
    placeholderData: keepPreviousData,
    staleTime: 15_000,
    enabled: open,
  });
  // Kết quả của từ khóa cũ không được để Enter chọn nhầm.
  const items = term === typed && !options.isPlaceholderData ? (options.data ?? []) : [];
  const count = items.length + (typed ? 1 : 0);
  const current = Math.min(active, Math.max(count - 1, 0));
  const waiting = Boolean(typed) && (term !== typed || options.isFetching);

  const choose = (index: number) => {
    if (index < items.length) onPick(items[index]);
    else if (typed) onCustom(typed);
    else return;
    setSearch("");
    setActive(0);
    setOpen(false);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      if (count) setActive((current + (event.key === "ArrowDown" ? 1 : count - 1)) % count);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (open && !waiting) choose(current);
    } else if (event.key === "Escape" && open) {
      // Hộp thoại chứa ô này bỏ qua Esc khi danh sách còn mở.
      setOpen(false);
    }
  };

  return (
    <div className="ds-combo" onBlur={(event) => (event.currentTarget.contains(event.relatedTarget as Node | null) ? undefined : setOpen(false))}>
      <DsInput
        role="combobox"
        aria-label="Thêm thuốc"
        aria-expanded={open && count > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        value={search}
        placeholder="Gõ tên thuốc, mã hoặc hoạt chất rồi nhấn Enter"
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onChange={(event) => {
          setSearch(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
      />
      {open ? (
        <div id={listId} role="listbox" aria-label="Kết quả tìm thuốc" className="ds-combo__list">
          {options.isError ? <p className="ds-combo__note">Không tải được danh mục thuốc. Vẫn thêm thuốc ngoài danh mục được.</p> : null}
          {waiting ? <p className="ds-combo__note">Đang tìm...</p> : null}
          {items.map((option, index) => (
            <button key={option.id} type="button" role="option" aria-selected={index === current} className="ds-listrow" onMouseEnter={() => setActive(index)} onClick={() => choose(index)}>
              <span className="ds-listrow__main">
                <strong>{medicineDisplayName(option)}</strong>
                <small>{[option.code, option.dosageForm, option.unit].filter(Boolean).join(" · ")}</small>
              </span>
              <DsStatusPill tone={availabilityTone[option.availability]}>{availabilityLabel[option.availability]}</DsStatusPill>
            </button>
          ))}
          {typed && !waiting ? (
            <button type="button" role="option" aria-selected={current === items.length} className="ds-listrow" onMouseEnter={() => setActive(items.length)} onClick={() => choose(items.length)}>
              <span className="ds-listrow__main">
                <strong>Thêm “{typed}” ngoài danh mục</strong>
                <small>Người khám tự mua, không tính tiền</small>
              </span>
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
