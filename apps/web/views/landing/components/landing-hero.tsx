"use client";

import { useState, useRef, useEffect } from "react";
import classes from "./landing.module.css";
import { useI18n } from "@/lib/i18n";

interface LandingHeroProps {
  onStartCreation: () => void;
  onScrollTo: (id: string) => void;
}

const TEMPLATE_CAROUSEL_CARDS = [
  {
    id: "logos",
    titleKey: "hero.card_logos",
    image: "/dreamina/carousel-logos.avif",
  },
  {
    id: "video",
    titleKey: "hero.card_video",
    image: "/dreamina/carousel-video.avif",
  },
  {
    id: "trending",
    titleKey: "hero.card_trending",
    image: "/dreamina/carousel-trending.avif",
  },
  {
    id: "photo",
    titleKey: "hero.card_photo",
    image: "/dreamina/carousel-photo.avif",
  },
  {
    id: "style",
    titleKey: "hero.card_style",
    image: "/dreamina/carousel-style.avif",
  },
  {
    id: "poster",
    titleKey: "hero.card_poster",
    image: "/dreamina/carousel-poster.avif",
  },
];

// 3 repeated sets for infinite continuous marquee scrolling
const ALL_CAROUSEL_CARDS = [
  ...TEMPLATE_CAROUSEL_CARDS,
  ...TEMPLATE_CAROUSEL_CARDS,
  ...TEMPLATE_CAROUSEL_CARDS,
];

export function LandingHero({
  onStartCreation,
  onScrollTo,
}: LandingHeroProps) {
  const t = useI18n("landing");
  const videoRef = useRef<HTMLVideoElement>(null);
  const templateSectionRef = useRef<HTMLElement>(null);
  const [loadVideo, setLoadVideo] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const nav = navigator as unknown as { connection?: { saveData?: boolean } };
    if (nav.connection?.saveData) return;

    if ("requestIdleCallback" in window) {
      const handle = (window as unknown as { requestIdleCallback: (cb: () => void, opts: { timeout: number }) => number }).requestIdleCallback(
        () => {
          setLoadVideo(true);
        },
        { timeout: 3000 },
      );
      return () => {
        (window as unknown as { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(handle);
      };
    } else {
      const timer = setTimeout(() => setLoadVideo(true), 2000);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleSwipeDown = () => {
    if (templateSectionRef.current) {
      templateSectionRef.current.scrollIntoView({ behavior: "smooth" });
    } else {
      onScrollTo("video-ai");
    }
  };

  return (
    <>
      {/* ==================================================================
          WINDOW 1: Full-Screen Hero Video Banner
          With Swipe for more (Does NOT overlap with Carousel)
          ================================================================== */}
      <section id="hero-banner" className={classes.heroBannerWindow}>
        {/* Full-Screen Visual: AVIF Poster (Priority High) + On-Demand Idle Video */}
        <img
          src="/landing-page/hero-main.avif"
          alt="satulabs.id Visual Studio"
          className={classes.dreaminaBgVideo}
          fetchPriority="high"
          loading="eager"
        />
        {loadVideo && (
          <video
            ref={videoRef}
            className={classes.dreaminaBgVideo}
            autoPlay
            loop
            muted
            playsInline
            preload="none"
          >
            <source src="/landing-page/hero-main.mp4" type="video/mp4" />
          </video>
        )}

        {/* Video Darkening Overlay */}
        <div className={classes.dreaminaVideoOverlay} />

        {/* Center/Left Content: Layout matching reference screenshot */}
        <div className={classes.heroCenterContent}>
          {/* Heading */}
          <h1 className={classes.heroGiantTitle}>
            {t("hero.giant_title_1")}
            <br />
            {t("hero.giant_title_2")}
          </h1>

          {/* Subtitle */}
          <p className={classes.heroSubtitleText}>
            {t("hero.subtitle_line_1")}
            <br />
            {t("hero.subtitle_line_2")}
          </p>

          {/* CTA Button with existing blue-purple gradient */}
          <button
            type="button"
            className={classes.heroGradientCtaBtn}
            onClick={onStartCreation}
          >
            <span>{t("hero.btn_try_now")}</span>
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M5 12h14m-6-6 6 6-6 6" />
            </svg>
          </button>
        </div>

        {/* Swipe down indicator — semantic button, icon only, no background or border */}
        <button
          type="button"
          className={classes.swipeIndicator}
          onClick={handleSwipeDown}
          title={t("hero.swipe_title")}
          aria-label={t("hero.swipe_title")}
        >
          <svg
            className={classes.swipeArrowIcon}
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="12" y1="5" x2="12" y2="19" />
            <polyline points="19 12 12 19 5 12" />
          </svg>
        </button>
      </section>

      {/* ==================================================================
          WINDOW 2: Dedicated Template Showcase Window
          (Separate window with clean white background, NO overlap on Hero Video)
          ================================================================== */}
      <section
        id="dreamina-screen"
        ref={templateSectionRef}
        className={classes.templateShowcaseWindow}
      >
        {/* Top Header */}
        <div className={classes.templateWindowHeader}>
          <h2 className={classes.templateTitleHeading}>
            <span className={classes.templateTitleLine1}>
              {t("hero.template_title_line_1")}
            </span>
            <span className={classes.templateTitleLine2}>
              {t("hero.template_title_line_2")} <span className={classes.templateItalicWord}>{t("hero.template_italic_word")}</span>{t("hero.template_title_line_2_suffix")}
            </span>
          </h2>
        </div>

        {/* Center: Running Marquee Carousel */}
        <div className={classes.carouselStage}>
          <div className={classes.carouselTrackWrapper}>
            <div className={classes.carouselTrack}>
              {ALL_CAROUSEL_CARDS.map((card, idx) => (
                <div
                  key={`${card.id}-${idx}`}
                  className={classes.templateCard}
                  onClick={onStartCreation}
                >
                  <img
                    src={card.image}
                    alt={t(card.titleKey)}
                    className={classes.templateCardImg}
                    loading="lazy"
                    draggable={false}
                  />
                  <div className={classes.templateCardTopGradient} />
                  <div className={classes.templateCardHeader}>
                    <span className={classes.templateCardTitle}>
                      {t(card.titleKey)}
                    </span>
                    <button
                      type="button"
                      className={classes.tryNowBtn}
                      onClick={(e) => {
                        e.stopPropagation();
                        onStartCreation();
                      }}
                    >
                      {t("hero.btn_template_try")}
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M7 17L17 7M17 7H7M17 7V17" />
                      </svg>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
