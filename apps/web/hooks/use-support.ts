"use client";

import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { requestJson } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";

export const SUPPORT_CATEGORIES = [
  "invoice",
  "billing",
  "generate",
  "account",
  "other",
] as const;

export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];

export interface SupportResponseData {
  transaction_id?: string;
  ok: boolean;
  message?: string;
}

export function useSupport() {
  const [category, setCategory] = useState<SupportCategory>("invoice");
  const [message, setMessage] = useState<string>("");
  const [pending, setPending] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [transactionId, setTransactionId] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Fetch customer profile to display active email read-only in UI
  const { data: profileData, isLoading: isProfileLoading } = useQuery<{
    user?: { email?: string; displayName?: string; avatarUrl?: string };
  }>({
    queryKey: queryKeys.customerProfile(),
    queryFn: async () => {
      const res = await requestJson<{
        user?: { email?: string; displayName?: string; avatarUrl?: string };
      }>("/api/customer-profile");
      return res.ok && res.data ? res.data : {};
    },
    staleTime: 30000,
  });

  const userEmail = profileData?.user?.email || "";
  const characterCount = message.length;
  const trimmedLength = message.trim().length;
  const isValid =
    SUPPORT_CATEGORIES.includes(category) &&
    trimmedLength >= 10 &&
    trimmedLength <= 2000;

  function reset() {
    setError(null);
    setErrorCode(null);
    setTransactionId(null);
    setSuccess(null);
    setMessage("");
  }

  async function submitSupport(e?: FormEvent) {
    if (e && typeof e.preventDefault === "function") {
      e.preventDefault();
    }
    if (pending) return;

    setError(null);
    setErrorCode(null);
    setTransactionId(null);
    setSuccess(null);

    // Client-side validation
    if (!SUPPORT_CATEGORIES.includes(category)) {
      setError("Kategori bantuan tidak valid.");
      setErrorCode("E002");
      return;
    }

    const trimmed = message.trim();
    if (trimmed.length < 10 || trimmed.length > 2000) {
      setError("Pesan harus memiliki panjang antara 10 hingga 2.000 karakter.");
      setErrorCode("E002");
      return;
    }

    setPending(true);
    try {
      const res = await requestJson<SupportResponseData>("/api/support", {
        method: "POST",
        body: JSON.stringify({ category, message: trimmed }),
      });

      if (!res.ok) {
        setError(res.message);
        setErrorCode(res.code || null);
        setTransactionId(res.transaction_id || null);
        return;
      }

      setSuccess(
        res.data.message ||
          "Pesan bantuan Anda telah berhasil dikirim. Tim SatuLabs akan menindaklanjuti dan membalas langsung ke alamat email akun Anda."
      );
      setTransactionId(res.data.transaction_id || null);
      setMessage("");
    } finally {
      setPending(false);
    }
  }

  return {
    category,
    setCategory,
    message,
    setMessage,
    pending,
    submitting: pending,
    error,
    errorCode,
    transactionId,
    success,
    successMessage: success,
    characterCount,
    trimmedLength,
    isValid,
    userEmail,
    isProfileLoading,
    submitSupport,
    handleSubmit: submitSupport,
    reset,
    resetState: reset,
  };
}
