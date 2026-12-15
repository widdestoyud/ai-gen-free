"use client";

import { Button, type ButtonProps } from "@mantine/core";
import { useI18n } from "@/lib/i18n";
import { AppIcon } from "@/components/app-icon";

/**
 * Logo "G" resmi Google via AppIcon.
 */
export function GoogleGIcon({ size = 18 }: { size?: number }) {
  return <AppIcon name="google" size={size} />;
}

type GoogleAuthButtonProps = Omit<ButtonProps, "children" | "leftSection" | "variant"> & {
  onClick?: () => void;
  label?: string;
  showConsentText?: boolean;
};

/**
 * Tombol "[G] Lanjut dengan Google".
 * Satu tombol untuk login & daftar (Google flow = login-or-register).
 */
export function GoogleAuthButton({
  onClick,
  label,
  showConsentText = false,
  loading,
  disabled,
  ...rest
}: GoogleAuthButtonProps) {
  const { t } = useI18n("auth");
  const displayLabel = label || t("google_button.label");

  return (
    <div>
      <Button
        type="button"
        variant="default"
        fullWidth
        onClick={onClick}
        loading={loading}
        disabled={disabled || loading}
        leftSection={<GoogleGIcon size={18} />}
        styles={{
          root: {
            backgroundColor: "#ffffff",
            color: "#1f1f1f",
            border: "1px solid #747775",
            fontWeight: 500,
          },
        }}
        {...rest}
      >
        {displayLabel}
      </Button>
      {showConsentText && (
        <p
          style={{
            marginTop: "8px",
            marginBottom: "0px",
            fontSize: "12px",
            lineHeight: 1.4,
            color: "var(--mantine-color-dimmed, #868e96)",
            textAlign: "center",
          }}
        >
          {t("google_button.consent_prefix")}
          <a
            href="/terms"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: "var(--mantine-color-primary, #3b82f6)", textDecoration: "underline" }}
          >
            {t("google_button.terms")}
          </a>
          {t("google_button.and")}
          <a
            href="/privacy"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: "var(--mantine-color-primary, #3b82f6)", textDecoration: "underline" }}
          >
            {t("google_button.privacy")}
          </a>
          .
        </p>
      )}
    </div>
  );
}

