"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { requestJson } from "@/lib/api";

export type SnapUiMode = "auto" | "deeplink" | "qr";

export interface SnapCallbackOptions {
  uiMode?: SnapUiMode;
  onSuccess?: (result: unknown) => void;
  onPending?: (result: unknown) => void;
  onError?: (result: unknown) => void;
  onClose?: () => void;
}

export interface SnapEmbedOptions extends SnapCallbackOptions {
  embedId: string;
}

declare global {
  interface Window {
    snap?: {
      pay: (token: string, callbacks?: SnapCallbackOptions) => void;
      embed: (token: string, options: SnapEmbedOptions) => void;
    };
  }
}

export type PaymentMethod = {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  clientKey?: string;
  isProduction?: boolean;
  snapUrl?: string;
  /** "redirect" for DANA, undefined/absent for Midtrans Snap */
  flowType?: "redirect" | string;
  channels?: Array<{
    id: string;
    name: string;
    banks?: string[];
    providers?: string[];
  }>;
};

export type PaymentResult = {
  invoiceId: string;
  paymentUrl?: string;
  tokenId?: string;
  expiredAt?: string;
  /** Provider-agnostic frontend config from backend */
  frontendConfig?: {
    driver: string;
    provider: string;
    meta: Record<string, unknown>;
  };
  /** @deprecated Use frontendConfig.meta.clientKey instead */
  clientKey?: string;
  /** @deprecated Use frontendConfig.meta.snapUrl instead */
  snapUrl?: string;
  /** @deprecated Use frontendConfig.meta.isProduction instead */
  isProduction?: boolean;
  isExisting?: boolean;
};

export type PaymentStatus = {
  invoiceId: string;
  status: "paid" | "pending" | "failed" | "expired" | string;
  paidAt?: string;
  paymentChannel?: string;
  message?: string;
};

/**
 * Dynamically loads the Midtrans Snap JS library if not already present.
 */
function ensureSnapScriptLoaded(clientKey?: string, snapUrl?: string, isProduction?: boolean): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);

  const defaultUrl = isProduction
    ? "https://app.midtrans.com/snap/snap.js"
    : "https://app.sandbox.midtrans.com/snap/snap.js";
  const url = snapUrl || defaultUrl;

  const existing = document.querySelector<HTMLScriptElement>(`script[src*="snap.js"]`);
  if (existing) {
    const existingSrc = existing.getAttribute("src") || "";
    const existingKey = existing.getAttribute("data-client-key") || "";
    if (existingSrc === url && (!clientKey || existingKey === clientKey)) {
      if (window.snap) return Promise.resolve(true);
      return new Promise((resolve) => {
        existing.addEventListener("load", () => resolve(true), { once: true });
        existing.addEventListener("error", () => resolve(false), { once: true });
        setTimeout(() => resolve(Boolean(window.snap)), 3000);
      });
    }
    existing.remove();
    try {
      delete (window as unknown as { snap?: unknown }).snap;
    } catch {
      // ignore
    }
  }

  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = url;
    script.type = "text/javascript";
    if (clientKey) {
      script.setAttribute("data-client-key", clientKey);
    }
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export type PaymentMethodsResponse = {
  manualEnabled: boolean;
  onlineEnabled: boolean;
  activeOnlineGateway?: string | null;
  methods: PaymentMethod[];
};

