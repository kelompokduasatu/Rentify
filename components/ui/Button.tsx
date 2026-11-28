import React from "react";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost";
  size?: "small" | "medium" | "large";
  isLoading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = "primary",
  size = "medium",
  isLoading = false,
  className = "",
  disabled,
  ...props
}) => {
  const baseStyles =
    "inline-flex items-center justify-center font-semibold transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5B5B] focus-visible:ring-offset-2 disabled:cursor-not-allowed";

  const sizeStyles = {
    small: "h-[44px] px-4 text-sm rounded-lg gap-2",
    medium: "h-[48px] px-6 text-sm md:text-base rounded-lg gap-2",
    large: "h-[56px] px-8 text-base rounded-xl gap-3",
  };

  const variantStyles = {
    primary:
      "bg-[#0F5B5B] text-white hover:bg-[#094444] active:bg-[#094444] disabled:bg-[#D8DFDA] disabled:text-[#71807A] shadow-sm",
    secondary:
      "bg-white text-[#0F5B5B] border border-[#0F5B5B] hover:bg-[#E8F2EF] active:bg-[#E8F2EF] disabled:border-[#D8DFDA] disabled:bg-[#D8DFDA] disabled:text-[#71807A]",
    outline:
      "bg-transparent text-[#172525] border border-[#EBEEEA] hover:bg-[#F7F6F2] hover:border-[#D8DFDA]",
    ghost:
      "bg-transparent text-[#465454] hover:text-[#0F5B5B] hover:bg-[#E8F2EF]",
  };

  return (
    <button
      className={`${baseStyles} ${sizeStyles[size]} ${variantStyles[variant]} ${className}`}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (
        <span className="flex items-center gap-2">
          <svg
            className="animate-spin h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
            />
          </svg>
          Memproses...
        </span>
      ) : (
        children
      )}
    </button>
  );
};
