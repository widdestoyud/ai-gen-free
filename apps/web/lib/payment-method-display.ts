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
