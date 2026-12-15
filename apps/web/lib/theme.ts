import { createTheme, Modal, Drawer, Overlay, Button } from "@mantine/core";

export const theme = createTheme({
  primaryColor: "blue",
  defaultRadius: "md",
  defaultGradient: { from: "#38bdf8", to: "#6366f1", deg: 135 },
  fontFamily:
    "var(--font-sans), 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  headings: {
    fontFamily:
      "var(--font-sans), 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    fontWeight: "700",
  },
  components: {
    Button: Button.extend({
      defaultProps: {
        variant: "gradient",
        gradient: { from: "#38bdf8", to: "#6366f1", deg: 135 },
      },
    }),
    Modal: Modal.extend({
      defaultProps: {
        overlayProps: {
          backgroundOpacity: 0.65,
          blur: 8,
        },
      },
    }),
    Drawer: Drawer.extend({
      defaultProps: {
        overlayProps: {
          backgroundOpacity: 0.65,
          blur: 8,
        },
      },
    }),
    Overlay: Overlay.extend({
      defaultProps: {
        backgroundOpacity: 0.65,
        blur: 8,
      },
    }),
  },
});
