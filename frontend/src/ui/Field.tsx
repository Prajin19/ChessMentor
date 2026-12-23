import type { ComponentProps } from 'react'

interface FieldProps extends ComponentProps<'input'> {
  id: string
  label: string
  hint?: string
  error?: string
}

export function Field({ id, label, hint, error, ...input }: FieldProps) {
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name={id}
        aria-invalid={error !== undefined}
        aria-describedby={`${id}-note`}
        className={`mt-1.5 block h-11 w-full rounded-md border bg-canvas px-3 ${error ? 'border-bad' : 'border-line'}`}
        {...input}
      />
      <p id={`${id}-note`} className={`mt-1.5 text-sm empty:hidden ${error ? 'text-bad' : 'text-muted'}`}>
        {error ?? hint}
      </p>
    </div>
  )
}
