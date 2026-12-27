const normalizeText = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\u0111/g, "d");

const buildNormalizedIndex = (value: string) => {
  const chars = Array.from(value);
  let normalized = "";
  const map: number[] = [];

  chars.forEach((char, index) => {
    const normalizedChar = normalizeText(char);
    normalized += normalizedChar;
    for (let i = 0; i < normalizedChar.length; i += 1) {
      map.push(index);
    }
  });

  return { chars, normalized, map };
};

export function HighlightText({
  text,
  query,
  className = "rounded bg-[color-mix(in_srgb,var(--dk-teal)_18%,transparent)] px-0.5 font-semibold text-[var(--public-care-mint)]",
}: {
  text: string;
  query: string;
  className?: string;
}) {
  const phrase = normalizeText(query.trim());
  if (!text || phrase.length < 2) return text;

  const { chars, normalized, map } = buildNormalizedIndex(text);
  const segments: Array<{ text: string; matched: boolean }> = [];
  let originalCursor = 0;

  // Có cả cụm thì tô cả cụm; không thì tô từng từ đứng riêng ("huyết áp cao" tô "huyết áp").
  const words = phrase.split(/[^\p{L}\p{N}]+/u).filter((word) => word.length >= 2);
  const pattern = normalized.includes(phrase)
    ? new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g")
    : words.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.join("|")})(?:[^\\p{L}\\p{N}]+(?:${words.join("|")}))*(?![\\p{L}\\p{N}])`, "gu") : null;

  for (const match of pattern ? normalized.matchAll(pattern) : []) {
    const foundAt = match.index;
    const length = match[0].length;

    const originalStart = map[foundAt] ?? originalCursor;
    const originalEnd =
      (map[foundAt + length - 1] ?? originalStart) + 1;

    if (originalStart > originalCursor) {
      segments.push({
        text: chars.slice(originalCursor, originalStart).join(""),
        matched: false,
      });
    }

    segments.push({
      text: chars.slice(originalStart, originalEnd).join(""),
      matched: true,
    });

    originalCursor = originalEnd;
  }

  if (!segments.length) return text;

  if (originalCursor < chars.length) {
    segments.push({
      text: chars.slice(originalCursor).join(""),
      matched: false,
    });
  }

  return (
    <>
      {segments.map((segment, index) =>
        segment.matched ? (
          <mark key={`${segment.text}-${index}`} className={className}>
            {segment.text}
          </mark>
        ) : (
          <span key={`${segment.text}-${index}`}>{segment.text}</span>
        ),
      )}
    </>
  );
}
