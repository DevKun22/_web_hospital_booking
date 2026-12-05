"use client";

import { useSyncExternalStore } from "react";

// Từ khóa tìm gần đây: chỉ lưu trên máy của khách (không gửi đi đâu), tối đa năm mục, xóa được. Trình duyệt chặn lưu trữ thì bỏ qua.
const KEY = "dk-recent-search";
const MAX = 5;
const EMPTY: string[] = [];
const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cached: string[] = EMPTY;

export const addRecent = (list: string[], keyword: string) => {
  const value = keyword.trim();
  if (value.length < 2) return list;
  return [value, ...list.filter((item) => item.toLocaleLowerCase("vi-VN") !== value.toLocaleLowerCase("vi-VN"))].slice(0, MAX);
};

function read(): string[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw === cachedRaw) return cached;
    cachedRaw = raw;
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    cached = Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string").slice(0, MAX) : EMPTY;
    return cached;
  } catch {
    return EMPTY;
  }
}

function write(list: string[]) {
  try {
    if (list.length) window.localStorage.setItem(KEY, JSON.stringify(list));
    else window.localStorage.removeItem(KEY);
  } catch {
    return;
  }
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const rememberSearch = (keyword: string) => write(addRecent(read(), keyword));
export const clearRecentSearches = () => write([]);
export const useRecentSearches = () => useSyncExternalStore(subscribe, read, () => EMPTY);
