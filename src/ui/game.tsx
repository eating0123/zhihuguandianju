import { useEffect, useState } from 'react'
import { useGame } from '../store/gameStore'
import type { GameState, Player } from '../domain/types'
import {
  currentRound,
  predictionOptions,
  predictionTargetId,
  mustPredict,
  computeAnonymous,
  identityGuessCorrect,
  predictionCorrect,
  isTwoPlayer,
} from '../domain/engine'
import { getCardName, VALUE_BY_ID } from '../domain/values'
import { relationLabel } from '../domain/relations'
import { generateSacrificeMeanings } from '../ai/aiService'
import {
  Button,
  Panel,
  Tag,
  ValueCard,
  useLongPress,
  cx,
} from './components'
import { FinalResult } from './share'
import { Kanshan } from './kanshan'
import { ZhihuMark } from './zhihuMark'

function useMe(state: GameState): Player | null {
  const { devicePlayerId } = useGame()
  if (state.mode === 'single' || !devicePlayerId) return null
  return state.players.find((p) => p.id === devicePlayerId) ?? null
}

function GameHeader({ sub }: { sub?: string }) {
  const { state } = useGame()
  if (!state) return null
  const round = state.rounds.length ? currentRound(state).roundNumber : 1
  return (
    <div className="mb-4 flex items-center justify-between">
      <div>
        <div className="font-serif text-xl tracking-widest text-gold-400">摊牌</div>
        {state.topicTitle && <div className="mt-0.5 max-w-[15rem] truncate text-[11px] text-cream-200/45">知乎观点局 · {state.topicTitle}</div>}
        <div className="text-xs text-cream-200/60">
          {relationLabel(state.relation)}
          {state.customNote ? ` · ${state.customNote}` : ''} · {state.mode === 'single' ? '单设备' : '多设备'}
          {state.players.length} 人
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Kanshan mood="idle" size={56} className="shrink-0" />
        <div className="text-right">
          <ZhihuMark label="观点局" className="mb-1 hidden sm:inline-flex" />
          {state.demo && <Tag className="mb-1 ml-1">极速演示</Tag>}
          <div className="text-sm text-cream-200/70">{sub ?? `第 ${round} / ${state.demo ? 1 : 4} 轮`}</div>
        </div>
      </div>
    </div>
  )
}

