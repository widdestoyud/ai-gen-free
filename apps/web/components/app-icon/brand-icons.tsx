import React from "react";
import type { BrandIconProps } from "./types";

export function SparkCoinIcon({
  size = 16,
  strokeWidth = 2.5,
  color = "currentColor",
  ...props
}: BrandIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <polygon
        points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"
        fill={color}
        fillOpacity="0.2"
      />
    </svg>
  );
}

export function HexagonCoinIcon({
  size = 14,
  strokeWidth = 1.5,
  color = "currentColor",
  ...props
}: BrandIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={color}
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path
        d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"
        fill="none"
        strokeWidth="2"
      />
      <circle cx="12" cy="12" r="3" fill="currentColor" />
    </svg>
  );
}

export function GoogleGIcon({
  size = 18,
  ...props
}: BrandIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      focusable="false"
      {...props}
    >
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

export function QrisIcon({
  size = 20,
  strokeWidth = 2,
  color = "currentColor",
  ...props
}: BrandIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      {...props}
    >
      <rect x="3" y="3" width="7" height="7" fill="currentColor" />
      <rect x="14" y="3" width="7" height="7" fill="currentColor" />
      <rect x="3" y="14" width="7" height="7" fill="currentColor" />
      <rect x="14" y="14" width="3" height="3" fill="currentColor" />
      <rect x="18" y="18" width="3" height="3" fill="currentColor" />
    </svg>
  );
}

export function DanaIcon({
  size = 20,
  active = false,
  ...props
}: BrandIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" {...props}>
      <circle cx="16" cy="16" r="15" fill={active ? "#ffffff" : "#118eea"} />
      <path
        d="M10 16L14.5 20.5L22 13"
        stroke={active ? "#0081df" : "#ffffff"}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function GopayIcon({
  size = 18,
  active = false,
  ...props
}: BrandIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" {...props}>
      <circle cx="12" cy="12" r="11" fill={active ? "#ffffff" : "#00aed6"} />
      <circle cx="12" cy="12" r="5" fill={active ? "#0081df" : "#ffffff"} />
    </svg>
  );
}

export function ShopeePayIcon({
  size = 18,
  active = false,
  ...props
}: BrandIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" {...props}>
      <rect width="24" height="24" rx="4" fill={active ? "#ffffff" : "#ee4d2d"} />
      <path
        d="M7 9C7 6.23858 9.23858 4 12 4C14.7614 4 17 6.23858 17 9V10H7V9Z"
        stroke={active ? "#ee4d2d" : "#ffffff"}
        strokeWidth="1.8"
      />
      <rect x="5" y="9" width="14" height="11" rx="2" fill={active ? "#ee4d2d" : "#ffffff"} />
      <path
        d="M10 13.5C10 12.6716 10.6716 12 11.5 12H12.5C13.3284 12 14 12.6716 14 13.5C14 14.3284 13.3284 15 12.5 15H11.5C10.6716 15 10 15.6716 10 16.5C10 17.3284 10.6716 18 11.5 18H12.5C13.3284 18 14 17.3284 14 16.5"
        stroke={active ? "#ffffff" : "#ee4d2d"}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function VirtualAccountIcon({
  size = 18,
  strokeWidth = 2,
  color = "currentColor",
  ...props
}: BrandIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <line x1="2" y1="10" x2="22" y2="10" />
    </svg>
  );
}

export function BankTransferIcon({
  size = 18,
  strokeWidth = 2,
  color = "currentColor",
  ...props
}: BrandIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M3 21h18" />
      <path d="M3 10h18" />
      <path d="M5 6l7-3 7 3" />
      <path d="M4 10v11" />
      <path d="M20 10v11" />
      <path d="M8 14v4" />
      <path d="M12 14v4" />
      <path d="M16 14v4" />
    </svg>
  );
}

export function OnlinePaymentIcon({
  size = 20,
  strokeWidth = 2,
  color = "currentColor",
  ...props
}: BrandIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <line x1="2" y1="10" x2="22" y2="10" />
    </svg>
  );
}

/* =========================================================================
 * Composite Payment Badges with Labels (for Checkout flow)
 * ========================================================================= */

export function DanaLogo({ active = false }: { active?: boolean }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <DanaIcon active={active} size={20} />
      <span
        style={{
          color: "#ffffff",
          fontWeight: 800,
          fontSize: 16,
          letterSpacing: 0.5,
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        DANA
      </span>
    </div>
  );
}

export function ShopeePayLogo({ active = false }: { active?: boolean }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
      <ShopeePayIcon active={active} size={18} />
      <span
        style={{
          color: active ? "#ffffff" : "#ff9900",
          fontWeight: 700,
          fontSize: 13,
          letterSpacing: -0.2,
        }}
      >
        <span style={{ color: active ? "#ffffff" : "#ee4d2d" }}>S</span>Pay | SPayLater
      </span>
    </div>
  );
}

export function GopayLogo({ active = false }: { active?: boolean }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <GopayIcon active={active} size={18} />
      <span
        style={{
          color: active ? "#ffffff" : "#00aed6",
          fontWeight: 800,
          fontSize: 15,
          letterSpacing: -0.3,
        }}
      >
        gopay
      </span>
    </div>
  );
}

export function QrisLogo({ active = false }: { active?: boolean }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
      <QrisIcon size={20} color={active ? "#ffffff" : "currentColor"} />
      <span
        style={{
          color: active ? "#ffffff" : "#38bdf8",
          fontWeight: 800,
          fontSize: 14,
          letterSpacing: 0.5,
        }}
      >
        QRIS
      </span>
    </div>
  );
}

export function VirtualAccountLogo({ active = false }: { active?: boolean }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <VirtualAccountIcon size={18} strokeWidth={2} />
      <span
        style={{
          color: active ? "#ffffff" : "#cbd5e1",
          fontWeight: 700,
          fontSize: 13,
          letterSpacing: -0.2,
        }}
      >
        Virtual Account
      </span>
    </div>
  );
}

export function BankTransferLogo({ active = false }: { active?: boolean }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <BankTransferIcon size={18} strokeWidth={2} />
      <span
        style={{
          color: active ? "#ffffff" : "#cbd5e1",
          fontWeight: 700,
          fontSize: 13,
          letterSpacing: -0.2,
        }}
      >
        Transfer Manual
      </span>
    </div>
  );
}

export function OnlinePaymentLogo({ active = false, gateway = "online" }: { active?: boolean; gateway?: string }) {
  if (gateway === "dana") {
    return <DanaLogo active={active} />;
  }
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <OnlinePaymentIcon size={20} strokeWidth={2} color={active ? "#ffffff" : "#38bdf8"} />
      <span
        style={{
          color: active ? "#ffffff" : "#38bdf8",
          fontWeight: 800,
          fontSize: 14,
          letterSpacing: -0.2,
        }}
      >
        {gateway === "midtrans"
          ? "Online (Midtrans)"
          : gateway === "xendit"
            ? "Online (Xendit)"
            : gateway === "doku"
              ? "Online (DOKU)"
              : gateway === "dana"
                ? "DANA"
                : "Pembayaran Online"}
      </span>
    </div>
  );
}
