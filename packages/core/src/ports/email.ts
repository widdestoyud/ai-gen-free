export const SUPPORT_CATEGORIES = [
  "invoice",
  "billing",
  "generate",
  "account",
  "other",
] as const;

export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];

export interface SendSupportEmailParams {
  userId: string;
  userEmail: string;
  displayName?: string | null;
  category: SupportCategory;
  message: string;
  submittedAt?: Date;
}

export interface EmailPort {
  sendOtp(email: string, code: string): Promise<void>;
  sendVerificationEmail(email: string, token: string, verifyUrl?: string): Promise<void>;
  sendPasswordResetEmail(email: string, token: string, resetUrl?: string): Promise<void>;
  sendSupportEmail?(params: SendSupportEmailParams): Promise<void>;
  sendSupportRequest?(params: SendSupportEmailParams): Promise<void>;
}