function GameMenu() {
  const { state, devicePlayerId, restartCurrentGame, reset } = useGame()
  const [open, setOpen] = useState(false)
  const [confirming, setConfirming] = useState<'restart' | 'exit' | null>(null)
  if (!state) return null
  const canRestart = state.mode === 'single' || state.players[0]?.id === devicePlayerId
  const exitLabel = state.mode === 'multi' ? '退出房间' : '返回选题页'

  function close() {
    setConfirming(null)
    setOpen(false)
  }

  function confirmAction() {
    if (confirming === 'restart') restartCurrentGame()
    if (confirming === 'exit') reset()
    close()
  }

  return (
    <div className="fixed right-4 top-4 z-50 sm:right-6 sm:top-5">
      <button
        type="button"
        aria-label="本局菜单"
        aria-expanded={open}
        onClick={() => {
          setConfirming(null)
          setOpen((value) => !value)
        }}
        className="flex h-9 min-w-9 items-center justify-center rounded-full border border-cream-300/20 bg-wine-950/90 px-2 text-lg tracking-[0.12em] text-cream-100/75 shadow-lg backdrop-blur transition hover:border-gold-500/45 hover:text-gold-300"
      >
        ···
      </button>

      {open && (
        <div role="dialog" aria-label="本局菜单" className="absolute right-0 top-11 w-64 rounded-2xl border border-cream-300/20 bg-wine-950/95 p-3 shadow-2xl shadow-black/40 backdrop-blur">
          {confirming ? (
            <div className="space-y-3">
              <div>
                <p className="font-serif text-base text-cream-50">
                  {confirming === 'restart' ? '重新开始本局？' : `${exitLabel}？`}
                </p>
                <p className="mt-1 text-xs leading-5 text-cream-200/55">
                  {confirming === 'restart'
                    ? '保留题目、关系和玩家，清空当前所有取舍进度。'
                    : '当前游戏进度将被清空，并返回选题页面。'}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="ghost" onClick={() => setConfirming(null)}>取消</Button>
                <Button onClick={confirmAction}>确认</Button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="px-1 pb-1 text-xs text-cream-200/45">本局菜单</p>
              {canRestart && (
                <Button variant="ghost" onClick={() => setConfirming('restart')} className="w-full justify-start">
                  重新开始本局
                </Button>
              )}
              <Button variant="ghost" onClick={() => setConfirming('exit')} className="w-full justify-start">
                {exitLabel}
              </Button>
              <Button variant="ghost" onClick={close} className="w-full justify-start">
                继续游戏
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function HandoffOverlay({ name, onConfirm }: { name: string; onConfirm: () => void }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center animate-fade-in">
      <div className="mx-auto h-16 w-16 text-gold-400/80">
        <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 40 C18 36 17 30 18 25 L18 18 C18 16.3 19.3 15 21 15 C22.7 15 24 16.3 24 18 L24 28" />
          <path d="M24 22 C24 20.3 25.3 19 27 19 C28.7 19 30 20.3 30 22 L30 28" />
          <path d="M30 23 C30 21.3 31.3 20 33 20 C34.7 20 36 21.3 36 23 L36 28" />
          <path d="M36 25 C36 23.3 37.3 22 39 22 C40.7 22 42 23.3 42 25 L42 38 C42 44 38 49 32 49 L28 49 C23 49 18 44 18 39" />
          <path d="M42 30 C44 28 47 28 48 31 L48 38 C48 45 42 50 35 50" />
        </svg>
      </div>
      <p className="mt-6 font-serif text-2xl text-cream-50">请把手机交给</p>
      <p className="mt-2 font-serif text-4xl text-gold-400">{name}</p>
      <p className="mt-3 text-sm text-cream-200/60">确认是你本人后，长按查看你的内容</p>
      <Button variant="gold" className="mt-8" onClick={onConfirm}>
        我是{name}，开始
      </Button>
    </div>
  )
}

function RevealGate({ children }: { children: React.ReactNode }) {
  const [shown, setShown] = useState(false)
  const press = useLongPress(() => setShown(true), 550)
  if (shown) return <div className="animate-fade-in">{children}</div>
  return (
    <button
      {...press}
      className="mx-auto flex h-40 w-full max-w-xs flex-col items-center justify-center rounded-2xl border border-dashed border-gold-500/50 bg-wine-900/40 text-cream-200/80 no-select"
    >
      <div className="h-10 w-10 text-gold-400/70">
        <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 8 L20 26" />
          <path d="M14 14 L20 8 L26 14" />
          <path d="M13 22 C12 21 11 20 11 18.5 C11 17 12 16 13.5 16 C14.5 16 15.5 16.8 16 18" />
          <path d="M27 22 C28 21 29 20 29 18.5 C29 17 28 16 26.5 16 C25.5 16 24.5 16.8 24 18" />
          <rect x="14" y="28" width="12" height="5" rx="2.5" />
        </svg>
      </div>
      <span className="mt-2 text-sm">长按显示你的手牌</span>
    </button>
  )
}

function AllDone({ label, onContinue }: { label: string; onContinue: () => void }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center text-center animate-fade-in">
      <div className="mx-auto h-14 w-14 text-gold-400">
        <svg viewBox="0 0 56 56" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="28" cy="28" r="22" strokeOpacity="0.4" />
          <polyline points="17,28 24,35 39,20" strokeWidth="2.5" />
        </svg>
      </div>
      <p className="mt-4 text-lg text-cream-100">{label}</p>
      <Button variant="gold" className="mt-8" onClick={onContinue}>
        继续
      </Button>
    </div>
  )
}

/** 单设备：轮流交给每位玩家 */
function SinglePrivate({
  getDone,
  phaseKey,
  children,
  onAllDone,
  allDoneLabel,
}: {
  getDone: (p: Player) => boolean
  phaseKey: string
  children: (current: Player) => React.ReactNode
  onAllDone: () => void
  allDoneLabel: string
}) {
  const { state } = useGame()
  const current = state!.players.find((p) => !getDone(p))
  const [revealedId, setRevealedId] = useState<string | null>(null)
  useEffect(() => {
    setRevealedId(null)
  }, [phaseKey])
  if (!current) return <AllDone label={allDoneLabel} onContinue={onAllDone} />
  if (revealedId !== current.id) {
    return <HandoffOverlay name={current.name} onConfirm={() => setRevealedId(current.id)} />
  }
  return <div key={current.id}>{children(current)}</div>
}

// ---- ① 初始选牌 ----
function CardSelection() {
  const { state, submitInitial } = useGame()
  const me = useMe(state!)
  const need = state!.demo ? 3 : 6

  if (state!.mode === 'multi') {
    if (me!.initial.length > 0)
      return <CenterNote note="你已选好 6 张牌，等待其他玩家……" />
    return <SelectInitial need={need} onSubmit={(c) => submitInitial(me!.id, c)} />
  }
  return (
    <SinglePrivate
      getDone={(p) => p.initial.length > 0}
      phaseKey={`init-${state!.rounds.length}`}
      onAllDone={() => undefined}
      allDoneLabel="所有人都选好了"
    >
      {(p) => <SelectInitial need={need} onSubmit={(c) => submitInitial(p.id, c)} />}
    </SinglePrivate>
  )
}

function SelectInitial({ need, onSubmit }: { need: number; onSubmit: (c: string[]) => void }) {
  const [sel, setSel] = useState<string[]>([])
  const toggle = (id: string) =>
    setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length < need ? [...s, id] : s))
  return (
    <div className="animate-fade-in">
      <GameHeader sub={`选择 ${need} 张你最看重价值`} />
      <p className="mb-3 text-sm text-cream-200/70">每个人秘密选择 {need} 张。选好后游戏只会公开这一次。</p>
      <div className="grid grid-cols-3 gap-2">
        {Object.values(VALUE_BY_ID).map((c) => (
          <ValueCard
            key={c.id}
            name={c.name}
            glyph={c.glyph}
            variant={sel.includes(c.id) ? 'selected' : 'select'}
            onClick={() => toggle(c.id)}
          />
        ))}
      </div>
      <Button className="mt-5 w-full" disabled={sel.length !== need} onClick={() => onSubmit(sel)}>
        确认选择（{sel.length}/{need}）
      </Button>
    </div>
  )
}

function CenterNote({ note }: { note: string }) {
  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center text-center">
      <div className="animate-pulse-soft text-lg text-cream-100">{note}</div>
    </div>
  )
}

// ---- ② 公开初始牌 ----
function CardReveal() {
  const { state, revealInitial } = useGame()
  return (
    <div className="animate-fade-in">
      <GameHeader sub="公开初始牌" />
      <p className="mb-4 text-center text-sm text-cream-200/70">以下是每个人最初选择的 {state!.demo ? 3 : 6} 张牌，之后不可修改。</p>
      <div className="space-y-4">
        {state!.players.map((p) => (
          <Panel key={p.id}>
            <p className="mb-2 font-serif text-lg text-gold-400">{p.name}</p>
            <div className="grid grid-cols-3 gap-2">
              {p.initial.map((id) => (
                <ValueCard key={id} name={getCardName(id)} glyph={VALUE_BY_ID[id].glyph} variant="idle" />
              ))}
            </div>
          </Panel>
        ))}
      </div>
      <Button className="mt-5 w-full" onClick={revealInitial}>
        进入第一轮事件
      </Button>
    </div>
  )
}

// ---- ③ 事件 ----
function EventPhase() {
  const { state, enterSacrifice } = useGame()
  const round = currentRound(state!)
  return (
    <div className="animate-fade-in">
      <GameHeader />
      <Panel className="space-y-3">
        {round.event.source && (
          <div className="rounded-xl border border-cream-300/10 bg-cream-100/[0.025] px-3 py-2">
            <p className="text-xs leading-5 text-gold-400/80">{round.event.source}</p>
            {round.roundNumber === 1 && <p className="mt-1 text-[11px] text-cream-200/40">来自本局观点包中的主要分歧</p>}
          </div>
        )}
        <h2 className="font-serif text-2xl text-cream-50">{round.event.title}</h2>
        <p className="leading-relaxed text-cream-100/90">{round.event.description}</p>
      </Panel>
      <Button className="mt-5 w-full" onClick={enterSacrifice}>
        面对这件事
      </Button>
    </div>
  )
}

// ---- ④ 秘密选择代价 ----
function PrivateSacrifice() {
  const { state, lockSacrifice, enterPrediction } = useGame()
  const me = useMe(state!)
  const round = currentRound(state!)

  if (state!.mode === 'multi') {
    if (me!.sacrificeSubmitted) return <CenterNote note="你已锁定选择，等待其他玩家……" />
    return (
      <RevealGateWrap phaseKey="sac" player={me!}>
        <SacrificeUI player={me!} onLock={(c, m) => lockSacrifice(me!.id, c, m)} />
      </RevealGateWrap>
    )
  }
  return (
    <SinglePrivate
      getDone={(p) => p.sacrificeSubmitted}
      phaseKey={`sac-${round.roundNumber}`}
      onAllDone={enterPrediction}
      allDoneLabel="所有人都已做出选择"
    >
      {(p) => (
        <RevealGateWrap phaseKey={`sac-${p.id}`} player={p}>
          <SacrificeUI player={p} onLock={(c, m) => lockSacrifice(p.id, c, m)} />
        </RevealGateWrap>
      )}
    </SinglePrivate>
  )
}

function RevealGateWrap({ phaseKey, player, children }: { phaseKey: string; player: Player; children: React.ReactNode }) {
  // 单设备才需要长按遮挡；多设备由各自设备查看
  const { state } = useGame()
  if (state!.mode === 'multi') return <>{children}</>
  void phaseKey
  void player
  return <RevealGate>{children}</RevealGate>
}

function SacrificeUI({ player, onLock }: { player: Player; onLock: (cardId: string, meaning: string) => void }) {
  const { state } = useGame()
  const round = currentRound(state!)
  const [sel, setSel] = useState<string | null>(null)
  const [meanings, setMeanings] = useState<Record<string, string>>({})
  useEffect(() => {
    let alive = true
    generateSacrificeMeanings(state!, player.hand).then((m) => alive && setMeanings(m))
    return () => {
      alive = false
    }
  }, [state, player.hand.join(',')])
  const meaning = sel ? meanings[sel] ?? '' : ''
  return (
    <div className="animate-fade-in">
      <GameHeader sub={`第 ${round.roundNumber} 轮 · 秘密选择`} />
      <p className="mb-1 text-sm text-cream-200/70">为了应对这件事，你愿意让哪张牌先退让？</p>
      <p className="mb-3 text-xs text-cream-200/50">被放弃不代表它不重要，只是此刻先让它退让。</p>
      <div className="grid grid-cols-3 gap-2">
        {player.hand.map((id) => (
          <ValueCard
            key={id}
            name={getCardName(id)}
            glyph={VALUE_BY_ID[id].glyph}
            variant={sel === id ? 'selected' : 'select'}
            onClick={() => setSel(id)}
            sub={sel === id ? meaning : undefined}
          />
        ))}
      </div>
      <Button className="mt-5 w-full" disabled={!sel} onClick={() => sel && onLock(sel, meaning)}>
        {sel ? '锁定这一张牌' : '选择一张牌'}
      </Button>
    </div>
  )
}

// ---- ⑤ 预测 ----
function PredictionPhase() {
  const { state, lockPrediction, proceedAfterPrediction } = useGame()
  const me = useMe(state!)
  const round = currentRound(state!)
  const is2 = isTwoPlayer(state!)

  if (state!.mode === 'multi') {
    if (!mustPredict(state!, me!.id)) return <CenterNote note="你是本轮焦点，等待其他人预测你……" />
    if (me!.predictionSubmitted) return <CenterNote note="你已提交预测，等待其他玩家……" />
    return (
          <PredictUI
          targetId={predictionTargetId(state!, me!.id)!}
          options={predictionOptions(state!, me!.id)}
          onLock={(c) => lockPrediction(me!.id, c)}
        />    )
  }
  return (
    <SinglePrivate
      getDone={(p) =>
        is2 ? p.predictionSubmitted : p.id === round.focusPlayerId || p.predictionSubmitted
      }
      phaseKey={`pred-${round.roundNumber}`}
      onAllDone={proceedAfterPrediction}
      allDoneLabel="所有人已完成预测"
    >
      {(p) => (
          <PredictUI
          targetId={predictionTargetId(state!, p.id)!}
          options={predictionOptions(state!, p.id)}
          onLock={(c) => lockPrediction(p.id, c)}
        />      )}
    </SinglePrivate>
  )
}

function PredictUI({
  targetId,
  options,
  onLock,
}: {
  targetId: string
  options: string[]
  onLock: (cardId: string) => void
}) {
  const { state } = useGame()
  const target = state!.players.find((p) => p.id === targetId)!
  const [sel, setSel] = useState<string | null>(null)
  return (
    <div className="animate-fade-in">
      <GameHeader sub="预测" />
      <Panel className="mb-3 text-center">
        <p className="text-sm text-cream-200/70">
          {state!.players.length <= 2 ? '预测对方' : `预测焦点玩家`}
          <span className="font-serif text-lg text-gold-400"> {target.name} </span>
          本轮会放弃哪张牌？
        </p>
      </Panel>
      <div className="grid grid-cols-3 gap-2">
        {options.map((id) => (
          <ValueCard
            key={id}
            name={getCardName(id)}
            glyph={VALUE_BY_ID[id].glyph}
            variant={sel === id ? 'selected' : 'select'}
            onClick={() => setSel(id)}
          />
        ))}
      </div>
      <Button className="mt-5 w-full" disabled={!sel} onClick={() => sel && onLock(sel)}>
        {sel ? '提交预测' : '选择一张牌'}
      </Button>
    </div>
  )
}

// ---- ⑥ 匿名分布 ----
function AnonymousReveal() {
  const { state, enterIdentityGuess } = useGame()
  const buckets = computeAnonymous(state!)
  return (
    <div className="animate-fade-in">
      <GameHeader sub="匿名分布" />
      <p className="mb-4 text-center text-sm text-cream-200/70">先不公开身份。大家本轮放弃的价值分布如下：</p>
      <div className="space-y-3">
        {buckets.map((b) => (
          <Panel key={b.cardId} className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <ValueCard name={getCardName(b.cardId)} glyph={VALUE_BY_ID[b.cardId].glyph} variant="back" />
              <span className="font-serif text-lg text-cream-50">{getCardName(b.cardId)}</span>
            </div>
            <span className="font-serif text-2xl text-gold-400">{b.count} 人</span>
          </Panel>
        ))}
      </div>
      <Button className="mt-5 w-full" onClick={enterIdentityGuess}>
        猜一猜是谁
      </Button>
    </div>
  )
}

// ---- ⑦ 身份猜测 ----
function IdentityGuess() {
  const { state, submitIdentityGuess, enterIdentityReveal } = useGame()
  const me = useMe(state!)
  const round = currentRound(state!)
  const card = round.identityGuessCardId!
  const realId = round.identityGuessRealPlayerId!

  const [guess, setGuess] = useState<string | null>(null)

  if (state!.mode === 'multi') {
    if (me!.id === realId) return <CenterNote note="你是真实选择者，等待其他人猜测……" />
    if (me!.identityGuessSubmitted) return <CenterNote note="你已提交猜测，等待其他玩家……" />
    return (
      <GuessUI
        cardId={card}
        options={state!.players.map((p) => ({ id: p.id, name: p.name }))}
        sel={guess}
        setSel={setGuess}
        onLock={() => guess && submitIdentityGuess(me!.id, guess)}
      />
    )
  }
  return (
    <SinglePrivate
      getDone={(p) => p.id === realId || p.identityGuessSubmitted}
      phaseKey={`idg-${round.roundNumber}`}
      onAllDone={enterIdentityReveal}
      allDoneLabel="所有人都已猜测"
    >
      {(p) =>
        p.id === realId ? (
          <CenterNote note="你是真实选择者，稍后揭晓时你只需要等待。" />
        ) : (
          <RevealGateWrap phaseKey={`idg-${p.id}`} player={p}>
            <GuessUiInner
              cardId={card}
              options={state!.players.map((x) => ({ id: x.id, name: x.name }))}
              sel={null}
              setSel={(g) => submitIdentityGuess(p.id, g)}
              immediate
            />
          </RevealGateWrap>
        )
      }
    </SinglePrivate>
  )
}

function GuessUI({
  cardId,
  options,
  sel,
  setSel,
  onLock,
}: {
  cardId: string
  options: { id: string; name: string }[]
  sel: string | null
  setSel: (id: string) => void
  onLock: () => void
}) {
  return (
    <GuessUiInner cardId={cardId} options={options} sel={sel} setSel={setSel} onLock={onLock} />
  )
}

function GuessUiInner({
  cardId,
  options,
  sel,
  setSel,
  onLock,
  immediate,
}: {
  cardId: string
  options: { id: string; name: string }[]
  sel: string | null
  setSel: (id: string) => void
  onLock?: () => void
  immediate?: boolean
}) {
  return (
    <div className="animate-fade-in">
      <GameHeader sub="身份猜测" />
      <Panel className="mb-3 text-center">
        <p className="text-sm text-cream-200/70">
          你认为选择放弃「<span className="font-serif text-lg text-gold-400">{getCardName(cardId)}</span>」的人是谁？
        </p>
      </Panel>
      <div className="grid grid-cols-2 gap-2">
        {options.map((o) => (
          <button
            key={o.id}
            onClick={() => (immediate ? setSel(o.id) : setSel(o.id))}
            className={cx(
              'rounded-xl border px-3 py-3 text-cream-50 transition',
              sel === o.id ? 'border-gold-400 bg-wine-700/60' : 'border-cream-300/20 bg-wine-900/40',
            )}
          >
            {o.name}
          </button>
        ))}
      </div>
      {!immediate && (
        <Button className="mt-5 w-full" disabled={!sel} onClick={onLock}>
          提交猜测
        </Button>
      )}
    </div>
  )
}

// ---- ⑧ 公开身份 ----
function IdentityReveal() {
  const { state, enterPredictionReveal } = useGame()
  const round = currentRound(state!)
  const card = round.identityGuessCardId!
  return (
    <div className="animate-fade-in">
      <GameHeader sub="公开身份" />
      <p className="mb-3 text-center text-sm text-cream-200/70">放弃「{getCardName(card)}」的是——</p>
      <div className="space-y-3">
        {round.sacrifices
          .filter((s) => s.cardId === card)
          .map((s) => {
            const p = state!.players.find((x) => x.id === s.playerId)!
            return (
              <Panel key={s.playerId} className="flex items-center justify-between animate-card-flip">
                <span className="font-serif text-lg text-cream-50">{p.name}</span>
                <ValueCard name={getCardName(s.cardId)} glyph={VALUE_BY_ID[s.cardId].glyph} variant="locked" />
              </Panel>
            )
          })}
      </div>
      {state!.topicTitle && (
        <p className="mt-4 rounded-xl border border-cream-300/10 bg-cream-100/[0.025] px-3 py-2 text-xs leading-5 text-cream-200/55">
          这也是本局观点包中分歧最明显的一组价值。选择没有标准答案。
        </p>
      )}
      <p className="mb-2 mt-4 text-sm text-cream-200/70">身份猜测结果（不累计积分）：</p>
      <div className="space-y-2">
        {round.identityGuesses.map((g) => {
          const guesser = state!.players.find((x) => x.id === g.guesserId)!
          const guessed = state!.players.find((x) => x.id === g.guessedPlayerId)!
          const ok = identityGuessCorrect(state!, g.guesserId)
          return (
            <p key={g.guesserId} className="text-sm text-cream-100/90">
              {guesser.name} 猜是 <span className="text-gold-400">{guessed.name}</span> —— {ok ? '◎ 猜对' : '× 猜错'}
            </p>
          )
        })}
      </div>
      <Button className="mt-5 w-full" onClick={enterPredictionReveal}>
        看看预测结果
      </Button>
    </div>
  )
}

// ---- ⑨ 预测揭晓 ----
function PredictionReveal() {
  const { state, enterRoundComplete } = useGame()
  const round = currentRound(state!)
  const is2 = isTwoPlayer(state!)
  return (
    <div className="animate-fade-in">
      <GameHeader sub="预测揭晓" />
      {is2 ? (
        <div className="space-y-4">
          {state!.players.map((p) => {
            const real = round.sacrifices.find((s) => s.playerId === p.id)!
            const othersPred = round.predictions.find((pr) => pr.predictorId !== p.id)
            const ok = othersPred ? predictionCorrect(state!, othersPred.predictorId) : false
            return (
              <Panel key={p.id}>
                <p className="font-serif text-lg text-gold-400">{p.name} 放弃了</p>
                <div className="my-2">
                  <ValueCard name={getCardName(real.cardId)} glyph={VALUE_BY_ID[real.cardId].glyph} variant="locked" />
                </div>
                {othersPred && (
                  <p className="text-sm text-cream-100/80">
                    对方预测：{getCardName(othersPred.predictedCardId)} —— {ok ? '◎ 猜对' : '× 猜错'}
                  </p>
                )}
              </Panel>
            )
          })}
        </div>
      ) : (
        <Panel className="space-y-3">
          <p className="text-sm text-cream-200/70">
            焦点玩家 <span className="font-serif text-lg text-gold-400">{state!.players.find((p) => p.id === round.focusPlayerId)?.name}</span> 本轮放弃了：
          </p>
          {(() => {
            const real = round.sacrifices.find((s) => s.playerId === round.focusPlayerId)!
            return <ValueCard name={getCardName(real.cardId)} glyph={VALUE_BY_ID[real.cardId].glyph} variant="locked" />
          })()}
          <div className="mt-2 space-y-1">
            {round.predictions
              .filter((pr) => pr.targetId === round.focusPlayerId)
              .map((pr) => {
                const predictor = state!.players.find((x) => x.id === pr.predictorId)!
                const ok = predictionCorrect(state!, pr.predictorId)
                return (
                  <p key={pr.predictorId} className="text-sm text-cream-100/80">
                    {predictor.name} 预测 {getCardName(pr.predictedCardId)} —— {ok ? '◎ 猜对' : '× 猜错'}
                  </p>
                )
              })}
          </div>
        </Panel>
      )}
      <Button className="mt-5 w-full" onClick={enterRoundComplete}>
        本轮小结
      </Button>
    </div>
  )
}

// ---- ⑩ 轮次完成 ----
function RoundComplete() {
  const { state, completeRound, finishDemo } = useGame()
  const round = currentRound(state!)
  return (
    <div className="animate-fade-in">
      <GameHeader sub={`第 ${round.roundNumber} 轮完成`} />
      <Panel className="space-y-2">
        <p className="font-serif text-lg text-gold-400">{round.event.title}</p>
        <p className="text-sm text-cream-200/70">
          每个人让一张价值暂时退让，它被记入各自的取舍时间线。下一轮的事件，会承接这一轮真实发生的选择。
        </p>
      </Panel>
      <Button
        className="mt-5 w-full"
        onClick={() => (state!.demo ? finishDemo() : completeRound())}
      >
        {state!.demo ? '查看结果（含演示数据）' : round.roundNumber >= 4 ? '查看最终结果' : '进入下一轮'}
      </Button>
    </div>
  )
}

export function GameScreen() {
  const { state } = useGame()
  if (!state) return null

  let content: React.ReactNode
  switch (state.phase) {
    case 'card_selection': content = <CardSelection />; break
    case 'card_reveal': content = <CardReveal />; break
    case 'event': content = <EventPhase />; break
    case 'private_sacrifice': content = <PrivateSacrifice />; break
    case 'prediction': content = <PredictionPhase />; break
    case 'anonymous_reveal': content = <AnonymousReveal />; break
    case 'identity_guess': content = <IdentityGuess />; break
    case 'identity_reveal': content = <IdentityReveal />; break
    case 'prediction_reveal': content = <PredictionReveal />; break
    case 'round_complete': content = <RoundComplete />; break
    case 'final_result': return <FinalResult />
    default: return <div>加载中……</div>
  }

  return (
    <div className="relative mx-auto min-h-screen w-full max-w-lg px-4 pt-16 pb-8 sm:px-6 sm:pt-20">
      <GameMenu />
      {content}
    </div>
  )
}
