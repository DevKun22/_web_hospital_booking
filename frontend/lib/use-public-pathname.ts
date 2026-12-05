"use client";

import { usePathname } from "next/navigation";
import { normalizePathname } from "@/lib/public-pathname";

export const usePublicPathname = () => normalizePathname(usePathname());
