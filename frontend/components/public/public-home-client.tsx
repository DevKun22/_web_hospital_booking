"use client";

import { PublicHomeView } from "@/components/public/public-home-view";
import { usePublicBootstrap } from "@/lib/public-bootstrap-client";
import type { PublicBootstrapSnapshot } from "@/lib/public-bootstrap";
import type { PublicArticleList } from "@/lib/types";

export function PublicHomeClient({ snapshot, articles }: { snapshot: PublicBootstrapSnapshot; articles?: PublicArticleList | null }) {
  const { data, loading, error, refetch, isFetching } = usePublicBootstrap("featured", snapshot);
  return <PublicHomeView data={data} loading={loading} error={error} articles={articles} onRetry={() => { void refetch(); }} retrying={isFetching} />;
}
