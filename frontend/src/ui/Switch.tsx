interface SwitchProps {
  label: string
  checked: boolean
  onChange: () => void
}

export function Switch({ label, checked, onChange }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      className="group flex h-11 items-center gap-2.5 rounded-md px-1 whitespace-nowrap"
    >
      <span className="relative h-6 w-10 rounded-full bg-line transition-colors duration-150 group-aria-checked:bg-square-dark">
        <span className="absolute top-1 left-1 size-4 rounded-full bg-ivory transition-transform duration-150 group-aria-checked:translate-x-4" />
      </span>
      {label}
    </button>
  )
}
