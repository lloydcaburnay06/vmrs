import { useId, useState } from 'react'
import type { InputHTMLAttributes } from 'react'

type PasswordFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  inputClassName: string
}

function PasswordField({ inputClassName, id, ...props }: PasswordFieldProps) {
  const generatedId = useId()
  const [showPassword, setShowPassword] = useState(false)
  const inputId = id ?? generatedId

  return (
    <div className="relative w-full">
      <input
        {...props}
        className={`${inputClassName} w-full pr-20`}
        id={inputId}
        type={showPassword ? 'text' : 'password'}
      />
      <button
        aria-controls={inputId}
        aria-label={showPassword ? 'Hide password' : 'Show password'}
        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md px-2 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-200/70 hover:text-slate-950"
        onClick={() => setShowPassword((prev) => !prev)}
        type="button"
      >
        {showPassword ? 'Hide' : 'Show'}
      </button>
    </div>
  )
}

export default PasswordField
