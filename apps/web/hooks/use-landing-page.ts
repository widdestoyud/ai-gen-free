"use client";

import { useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useLogin } from "./use-login";
import { useRegister } from "./use-register";
import { useForgotPassword } from "./use-forgot-password";
import { useShowcase } from "./use-showcase";
import { setPendingRemix } from "@/lib/studio-config";
import { requestJson } from "@/lib/api";
import type { PublicShowcaseItem } from "@/lib/showcase";

export function useLandingPage() {
  const router = useRouter();
  const login = useLogin();
  const register = useRegister();
  const forgotPassword = useForgotPassword();
  const showcase = useShowcase();

  const scrollToSection = useCallback((sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Bersihkan URL dari parameter ?error=... pasca redirect OAuth error
    const params = new URLSearchParams(window.location.search);
    const err = params.get("error");
    const errMsg = params.get("message");
    const errCode = params.get("code");
    if (err) {
      window.history.replaceState({}, "", window.location.pathname);
      if (err !== "Configuration" && err !== "MissingCSRF") {
        login.openLogin();
        login.setError(errMsg || "Gagal masuk. Silakan coba lagi.");
        if (errCode) login.setErrorCode(errCode);
      }
    }

    const hash = window.location.hash.replace("#", "");
    if (hash) {
      const timer = setTimeout(() => {
        scrollToSection(hash);
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [scrollToSection, login]);

  const handleStartCreation = useCallback(() => {
    // Membuka modal daftar jika user baru, atau modal masuk
    register.openRegister();
  }, [register]);

  const handleOpenLogin = useCallback(() => {
    login.openLogin();
  }, [login]);

  const handleOpenForgotPassword = useCallback(() => {
    login.closeLogin();
    forgotPassword.openForgotPassword(login.email);
  }, [login, forgotPassword]);

  const handleBackToLoginFromForgot = useCallback(() => {
    forgotPassword.closeForgotPassword();
    login.openLogin();
    if (forgotPassword.email) {
      login.setEmail(forgotPassword.email);
    }
  }, [login, forgotPassword]);

  const handleOpenRegisterFromLogin = useCallback(() => {
    const currentEmail = login.email;
    login.closeLogin();
    register.openRegister();
    if (currentEmail) {
      register.setEmail(currentEmail);
    }
  }, [login, register]);

  const handleOpenLoginFromRegister = useCallback(() => {
    const currentEmail = register.email;
    register.closeRegister();
    login.openLogin();
    if (currentEmail) {
      login.setEmail(currentEmail);
    }
  }, [login, register]);

  const handleTryPromptInStudio = useCallback(async (item: PublicShowcaseItem) => {
    // 1. Simpan remix payload ke sessionStorage
    setPendingRemix({
      prompt: item.prompt,
      modelId: item.modelId as any,
      mediaType: item.mediaType === "video" ? "video" : "image",
      aspectRatio: item.aspectRatio as any,
      ts: Date.now(),
    });

    showcase.closeInspector();

    // 2. Cek apakah pengguna sudah memiliki sesi login aktif
    try {
      const res = await requestJson<{ user: { id: string } }>("/api/customer-profile");
      if (res.ok && res.data?.user?.id) {
        router.push("/app/generate");
        return;
      }
    } catch {
      // Unauthenticated
    }

    // Belum login: buka modal masuk
    login.openLogin();
  }, [showcase, login, router]);

  return {
    login,
    register,
    forgotPassword,
    showcase,
    scrollToSection,
    handleStartCreation,
    handleOpenLogin,
    handleOpenForgotPassword,
    handleBackToLoginFromForgot,
    handleOpenRegisterFromLogin,
    handleOpenLoginFromRegister,
    handleTryPromptInStudio,
  };
}
