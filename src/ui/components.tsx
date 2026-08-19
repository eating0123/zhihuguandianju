import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import QRCode from 'qrcode'

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ')
}

export function Button({
  children,
  onClick,
  disabled,
  variant = 'primary',
  className,
  type = 'button',
}: {
  children: ReactNode
  onClick?: () => void
  disabled?: boolean
  variant?: 'primary' | 'ghost' | 'gold'
  className?: string
  type?: 'button' | 'submit'
}) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-base font-medium transition active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none no-select focus:outline-none focus:ring-2 focus:ring-gold-400/50'
  const styles = {
    primary: 'bg-gradient-to-b from-wine-500 to-wine-700 text-cream-50 hover:from-wine-400 shadow-lg shadow-wine-950/40',
    ghost: 'border border-cream-300/30 bg-cream-100/[0.03] text-cream-100 hover:bg-cream-100/10',
    gold: 'bg-gradient-to-b from-gold-400 to-gold-600 text-wine-950 hover:from-gold-300 shadow-lg shadow-gold-900/20',
  }[variant]
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={cx(base, styles, className)}>
      {children}
    </button>
  )
}

type CardVariant = 'idle' | 'select' | 'selected' | 'locked' | 'back' | 'small' | 'timeline'

export function ValueCard({
  name,
  glyph: _glyph,
  variant = 'idle',
  onClick,
  disabled,
  sub,
}: {
  name: string
  glyph: string
  variant?: CardVariant
  onClick?: () => void
  disabled?: boolean
  sub?: string
}) {
  const interactive = !!onClick && !disabled
  const isSmall = variant === 'small' || variant === 'timeline'
  const wrap = cx(
    'relative rounded-2xl border text-center select-none transition-all duration-300',
    isSmall ? 'p-2' : 'flex flex-col items-center justify-center p-3 sm:p-4',
    variant === 'back' &&
      'bg-gradient-to-br from-wine-700 to-wine-900 border-gold-600/40 flex items-center justify-center',
    variant === 'idle' && 'bg-wine-800/60 border-cream-300/20',
    variant === 'select' && 'bg-wine-800/70 border-cream-300/30 hover:border-gold-400 hover:-translate-y-1 cursor-pointer',
    variant === 'selected' && 'bg-wine-600 border-gold-400 shadow-lg shadow-gold-600/20 -translate-y-1 cursor-pointer',
    variant === 'locked' && 'bg-wine-900 border-gold-600/50',
    variant === 'timeline' && 'bg-cream-100/5 border-cream-300/15 opacity-70',
    interactive && 'cursor-pointer',
    disabled && 'opacity-40 pointer-events-none',
  )

  if (variant === 'back') {
    return (
      <div className={wrap} onClick={onClick}>
        <span className="text-gold-400/70 text-3xl font-serif">?</span>
      </div>
    )
  }

  if (isSmall) {
    return (
      <div className={wrap} onClick={interactive ? onClick : undefined}>
        <div className={cx('font-serif text-cream-50 leading-snug', 'text-xs')}>
          {name}
        </div>
        {sub && <div className="mt-1 text-[10px] leading-snug text-cream-200/70">{sub}</div>}
      </div>
    )
  }

  // 标准牌：竖版卡片，顶部细线装饰 + 居中名称文字
  return (
    <div
      className={cx(wrap, 'min-h-[88px] sm:min-h-[100px]')}
      onClick={interactive ? onClick : undefined}
    >
      {/* 顶部金色细线装饰 */}
      <div className="mb-2 flex items-center justify-center gap-1 opacity-50">
        <div className="h-px w-4 bg-gold-500/70" />
        <div className="h-1 w-1 rounded-full bg-gold-500/70" />
        <div className="h-px w-4 bg-gold-500/70" />
      </div>
      <div className={cx(
        'font-serif leading-tight tracking-wide text-gold-400',
        name.length <= 2 ? 'text-xl sm:text-2xl' : name.length <= 4 ? 'text-lg sm:text-xl' : 'text-base sm:text-lg',
      )}>
        {name}
      </div>
      {sub && <div className="mt-1.5 px-1 text-[11px] leading-snug text-cream-200/70">{sub}</div>}
    </div>
  )
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cx(
        'rounded-[1.75rem] border border-cream-300/15 bg-wine-950/45 p-4 shadow-2xl shadow-wine-950/30 backdrop-blur-md sm:p-6',
        className,
      )}
    >
      {children}
    </div>
  )
}

export function Tag({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cx('inline-flex items-center rounded-full border border-gold-500/40 bg-gold-500/10 px-3 py-1 text-xs text-gold-400', className)}>
      {children}
    </span>
  )
}

export function QRCodeView({ value, size = 180 }: { value: string; size?: number }) {
  const [dataUrl, setDataUrl] = useState<string>('')
  useEffect(() => {
    let alive = true
    QRCode.toDataURL(value, {
      width: size,
      margin: 1,
      color: { dark: '#3a0d14', light: '#fbf7f0' },
    })
      .then((u) => alive && setDataUrl(u))
      .catch(() => alive && setDataUrl(''))
    return () => {
      alive = false
    }
  }, [value, size])
  if (!dataUrl) return <div className="h-44 w-44 animate-pulse-soft rounded-xl bg-cream-100/10" />
  return <img src={dataUrl} alt="二维码" width={size} height={size} className="rounded-xl" />
}

/** 长按显示（用于单设备私密手牌） */
export function useLongPress(onLongPress: () => void, ms = 600) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const fired = useRef(false)
  const clear = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }, [])
  const start = useCallback(() => {
    fired.current = false
    timer.current = setTimeout(() => {
      fired.current = true
      onLongPress()
    }, ms)
  }, [onLongPress, ms])
  useEffect(() => clear, [clear])
  return {
    onTouchStart: start,
    onTouchEnd: clear,
    onTouchMove: clear,
    onMouseDown: start,
    onMouseUp: clear,
    onMouseLeave: clear,
  }
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center gap-3 py-10 text-cream-200/70">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-cream-300/30 border-t-gold-400" />
      {label && <p className="text-sm">{label}</p>}
    </div>
  )
}
