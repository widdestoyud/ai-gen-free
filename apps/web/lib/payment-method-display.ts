export interface PaymentMethodPresentation {
  isOnlineGateway: boolean;
  badgeLabel: string;
  badgeColor: string;
  canCheckGateway: boolean;
}

export function resolvePaymentMethodPresentation(item: {
  paymentMethod?: string | null;
  paymentGateway?: string | null;
  gatewayPaymentChannel?: string | null;
  gatewayExpiredAt?: string | null;
}): PaymentMethodPresentation {
  const method = (item.paymentMethod || "").toLowerCase().trim();
  const gateway = (item.paymentGateway || "").toLowerCase().trim();
  const raw = gateway || method;

  if (raw === "manual" || method === "manual") {
    return {
      isOnlineGateway: false,
      badgeLabel: "Manual Transfer",
      badgeColor: "gray",
      canCheckGateway: false,
    };
  }

  if (raw.includes("doku") || method === "doku") {
    return {
      isOnlineGateway: true,
      badgeLabel: "DOKU",
      badgeColor: "blue",
      canCheckGateway: true,
    };
  }

  if (raw.includes("midtrans") || method === "midtrans") {
    return {
      isOnlineGateway: true,
      badgeLabel: "Midtrans",
      badgeColor: "blue",
      canCheckGateway: true,
    };
  }

  if (raw.includes("xendit") || method === "xendit") {
    return {
      isOnlineGateway: true,
      badgeLabel: "Xendit",
      badgeColor: "blue",
      canCheckGateway: true,
    };
  }

  if (raw.includes("dana") || method === "dana") {
    return {
      isOnlineGateway: true,
      badgeLabel: "DANA",
      badgeColor: "blue",
      canCheckGateway: true,
    };
  }

  if (raw === "online" || method === "online") {
    return {
      isOnlineGateway: true,
      badgeLabel: "Online Gateway",
      badgeColor: "blue",
      canCheckGateway: false,
    };
  }

  return {
    isOnlineGateway: false,
    badgeLabel: "Manual Transfer",
    badgeColor: "gray",
    canCheckGateway: false,
  };
}

export function getNextExpiryDelayMs(
  items: Array<{ status: string; gatewayExpiredAt?: string | null }>,
  nowMs: number = Date.now(),
): number | null {
  let minDiff: number | null = null;

  for (const item of items) {
    if (item.status !== "unpaid" || !item.gatewayExpiredAt) continue;
    const expiryTime = new Date(item.gatewayExpiredAt).getTime();
    if (isNaN(expiryTime)) continue;
    const diff = expiryTime - nowMs;
    if (diff > 0) {
      if (minDiff === null || diff < minDiff) {
        minDiff = diff;
      }
    }
  }

  return minDiff !== null ? minDiff + 500 : null;
}

export function formatInvoiceMethodForCsv(inv: {
  paymentMethod?: string | null;
  paymentGateway?: string | null;
  gateway?: { paymentChannel?: string | null; provider?: string | null } | null;
}): string {
  const method = (inv.paymentMethod || "").toLowerCase().trim();
  const gateway = (inv.paymentGateway || inv.gateway?.provider || "").toLowerCase().trim();
  const channel = inv.gateway?.paymentChannel;

  if (method === "manual" && !gateway) {
    return "Manual Transfer";
  }

  const presentation = resolvePaymentMethodPresentation({
    paymentMethod: inv.paymentMethod,
    paymentGateway: inv.paymentGateway || inv.gateway?.provider,
  });

  if (!presentation.isOnlineGateway) {
    return "Manual Transfer";
  }

  if (channel && channel.trim().length > 0) {
    return `${presentation.badgeLabel} (${channel.trim()})`;
  }

  return presentation.badgeLabel;
}

