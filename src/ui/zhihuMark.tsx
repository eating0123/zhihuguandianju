import { cx } from './components'

export function ZhihuMark({ label = '真实观点来源', className }: { label?: string; className?: string }) {
  return (
    <span className={cx('inline-flex items-center overflow-hidden rounded-full border border-[#1772f6]/35 bg-[#1772f6]/[0.08] text-[11px] leading-none', className)}>
      <span className="bg-[#1772f6] px-2 py-1.5 font-semibold tracking-wide text-white">知乎</span>
      <span className="px-2 py-1.5 text-[#8abaff]">{label}</span>
    </span>
  )
}
