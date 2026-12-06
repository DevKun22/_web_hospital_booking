"use client";

import { DeferredChatbot } from "@/components/chatbot/deferred-chatbot";
import { BackToTopButton } from "@/components/public/back-to-top-button";

export function PublicSiteUtilities() {
  return (
    <>
      <BackToTopButton />
      <DeferredChatbot />
    </>
  );
}
