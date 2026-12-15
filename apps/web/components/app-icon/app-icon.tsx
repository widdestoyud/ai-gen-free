import React from "react";
import { ICON_REGISTRY } from "./registry";
import type { AppIconProps } from "./types";

export function AppIcon({
  name,
  size = 18,
  strokeWidth = 1.75,
  color = "currentColor",
  className,
  style,
  "aria-label": ariaLabel,
  "aria-hidden": ariaHidden,
  ...rest
}: AppIconProps) {
  const Component = ICON_REGISTRY[name];

  if (!Component) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(`[AppIcon] Unknown icon name: "${name}"`);
    }
    return null;
  }

  // Accessibility: mark as decorative (aria-hidden=true) unless an aria-label is supplied
  const effectiveAriaHidden =
    ariaHidden !== undefined
      ? ariaHidden
      : ariaLabel
        ? undefined
        : true;

  return (
    <Component
      size={size}
      strokeWidth={strokeWidth}
      color={color}
      className={className}
      style={style}
      aria-label={ariaLabel}
      aria-hidden={effectiveAriaHidden}
      {...rest}
    />
  );
}
