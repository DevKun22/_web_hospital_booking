// Vài từ khóa vừa tìm, chỉ lưu trên trình duyệt này. Không đọc hay ghi được bộ nhớ (chế độ riêng tư) thì bỏ qua.
const KEY = "hb_recent_searches";
const MAX = 5;

export const readRecentSearches = (): string[] => {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(saved) ? saved.filter((item): item is string => typeof item === "string").slice(0, MAX) : [];
  } catch {
    return [];
  }
};

/** Từ khóa mới lên đầu; gõ lại từ cũ (khác hoa thường) thì không lặp. */
export const withRecentSearch = (items: string[], keyword: string) => {
  const term = keyword.trim();
  if (term.length < 2) return items;
  return [term, ...items.filter((item) => item.toLocaleLowerCase("vi") !== term.toLocaleLowerCase("vi"))].slice(0, MAX);
};

const write = (items: string[]) => {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    // Không lưu được thì lần sau không có gợi ý, tìm kiếm vẫn chạy.
  }
};

export const rememberSearch = (keyword: string) => write(withRecentSearch(readRecentSearches(), keyword));

/** Xóa hết và trả về danh sách trống. */
export const clearSearches = (): string[] => {
  write([]);
  return [];
};

/** Bỏ một từ khỏi danh sách và trả về phần còn lại. */
export const forgetSearch = (keyword: string) => {
  const rest = readRecentSearches().filter((item) => item !== keyword);
  write(rest);
  return rest;
};
