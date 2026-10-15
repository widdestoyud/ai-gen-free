declare global {
  interface Window {
    dataLayer?: Array<Record<string, unknown> | unknown[]>;
    gtag?: (...args: unknown[]) => void;
  }
}

export function getGtmId(): string {
  return process.env.NEXT_PUBLIC_GTM_ID || "";
}

export function getGaId(): string {
  return process.env.NEXT_PUBLIC_GA_ID || "";
}

export function isAnalyticsActive(): boolean {
  return Boolean(getGtmId() || getGaId());
}

/**
 * Sends a pageview event to Google Analytics (gtag) and/or Google Tag Manager (dataLayer).
 */
export function pageView(url: string, title?: string): void {
  if (typeof window === "undefined") return;

  const pageTitle = title || (typeof document !== "undefined" ? document.title : "");

  // GA4 gtag page_view event
  if (typeof window.gtag === "function") {
    window.gtag("event", "page_view", {
      page_path: url,
      page_title: pageTitle,
    });
  }

  // GTM dataLayer pageview event
  if (Array.isArray(window.dataLayer)) {
    window.dataLayer.push({
      event: "pageview",
      page: url,
      page_title: pageTitle,
    });
  }
}

/**
 * Tracks a custom event in Google Analytics (gtag) and/or Google Tag Manager (dataLayer).
 */
export function trackEvent(
  eventName: string,
  params?: Record<string, unknown>
): void {
  if (typeof window === "undefined" || !eventName) return;

  const eventPayload = params || {};

  // GA4 gtag event
  if (typeof window.gtag === "function") {
    window.gtag("event", eventName, eventPayload);
  }

  // GTM dataLayer event
  if (Array.isArray(window.dataLayer)) {
    window.dataLayer.push({
      event: eventName,
      ...eventPayload,
    });
  }
}
