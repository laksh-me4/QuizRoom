import React, { useEffect, useState } from 'react'
import {
  ArrowUpRight,
  BarChart3,
  Crown,
  Gamepad2,
  ScanLine,
  Pause,
  Play,
  Trophy,
  Users,
  Zap,
} from 'lucide-react'

const marquee =
  'NO CAP, JUST FACTS ✦ BIG BRAIN ENERGY ✦ SPEEDRUN YOUR KNOWLEDGE ✦'
const steps = [
  ['Pick a topic', 'Choose your trivia lane.'],
  ['Share the code or QR', 'Get the group chat in here.'],
  ['Battle it out', 'Think fast. Flex later.'],
]
const features = [
  [
    '30–40s timer',
    'A little pressure is part of the fun.',
    '⏱️',
    'feature-lime',
  ],
  [
    'Speed = points',
    'Right answers score more when you’re quick.',
    '⚡',
    'feature-pink',
  ],
  [
    'Join by QR',
    'Scan the lobby code and play on your phone.',
    '📱',
    'feature-cyan',
  ],
  [
    'Podium flex',
    'Top three get their main-character moment.',
    '🏆',
    'feature-yellow',
  ],
]

export function Marquee() {
  const [paused, setPaused] = useState(false)
  return (
    <div className={paused ? 'marquee paused' : 'marquee'}>
      <span className="sr-only">{marquee}</span>
      <button
        className="marquee-control"
        type="button"
        aria-label={paused ? 'Resume marquee' : 'Pause marquee'}
        onClick={() => setPaused(!paused)}
      >
        {paused ? (
          <Play size={13} aria-hidden="true" />
        ) : (
          <Pause size={13} aria-hidden="true" />
        )}
      </button>
      <div className="marquee-track" aria-hidden="true">
        {[0, 1].map((group) => (
          <div className="marquee-group" key={group}>
            {[0, 1, 2].map((copy) => (
              <span key={copy}>{marquee}</span>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

export function Guide() {
  return (
    <section className="guide">
      <div className="guide-title">
        <Gamepad2 size={21} aria-hidden="true" />
        <h2>How it works</h2>
      </div>
      <ol>
        {steps.map(([title, description], index) => (
          <li key={title}>
            <span className="step-number" aria-hidden="true">
              {index + 1}
            </span>
            <div>
              <strong>{title}</strong>
              <p>{description}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

export function Community({ socket }) {
  const [stats, setStats] = useState(null)
  useEffect(() => {
    socket.on('community', setStats)
    // The home can mount after the lobby or after the initial socket connection.
    socket.emit('community:subscribe')
    return () => {
      socket.off('community', setStats)
    }
  }, [socket])
  const metrics = [
    ['Games played', stats?.games, Gamepad2],
    ['Total players', stats?.players, Users],
    ['Questions answered', stats?.answers, Zap],
  ]
  return (
    <>
      <section className="community-grid" aria-label="Quizroom community">
        <section className="hall">
          <div className="hall-title">
            <span className="sticker-icon">
              <Trophy size={23} aria-hidden="true" />
            </span>
            <div>
              <h2>Hall of Fame</h2>
              <p>Who’s the main character?</p>
            </div>
          </div>
          {stats?.leaders.length ? (
            <ol className="hall-ranks">
              {stats.leaders.map((leader, index) => (
                <li key={index}>
                  <span aria-hidden="true">{['🥇', '🥈', '🥉'][index]}</span>
                  <div>
                    <strong>{leader.name}</strong>
                    <small>{leader.topic}</small>
                  </div>
                  <b>{leader.score.toLocaleString()} pts</b>
                </li>
              ))}
            </ol>
          ) : (
            <div className="hall-empty">
              <Crown size={21} aria-hidden="true" />
              <div>
                <strong>
                  {stats
                    ? 'The crown is up for grabs'
                    : 'Loading recent scores…'}
                </strong>
                {stats && <p>Finish a game to put your name here.</p>}
              </div>
            </div>
          )}
        </section>
        <section className="live-stats">
          <div className="stats-title">
            <BarChart3 size={22} aria-hidden="true" />
            <h2>Quizroom by the numbers</h2>
            <span className="live-pill">
              <i /> LIVE
            </span>
          </div>
          <dl>
            {metrics.map(([label, count, MetricIcon]) => (
              <div key={label}>
                <MetricIcon size={20} aria-hidden="true" />
                <dt>{label}</dt>
                <dd>{count?.toLocaleString() ?? '—'}</dd>
              </div>
            ))}
          </dl>
        </section>
      </section>
      <section className="features">
        <div className="section-head">
          <div>
            <h2>It’s giving genius.</h2>
            <p>Everything you need to get the room going.</p>
          </div>
          <ScanLine size={28} aria-hidden="true" />
        </div>
        <div className="feature-grid">
          {features.map(([title, description, emoji, style]) => (
            <article className={style} key={title}>
              <span className="feature-emoji" aria-hidden="true">
                {emoji}
              </span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>
    </>
  )
}

export function Footer() {
  return (
    <footer className="shell footer">
      <div>
        <a className="brand" href="/" aria-label="Quizroom home">
          <span>
            <Zap size={20} fill="currentColor" aria-hidden="true" />
          </span>
          quizroom<span className="brand-dot">.</span>
        </a>
        <p>Made for group chats with competitive tendencies.</p>
      </div>
      <nav aria-label="Footer">
        <a href="/host#topics">
          Pick a topic <ArrowUpRight size={15} aria-hidden="true" />
        </a>
        <a href="/join">
          Join a game <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </nav>
    </footer>
  )
}
