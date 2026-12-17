import { PublicBookingPageClient } from "@/components/public/public-booking-page-client";
import { loadPublicBootstrap, loadPublicPresentationPolicy } from "@/lib/public-bootstrap-server";

export default async function BookingPage() {
  const { bookingCacheSeconds } = await loadPublicPresentationPolicy();
  return <PublicBookingPageClient snapshot={await loadPublicBootstrap("full", bookingCacheSeconds)} />;
}
