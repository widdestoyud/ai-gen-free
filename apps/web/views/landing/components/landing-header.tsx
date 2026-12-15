"use client";

import { useState, useEffect } from "react";
import { useI18n } from "@/lib/i18n";
import { LanguageSwitcher } from "@/components/language-switcher";
import classes from "./landing.module.css";

interface LandingHeaderProps {
  onOpenLogin: () => void;
  onStartCreation?: () => void;
  onScrollTo?: (id: string) => void;
}

export function LandingHeader({
  onOpenLogin,
  onScrollTo,
}: LandingHeaderProps) {
  const { t } = useI18n("nav");
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 40);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <header
      className={`${classes.dreaminaHeader} ${
        scrolled ? classes.dreaminaHeaderScrolled : ""
      }`}
    >
      {/* Brand Logo */}
      <div
        className={classes.brandLogo}
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        role="button"
        tabIndex={0}
      >
        <div className={classes.brandIconWrapper}>
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m12 3 3 6 6 3-6 3-3 6-3-6-6-3 6-3 3-6Z" />
          </svg>
        </div>
        <span className={classes.brandText}>
          satulabs<span className={classes.brandDot}>.id</span>
        </span>
      </div>

      {/* Center Nav Links (Desktop) */}
      <nav className={classes.dreaminaNav} aria-label="Navigasi Utama">
        <button
          type="button"
          className={classes.dreaminaNavLink}
          onClick={() => onScrollTo?.("video-ai")}
        >
          {t("models")}
        </button>
        <button
          type="button"
          className={classes.dreaminaNavLink}
          onClick={() => onScrollTo?.("fitur")}
        >
          {t("features")}
        </button>
        <button
          type="button"
          className={classes.dreaminaNavLink}
          onClick={() => onScrollTo?.("pricing")}
        >
          {t("pricing")}
        </button>
        <button
          type="button"
          className={classes.dreaminaNavLink}
          onClick={() => onScrollTo?.("faq")}
        >
          {t("faq")}
        </button>
      </nav>

      {/* Right Group: Language Switcher and Sign In */}
      <div className={classes.headerRightGroup}>
        <LanguageSwitcher />

        <button
          type="button"
          className={classes.signInBtn}
          onClick={onOpenLogin}
          aria-label={t("login")}
        >
          {t("login")}
        </button>
      </div>
    </header>
  );
}
