import { type ReactNode, useEffect } from 'react'

export type FormModalProps = {
  open: boolean
  title: string
  subtitle?: string
  icon?: ReactNode
  onClose: () => void
  children: ReactNode
  maxWidthClass?: string
  footer?: ReactNode
}

function FormModal({
  open,
  title,
  subtitle,
  icon,
  onClose,
  children,
  maxWidthClass = 'max-w-4xl',
  footer,
}: FormModalProps) {
  // Prevent body scroll when modal is open
  useEffect(() => {
    if (!open) return
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = originalOverflow
    }
  }, [open])

  // Handle Escape key to dismiss
  useEffect(() => {
    if (!open) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  if (!open) {
    return null
  }

  return (
    <div
      aria-labelledby="form-modal-title"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 md:p-6 overflow-hidden"
      role="dialog"
    >
      {/* Frosted Layered Backdrop */}
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm transition-opacity animate-backdrop-in"
        onClick={onClose}
      />

      {/* Elevated Modal Dialog Card */}
      <div
        className={`relative z-10 flex flex-col w-full ${maxWidthClass} max-h-[92vh] sm:max-h-[88vh] rounded-2xl sm:rounded-3xl bg-white shadow-2xl shadow-slate-950/25 border border-slate-200/80 animate-modal-in overflow-hidden`}
        onClick={(event) => event.stopPropagation()}
      >
        {/* Sticky Header */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-white/95 px-5 py-4 sm:px-6 sm:py-4.5 backdrop-blur-xs shrink-0">
          <div className="flex items-center gap-3 pr-4">
            {icon ? (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 border border-teal-100/80 shadow-2xs">
                {icon}
              </div>
            ) : null}
            <div>
              <h3
                className="text-base sm:text-lg font-bold tracking-tight text-slate-900"
                id="form-modal-title"
              >
                {title}
              </h3>
              {subtitle ? (
                <p className="text-xs text-slate-500 mt-0.5">
                  {subtitle}
                </p>
              ) : null}
            </div>
          </div>
          <button
            aria-label="Close dialog"
            className="group flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 active:scale-95 transition-all focus:outline-none focus:ring-2 focus:ring-teal-500/20"
            onClick={onClose}
            type="button"
          >
            <svg
              className="h-4 w-4 transition-transform duration-200 group-hover:scale-110"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                d="M6 18L18 6M6 6l12 12"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
              />
            </svg>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-5 sm:p-6">
          {children}
        </div>

        {/* Optional Modal Footer */}
        {footer ? (
          <div className="border-t border-slate-100 bg-slate-50/80 px-5 py-3.5 sm:px-6 sm:py-4 shrink-0">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  )
}

export default FormModal
