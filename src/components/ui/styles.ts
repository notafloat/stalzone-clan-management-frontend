/*
 * Material Design 3 controls as class names: most places need a look and not a component.
 * The colours, type and shapes they use are in `globals.css`.
 */

const BUTTON =
  "state-layer inline-flex cursor-pointer items-center justify-center gap-2 rounded-full border border-solid text-label-large whitespace-nowrap no-underline disabled:cursor-default disabled:text-on-surface/38";

const BUTTON_VARIANTS = {
  /** The main action of a page or dialog. */
  filled:
    "border-transparent bg-primary text-on-primary disabled:bg-on-surface/12",
  tonal:
    "border-transparent bg-secondary-container text-on-secondary-container disabled:bg-on-surface/12",
  outlined: "border-outline-variant bg-transparent text-on-surface-variant",
  text: "border-transparent bg-transparent text-primary",
  /** Removes something. */
  danger: "border-outline-variant bg-transparent text-error",
};

const BUTTON_SIZES = {
  /** For toolbars and rows. */
  small: "h-8 px-3.5",
  medium: "h-10 px-5",
  large: "h-12 px-6",
};

export const button = (
  variant: keyof typeof BUTTON_VARIANTS,
  size: keyof typeof BUTTON_SIZES = "medium",
) => `${BUTTON} ${BUTTON_SIZES[size]} ${BUTTON_VARIANTS[variant]}`;

/** The place that uses it sets the size: 40 px, or less in dense rows. */
export const ICON_BUTTON =
  "state-layer inline-grid flex-none cursor-pointer place-items-center rounded-full border-0 bg-transparent p-0 text-on-surface-variant no-underline disabled:cursor-default disabled:text-on-surface/38";

/** Filter and suggestion chips. */
export const chip = (isSelected: boolean) =>
  `state-layer inline-flex h-8 max-w-full flex-none cursor-pointer items-center gap-2 rounded-full border border-solid px-3 text-label-large whitespace-nowrap no-underline disabled:cursor-default disabled:opacity-38 ${
    isSelected
      ? "border-transparent bg-secondary-container text-on-secondary-container"
      : "border-outline-variant bg-transparent text-on-surface-variant"
  }`;

/**
 * Several chips: one row to scroll on a phone, up to the sides of the window and with room for the
 * outline of a focused chip. On wider windows they wrap.
 */
export const CHIP_ROW =
  "-mx-4 -my-1.5 flex scrollbar-none items-center gap-2 overflow-x-auto px-4 py-1.5 medium:m-0 medium:flex-wrap medium:overflow-visible medium:p-0";

/** Outlined text fields and selects. The place that uses it sets the size, and `aria-invalid`. */
export const TEXT_FIELD =
  "rounded-sm border border-solid border-outline bg-transparent text-body-medium text-on-surface outline-none placeholder:text-outline focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-38 aria-invalid:border-error aria-invalid:focus:ring-error";

/** Text that is edited in place, and looks like text until then. */
export const INLINE_FIELD =
  "rounded-xs border border-solid border-transparent bg-transparent text-on-surface outline-none placeholder:text-outline hover:border-outline-variant focus:border-primary focus:ring-1 focus:ring-primary aria-invalid:border-error aria-invalid:focus:ring-error";
