import { cx } from './components'

type Mood = 'hello' | 'idle' | 'computer' | 'wander'

const SOURCE: Record<Mood, string> = {
  hello: '/kanshan/hello.gif',
  idle: '/kanshan/idle.gif',
  computer: '/kanshan/computer.gif',
  wander: '/kanshan/wander.gif',
}

export function Kanshan({ mood, size = 88, className }: { mood: Mood; size?: number; className?: string }) {
  return (
    <img
      src={SOURCE[mood]}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={cx('pointer-events-none select-none object-contain', className)}
    />
  )
}
