import type { ComponentProps } from 'react'

const base =
  'inline-flex h-11 items-center justify-center whitespace-nowrap rounded-md transition-colors duration-150 ' +
  'disabled:cursor-not-allowed disabled:opacity-40'

const variants = {
  primary: 'bg-ivory px-4 font-semibold text-canvas hover:not-disabled:bg-square-light',
  solid: 'bg-raised px-3 hover:not-disabled:bg-line',
  quiet: 'px-3 text-muted hover:not-disabled:bg-raised hover:not-disabled:text-ivory',
  danger: 'bg-raised px-3 text-bad hover:not-disabled:bg-line',
}

type Variant = keyof typeof variants

/** For links that should look like buttons. */
export const buttonClass = (variant: Variant) => `${base} ${variants[variant]}`

interface ButtonProps extends ComponentProps<'button'> {
  variant?: Variant
}

export function Button({ variant = 'solid', className = '', ...props }: ButtonProps) {
  return <button type="button" className={`${buttonClass(variant)} ${className}`} {...props} />
}
