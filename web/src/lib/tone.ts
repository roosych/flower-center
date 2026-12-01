/** The six semantic tones every status in the cabinet maps to (see --status-* tokens in globals.css). */
export type Tone = "neutral" | "info" | "warning" | "success" | "danger" | "live";

/** Solid dot / bar fill per tone. Full class names so Tailwind picks them up. */
export const toneFill: Record<Tone, string> = {
  neutral: "bg-status-neutral",
  info: "bg-status-info",
  warning: "bg-status-warning",
  success: "bg-status-success",
  danger: "bg-status-danger",
  live: "bg-status-live",
};

/** Text colour per tone, for icons and inline labels. */
export const toneText: Record<Tone, string> = {
  neutral: "text-status-neutral-foreground",
  info: "text-status-info-foreground",
  warning: "text-status-warning-foreground",
  success: "text-status-success-foreground",
  danger: "text-status-danger-foreground",
  live: "text-status-live-foreground",
};

/** Soft tinted surface per tone, for icon tiles and banners. */
export const toneSurface: Record<Tone, string> = {
  neutral: "bg-status-neutral-muted text-status-neutral-foreground",
  info: "bg-status-info-muted text-status-info-foreground",
  warning: "bg-status-warning-muted text-status-warning-foreground",
  success: "bg-status-success-muted text-status-success-foreground",
  danger: "bg-status-danger-muted text-status-danger-foreground",
  live: "bg-status-live-muted text-status-live-foreground",
};
