"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { requestJson } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import {
  profileResponseOrThrow,
  resolveSpicyActivationStep,
  type SpicyActivationStep,
  type SpicyProfileState,
  type SpicySource,
} from "@/lib/spicy-activation";
import type { SpicyConsentModalProps } from "@/components/spicy-consent-modal";
import type { CustomerProfile } from "@/views/app/profile";

type ProfileResponse = { ok?: boolean; user?: CustomerProfile; message?: string };

export type UseSpicyActivationOptions = {
  /** Pintu masuk aktivasi; dicatat API sebagai `spicyModeSource` (ADR 0020). */
  source: SpicySource;
  /** Profil yang sudah dipegang caller (mis. halaman Profil). Tanpa ini, profil diambil dari API saat dibutuhkan. */
  getProfile?: () => SpicyProfileState;
  /** Dipanggil bila tanggal lahir belum diisi. Default: set `needsDob` agar UI menampilkan tautan ke Profil (tab baru, input studio tetap). */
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
  /** True selama memuat profil atau menyimpan; tombol pemicu harus disabled/loading. */
  saving: boolean;
  error: string | null;
  setError: (error: string | null) => void;
  /** Tanggal lahir belum diisi (hanya bila `onMissingDob` tidak diberikan). */
  needsDob: boolean;
  /** Hapus error & `needsDob`. */
  clearNotice: () => void;
};

/** Satu-satunya implementasi aktivasi Spicy Mode di web (Profil, CTA error W002, pill terkunci studio). */
export function useSpicyActivation(options: UseSpicyActivationOptions): UseSpicyActivationReturn {
  const { source, getProfile, onMissingDob, onUpdated } = options;
  const queryClient = useQueryClient();
  const [consentOpened, setConsentOpened] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsDob, setNeedsDob] = useState(false);
  const inFlightRef = useRef(false);

  async function loadProfile(): Promise<SpicyProfileState | null> {
    if (getProfile) return getProfile();
    try {
      const data = await queryClient.fetchQuery<ProfileResponse>({
        queryKey: queryKeys.customerProfile(),
        queryFn: async () => profileResponseOrThrow(await requestJson<ProfileResponse>("/api/customer/profile")),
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

  function clearNotice() {
    setError(null);
    setNeedsDob(false);
  }

  async function requestActivation(): Promise<SpicyActivationStep | "failed"> {
    if (inFlightRef.current) return "failed";
    inFlightRef.current = true;
    clearNotice();
    try {
      setSaving(true);
      const profile = await loadProfile();
      setSaving(false);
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
          else setNeedsDob(true);
          return step;
        case "open_consent":
          setConsentOpened(true);
          return step;
        case "enable_direct":
          return (await setEnabled(true)) ? step : "failed";
      }
    } finally {
      setSaving(false);
      inFlightRef.current = false;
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
    needsDob,
    clearNotice,
  };
}
