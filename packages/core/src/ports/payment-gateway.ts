/**
 * Payment Gateway Port
 * Abstraksi untuk payment gateway (DOKU, Midtrans, Xendit, dll)
 * Driver baru = adapter baru, tanpa if/switch di service layer.
 */

export interface CreatePaymentInput {
  /** Invoice number - unique identifier */
  invoiceNumber: string;
  /** Amount in IDR (tanpa desimal) */
  amount: number;
  /** Customer email untuk notifikasi */
  customerEmail?: string;
  /** Customer name */
  customerName?: string;
  /** Customer phone */
  customerPhone?: string;
  /** Callback URL setelah payment (general / default fallback) */
  callbackUrl?: string;
  /** Webhook / HTTP Notification URL untuk payment gateway */
  notificationUrl?: string;
  /** Redirect URL ketika pembayaran sukses */
  successRedirectUrl?: string;
  /** Redirect URL ketika pembayaran gagal */
  failureRedirectUrl?: string;
  /** Redirect URL ketika pembayaran dibatalkan */
  cancelRedirectUrl?: string;
  /** Redirect URL ketika pembayaran expired / kedaluwarsa */
  expiredRedirectUrl?: string;
  /** Payment methods yang diizinkan (provider-specific) */
  paymentMethods?: string[];
  /** Payment due in minutes */
  paymentDueMinutes?: number;
  /** Line items untuk detail transaksi */
  lineItems?: Array<{
    name: string;
    price: number;
    quantity: number;
  }>;
}

export interface CreatePaymentResult {
  success: boolean;
  /** URL untuk redirect customer ke payment page */
  paymentUrl?: string;
  /** Token ID dari payment gateway */
  tokenId?: string;
  /** Session ID dari payment gateway */
  sessionId?: string;
  /** Request ID / Idempotency key yang dikirim ke gateway */
  requestId?: string;
  /** Expired date untuk payment */
  expiredDate?: Date;
  /** Error message jika gagal */
  error?: string;
}

export interface NotificationVerifyResult {
  /** Apakah notification valid (signature terverifikasi) */
  valid: boolean;
  /** Invoice number dari notification */
  invoiceNumber?: string;
  /** Amount dari notification */
  amount?: number;
  /** Payment status */
  status?: "SUCCESS" | "FAILED" | "PENDING";
  /** Payment channel yang digunakan (e.g., BCA VA, QRIS) */
  paymentChannel?: string;
  /** Payment method category (e.g., VIRTUAL_ACCOUNT, E-WALLET) */
  paymentMethod?: string;
  /** Error jika verification gagal */
  error?: string;
}

export interface PaymentStatusResult {
  /** Apakah order ditemukan */
  found: boolean;
  invoiceNumber?: string;
  amount?: number;
  status?: "SUCCESS" | "FAILED" | "PENDING" | "EXPIRED";
  paymentChannel?: string;
  paidAt?: Date;
  qrString?: string;
  qrUrl?: string;
  error?: string;
}

export interface CancelPaymentInput {
  invoiceNumber: string;
  originalRequestId?: string;
  reason?: string;
}

export interface CancelPaymentResult {
  success: boolean;
  error?: string;
  rawResponse?: unknown;
}

/**
 * Port untuk Payment Gateway
 * Implementasi: DokuCheckoutProvider, MidtransProvider, dll
 */
export interface PaymentGatewayPort {
  /** Provider identifier (e.g., "doku-checkout", "midtrans-snap") */
  readonly provider: string;
  
  /**
   * Buat payment session dan dapatkan checkout URL
   */
  createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult>;
  
  /**
   * Verifikasi notification/webhook dari payment gateway
   */
  verifyNotification(
    payload: unknown,
    headers: Record<string, string>,
  ): Promise<NotificationVerifyResult>;
  
  /**
   * Cek status payment secara manual (polling)
   */
  checkStatus(invoiceNumber: string): Promise<PaymentStatusResult>;

  /**
   * Batalkan transaksi di payment gateway (jika didukung)
   */
  cancelPayment?(input: CancelPaymentInput): Promise<CancelPaymentResult>;
}

/** Payment gateway driver type */
export type PaymentGatewayDriver = "doku" | "midtrans" | "xendit" | "dana" | "manual" | (string & {});

export interface GatewayFrontendConfig {
  driver: PaymentGatewayDriver;
  provider: string;
  /** Provider-specific UI metadata (e.g., snapUrl, clientKey for Midtrans) */
  meta: Record<string, unknown>;
}

export interface PaymentGatewayRegistry {
  getDefault(): PaymentGatewayPort | null;
  get(driver: PaymentGatewayDriver): PaymentGatewayPort | null;
  list(): Array<{ driver: PaymentGatewayDriver; provider: string; enabled: boolean }>;
  getFrontendConfig(driver: PaymentGatewayDriver): GatewayFrontendConfig | null;
}
