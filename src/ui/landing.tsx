import { useState, useEffect } from 'react'
import { Kanshan } from './kanshan'
import { ZhihuMark } from './zhihuMark'

interface Props {
  onEnter: () => void
}

/** 每张卡片用不同的纯线条 SVG 图案（无填充，仅描边） */
function CardGlyph({ index }: { index: number }) {
  const glyphs = [
    // 天平
    <svg key="balance" viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="20" y1="6" x2="20" y2="34" />
      <line x1="8" y1="10" x2="32" y2="10" />
      <path d="M8 10 C6 14 6 18 8 22 C10 26 14 26 16 22 C18 18 18 14 16 10" />
      <path d="M24 10 C22 14 22 18 24 22 C26 26 30 26 32 22 C34 18 34 14 32 10" />
      <line x1="15" y1="34" x2="25" y2="34" />
    </svg>,
    // 鸽子（简化线稿）
    <svg key="dove" viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 24 C10 18 16 14 22 15 C28 16 32 12 34 8" />
      <path d="M22 15 C24 20 22 26 18 28 C14 30 10 28 8 24" />
      <path d="M18 28 L16 34" />
      <path d="M20 34 L16 34 L14 36" />
      <circle cx="30" cy="12" r="1.5" fill="currentColor" />
    </svg>,
    // 双手（陪伴）
    <svg key="hands" viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 22 C10 18 13 15 16 16 L16 10 C16 9 17 8 18 8 C19 8 20 9 20 10 L20 18" />
      <path d="M20 14 C20 13 21 12 22 12 C23 12 24 13 24 14 L24 18" />
      <path d="M24 15 C24 14 25 13 26 13 C27 13 28 14 28 15 L28 20" />
      <path d="M10 22 L10 28 C10 31 13 34 16 34 L24 34 C27 34 30 31 30 28 L30 20" />
    </svg>,
    // 对话气泡
    <svg key="chat" viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="6" y="8" width="22" height="16" rx="4" />
      <path d="M10 28 L6 34 L16 28" />
      <line x1="11" y1="14" x2="23" y2="14" />
      <line x1="11" y1="18" x2="19" y2="18" />
    </svg>,
    // 树叶（独立/成长）
    <svg key="leaf" viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 34 C20 34 10 28 10 18 C10 12 14 8 20 8 C26 8 30 12 30 18 C30 28 20 34 20 34Z" />
      <line x1="20" y1="34" x2="20" y2="16" />
      <path d="M20 22 L14 16" />
      <path d="M20 26 L26 20" />
    </svg>,
    // 闪电（责任/能量）
    <svg key="bolt" viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="24,6 14,22 20,22 16,34 26,18 20,18 24,6" />
    </svg>,
  ]
  return <div className="h-10 w-10 text-gold-400/60">{glyphs[index]}</div>
}

const CARD_NAMES = ['信任', '自由', '陪伴', '坦诚', '独立', '责任']

