"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { requestJson } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import {
  resolveSpicyActivationStep,
  type SpicyActivationStep,
  type SpicyProfileState,
  type SpicySource,
} from "@/lib/spicy-activation";
import type { SpicyConsentModalProps } from "@/components/spicy-consent-modal";
import type { CustomerProfile } from "@/views/app/profile";

const PROFILE_PATH = "/app/profile";

type ProfileResponse = { ok?: boolean; user?: CustomerProfile; message?: string };

export type UseSpicyActivationOptions = {
  /** Pintu masuk aktivasi; dicatat API sebagai `spicyModeSource` (ADR 0019). */
  source: SpicySource;
  /** Profil yang sudah dipegang caller (mis. halaman Profil). Tanpa ini, profil diambil dari API saat dibutuhkan. */
  getProfile?: () => SpicyProfileState;
  /** Dipanggil bila tanggal lahir belum diisi. Default: arahkan ke halaman Profil. */
  onMissingDob?: () => void;
  /** Dipanggil setiap status Spicy berhasil diubah. */
  onUpdated?: (enabled: boolean, user: CustomerProfile | undefined) => void;
};

export type UseSpicyActivationReturn = {
  /** Jalankan flow aktivasi yang sama untuk semua pintu masuk. */
  requestActivation: () => Promise<SpicyActivationStep | "failed">;
  /** Ubah status Spicy langsung (dipakai saklar Profil & setelah consent). */
  setEnabled: (enable: boolean) => Promise<boolean>;
  confirmConsent: () => Promise<boolean>;
  consentOpened: boolean;
  setConsentOpened: (opened: boolean) => void;
  consentModalProps: Pick<SpicyConsentModalProps, "opened" | "onClose" | "onConfirm" | "loading" | "error">;
  saving: boolean;
  error: string | null;
  setError: (error: string | null) => void;
};

/** Satu-satunya implementasi aktivasi Spicy Mode di web (Profil, CTA error W002, pill terkunci studio). */
export function useSpicyActivation(options: UseSpicyActivationOptions): UseSpicyActivationReturn {
  const { source, getProfile, onMissingDob, onUpdated } = options;
  const router = useRouter();
  const queryClient = useQueryClient();
  const [consentOpened, setConsentOpened] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadProfile(): Promise<SpicyProfileState | null> {
    if (getProfile) return getProfile();
    try {
      const data = await queryClient.fetchQuery<ProfileResponse>({
        queryKey: queryKeys.customerProfile(),
        queryFn: async () => {
          const res = await requestJson<ProfileResponse>("/api/customer/profile");
          return res.ok && res.data ? res.data : {};
        },
        staleTime: 0,
      });
      const user = data?.user;
      if (!user) return null;
      return {
        dateOfBirth: user.dateOfBirth ?? null,
        spicyModeAcceptedAt: user.spicyModeAcceptedAt ?? null,
        spicyModeEnabled: Boolean(user.spicyModeEnabled),
      };
    } catch {
      return null;
    }
  }

  async function patchSpicy(enable: boolean, failMessage: string): Promise<boolean> {
    setSaving(true);
    setError(null);
    const res = await requestJson<ProfileResponse>("/api/customer/profile", {
      method: "PATCH",
      body: JSON.stringify({ spicyModeEnabled: enable, spicyModeSource: source }),
    });
    setSaving(false);

    if (!res.ok) {
      setError(res.message ?? failMessage);
      return false;
    }

    const user = res.data?.user;
    queryClient.setQueryData(queryKeys.userStatus(), (old: any) =>
      old
        ? {
            ...old,
            spicyModeEnabled: enable,
            ...(enable && !old.spicyModeAcceptedAt
              ? { spicyModeAcceptedAt: user?.spicyModeAcceptedAt ?? new Date().toISOString() }
              : {}),
          }
        : old,
    );
    void queryClient.invalidateQueries({ queryKey: queryKeys.userStatus() });
    void queryClient.invalidateQueries({ queryKey: queryKeys.customerProfile() });
    onUpdated?.(enable, user);
    return true;
  }

  function setEnabled(enable: boolean): Promise<boolean> {
    return patchSpicy(enable, "Gagal memperbarui status Spicy Mode.");
  }

  async function confirmConsent(): Promise<boolean> {
    const ok = await patchSpicy(true, "Gagal mengaktifkan Spicy Mode.");
    if (ok) setConsentOpened(false);
    return ok;
  }

  async function requestActivation(): Promise<SpicyActivationStep | "failed"> {
    setError(null);
    const profile = await loadProfile();
    if (!profile) {
      setError("Gagal memuat profil. Silakan coba lagi.");
      return "failed";
    }
    const step = resolveSpicyActivationStep(profile);
    switch (step) {
      case "already_enabled":
        return step;
      case "redirect_profile":
        if (onMissingDob) onMissingDob();
        else router.push(PROFILE_PATH);
        return step;
      case "open_consent":
        setConsentOpened(true);
        return step;
      case "enable_direct":
        return (await setEnabled(true)) ? step : "failed";
    }
  }

  return {
    requestActivation,
    setEnabled,
    confirmConsent,
    consentOpened,
    setConsentOpened,
    consentModalProps: {
      opened: consentOpened,
      onClose: () => setConsentOpened(false),
      onConfirm: confirmConsent,
      loading: saving,
      error,
    },
    saving,
    error,
    setError,
  };
}