export function usePayment() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [paymentResult, setPaymentResult] = useState<PaymentResult | null>(null);

  /**
   * Get available payment methods and status
   */
  const getPaymentMethods = useCallback(async (): Promise<PaymentMethodsResponse> => {
    const result = await requestJson<PaymentMethodsResponse>("/api/payment/methods");
    if (!result.ok || !result.data) {
      return {
        manualEnabled: true,
        onlineEnabled: false,
        activeOnlineGateway: null,
        methods: [
          {
            id: "manual",
            name: "Transfer Manual",
            description: "Transfer ke rekening dan unggah bukti",
            enabled: true,
          },
        ],
      };
    }
    return result.data;
  }, []);

  /**
   * Initiate payment via Midtrans Snap
   * Returns payment session data (token_id & payment_url)
   */
  const initiatePayment = useCallback(
    async (
      invoiceId: string,
      opts?: {
        customerEmail?: string;
        customerName?: string;
        customerPhone?: string;
      },
    ): Promise<PaymentResult | null> => {
      setLoading(true);
      setError("");
      setPaymentResult(null);

      try {
        const result = await requestJson<PaymentResult>(`/api/invoices/${invoiceId}/pay`, {
          method: "POST",
          body: JSON.stringify(opts ?? {}),
        });

        if (!result.ok) {
          setError(result.message || "Gagal memulai pembayaran");
          return null;
        }

        const data = result.data;
        setPaymentResult(data);
        return data;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Terjadi kesalahan";
        setError(message);
        return null;
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  /**
   * Check payment status
   */
  const checkPaymentStatus = useCallback(
    async (invoiceId: string): Promise<PaymentStatus | null> => {
      try {
        const result = await requestJson<PaymentStatus>(`/api/invoices/${invoiceId}/payment-status`);
        if (!result.ok) {
          return null;
        }
        return result.data;
      } catch {
        return null;
      }
    },
    [],
  );

  /**
   * Redirect to Midtrans payment page (fallback if popup is blocked)
   */
  const redirectToPayment = useCallback((paymentUrl: string) => {
    window.location.href = paymentUrl;
  }, []);

  /**
   * Initiate and open Midtrans Snap Popup/Modal directly on the page
   * Falls back to redirect only if Snap script is unavailable
   */
  const payWithSnap = useCallback(
    async (
      invoiceId: string,
      opts?: {
        customerEmail?: string;
        customerName?: string;
        customerPhone?: string;
        onSuccess?: (result: unknown) => void;
        onPending?: (result: unknown) => void;
        onError?: (result: unknown) => void;
        onClose?: () => void;
      },
    ): Promise<PaymentResult | null> => {
      const result = await initiatePayment(invoiceId, opts);
      if (!result) return null;

      // Extract frontend config (new format) or fall back to legacy fields
      const meta = result.frontendConfig?.meta as Record<string, unknown> | undefined;
      const clientKey = (meta?.clientKey as string) ?? result.clientKey;
      const snapUrl = (meta?.snapUrl as string) ?? result.snapUrl;
      const flowType = meta?.flowType as string | undefined;

      // Redirect-based gateways (DOKU, Xendit, DANA, etc.): redirect directly
      const isRedirect =
        flowType === "redirect" ||
        result.frontendConfig?.driver === "doku" ||
        result.frontendConfig?.driver === "xendit" ||
        result.frontendConfig?.driver === "dana" ||
        !clientKey;

      if (isRedirect && result.paymentUrl) {
        redirectToPayment(result.paymentUrl);
        return result;
      }

      // Midtrans Snap flow (popup)
      if (result.tokenId) {
        const isProduction = Boolean(meta?.isProduction ?? result.isProduction);
        const uiMode: SnapUiMode = "auto";
        await ensureSnapScriptLoaded(clientKey, snapUrl, isProduction);

        if (window.snap?.pay) {
          window.snap.pay(result.tokenId, {
            uiMode,
            onSuccess: (res) => {
              void checkPaymentStatus(invoiceId).finally(() => {
                opts?.onSuccess?.(res);
                router.refresh();
              });
            },
            onPending: (res) => {
              void checkPaymentStatus(invoiceId).finally(() => {
                opts?.onPending?.(res);
                router.refresh();
              });
            },
            onError: (err) => {
              opts?.onError?.(err);
              setError("Pembayaran tidak berhasil diselesaikan.");
              router.refresh();
            },
            onClose: () => {
              void checkPaymentStatus(invoiceId).finally(() => {
                opts?.onClose?.();
                router.refresh();
              });
            },
          });
          return result;
        }
      }

      // Fallback redirect if snap popup could not be initialized
      if (result.paymentUrl) {
        redirectToPayment(result.paymentUrl);
      }
      return result;
    },
    [checkPaymentStatus, initiatePayment, redirectToPayment, router],
  );

  /**
   * Embed Midtrans Snap inside a DOM container (renders inline, not popup).
   * Use this to render Snap inside a Mantine Modal.
   * Returns the PaymentResult after initiating, caller must provide embedId.
   */
  const embedSnap = useCallback(
    async (
      invoiceId: string,
      embedId: string,
      opts?: {
        customerEmail?: string;
        customerName?: string;
        customerPhone?: string;
        onSuccess?: (result: unknown) => void;
        onPending?: (result: unknown) => void;
        onError?: (result: unknown) => void;
        onClose?: () => void;
      },
    ): Promise<PaymentResult | null> => {
      const result = await initiatePayment(invoiceId, opts);
      if (!result) return null;

      // Extract frontend config (new format) or fall back to legacy fields
      const meta = result.frontendConfig?.meta as Record<string, unknown> | undefined;
      const clientKey = (meta?.clientKey as string) ?? result.clientKey;
      const snapUrl = (meta?.snapUrl as string) ?? result.snapUrl;
      const flowType = meta?.flowType as string | undefined;

      // Redirect-based gateways (DOKU, Xendit, DANA, etc.): return result so modal can render iframe
      const isRedirect =
        flowType === "redirect" ||
        result.frontendConfig?.driver === "doku" ||
        result.frontendConfig?.driver === "xendit" ||
        result.frontendConfig?.driver === "dana" ||
        !clientKey;

      if (isRedirect && result.paymentUrl) {
        return result;
      }

      if (result.tokenId) {
        const isProduction = Boolean(meta?.isProduction ?? result.isProduction);
        const uiMode: SnapUiMode = "auto";
        await ensureSnapScriptLoaded(clientKey, snapUrl, isProduction);

        if (window.snap?.embed) {
          window.snap.embed(result.tokenId, {
            embedId,
            uiMode,
            onSuccess: (res) => {
              void checkPaymentStatus(invoiceId).finally(() => {
                opts?.onSuccess?.(res);
                router.refresh();
              });
            },
            onPending: (res) => {
              void checkPaymentStatus(invoiceId).finally(() => {
                opts?.onPending?.(res);
                router.refresh();
              });
            },
            onError: (err) => {
              opts?.onError?.(err);
              setError("Pembayaran tidak berhasil diselesaikan.");
              router.refresh();
            },
            onClose: () => {
              void checkPaymentStatus(invoiceId).finally(() => {
                opts?.onClose?.();
                router.refresh();
              });
            },
          });
          return result;
        }

        // Fallback to popup if embed is not available
        if (window.snap?.pay) {
          window.snap.pay(result.tokenId, {
            uiMode,
            onSuccess: (res) => {
              void checkPaymentStatus(invoiceId).finally(() => {
                opts?.onSuccess?.(res);
                router.refresh();
              });
            },
            onPending: (res) => {
              void checkPaymentStatus(invoiceId).finally(() => {
                opts?.onPending?.(res);
                router.refresh();
              });
            },
            onError: (err) => {
              opts?.onError?.(err);
              setError("Pembayaran tidak berhasil diselesaikan.");
              router.refresh();
            },
            onClose: () => {
              void checkPaymentStatus(invoiceId).finally(() => {
                opts?.onClose?.();
                router.refresh();
              });
            },
          });
          return result;
        }
      }

      setError("Snap pembayaran tidak tersedia. Silakan coba lagi.");
      return result;
    },
    [checkPaymentStatus, initiatePayment, router],
  );

  /**
   * Alias for backward compatibility: opens Snap popup modal by default
   */
  const payAndRedirect = payWithSnap;

  /**
   * Poll payment status until completed or timeout
   */
  const pollPaymentStatus = useCallback(
    async (
      invoiceId: string,
      opts?: {
        intervalMs?: number;
        maxAttempts?: number;
        onStatus?: (status: PaymentStatus) => void;
      },
    ): Promise<PaymentStatus | null> => {
      const intervalMs = opts?.intervalMs ?? 3000;
      const maxAttempts = opts?.maxAttempts ?? 60; // 3 minutes default

      for (let i = 0; i < maxAttempts; i++) {
        const status = await checkPaymentStatus(invoiceId);

        if (status) {
          opts?.onStatus?.(status);

          if (status.status === "paid" || status.status === "failed" || status.status === "expired") {
            if (status.status === "paid") {
              router.refresh();
            }
            return status;
          }
        }

        await new Promise((resolve) => setTimeout(resolve, intervalMs));
      }

      return null;
    },
    [checkPaymentStatus, router],
  );

  /**
   * Clear error
   */
  const clearError = useCallback(() => {
    setError("");
  }, []);

  return {
    loading,
    error,
    paymentResult,
    getPaymentMethods,
    initiatePayment,
    checkPaymentStatus,
    redirectToPayment,
    payWithSnap,
    embedSnap,
    payAndRedirect,
    pollPaymentStatus,
    clearError,
  };
}
