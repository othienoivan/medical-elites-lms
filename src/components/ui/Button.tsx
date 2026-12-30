import type {
  ButtonHTMLAttributes,
  ReactNode,
} from "react";
import { twMerge } from "tailwind-merge";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "ghost"
  | "success"
  | "warning"
  | "danger";

export type ButtonSize = "sm" | "md" | "lg";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  loading?: boolean;
};

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "border border-brand-primary bg-brand-primary text-brand-on-primary hover:border-brand-hover hover:bg-brand-hover",

  secondary:
    "border border-brand-secondary bg-brand-secondary text-white hover:border-slate-800 hover:bg-slate-800",

  outline:
    "border border-brand-primary bg-white text-brand-link hover:bg-brand-soft hover:text-brand-link",

  ghost:
    "border border-transparent bg-transparent text-brand-link hover:bg-brand-soft hover:text-brand-link",

  success:
    "border border-green-600 bg-green-600 text-white hover:border-green-700 hover:bg-green-700",

  warning:
    "border border-amber-500 bg-amber-500 text-slate-950 hover:border-amber-600 hover:bg-amber-600",

  danger:
    "border border-red-600 bg-red-600 text-white hover:border-red-700 hover:bg-red-700",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "min-h-9 px-3 py-2 text-sm",
  md: "min-h-11 px-5 py-2.5 text-sm",
  lg: "min-h-12 px-6 py-3 text-base",
};

export default function Button({
  children,
  variant = "primary",
  size = "md",
  fullWidth = false,
  loading = false,
  disabled = false,
  type = "button",
  className = "",
  ...props
}: ButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={twMerge(
        "inline-flex items-center justify-center gap-2",
        "rounded-xl font-semibold",
        "transition-all duration-200",
        "hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 active:shadow-sm",
        "focus-visible:outline-none",
        "focus-visible:ring-2",
        "focus-visible:ring-brand-primary",
        "focus-visible:ring-offset-2",
        "disabled:cursor-not-allowed",
        "disabled:opacity-50",
        variantClasses[variant],
        sizeClasses[size],
        fullWidth ? "w-full" : "",
        className
      )}
      {...props}
    >
      {loading && (
        <span
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent"
          aria-hidden="true"
        />
      )}

      <span className="inline-flex min-w-0 flex-wrap items-center justify-center gap-2">{loading ? "Please wait..." : children}</span>
    </button>
  );
}