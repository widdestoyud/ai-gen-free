import type { ComponentPropsWithoutRef, ReactNode } from "react";

export type IconName =
  | "search"
  | "sliders-horizontal"
  | "filter-sliders"
  | "check"
  | "chevron-right"
  | "chevron-left"
  | "chevron-down"
  | "chevron-up"
  | "x"
  | "close"
  | "sparkles"
  | "sparkle"
  | "refresh-cw"
  | "reload"
  | "image"
  | "video"
  | "clock"
  | "lock"
  | "monitor"
  | "resolution"
  | "trash"
  | "trash-2"
  | "zoom-in"
  | "zoom-out"
  | "zoom-reset"
  | "pencil"
  | "edit"
  | "settings"
  | "gear"
  | "wand-2"
  | "magic-wand"
  | "arrow-left"
  | "arrow-right"
  | "copy"
  | "download"
  | "layers"
  | "media-stack"
  | "paintbrush"
  | "brush"
  | "split"
  | "single-image"
  | "user"
  | "profile"
  | "credit-card"
  | "billing"
  | "shopping-bag"
  | "order"
  | "globe"
  | "more-horizontal"
  | "log-out"
  | "inbox"
  | "cpu"
  | "package"
  | "activity"
  | "external-link"
  | "shield-check"
  | "upload"
  | "eye"
  | "eye-off"
  | "info"
  | "alert-triangle"
  | "eraser"
  | "undo"
  | "redo"
  | "plus"
  // Brand & custom icons
  | "sparks-coin"
  | "spark-coin"
  | "hexagon-coin"
  | "google"
  | "qris"
  | "dana"
  | "gopay"
  | "shopeepay"
  | "virtual-account"
  | "bank-transfer"
  | "online-payment";

export interface AppIconProps extends ComponentPropsWithoutRef<"svg"> {
  name: IconName;
  size?: number | string;
  strokeWidth?: number | string;
  color?: string;
  className?: string;
  "aria-label"?: string;
}

export interface BrandIconProps extends ComponentPropsWithoutRef<"svg"> {
  size?: number | string;
  strokeWidth?: number | string;
  color?: string;
  className?: string;
  active?: boolean;
}
