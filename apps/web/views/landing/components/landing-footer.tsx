"use client";

import { Container } from "@mantine/core";
import Link from "next/link";
import classes from "./landing.module.css";
import { useI18n } from "@/lib/i18n";

const SUPPORT_URL = "https://discord.gg/AgRajbj2b";

/**
 * Landing footer — layout bersih 3 kolom:
 * identitas brand, navigasi cepat, dukungan komunitas, dan bar copyright/legalitas.
 */
export function LandingFooter() {
  const t = useI18n("landing");
  const year = new Date().getFullYear();

  return (
    <footer className={classes.footer}>
      <div className={classes.footerGlow} aria-hidden="true" />
      <Container size="xl" className={classes.footerInner}>
        <div className={classes.footerGrid}>
          {/* Kolom 1: Brand */}
          <div className={classes.footerCol}>
            <Link href="/" className={classes.brandLogo} aria-label="satulabs.id">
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
            </Link>
            <p className={classes.footerDesc}>{t("footer.description")}</p>
          </div>

          {/* Kolom 2: Tautan */}
          <div className={classes.footerCol}>
            <span className={classes.footerEyebrow}>{t("footer.quick_links")}</span>
            <nav className={classes.footerLinks} aria-label={t("footer.quick_links")}>
              <Link href="/#pricing" className={classes.footerLink}>
                {t("footer.pricing")}
              </Link>
              <Link href="/terms" className={classes.footerLink}>
                {t("footer.terms")}
              </Link>
              <Link href="/privacy" className={classes.footerLink}>
                {t("footer.privacy")}
              </Link>
            </nav>
          </div>

          {/* Kolom 3: Kontak & Komunitas */}
          <div className={classes.footerCol}>
            <span className={classes.footerEyebrow}>{t("footer.contact_eyebrow")}</span>
            <h3 className={classes.footerContactTitle}>{t("footer.contact_title")}</h3>
            <a
              href={SUPPORT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={classes.footerContactLink}
            >
              {t("footer.support")}
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M7 17L17 7M17 7H7M17 7V17" />
              </svg>
            </a>
          </div>
        </div>

        <div className={classes.footerBottom}>
          <span>{t("footer.copyright", { year })}</span>
          <div className={classes.footerBottomLinks}>
            <Link href="/terms" className={classes.footerLink}>
              {t("footer.terms")}
            </Link>
            <Link href="/privacy" className={classes.footerLink}>
              {t("footer.privacy")}
            </Link>
          </div>
        </div>
      </Container>
    </footer>
  );
}
