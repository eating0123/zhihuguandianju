import { useState, useEffect } from 'react'
import { useGame } from '../store/gameStore'
import { RELATION_ORDER, RELATION_META, type RelationType } from '../domain/relations'
import { CACHED_TOPIC_PACKS, topicPackSchema, type TopicPack } from '../domain/topicPacks'
import { Button, Panel, QRCodeView, Tag, cx } from './components'
import { Kanshan } from './kanshan'
import { ZhihuMark } from './zhihuMark'

const MODES = [
  { id: 'single', label: '单设备', desc: '一台手机，轮流交给每位玩家' },
  { id: 'multi', label: '多设备', desc: '各自手机，加入同一房间' },
] as const

export function Home() {
  const { hostCreate } = useGame()
  const initialRoom =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('room') ?? '' : ''
  const [mode, setMode] = useState<'single' | 'multi'>('single')
  const [relation, setRelation] = useState<RelationType>('friends')
  const [customNote, setCustomNote] = useState('')
  const [demo, setDemo] = useState(false)
  const [hostName, setHostName] = useState('')
  const [players, setPlayers] = useState<string[]>(['', ''])
  const [topicPackId, setTopicPackId] = useState(CACHED_TOPIC_PACKS[0].id)
  const [topicPacks, setTopicPacks] = useState<TopicPack[]>(CACHED_TOPIC_PACKS)
  const [syncingTopicId, setSyncingTopicId] = useState<string | null>(null)
  const [syncMessage, setSyncMessage] = useState('')

  useEffect(() => {
    let alive = true
    fetch('/api/topic-packs', { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : Promise.reject())
      .then((data: { packs?: unknown[] }) => {
        if (!alive || !Array.isArray(data.packs)) return
        const stored = data.packs.flatMap((pack) => {
          const parsed = topicPackSchema.safeParse(pack)
          return parsed.success ? [parsed.data] : []
        })
        if (stored.length) setTopicPacks(CACHED_TOPIC_PACKS.map((cached) => stored.find((pack) => pack.id === cached.id) ?? cached))
      })
      .catch(() => undefined)
    return () => { alive = false }
  }, [])

  const canStart =
    relation !== 'custom' || customNote.trim().length > 0
      ? mode === 'single'
        ? players.map((p) => p.trim()).filter(Boolean).length >= 2 &&
          players.map((p) => p.trim()).filter(Boolean).length <= 6
        : hostName.trim().length > 0
      : false

  function start() {
    if (!canStart) return
    if (mode === 'single') {
      const names = players.map((p) => p.trim()).filter(Boolean)
      hostCreate({ mode: 'single', relation, customNote: customNote || undefined, playerNames: names, demo, topicPackId, topicPack: topicPacks.find((pack) => pack.id === topicPackId) })
    } else {
      hostCreate({ mode: 'multi', relation, customNote: customNote || undefined, playerNames: [hostName], demo, topicPackId, topicPack: topicPacks.find((pack) => pack.id === topicPackId) })
    }
  }

  async function syncTopic() {
    setSyncingTopicId(topicPackId)
    setSyncMessage('')
    try {
      const response = await fetch('/api/topic-packs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ seedId: topicPackId }),
      })
      const data = await response.json() as { pack?: unknown; error?: string }
      const parsed = topicPackSchema.safeParse(data.pack)
      if (!response.ok || !parsed.success) throw new Error(data.error || 'invalid_topic_pack')
      setTopicPacks((current) => current.map((pack) => pack.id === parsed.data.id ? parsed.data : pack))
      setSyncMessage(parsed.data.analysisMode === 'zhida' ? '已同步真实知乎来源，并完成观点整理。' : '已同步真实知乎来源；观点整理暂用安全模板。')
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      setSyncMessage(message === 'zhihu_rate_limited' ? '调用次数较多，请稍后再同步。' : '暂时无法同步，仍可使用本地演示题包。')
    } finally {
      setSyncingTopicId(null)
    }
  }

  return (
    <div className="mx-auto grid min-h-screen w-full max-w-6xl items-center gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:py-10">
      <header className="text-center lg:text-left">
        <div className="flex flex-wrap items-center justify-center gap-2 lg:justify-start">
          <Tag>多人取舍游戏</Tag>
          <ZhihuMark label="真实观点驱动" />
        </div>
        <h1 className="mt-4 font-serif text-5xl tracking-[0.3em] text-gold-400 drop-shadow sm:text-7xl">摊牌</h1>
        <p className="mt-2 font-serif text-lg tracking-[0.24em] text-cream-100/85">知乎观点局</p>
        <p className="mx-auto mt-4 max-w-sm text-sm leading-7 text-cream-200/70 lg:mx-0">
          从一道问题下的观点冲突开始，看身边的人真正愿意守住什么。
        </p>
      </header>

      <div className="w-full max-w-md justify-self-center lg:max-w-lg">
      <Panel className="space-y-6">
        <section>
          <div className="mb-3 flex items-center gap-3">
            <Kanshan mood="idle" size={82} className="-ml-1 shrink-0" />
            <div className="min-w-0 flex-1">
              <h2 className="text-sm text-cream-200/70">① 选择知乎问题</h2>
              <p className="mt-1 text-xs leading-5 text-cream-200/45">刘看山陪你从一道真实问题开始；同步失败时仍保留明确标注的演示题包。</p>
            </div>
            <ZhihuMark label="开放平台" className="hidden shrink-0 sm:inline-flex" />
          </div>
          <div className="space-y-2">
            {topicPacks.map((pack) => (
              <button
                key={pack.id}
                onClick={() => setTopicPackId(pack.id)}
                className={cx(
                  'w-full rounded-2xl border p-3 text-left transition',
                  topicPackId === pack.id ? 'border-gold-400 bg-wine-700/50' : 'border-cream-300/15 bg-wine-900/30 hover:border-cream-300/30',
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-serif text-base text-cream-50">{pack.questionTitle}</div>
                    <p className="mt-1 text-xs leading-5 text-cream-200/60">{pack.valueConflicts[0]?.explanation}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className={cx('block text-xs', topicPackId === pack.id ? 'text-gold-300' : 'text-cream-200/40')}>
                      {topicPackId === pack.id ? '已选择' : '选择'}
                    </span>
                    <span className={cx('mt-1 block text-[10px]', pack.sourceMode === 'cached' ? 'text-cream-200/35' : 'text-[#65a4ff]')}>
                      {pack.sourceMode === 'cached' ? '本地演示' : `${pack.sources.length} 条真实来源`}
                    </span>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {pack.stanceClusters.map((stance) => (
                    <span key={stance.id} className="rounded-full border border-cream-300/15 px-2 py-0.5 text-[11px] text-cream-200/55">{stance.label}</span>
                  ))}
                </div>
              </button>
            ))}
          </div>
          <div className="mt-3 rounded-2xl border border-[#1772f6]/30 bg-[#1772f6]/[0.045] p-3">
            <div className="flex items-center gap-3">
              {syncingTopicId ? <Kanshan mood="computer" size={66} className="shrink-0" /> : null}
              <div className="min-w-0 flex-1">
                <Button variant="ghost" onClick={syncTopic} disabled={!!syncingTopicId} className="w-full">
                  {syncingTopicId ? '刘看山正在整理真实观点…' : '同步这道题的真实知乎来源'}
                </Button>
                {syncMessage && <p className="mt-2 text-xs leading-5 text-cream-200/60">{syncMessage}</p>}
              </div>
            </div>
          </div>
        </section>

        <section>
          <h2 className="mb-2 text-sm text-cream-200/70">② 设备玩法</h2>
          <div className="grid grid-cols-2 gap-3">
            {MODES.map((m) => (
              <button
                key={m.id}
                onClick={() => setMode(m.id)}
                className={cx(
                  'rounded-2xl border p-3 text-left transition',
                  mode === m.id ? 'border-gold-400 bg-wine-700/50' : 'border-cream-300/15 bg-wine-900/30',
                )}
              >
                <div className="font-serif text-lg text-cream-50">{m.label}</div>
                <div className="text-xs text-cream-200/60">{m.desc}</div>
              </button>
            ))}
          </div>
        </section>

        <section>
          <h2 className="mb-2 text-sm text-cream-200/70">③ 关系类型</h2>
          <div className="flex flex-wrap gap-2">
            {RELATION_ORDER.map((r) => (
              <button
                key={r}
                onClick={() => setRelation(r)}
                className={cx(
                  'rounded-full border px-3 py-1.5 text-sm transition',
                  relation === r ? 'border-gold-400 bg-gold-500/15 text-gold-300' : 'border-cream-300/20 text-cream-100',
                )}
              >
                {RELATION_META[r].label}
              </button>
            ))}
          </div>
          {relation === 'custom' && (
            <textarea
              value={customNote}
              maxLength={100}
              onChange={(e) => setCustomNote(e.target.value)}
              placeholder="用一句话描述这段关系（不超过 100 字）"
              className="mt-3 w-full rounded-xl border border-cream-300/20 bg-wine-900/50 p-3 text-sm text-cream-50 outline-none focus:border-gold-400"
              rows={2}
            />
          )}
        </section>

        <section>
          <h2 className="mb-2 text-sm text-cream-200/70">
            {mode === 'single' ? '④ 玩家昵称（2—6 人）' : '④ 你的昵称（创建房间）'}
          </h2>
          {mode === 'single' ? (
            <div className="space-y-2">
              {players.map((name, i) => (
                <input
                  key={i}
                  value={name}
                  onChange={(e) => {
                    const next = [...players]
                    next[i] = e.target.value
                    setPlayers(next)
                  }}
                  placeholder={`玩家 ${i + 1}`}
                  className="w-full rounded-xl border border-cream-300/20 bg-wine-900/50 p-3 text-cream-50 outline-none focus:border-gold-400"
                />
              ))}
              <div className="flex gap-2">
                {players.length < 6 && (
                  <Button variant="ghost" onClick={() => setPlayers([...players, ''])} className="flex-1">
                    + 增加玩家
                  </Button>
                )}
                {players.length > 2 && (
                  <Button variant="ghost" onClick={() => setPlayers(players.slice(0, -1))} className="flex-1">
                    − 减少
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <input
              value={hostName}
              onChange={(e) => setHostName(e.target.value)}
              placeholder="你的昵称"
              className="w-full rounded-xl border border-cream-300/20 bg-wine-900/50 p-3 text-cream-50 outline-none focus:border-gold-400"
            />
          )}
        </section>

        <label className="flex items-center justify-between rounded-xl border border-cream-300/15 bg-wine-900/30 p-3">
          <span className="text-sm text-cream-100">
            ⑤ 极速体验 · 评委推荐
            <span className="block text-xs text-cream-200/50">选 3 张牌 · 只玩 1 轮 · 标注“演示数据”</span>
          </span>
          <input type="checkbox" checked={demo} onChange={(e) => setDemo(e.target.checked)} className="h-5 w-5 accent-gold-500" />
        </label>

        <Button onClick={start} disabled={!canStart} className="w-full">
          ⑥ 创建观点局
        </Button>
      </Panel>

        <MultiJoin initialCode={initialRoom} />
      </div>
    </div>
  )
}

function MultiJoin({ initialCode = '' }: { initialCode?: string }) {
  const { joinRoom } = useGame()
  const [code, setCode] = useState(initialCode)
  const [name, setName] = useState('')
  const [err, setErr] = useState('')
  const [joining, setJoining] = useState(false)
  async function join() {
    setErr('')
    if (!code.trim() || !name.trim()) {
      setErr('请填写房间码与昵称')
      return
    }
    setJoining(true)
    const result = await joinRoom(code, name)
    setJoining(false)
    if ('error' in result) {
      if (result.error === 'room_not_found') setErr('找不到该房间，请确认房间码是否正确')
      else if (result.error === 'name_taken') setErr('昵称已被使用，换一个试试')
      else if (result.error === 'room_full') setErr('房间已满（最多 6 人）')
      else setErr('网络异常，请稍后再试')
    }
  }
  return (
    <Panel className="mt-5 space-y-3">
      <h2 className="text-sm text-cream-200/70">加入已有房间</h2>
      <input
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
        placeholder="6 位房间码"
        maxLength={6}
        className="w-full rounded-xl border border-cream-300/20 bg-wine-900/50 p-3 text-cream-50 uppercase tracking-widest outline-none focus:border-gold-400"
      />
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="你的昵称"
        className="w-full rounded-xl border border-cream-300/20 bg-wine-900/50 p-3 text-cream-50 outline-none focus:border-gold-400"
      />
      {err && <p className="text-xs text-gold-400">{err}</p>}
      <Button variant="ghost" onClick={join} disabled={joining} className="w-full">
        {joining ? '正在加入…' : '加入房间'}
      </Button>
    </Panel>
  )
}

export function Lobby() {
  const { state, devicePlayerId, startFromLobby } = useGame()

  // 轮询：非房主每 2 秒拉一次云端状态，更新玩家列表
  const [remoteState, setRemoteState] = useState(state)
  useEffect(() => {
    if (!state) return
    setRemoteState(state)
    const code = state.roomCode
    let alive = true
    const tick = async () => {
      try {
        const res = await fetch(`/api/rooms/${encodeURIComponent(code)}`, { cache: 'no-store' })
        if (res.ok && alive) {
          const data = await res.json() as { state?: typeof state }
          if (data.state) setRemoteState(data.state)
        }
      } catch { /* 网络波动忽略 */ }
    }
    const timer = setInterval(tick, 2000)
    return () => { alive = false; clearInterval(timer) }
  }, [state?.roomCode]) // eslint-disable-line react-hooks/exhaustive-deps

  const display = remoteState ?? state
  if (!display) return null
  const isHost = display.players[0]?.id === devicePlayerId
  const joinUrl = typeof window !== 'undefined' ? `${window.location.origin}/?room=${display.roomCode}` : ''
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-lg flex-col px-4 py-6 sm:px-6 lg:justify-center">
      <header className="relative mb-6 text-center">
        <Kanshan mood="wander" size={90} className="absolute -right-1 -top-4 opacity-95" />
        <Tag>房间已创建 · 多设备</Tag>
        <h1 className="mt-3 font-serif text-4xl tracking-[0.3em] text-gold-400">摊牌</h1>
        <p className="mt-1 text-xs tracking-[0.24em] text-cream-200/65">知乎观点局</p>
        <ZhihuMark label="本局观点来源" className="mt-3" />
      </header>
      <Panel className="space-y-5">
        {display.topicTitle && (
          <div className="rounded-2xl border border-cream-300/15 bg-cream-100/[0.03] p-3">
            <p className="text-[11px] text-cream-200/45"><span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-[#1772f6]" />本局问题</p>
            <p className="mt-1 font-serif text-base text-cream-50">{display.topicTitle}</p>
          </div>
        )}
        <div className="text-center">
          <p className="text-sm text-cream-200/70">把房间码或二维码发给朋友，让他们加入</p>
          <div className="my-3 font-serif text-5xl tracking-[0.4em] text-cream-50">{display.roomCode}</div>
          <QRCodeView value={joinUrl || display.roomCode} />
          <p className="mt-2 break-all text-xs text-cream-200/50">{joinUrl}</p>
        </div>
        <div>
          <p className="mb-2 text-sm text-cream-200/70">已加入（{display.players.length}/6）</p>
          <div className="flex flex-wrap gap-2">
            {display.players.map((p) => (
              <span key={p.id} className="rounded-full border border-cream-300/20 bg-wine-800/50 px-3 py-1 text-sm text-cream-100">
                {p.name}
                {p.id === devicePlayerId && '（你）'}
              </span>
            ))}
          </div>
        </div>
        {isHost ? (
          <Button onClick={startFromLobby} disabled={display.players.length < 2} className="w-full">
            开始游戏（{display.players.length} 人）
          </Button>
        ) : (
          <p className="text-center text-sm text-cream-200/60">正在等其他玩家入局……</p>
        )}
      </Panel>
    </div>
  )
}
