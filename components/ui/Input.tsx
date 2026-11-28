import React from "react";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, helperText, error, leftIcon, rightIcon, className = "", id, ...props }, ref) => {
    const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);

    const messageId = inputId && (error || helperText) ? `${inputId}-message` : undefined;

    return (
      <div className="flex flex-col gap-1.5 w-full">
        {label && (
          <label
            htmlFor={inputId}
            className="text-sm font-medium text-[#172525] flex justify-between"
          >
            <span>{label}</span>
          </label>
        )}
        <div className="relative flex items-center">
          {leftIcon && (
            <div className="absolute left-3.5 text-[#465454] pointer-events-none">
              {leftIcon}
            </div>
          )}
          <input
            id={inputId}
            ref={ref}
            aria-describedby={messageId}
            aria-invalid={error ? true : undefined}
            className={`w-full h-[48px] rounded-lg border bg-white px-4 text-base text-[#172525] placeholder:text-[#71807A] transition-all duration-150 outline-none
              ${leftIcon ? "pl-11" : ""}
              ${rightIcon ? "pr-11" : ""}
              ${
                error
                  ? "border-[#C95C54] focus:border-[#C95C54] focus:ring-2 focus:ring-[#C95C54]/15"
                  : "border-[#84928D] hover:border-[#465454] focus:border-[#0F5B5B] focus:ring-2 focus:ring-[#0F5B5B]/15"
              }
              disabled:bg-[#EBEEEA] disabled:text-[#71807A] disabled:cursor-not-allowed
              ${className}`}
            {...props}
          />
          {rightIcon && (
            <div className="absolute right-3.5 text-[#465454]">
              {rightIcon}
            </div>
          )}
        </div>
        {error ? (
          <p id={messageId} className="text-xs text-[#A33D36] flex items-center gap-1 mt-0.5">
            <svg className="w-3.5 h-3.5 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            {error}
          </p>
        ) : helperText ? (
          <p id={messageId} className="text-xs text-[#465454] mt-0.5">{helperText}</p>
        ) : null}
      </div>
    );
  }
);

Input.displayName = "Input";
