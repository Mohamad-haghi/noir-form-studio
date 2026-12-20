import type { BookingDraft, BookingTransport, ConfirmedBooking } from "./types";

/**
 * Safe placeholder until a persistent server-side booking backend is connected.
 * Never manufacture a confirmation or reference in the browser.
 */
export const localTransport: BookingTransport = {
  async submit(_draft: BookingDraft): Promise<ConfirmedBooking> {
    throw new Error("Online booking is unavailable until a live backend is connected.");
  },
};
