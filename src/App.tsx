import { useState } from 'react'
import { GameProvider, useGame } from './store/gameStore'
import { LandingPage } from './ui/landing'
import { Home, Lobby } from './ui/setup'
import { GameScreen } from './ui/game'

function Root() {
  const { state } = useGame()
  const [showLanding, setShowLanding] = useState(true)

  // 刷新恢复：有进行中游戏状态时跳过首页
  if (state && showLanding) {
    setShowLanding(false)
  }

  if (showLanding && !state) {
    return <LandingPage onEnter={() => setShowLanding(false)} />
  }
  if (!state) return <Home />
  if (state.phase === 'lobby') return <Lobby />
  return <GameScreen />
}

export function App() {
  return (
    <GameProvider>
      <div className="min-h-screen w-full">
        <Root />
      </div>
    </GameProvider>
  )
}
