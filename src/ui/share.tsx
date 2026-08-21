import { useEffect, useRef, useState } from 'react'
import { useGame } from '../store/gameStore'
import type { GameState, Player, GameRound } from '../domain/types'
import { groupStats, displayRounds } from '../domain/engine'
import { getCardName, VALUE_BY_ID } from '../domain/values'
import { relationLabel } from '../domain/relations'
import { primaryConflict, topicPackById } from '../domain/topicPacks'
import { generateSummary } from '../ai/aiService'
import QRCode from 'qrcode'
import { Button, Panel, Tag } from './components'
import { Kanshan } from './kanshan'
import { ZhihuMark } from './zhihuMark'

const W = 1080
const H = 1440
const SHARE_URL = typeof window !== 'undefined' ? `${window.location.origin}/` : 'https://tandao.example/'
const TAGLINE = '一道知乎问题，一场朋友之间的摊牌。'

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function drawTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  name: string,
  _glyph: string,
  opts: { emphasize?: boolean; label?: string } = {},
) {
  ctx.save()
  // 卡片背景
  ctx.fillStyle = opts.emphasize ? '#5e1620' : '#3a0d14'
  roundRect(ctx, x, y, w, h, 28)
  ctx.fill()
  ctx.lineWidth = 3
  ctx.strokeStyle = opts.emphasize ? 'rgba(201,162,75,0.9)' : 'rgba(221,202,169,0.35)'
  roundRect(ctx, x, y, w, h, 28)
  ctx.stroke()

  const cx0 = x + w / 2

  // 顶部细线 + 小圆点装饰
  const lineW = opts.emphasize ? 72 : 48
  const dotR = opts.emphasize ? 5 : 3
  const decorY = y + h * 0.26
  ctx.strokeStyle = 'rgba(201,162,75,0.55)'
  ctx.lineWidth = opts.emphasize ? 2 : 1.5
  ctx.beginPath()
  ctx.moveTo(cx0 - lineW / 2, decorY)
  ctx.lineTo(cx0 - dotR * 2, decorY)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(cx0 + dotR * 2, decorY)
  ctx.lineTo(cx0 + lineW / 2, decorY)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(cx0, decorY, dotR, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(201,162,75,0.55)'
  ctx.fill()

  // 名称文字（居中，自适应字号）
  const nameFontSize = opts.emphasize
    ? (name.length <= 2 ? 80 : name.length <= 4 ? 68 : 54)
    : (name.length <= 2 ? 52 : name.length <= 4 ? 44 : 36)
  ctx.fillStyle = '#d9b772'
  ctx.font = `${nameFontSize}px "Noto Serif SC", serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const nameY = opts.label ? y + h * 0.56 : y + h * 0.60
  ctx.fillText(name, cx0, nameY)

  if (opts.label) {
    ctx.fillStyle = 'rgba(245,238,226,0.6)'
    ctx.font = '24px "Noto Serif SC", serif'
    ctx.fillText(opts.label, cx0, y + h * 0.82)
  }
  ctx.restore()
}

function drawChips(ctx: CanvasRenderingContext2D, x: number, y: number, names: string[], maxW: number) {
  ctx.save()
  ctx.font = '28px "Noto Serif SC", serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  let cx = x
  let cy = y
  const padX = 22
  const h = 56
  for (const n of names) {
    const w = ctx.measureText(n).width + padX * 2
    if (cx + w > x + maxW && cx > x) {
      cx = x
      cy += h + 16
    }
    ctx.fillStyle = 'rgba(245,238,226,0.08)'
    roundRect(ctx, cx, cy, w, h, 28)
    ctx.fill()
    ctx.strokeStyle = 'rgba(221,202,169,0.25)'
    ctx.lineWidth = 1.5
    roundRect(ctx, cx, cy, w, h, 28)
    ctx.stroke()
    ctx.fillStyle = '#ddcaa9'
    ctx.fillText(n, cx + padX, cy + h / 2)
    cx += w + 16
  }
  ctx.restore()
}

function background(ctx: CanvasRenderingContext2D) {
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, '#4a1119')
  g.addColorStop(0.5, '#3a0d14')
  g.addColorStop(1, '#2a090f')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
}

export async function buildPersonalCanvas(state: GameState, player: Player): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  background(ctx)
  const finalCards = player.hand.slice(0, 2)
  const m = 80
  // title
  ctx.fillStyle = '#d9b772'
  ctx.font = '92px "Noto Serif SC", serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('摊牌', W / 2, 130)
  ctx.fillStyle = 'rgba(245,238,226,0.7)'
  ctx.font = '28px "Noto Serif SC", serif'
  ctx.fillText('知乎观点局', W / 2, 198)
  ctx.font = '24px "Noto Serif SC", serif'
  ctx.fillText(`${relationLabel(state.relation)} · ${state.players.length} 人${state.demo ? ' · 极速演示' : ''}`, W / 2, 238)
  ctx.fillStyle = '#f5eee2'
  ctx.font = '44px "Noto Serif SC", serif'
  ctx.fillText(`${player.name} 的摊牌卡`, W / 2, 298)

  // two final cards (visual center)
  const cardW = 360
  const cardH = 480
  const gap = 60
  const totalW = cardW * 2 + gap
  const startX = (W - totalW) / 2
  const cy = 360
  finalCards.forEach((id, i) => {
    const c = VALUE_BY_ID[id]
    drawTile(ctx, startX + i * (cardW + gap), cy, cardW, cardH, c.name, c.glyph, { emphasize: true })
  })

  // discarded timeline
  ctx.fillStyle = 'rgba(245,238,226,0.65)'
  ctx.font = '30px "Noto Serif SC", serif'
  ctx.textAlign = 'left'
  ctx.fillText('我放下的牌', m, cy + cardH + 70)
  drawChips(ctx, m, cy + cardH + 100, player.discarded.map(getCardName), W - m * 2)

  // fixed format line
  const a = finalCards[0] ? getCardName(finalCards[0]) : '？'
  const b = finalCards[1] ? getCardName(finalCards[1]) : '？'
  ctx.fillStyle = '#f5eee2'
  ctx.font = '36px "Noto Serif SC", serif'
  ctx.textAlign = 'center'
  wrapCenter(ctx, `面对${state.demo ? '这次' : '四次'}取舍，我最后留下了「${a}」和「${b}」。`, W / 2, 1080, W - m * 2, 46)

  // tagline
  ctx.fillStyle = 'rgba(245,238,226,0.7)'
  ctx.font = '28px "Noto Serif SC", serif'
  ctx.fillText(TAGLINE, W / 2, 1180)

  // footer QR + brand
  const qr = await QRCode.toDataURL(SHARE_URL, { width: 200, margin: 1, color: { dark: '#3a0d14', light: '#fbf7f0' } })
  const img = await loadImage(qr)
  ctx.drawImage(img, m, H - 230, 150, 150)
  ctx.fillStyle = '#d9b772'
  ctx.font = '40px "Noto Serif SC", serif'
  ctx.textAlign = 'left'
  ctx.fillText('摊牌', m + 180, H - 160)
  ctx.fillStyle = 'rgba(245,238,226,0.6)'
  ctx.font = '24px "Noto Serif SC", serif'
  ctx.fillText('tandao · 价值取舍游戏', m + 180, H - 115)

  return canvas
}

export async function buildGroupCanvas(state: GameState): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  background(ctx)
  const stats = groupStats(state)
  const m = 80
  ctx.fillStyle = '#d9b772'
  ctx.font = '92px "Noto Serif SC", serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('摊牌', W / 2, 130)
  ctx.fillStyle = 'rgba(245,238,226,0.7)'
  ctx.font = '28px "Noto Serif SC", serif'
  ctx.fillText('知乎观点局', W / 2, 198)
  ctx.font = '24px "Noto Serif SC", serif'
  ctx.fillText(`${relationLabel(state.relation)} · ${state.players.length} 人 群体卡（匿名）`, W / 2, 238)

  // most retained value as center
  const top = stats.mostRetained[0] ? getCardName(stats.mostRetained[0]) : null
  const early = stats.mostEarlyDiscarded[0] ? getCardName(stats.mostEarlyDiscarded[0]) : null
  const cardW = 420
  const cardH = 520
  if (top) {
    const c = VALUE_BY_ID[stats.mostRetained[0]]
    drawTile(ctx, (W - cardW) / 2, 320, cardW, cardH, c.name, c.glyph, { emphasize: true, label: '群体最常共同留下' })
  }

  ctx.fillStyle = 'rgba(245,238,226,0.7)'
  ctx.font = '34px "Noto Serif SC", serif'
  ctx.textAlign = 'center'
  if (early) ctx.fillText(`最早常被放下的：${early}`, W / 2, 920)
  else ctx.fillText('本轮没有特别早早被放下的价值', W / 2, 920)

  ctx.fillStyle = 'rgba(245,238,226,0.55)'
  ctx.font = '26px "Noto Serif SC", serif'
  const summary = `这局里，大家从六张价值出发，最后各自留下两张。没有谁对谁错，只是把“舍什么、留什么”摊开来。`
  wrapCenter(ctx, summary, W / 2, 1020, W - m * 2, 40)

  ctx.fillStyle = 'rgba(245,238,226,0.7)'
  ctx.font = '28px "Noto Serif SC", serif'
  ctx.fillText(TAGLINE, W / 2, 1180)

  const qr = await QRCode.toDataURL(SHARE_URL, { width: 200, margin: 1, color: { dark: '#3a0d14', light: '#fbf7f0' } })
  const img = await loadImage(qr)
  ctx.drawImage(img, m, H - 230, 150, 150)
  ctx.fillStyle = '#d9b772'
  ctx.font = '40px "Noto Serif SC", serif'
  ctx.textAlign = 'left'
  ctx.fillText('摊牌', m + 180, H - 160)
  ctx.fillStyle = 'rgba(245,238,226,0.6)'
  ctx.font = '24px "Noto Serif SC", serif'
  ctx.fillText('tandao · 价值取舍游戏', m + 180, H - 115)
  return canvas
}

function wrapCenter(ctx: CanvasRenderingContext2D, text: string, cx: number, y: number, maxW: number, lineH: number) {
  const chars = [...text]
  let line = ''
  const lines: string[] = []
  for (const ch of chars) {
    if (ctx.measureText(line + ch).width > maxW && line) {
      lines.push(line)
      line = ch
    } else {
      line += ch
    }
  }
  if (line) lines.push(line)
  const startY = y - ((lines.length - 1) * lineH) / 2
  lines.forEach((l, i) => ctx.fillText(l, cx, startY + i * lineH))
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png'))
}

async function shareCanvas(canvas: HTMLCanvasElement, text: string): Promise<'shared' | 'downloaded' | 'copied'> {
  const blob = await canvasToBlob(canvas)
  const file = new File([blob], 'tandao.png', { type: 'image/png' })
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean; share?: (d: { files: File[]; text?: string }) => Promise<void> }
  if (nav.share && nav.canShare && nav.canShare({ files: [file] })) {
    try {
      await nav.share({ files: [file], text })
      return 'shared'
    } catch {
      /* 用户取消，回退下载 */
    }
  }
  await downloadCanvas(canvas, 'tandao.png')
  return 'downloaded'
}

function downloadCanvas(canvas: HTMLCanvasElement, filename: string) {
  const a = document.createElement('a')
  a.href = canvas.toDataURL('image/png')
  a.download = filename
  a.click()
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    /* ignore */
  }
}

// ---- 结果页 ----
export function FinalResult() {
  const { state, reset } = useGame()
  const [summary, setSummary] = useState('')
  const [summaryLoading, setSummaryLoading] = useState(true)
  const [poster, setPoster] = useState<{ kind: 'personal' | 'group'; canvas: HTMLCanvasElement; text: string } | null>(null)
  const [status, setStatus] = useState('')

  useEffect(() => {
    if (!state) return
    let alive = true
    generateSummary(state).then((s) => {
      if (alive) {
        setSummary(s)
        setSummaryLoading(false)
      }
    })
    return () => {
      alive = false
    }
  }, [state])

  if (!state) return null
  const cur = state
  const rounds = displayRounds(cur)
  const stats = groupStats(cur)
  const topicPack = cur.topicPack ?? topicPackById(cur.topicPackId)

  function openPersonal(p: Player) {
    buildPersonalCanvas(cur, p).then((canvas) => {
      const a = p.hand[0] ? getCardName(p.hand[0]) : '？'
      const b = p.hand[1] ? getCardName(p.hand[1]) : '？'
      setPoster({ kind: 'personal', canvas, text: `我在《摊牌·知乎观点局》里最后留下了「${a}」和「${b}」。如果是你，会留下什么？` })
    })
  }
  function openGroup() {
    buildGroupCanvas(cur).then((canvas) =>
      setPoster({ kind: 'group', canvas, text: `我们在一局《摊牌·知乎观点局》里，最常一起留下的是「${stats.mostRetained[0] ? getCardName(stats.mostRetained[0]) : '各自不同'}」。如果是你，会怎么选？` }),
    )
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6 animate-fade-in">
      <header className="mb-5 text-center">
        <Tag>{state.demo ? '极速演示 · 结果' : '最终结果'}</Tag>
        <h1 className="mt-3 font-serif text-4xl tracking-widest text-gold-400">摊牌</h1>
        <p className="mt-1 text-xs tracking-[0.24em] text-cream-200/55">知乎观点局</p>
        <ZhihuMark label="真实观点回看" className="mt-2" />
        {state.topicTitle && <p className="mx-auto mt-3 max-w-lg font-serif text-base text-cream-50/90">{state.topicTitle}</p>}
        <p className="mt-1 text-sm text-cream-200/70">
          {relationLabel(state.relation)}
          {state.customNote ? ` · ${state.customNote}` : ''} · {state.players.length} 人
          {state.demo && ' · 仅完成 1 轮实时，其余为演示数据'}
        </p>
        <Kanshan mood="idle" size={62} className="mx-auto mt-1 opacity-90" />
      </header>

      <div className="space-y-4">
        {state.players.map((p) => (
          <PlayerResult key={p.id} player={p} rounds={rounds} demoRounds={state.demoRounds ?? []} />
        ))}
      </div>

      {cur.demoRounds && cur.demoRounds.length > 0 && (
        <Panel className="mt-5 space-y-3 border border-dashed border-gold-500/30">
          <h2 className="font-serif text-lg text-gold-400">演示数据 · 仅用于展示完整四轮流程</h2>
          {cur.demoRounds.map((r) => (
            <div key={r.roundNumber} className="text-sm">
              <p className="text-cream-100/90">
                第 {r.roundNumber} 轮「{r.event.title}」
              </p>
              <p className="text-xs text-cream-200/60">
                {r.sacrifices
                  .map((sc) => `${cur.players.find((p) => p.id === sc.playerId)?.name} → ${getCardName(sc.cardId)}`)
                  .join('，')}
              </p>
            </div>
          ))}
        </Panel>
      )}

      <Panel className="mt-5 space-y-2">
        <h2 className="font-serif text-xl text-gold-400">群体一览（不评判、不诊断）</h2>
        <p className="text-sm text-cream-100/90">
          最常共同保留：{stats.mostRetained.length ? stats.mostRetained.map(getCardName).join('、') : '各自不同'}
        </p>
        <p className="text-sm text-cream-100/90">
          最早常被放下：{stats.mostEarlyDiscarded.length ? stats.mostEarlyDiscarded.map(getCardName).join('、') : '无明显集中'}
        </p>
        <p className="text-sm text-cream-100/90">
          差异最大：{stats.mostDifferentiated ? getCardName(stats.mostDifferentiated) : '无明显差异'}
        </p>
        {summaryLoading ? (
          <div className="mt-2 space-y-2">
            <div className="h-4 w-full animate-pulse-soft rounded-full bg-cream-300/15" />
            <div className="h-4 w-5/6 animate-pulse-soft rounded-full bg-cream-300/10" />
            <div className="h-4 w-4/6 animate-pulse-soft rounded-full bg-cream-300/8" />
          </div>
        ) : (
          <p className="mt-2 leading-relaxed text-cream-200/80">{summary}</p>
        )}
      </Panel>

      {topicPack && (
        <Panel className="mt-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] text-cream-200/45"><span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-[#1772f6]" />反向阅读</p>
              <h2 className="mt-1 font-serif text-xl text-gold-400">换个角度，再看一种答案</h2>
            </div>
            <Tag>{topicPack.sourceMode === 'cached' ? '本地演示' : '知乎真实来源'}</Tag>
          </div>
          <div className="rounded-2xl border border-cream-300/15 bg-cream-100/[0.025] p-4">
            <p className="font-serif text-base text-cream-50">{topicPack.stanceClusters[1]?.label ?? '另一种值得理解的立场'}</p>
            <p className="mt-2 text-sm leading-6 text-cream-200/70">{topicPack.stanceClusters[1]?.summary}</p>
            <p className="mt-3 text-xs leading-5 text-cream-200/50">
              推荐理由：本局围绕“{primaryConflict(topicPack)}”展开。这一角度与多数人的最终取舍形成补充，但不判断哪一种选择更正确。
            </p>
          </div>
          {topicPack.sources.length > 0 ? (
            <div className="space-y-2 border-t border-cream-300/10 pt-3">
              <p className="text-xs text-cream-200/50">本局真实来源</p>
              {topicPack.sources.slice(0, 3).map((source) => (
                <a
                  key={source.contentId}
                  href={source.url}
                  target="_blank"
                  rel="noreferrer"
                  className="block rounded-xl border border-cream-300/10 bg-cream-100/[0.025] p-3 transition hover:border-[#1772f6]/50"
                >
                  <p className="text-sm leading-5 text-cream-100/90">{source.title}</p>
                  <p className="mt-1 text-[11px] text-cream-200/45">
                    {source.authorName}{source.authorBadgeText ? ` · ${source.authorBadgeText}` : ''} · {source.voteUpCount} 赞同
                  </p>
                </a>
              ))}
              <p className="text-[11px] leading-5 text-cream-200/40">
                来源由知乎开放平台返回；观点摘要{topicPack.analysisMode === 'zhida' ? '由知乎直答整理' : '暂用本地安全模板整理'}，不代表知乎官方立场。
              </p>
            </div>
          ) : (
            <p className="text-xs leading-5 text-cream-200/45">
              本局使用明确标注的本地演示题包，不展示虚构的作者、互动数或原文链接。
            </p>
          )}
        </Panel>
      )}

      <Panel className="mt-5 flex flex-wrap gap-2">
        {state.players.map((p) => (
          <Button key={p.id} variant="ghost" onClick={() => openPersonal(p)}>
            生成 {p.name} 的摊牌卡
          </Button>
        ))}
        <Button variant="gold" onClick={openGroup}>
          生成本局群体卡
        </Button>
        <Button
          variant="ghost"
          onClick={async () => {
            if (navigator.share) {
              try {
                await navigator.share({ title: '摊牌·知乎观点局', text: TAGLINE, url: SHARE_URL })
                return
              } catch {
                /* 用户取消 */
              }
            }
            await copyText(`我在玩《摊牌·知乎观点局》——${TAGLINE}${SHARE_URL}`)
            setStatus('分享链接已复制')
          }}
        >
          分享
        </Button>
        <Button variant="ghost" onClick={reset}>
          再开一局
        </Button>
      </Panel>

      {poster && (
        <PosterPreview
          poster={poster}
          status={status}
          setStatus={setStatus}
          onClose={() => setPoster(null)}
        />
      )}
    </div>
  )
}

function PlayerResult({
  player,
  rounds,
  demoRounds,
}: {
  player: Player
  rounds: GameRound[]
  demoRounds: GameRound[]
}) {
  const focusRounds = [...rounds, ...demoRounds].filter((r) => r.focusPlayerId === player.id)
  return (
    <Panel>
      <div className="flex items-center justify-between">
        <h2 className="font-serif text-2xl text-gold-400">{player.name}</h2>
        <div className="flex gap-2">
          {player.hand.map((id) => (
            <ValueCardMini key={id} name={getCardName(id)} />
          ))}
        </div>
      </div>
      <p className="mt-3 text-xs text-cream-200/60">四轮取舍时间线（放弃 → 留下）：</p>
      <div className="mt-1 flex flex-wrap gap-2">
        {player.discarded.map((id, i) => (
          <span key={i} className="rounded-lg border border-cream-300/15 bg-cream-100/5 px-2 py-1 text-xs text-cream-200/80">
            {getCardName(id)}
          </span>
        ))}
        <span className="px-1 py-1 text-cream-200/50">→</span>
        {player.hand.map((id) => (
          <span key={id} className="rounded-lg border border-gold-500/40 bg-gold-500/10 px-2 py-1 text-xs text-gold-300">
            {getCardName(id)}
          </span>
        ))}
      </div>
      {focusRounds.length > 0 && (
        <div className="mt-3 space-y-1">
          <p className="text-xs text-cream-200/60">作为焦点玩家时，其他人的预测：</p>
          {focusRounds.map((r) => {
            const preds = r.predictions.filter((pr) => pr.targetId === player.id)
            const real = r.sacrifices.find((s) => s.playerId === player.id)
            return (
              <p key={r.roundNumber} className="text-xs text-cream-100/80">
                第{r.roundNumber}轮「{r.event.title}」：你放弃了「{real ? getCardName(real.cardId) : '？'}」，他人预测
                {preds.length
                  ? preds.map((pr) => `「${getCardName(pr.predictedCardId)}」`).join('、')
                  : '（无）'}
              </p>
            )
          })}
        </div>
      )}
    </Panel>
  )
}

function ValueCardMini({ name }: { name: string }) {
  return (
    <span className="rounded-lg border border-gold-500/40 bg-wine-800/60 px-2 py-1 text-xs text-cream-50">{name}</span>
  )
}

function PosterPreview({
  poster,
  status,
  setStatus,
  onClose,
}: {
  poster: { kind: 'personal' | 'group'; canvas: HTMLCanvasElement; text: string }
  status: string
  setStatus: (s: string) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLImageElement>(null)
  const [url, setUrl] = useState('')
  useEffect(() => {
    setUrl(poster.canvas.toDataURL('image/png'))
  }, [poster])
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/80 p-4 backdrop-blur">
      <div className="max-h-[70vh] overflow-auto">
        {url && <img ref={ref} src={url} alt="海报预览" className="mx-auto max-h-[68vh] rounded-xl shadow-2xl" />}
      </div>
      <p className="mt-3 max-w-md text-center text-sm text-cream-200/80">{poster.text}</p>
      {status && <p className="mt-1 text-xs text-gold-400">{status}</p>}
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <Button
          variant="gold"
          onClick={async () => {
            const r = await shareCanvas(poster.canvas, poster.text)
            setStatus(r === 'shared' ? '已调用系统分享' : '已保存图片到本地')
          }}
        >
          分享 / 保存图片
        </Button>
        <Button
          variant="ghost"
          onClick={async () => {
            await copyText(poster.text)
            setStatus('分享文案已复制')
          }}
        >
          复制文案
        </Button>
        <Button variant="ghost" onClick={onClose}>
          关闭
        </Button>
      </div>
      <p className="mt-2 max-w-md text-center text-[11px] text-cream-200/50">
        {poster.kind === 'personal' ? '个人卡仅包含你自己的结果。' : '群体卡仅展示匿名聚合数据，不含任何玩家昵称。'}
      </p>
    </div>
  )
}
