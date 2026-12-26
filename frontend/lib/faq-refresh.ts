import type { QueryClient } from "@tanstack/react-query";
import { publishPublicContentUpdated } from "@/lib/public-content-sync";
import { queryKeys } from "@/lib/query-keys";

/** Sau khi soạn, duyệt hoặc dùng lại một câu hỏi đáp: làm mới mọi nơi đang hiện nó. */
export const refreshFAQs = (queryClient: QueryClient) => {
  for (const queryKey of [["dashboard", "faqs"], ["public", "faqs"], queryKeys.publicBootstrap(), queryKeys.dashboardChatbot]) {
    void queryClient.invalidateQueries({ queryKey });
  }
  publishPublicContentUpdated();
};