export function LandingPage({ onEnter }: Props) {
  const [pressed, setPressed] = useState(false)
  const [leaving, setLeaving] = useState(false)

  function handleEnter() {
    if (pressed) return
    setPressed(true)
    setLeaving(true)
  }

  useEffect(() => {
    if (leaving) {
      const t = setTimeout(onEnter, 480)
      return () => clearTimeout(t)
    }
  }, [leaving, onEnter])

  return (
    <div
      className={`relative flex min-h-screen w-full flex-col items-center justify-between overflow-hidden select-none transition-opacity duration-500 ${leaving ? 'opacity-0' : 'opacity-100'}`}
      style={{ background: 'radial-gradient(ellipse 120% 80% at 50% -10%, #5e1620 0%, #3a0d14 55%, #1e060a 100%)' }}
    >
      {/* 背景装饰卡片 —— 低透明度 + 纯线条图案 */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {CARD_NAMES.map((name, i) => {
          const angle = -28 + i * 11.2
          const tx = -140 + i * 56
          const ty = i % 2 === 0 ? -14 : 10
          return (
            <div
              key={name}
              className="absolute left-1/2 top-[36%] h-28 w-20 rounded-2xl border border-gold-600/15 bg-gradient-to-b from-wine-700/18 to-wine-900/22 shadow-xl shadow-wine-950/30"
              style={{
                transform: `translateX(calc(-50% + ${tx}px)) translateY(${ty}px) rotate(${angle}deg)`,
                transformOrigin: 'bottom center',
              }}
            >
              <div className="flex h-full flex-col items-center justify-center gap-2">
                <CardGlyph index={i} />
                <span className="font-serif text-xs text-cream-200/30">{name}</span>
              </div>
            </div>
          )
        })}
      </div>

      {/* 顶部分隔线装饰 */}
      <div className="z-10 mt-12 flex w-full flex-col items-center gap-2 px-6">
        <div className="flex items-center gap-3 text-gold-500/40">
          <div className="h-px flex-1 bg-gradient-to-r from-transparent to-gold-500/30" />
          <span className="text-xs tracking-[0.4em]">SHOW YOUR CARDS</span>
          <div className="h-px flex-1 bg-gradient-to-l from-transparent to-gold-500/30" />
        </div>
      </div>

      {/* 主标题区域 */}
      <div className="z-10 flex flex-col items-center gap-5 px-8 text-center">
        <h1
          className="font-serif text-[min(22vw,9rem)] leading-none tracking-[0.18em] text-gold-400"
          style={{ textShadow: '0 0 60px rgba(212,175,55,0.4), 0 2px 4px rgba(0,0,0,0.6)' }}
        >
          摊牌
        </h1>

        <div className="-mt-2 flex items-center gap-3 text-cream-100/85">
          <span className="h-px w-8 bg-gold-500/35" />
          <span className="font-serif text-lg tracking-[0.35em] sm:text-xl">知乎观点局</span>
          <span className="h-px w-8 bg-gold-500/35" />
        </div>

        <p className="max-w-[22rem] font-serif text-base leading-8 tracking-wide text-cream-100/80 sm:text-lg">
          一道知乎问题，<br />
          一场朋友之间的摊牌。
        </p>
        <p className="max-w-xs text-xs leading-5 text-cream-200/50">从真实回答中的冲突开始，把抽象观点放进现实取舍。</p>
      </div>

      {/* 进入按钮 */}
      <div className="z-10 mb-16 flex flex-col items-center gap-4 px-6">
        <button
          onClick={handleEnter}
          className={`
            group relative overflow-hidden rounded-2xl border border-gold-500/60
            bg-gradient-to-b from-gold-400 to-gold-600
            px-14 py-4 font-serif text-xl text-wine-950 shadow-2xl shadow-gold-900/40
            transition-all duration-300 active:scale-95 no-select
            ${pressed ? 'scale-95 opacity-60' : 'hover:from-gold-300 hover:shadow-gold-500/30'}
          `}
          style={{ boxShadow: '0 0 40px rgba(212,175,55,0.25), 0 4px 20px rgba(0,0,0,0.4)' }}
        >
          <span className="relative z-10 tracking-widest">开始游戏</span>
          <div className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-cream-50/20 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
        </button>
        <p className="text-xs tracking-widest text-cream-300/40">TAP TO START</p>
        <ZhihuMark label="开放平台内容能力" className="opacity-85" />
      </div>

      {/* 底部装饰 */}
      <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-32 bg-gradient-to-t from-wine-900/80 to-transparent" />
      <div className="absolute bottom-3 right-2 z-20 flex flex-col items-center sm:bottom-5 sm:right-6">
        <span className="mb-[-10px] rounded-full border border-cream-300/20 bg-wine-950/80 px-2.5 py-1 text-[10px] text-cream-100/70 shadow-lg backdrop-blur">刘看山来啦</span>
        <Kanshan mood="hello" size={118} className="opacity-100" />
      </div>
    </div>
  )
}
