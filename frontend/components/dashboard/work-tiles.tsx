"use client";

import type { DsTone } from "@/components/ds";

export type WorkTile = { id: string; label: string; count: number | undefined; tone: DsTone };

// Ô việc cần làm đứng trên danh sách: số đang chờ, bấm để lọc đúng hàng đợi đó. Ô còn việc mới tô màu.
export function WorkTiles({ label, tiles, value, onSelect }: { label: string; tiles: WorkTile[]; value: string; onSelect: (id: string) => void }) {
  return (
    <section aria-label={label} className="ds-attn-grid ds-worktiles">
      {tiles.map((tile) => (
        <button key={tile.id} type="button" className="ds-attn" data-tone={tile.count ? tile.tone : undefined} aria-pressed={value === tile.id} onClick={() => onSelect(tile.id)}>
          <span className="ds-attn__label">{tile.label}</span>
          <strong className="ds-attn__value ds-num">{tile.count ?? "–"}</strong>
        </button>
      ))}
    </section>
  );
}
