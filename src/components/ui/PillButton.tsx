'use client';

import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type PillButtonVariant = 'primary' | 'secondary' | 'ghost';
export type PillButtonSize = 'sm' | 'md' | 'lg';

export interface PillButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: PillButtonVariant;
  size?: PillButtonSize;
  children: ReactNode;
}

const VARIANT_STYLES: Record<PillButtonVariant, string> = {
  primary:
    'bg-[#0A0A0A] text-[#FFFFFF] border border-[#0A0A0A] hover:bg-[#1F1F1F] active:scale-[0.985]',
  secondary:
    'bg-[#F6F6F6] text-[#0A0A0A] border border-[#EEEEEE] hover:bg-[#EDEDED] hover:border-[#DCDCDC] active:scale-[0.985]',
  ghost:
    'bg-transparent text-[#6B6B6B] border border-transparent hover:text-[#0A0A0A] hover:bg-[#F6F6F6]',
};

const SIZE_STYLES: Record<PillButtonSize, string> = {
  sm: 'h-9 px-4 text-xs font-semibold tracking-tight',
  md: 'h-11 px-5 text-sm font-semibold tracking-tight',
  lg: 'h-12 px-6 text-sm font-semibold tracking-tight md:h-[50px] md:px-7 md:text-[15px]',
};

export function PillButton({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  children,
  ...rest
}: PillButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-full transition-all duration-500 ease-[cubic-bezier(0.65,0,0.35,1)] select-none disabled:cursor-not-allowed disabled:opacity-45 ${VARIANT_STYLES[variant]} ${SIZE_STYLES[size]} ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
}
