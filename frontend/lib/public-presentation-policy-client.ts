"use client";

import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api";
import { defaultPublicPresentationPolicy, type PublicPresentationPolicy } from "@/lib/public-presentation-policy";

export const publicPresentationPolicyKey = ["public", "presentation-policy"];

export function usePublicPresentationPolicy() {
  const query = useQuery({
    queryKey: publicPresentationPolicyKey,
    queryFn: () => apiRequest<PublicPresentationPolicy>("/public/presentation-policy"),
    staleTime: 15_000,
    retry: false,
  });
  return query.data ?? defaultPublicPresentationPolicy;
}
