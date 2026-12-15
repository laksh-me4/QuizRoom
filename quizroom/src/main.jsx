import { QuestionUpload } from './QuestionUpload.jsx'
import { QrScanner } from './QrScanner.jsx'
import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { io } from 'socket.io-client'
import QRCode from 'qrcode'
import confetti from 'canvas-confetti'
import {
  ArrowRight,
  Check,
  CircleCheck,
  CircleX,
  Flag,
  Link,
  LockKeyhole,
  LogIn,
  Play,
  Presentation,
  RotateCcw,
  SlidersHorizontal,
  Timer,
  Trophy,
  UserRound,
  Users,
  X,
  Zap,
} from 'lucide-react'
import '@fontsource-variable/plus-jakarta-sans'
import '@fontsource-variable/bricolage-grotesque'
import { Community, Footer, Guide, Marquee } from './community.jsx'
import './style.css'

const topics = [
  [
    'general-knowledge',
    'General Knowledge',
    '🧠',
    'lilac',
    'A little bit of everything',
    'chill',
  ],
  ['science', 'Science', '🔬', 'mint', 'From atoms to outer space', 'spicy 🌶️'],
  ['history', 'History', '🏛️', 'peach', 'A trip through time', 'spicy 🌶️'],
  ['geography', 'Geography', '🌍', 'sky', 'Around the world', 'chill'],
  ['sports', 'Sports', '🏆', 'gold', 'On and off the field', 'chill'],
  ['movies-tv', 'Movies & TV', '🎬', 'rose', 'Lights, camera, trivia', 'chill'],
  ['technology', 'Technology', '💻', 'blue', 'All things digital', 'spicy 🌶️'],
  ['music', 'Music', '🎧', 'pink', 'Find your rhythm', 'chill'],
]
const avatars = [
  '👾',
  '🐸',
  '🦊',
  '🤖',
  '🦄',
  '🐙',
  '🐼',
  '👻',
  '🦖',
  '🐝',
  '🐱',
  '🐧',
]

function Avatar({ id }) {
  // The random player ID keeps the avatar stable through reconnects and rematches.
  const index = parseInt(id.slice(0, 4), 16) % avatars.length
  return (
    <span className="avatar" aria-hidden="true">
      {avatars[index]}
    </span>
  )
}
const icons = {
  ArrowRight,
  Check,
  CircleCheck,
  CircleX,
  Flag,
  Link,
  LockKeyhole,
  LogIn,
  Play,
  Presentation,
  RotateCcw,
  SlidersHorizontal,
  Timer,
  Trophy,
  UserRound,
  Users,
  X,
  Zap,
}
const shapes = ['▲', '◆', '●', '■']
const letters = ['A', 'B', 'C', 'D']
const colors = ['red', 'blue', 'yellow', 'green']
// A blank VITE_SERVER_URL uses the page origin. Socket.IO upgrades HTTPS
// connections to WSS and falls back to polling if the network blocks WebSocket.
const serverUrl =
  import.meta.env.VITE_SERVER_URL?.trim() || window.location.origin
const socket = io(serverUrl, {
  autoConnect: false,
  transports: ['websocket', 'polling'],
  tryAllTransports: true,
  reconnection: true,
  timeout: 8000,
})
socket.on('connect_error', () => {
  // A proxy can silently stall or close a WebSocket handshake. Start the next
  // connection attempt with polling, then let Socket.IO upgrade it if possible.
  socket.io.opts.transports = ['polling', 'websocket']
})
const storageKey = 'quizroom.session.'
const codeFromUrl = new URLSearchParams(location.search).get('code') || ''
const page = location.pathname.replace(/\/$/, '')
const startsOnJoin = page === '/join'
const startsOnHost = page === '/host'
const isHome = !startsOnJoin && !startsOnHost
const seat = startsOnJoin ? 'player' : 'host'
function storedSession() {
  if (isHome) return null
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey + seat))
    if (
      typeof saved?.token === 'string' &&
      /^[0-9]{6}$/.test(saved.code) &&
      (!codeFromUrl || saved.code === codeFromUrl)
    )
      return saved
  } catch {
    // The room still works when the browser denies storage access.
  }
  return null
}

function saveSession(session) {
  try {
    if (session)
      sessionStorage.setItem(storageKey + seat, JSON.stringify(session))
    else sessionStorage.removeItem(storageKey + seat)
  } catch {
    // The current tab can still reconnect using its in-memory token.
  }
}

function Glyph({ name, size = 20, ...props }) {
  const Component = icons[name]
  return (
    <Component size={size} strokeWidth={2.3} aria-hidden="true" {...props} />
  )
}
function Button({ children, icon, end, kind = '', ...props }) {
  return (
    <button className={`button ${kind}`} {...props}>
      {icon && <Glyph name={icon} size={18} />} {children}
      {end && <Glyph name={end} size={18} />}
    </button>
  )
}

function Header({ state }) {
  return (
    <header className="header">
      <div className="shell nav">
        <a className="brand" href="/" aria-label="Quizroom home">
          <span>
            <Glyph name="Zap" fill="currentColor" size={20} />
          </span>
          quizroom<span className="brand-dot">.</span>
        </a>
        {!state && (
          <nav className="nav-actions" aria-label="Game actions">
            {!startsOnJoin && (
              <a className="button outline" href="/join">
                <Glyph name="LogIn" size={17} /> Join a game
              </a>
            )}
            {!startsOnHost && (
              <a className="button primary" href="/host">
                <Glyph name="Presentation" size={17} /> Host a game
              </a>
            )}
          </nav>
        )}
        {state && (
          <span className="nav-tag">
            <Glyph
              name={state.role === 'host' ? 'Presentation' : 'UserRound'}
              size={17}
            />
            {state.role === 'host' ? 'Host view' : state.me.name}
          </span>
        )}
      </div>
    </header>
  )
}

function Hero() {
  const [code, setCode] = useState('')
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <span className="live-pill">
            <i /> LIVE MULTIPLAYER TRIVIA
          </span>
          <h1>
            Game on.
            <br />
            <em>Brains on.</em>
          </h1>
          <p>Pick a topic, invite your crew, and see who thinks fastest.</p>
        </div>
        <div className="hero-art" aria-hidden="true">
          <span className="orbit one" />
          <span className="orbit two" />
          <span className="spark star-one">✦</span>
          <span className="spark star-two">✧</span>
          <span className="art-card card-one">
            <Glyph name="Zap" fill="currentColor" size={30} />
          </span>
          <span className="art-card card-two">?</span>
          <span className="art-card card-three">✷</span>
        </div>
        <form className="quick-join" action="/join">
          <label htmlFor="quick-code">Join with code</label>
          <p>Got a code from your host?</p>
          <div className="quick-fields">
            <input
              id="quick-code"
              name="code"
              value={code}
              onChange={(event) =>
                setCode(event.target.value.replace(/\D/g, '').slice(0, 6))
              }
              placeholder="6-digit code"
              autoComplete="off"
              inputMode="numeric"
              pattern="[0-9]{6}"
              required
            />
            <Button kind="dark" end="ArrowRight">
              Join
            </Button>
          </div>
        </form>
      </section>
      <Marquee />
    </>
  )
}

function Home() {
  return (
    <>
      <main className="shell setup">
        <Hero />
        <Community socket={socket} />
      </main>
      <Footer />
    </>
  )
}

function Setup({ replay, onCreate, onCancel, error, pending }) {
  const [topic, setTopic] = useState('')
  const [seconds, setSeconds] = useState(30)
  const [quiz, setQuiz] = useState(null)
  const [importing, setImporting] = useState(false)
  const selected = topics.find((row) => row[0] === topic)
  const custom = topic === 'custom' ? quiz : null
  const summary =
    custom && custom.title.trim()
      ? `${custom.title.trim()} · ${custom.questions.length} questions`
      : selected && selected[1] + ' · 10 questions'
  return (
    <main className="shell setup host-setup">
      <div className="setup-grid">
        <section id="topics">
          <div className="section-head">
            <div>
              <h2>{replay ? 'Choose a new topic' : 'Pick your poison'}</h2>
              <p>Choose your topic, then lock in your game settings.</p>
            </div>
            <span className="topic-count">8 topics</span>
          </div>
          <div className="topics">
            {topics.map(([id, name, emoji, palette, description, vibe]) => (
              <button
                key={id}
                className={`topic ${palette} ${id === topic ? 'selected' : ''}`}
                onClick={() => setTopic(id)}
                aria-pressed={id === topic}
              >
                <span className="topic-top">
                  <span className="topic-emoji" aria-hidden="true">
                    {emoji}
                  </span>
                  <span className="question-count">10 Qs</span>
                </span>
                <span className="topic-name">{name}</span>
                <span className="topic-desc">{description}</span>
                <span className="topic-vibe">{vibe}</span>
                {id === topic && (
                  <span className="selection-check">
                    SELECTED <Glyph name="Check" size={12} />
                  </span>
                )}
              </button>
            ))}
          </div>
          <QuestionUpload
            quiz={quiz}
            onChange={setQuiz}
            onBusy={setImporting}
            onReady={(uploaded) => {
              setQuiz(uploaded)
              setTopic('custom')
            }}
          />
        </section>
        <aside className="sidebar">
          <section className="settings">
            <div className="settings-title">
              <span className="topic-icon lilac">
                <Glyph name="SlidersHorizontal" size={20} />
              </span>
              <div>
                <h2>Game settings</h2>
                <p>Lock in your timer.</p>
              </div>
            </div>
            <div className="timer-setting">
              <label htmlFor="time-range">Time per question</label>
              <output htmlFor="time-range">{seconds}s</output>
            </div>
            <input
              id="time-range"
              type="range"
              min="30"
              max="40"
              value={seconds}
              onChange={(event) => setSeconds(Number(event.target.value))}
              style={{ '--fill': (seconds - 30) * 10 + '%' }}
            />
            <div className="range-labels">
              <span>30 sec</span>
              <span>40 sec</span>
            </div>
            <div className="settings-divider" />
            <Button
              kind="primary wide"
              icon="Play"
              end="ArrowRight"
              disabled={!summary || pending || importing}
              onClick={() =>
                onCreate({ topic, seconds, ...(custom ? { custom } : {}) })
              }
            >
              {replay ? 'Create rematch' : 'Host a game'}
            </Button>
            <p className="settings-note">
              {summary ||
                (custom
                  ? 'Enter a title for your quiz'
                  : 'Select a topic or upload questions')}
            </p>
            {replay && (
              <Button kind="outline wide" onClick={onCancel}>
                Back to results
              </Button>
            )}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
          </section>
          {!replay && <Guide />}
        </aside>
      </div>
    </main>
  )
}

function Join({ onJoin, pending, error, initialCode }) {
  const [code, setCode] = useState(initialCode.replace(/\D/g, '').slice(0, 6))
  const [name, setName] = useState('')
  return (
    <main className="shell center-page">
      <form
        className="panel join-panel"
        onSubmit={(event) => {
          event.preventDefault()
          onJoin({ code, name })
        }}
      >
        <span className="topic-icon lilac large">
          <Glyph name="LogIn" size={29} />
        </span>
        <h1>Join a game</h1>
        <p>Code, nickname, let’s gooo.</p>
        <label htmlFor="code">Game code</label>
        <input
          id="code"
          autoComplete="off"
          inputMode="numeric"
          placeholder="000000"
          pattern="[0-9]{6}"
          required
          value={code}
          onChange={(event) =>
            setCode(event.target.value.replace(/\D/g, '').slice(0, 6))
          }
        />
        <QrScanner onCode={setCode} />
        <label htmlFor="nickname">Nickname</label>
        <input
          id="nickname"
          autoComplete="off"
          placeholder="Your nickname"
          required
          maxLength={24}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <Button kind="primary wide" end="ArrowRight" disabled={pending}>
          Join game
        </Button>
      </form>
    </main>
  )
}

function Lobby({ state, host, error }) {
  const [qr, setQr] = useState('')
  const [copied, setCopied] = useState(false)
  const [showLink, setShowLink] = useState(false)
  const url = new URL('/join?code=' + state.code, window.location.origin).href
  useEffect(() => {
    QRCode.toDataURL(url, {
      width: 240,
      margin: 2,
      color: { dark: '#18132F', light: '#FFFFFF' },
    })
      .then(setQr)
      .catch(() => setQr(''))
  }, [url])
  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setShowLink(true)
    }
  }
  if (state.role === 'player')
    return (
      <main className="shell center-page">
        <div className="panel waiting">
          <span className="topic-icon mint large">
            <Glyph name="Check" size={34} />
          </span>
          <h1>You’re in, {state.me.name}!</h1>
          <p>Waiting for the host to start…</p>
          <span className="nav-tag">{state.topic}</span>
        </div>
      </main>
    )
  return (
    <main className="shell game-screen">
      <div className="game-heading">
        <div>
          <span className="eyebrow">{state.topic}</span>
          <h1>Game lobby</h1>
        </div>
        <Button kind="outline" onClick={() => host('end')}>
          End game
        </Button>
      </div>
      <div className="lobby-grid">
        <section className="invite">
          <div>
            <span className="live-pill">
              <i /> ROOM OPEN
            </span>
            <h2>Join the game</h2>
            <p>Enter this code or scan the QR code.</p>
            <strong className="game-code">{state.code}</strong>
            <Button
              kind="light"
              icon={copied ? 'Check' : 'Link'}
              onClick={copy}
            >
              {copied ? 'Copied!' : 'Copy invite link'}
            </Button>
            {showLink && (
              <input
                className="invite-link"
                aria-label="Invite link"
                readOnly
                value={url}
                onFocus={(event) => event.target.select()}
              />
            )}
          </div>
          <a className="qr" href={url} aria-label="Open player join page">
            {qr && <img src={qr} alt="QR code for the player join page" />}
          </a>
        </section>
        <section className="panel roster">
          <div className="section-head">
            <h2>Players</h2>
            <span className="nav-tag">
              <Glyph name="Users" size={16} />
              {state.count} {state.count === 1 ? 'player' : 'players'}
            </span>
          </div>
          {state.players.length ? (
            <ul>
              {state.players.map((player) => (
                <li key={player.id}>
                  <Avatar id={player.id} />
                  <strong>{player.name}</strong>
                  {!player.online && <small>Offline</small>}
                  <button
                    className="icon-button"
                    aria-label={`Remove ${player.name}`}
                    onClick={() => host('remove', { id: player.id })}
                  >
                    <Glyph name="X" size={17} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty">
              <Glyph name="Users" size={30} />
              Waiting for players to join…
            </p>
          )}
          <Button
            kind="primary wide"
            icon="Play"
            disabled={!state.players.some((player) => player.online)}
            onClick={() => host('start')}
          >
            Start game
          </Button>
        </section>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </main>
  )
}

function Countdown({ state }) {
  const [clock, setClock] = useState(Date.now)
  const offset = React.useMemo(() => Date.now() - state.now, [state.now])
  useEffect(() => {
    const interval = setInterval(() => setClock(Date.now()), 100)
    return () => clearInterval(interval)
  }, [])
  const seconds = Math.min(
    state.seconds,
    Math.max(0, Math.ceil((state.deadline - clock + offset) / 1000)),
  )
  return (
    <span className={'timer ' + (seconds <= 5 ? 'urgent' : '')}>
      <Glyph name="Timer" size={25} />
      {seconds}s
    </span>
  )
}

function Question({ state, answer, host, pending, error }) {
  const player = state.role === 'player'
  const reveal = state.phase === 'reveal'
  const locked = state.selected !== null
  const correct = state.selected === state.correctIndex
  return (
    <main
      className={`shell game-screen question-screen ${player ? 'player-question' : ''} ${reveal ? 'is-reveal' : ''}`}
    >
      <div className="game-heading">
        <span className="nav-tag">
          {state.topic} · Question {state.index + 1}/{state.total}
        </span>
        {!reveal && <Countdown state={state} />}
      </div>
      <div className="question-progress">
        <span
          style={{ width: ((state.index + 1) / state.total) * 100 + '%' }}
        />
      </div>
      {player && reveal && (
        <div
          className={`feedback ${correct ? 'correct' : 'wrong'}`}
          role="status"
        >
          <Glyph name={correct ? 'CircleCheck' : 'CircleX'} size={30} />
          <div>
            <h2>
              {correct ? 'Correct!' : locked ? 'Incorrect' : 'Time’s up!'}
            </h2>
            <p>
              +{state.points} points · {state.me.score} total · Rank #
              {state.me.rank}
            </p>
          </div>
        </div>
      )}
      <h1 className="question-text">{state.question}</h1>
      <div className="answers">
        {state.options.map((option, index) => {
          const active = reveal && state.correctIndex === index
          const count = reveal ? state.counts[index] : 0
          const tile = (
            <>
              <span className="shape">{shapes[index]}</span>
              <span>{option}</span>
              {(active || (locked && state.selected === index)) && (
                <Glyph name={active || !reveal ? 'Check' : 'X'} size={23} />
              )}
            </>
          )
          const className = `answer ${colors[index]} ${active ? 'right' : ''} ${reveal && !active ? 'dim' : ''} ${locked && state.selected !== index && !reveal ? 'dim' : ''}`
          return player && !reveal ? (
            <button
              key={option}
              className={className}
              aria-pressed={state.selected === index}
              disabled={locked || pending}
              onClick={() => answer(index)}
            >
              {tile}
            </button>
          ) : (
            <div key={option} className={className}>
              {tile}
              {reveal && !player && (
                <strong className="answer-count">{count}</strong>
              )}
            </div>
          )
        })}
      </div>
      {reveal && !player && (
        <div className="chart" aria-label="Answer distribution">
          {state.counts.map((count, index) => (
            <div className="bar-row" key={index}>
              <strong aria-label={`Option ${letters[index]}`}>
                {shapes[index]}
              </strong>
              <div className="bar-track">
                <div
                  className={'bar ' + colors[index]}
                  style={{
                    width:
                      (state.answered ? (count / state.answered) * 100 : 0) +
                      '%',
                  }}
                />
              </div>
              <span>{count}</span>
            </div>
          ))}
        </div>
      )}
      <div className="question-actions">
        {!player && (
          <span>
            <Glyph name="Users" size={17} /> {state.answered} of {state.count}{' '}
            answered
          </span>
        )}
        {reveal && !player && (
          <Button kind="primary" end="ArrowRight" onClick={() => host('next')}>
            Next
          </Button>
        )}
        {player && !reveal && locked && (
          <span role="status">
            <Glyph name="LockKeyhole" size={17} /> Answer locked in
          </span>
        )}
        {player && reveal && <span>Waiting for the host…</span>}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </main>
  )
}

function Ranking({ rows, final, total }) {
  return (
    <div className="panel table-panel">
      <table>
        <thead>
          <tr>
            <th scope="col">Rank</th>
            <th scope="col">Player</th>
            {final && <th scope="col">Correct</th>}
            <th scope="col">Score</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>
                <strong>#{row.rank}</strong>
                {!final && row.change !== 0 && (
                  <span
                    className={row.change > 0 ? 'rank-up' : 'rank-down'}
                    aria-label={row.change > 0 ? 'Up' : 'Down'}
                  >
                    {row.change > 0 ? '↑' : '↓'}
                    {Math.abs(row.change)}
                  </span>
                )}
              </td>
              <td>
                <span className="table-player">
                  <Avatar id={row.id} />
                  {row.name}
                </span>
              </td>
              {final && (
                <td>
                  {row.correct}/{total}
                </td>
              )}
              <td>
                <strong>{row.score.toLocaleString()}</strong>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Results({ state, host, onReplay, error }) {
  const final = state.phase === 'final'
  const player = state.role === 'player'
  useEffect(() => {
    if (
      !final ||
      (player && state.me.rank !== 1) ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return
    const timer = setTimeout(
      () =>
        confetti({
          particleCount: 115,
          spread: 85,
          origin: { y: 0.42 },
          disableForReducedMotion: true,
        }),
      player ? 300 : 1450,
    )
    return () => clearTimeout(timer)
  }, [final, player, state.me?.rank])
  if (player && final) {
    const rank = state.me.rank
    return (
      <main className="shell center-page">
        <div className={`panel waiting personal place-${rank}`}>
          <span className="topic-icon gold large">
            <Glyph name={rank <= 3 ? 'Trophy' : 'Flag'} size={32} />
          </span>
          <h1>{rank === 1 ? 'You won!' : 'Game complete!'}</h1>
          <p>{state.me.name}</p>
          <div className="personal-stats">
            <div>
              <strong>#{rank}</strong>Final rank
            </div>
            <div>
              <strong>{state.me.score.toLocaleString()}</strong>Total points
            </div>
            <div>
              <strong>
                {state.me.correct}/{state.total}
              </strong>
              Correct
            </div>
          </div>
          <p>Stay here to join a rematch.</p>
          <Button
            kind="outline"
            onClick={() => {
              socket.emit('leave')
              saveSession(null)
              location.href = '/join'
            }}
          >
            Leave game
          </Button>
        </div>
      </main>
    )
  }
  return (
    <main className="shell game-screen results">
      <div className="game-heading">
        <div>
          <span className="eyebrow">
            {state.topic} ·{' '}
            {final
              ? 'Game complete'
              : `Question ${state.index + 1}/${state.total}`}
          </span>
          <h1>{final ? 'Final results' : 'Scoreboard'}</h1>
        </div>
        {!player && !final && (
          <Button kind="primary" end="ArrowRight" onClick={() => host('next')}>
            {state.index + 1 === state.total
              ? 'Final results'
              : 'Next question'}
          </Button>
        )}
      </div>
      {final && (
        <div className="podium">
          {[2, 1, 3].map((rank) => {
            const row = state.rows[rank - 1]
            return (
              row && (
                <div
                  className={`podium-place place-${rank}`}
                  key={rank}
                  style={{ '--delay': (3 - rank) * 0.65 + 's' }}
                >
                  <div className="podium-name">
                    <span className="podium-medal" aria-hidden="true">
                      {['👑', '🥈', '🥉'][rank - 1]}
                    </span>
                    <strong>{row.name}</strong>
                    <span>{row.score.toLocaleString()} pts</span>
                  </div>
                  <div className="pedestal">{rank}</div>
                </div>
              )
            )
          })}
        </div>
      )}
      <h2>{final ? 'Full leaderboard' : 'Top 5 players'}</h2>
      <Ranking
        rows={final ? state.rows : state.rows.slice(0, 5)}
        final={final}
        total={state.total}
      />
      {player && !final && (
        <p className="personal-line" role="status">
          {state.points
            ? 'Correct!'
            : state.selected === null
              ? 'Time’s up!'
              : 'Incorrect'}{' '}
          · +{state.points} points · {state.me.score} total · Rank #
          {state.me.rank}
        </p>
      )}
      {final && (
        <div className="result-actions">
          <Button kind="outline" onClick={() => host('end')}>
            End game
          </Button>
          <Button kind="primary" icon="RotateCcw" onClick={onReplay}>
            Play again
          </Button>
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </main>
  )
}

function App() {
  const [state, setState] = useState(null)
  const [initialSession] = useState(storedSession)
  const session = useRef(initialSession)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState(false)
  const [connected, setConnected] = useState(false)
  const [connectedOnce, setConnectedOnce] = useState(false)
  const [slowStartup, setSlowStartup] = useState(false)
  const [replay, setReplay] = useState(false)
  const [restoring, setRestoring] = useState(Boolean(initialSession))

  useEffect(() => {
    const startupTimer = setTimeout(() => setSlowStartup(true), 1200)
    function clear(message) {
      session.current = null
      saveSession(null)
      setState(null)
      setReplay(false)
      setRestoring(false)
      setError('')
      setNotice(
        seat === 'host' && message === 'The host ended the game.'
          ? ''
          : message,
      )
    }

    function connectedNow() {
      clearTimeout(startupTimer)
      setConnected(true)
      setConnectedOnce(true)
      const current = session.current
      if (!current) return
      const connectionId = socket.id
      socket.timeout(10_000).emit('resume', current, (failure, response) => {
        if (session.current !== current || socket.id !== connectionId) return
        if (failure) {
          // Restore again through a new connection if this connection got
          // stuck, keeping the private token for the next handshake.
          socket.disconnect().connect()
        } else if (response.error) {
          clear(response.error)
        }
      })
    }

    function disconnected() {
      setConnected(false)
    }

    function sync(next) {
      setState(next)
      setRestoring(false)
      if (next.phase !== 'final') setReplay(false)
    }

    socket
      .on('state', sync)
      .on('exit', clear)
      .on('connect', connectedNow)
      .on('disconnect', disconnected)
      .connect()

    return () => {
      clearTimeout(startupTimer)
      socket
        .off('state', sync)
        .off('exit', clear)
        .off('connect', connectedNow)
        .off('disconnect', disconnected)
        .disconnect()
    }
  }, [])

  function command(event, data) {
    setError('')
    setNotice('')
    if (!socket.connected) {
      setError('You’re offline. Reconnect and try again.')
      return
    }
    setPending(true)
    socket.timeout(6000).emit(event, data, (failure, response) => {
      setPending(false)
      if (failure) setError('The server did not respond. Try again.')
      else if (response.error) setError(response.error)
      else if (response.session) {
        session.current = response.session
        saveSession(response.session)
        if (event === 'join')
          history.replaceState(null, '', '/join?code=' + response.session.code)
      }
    })
  }

  function host(action, extra) {
    command('host', {
      action,
      phase: state.phase,
      index: state.index,
      ...extra,
    })
  }
  let view
  if (isHome) view = <Home />
  else if (!connectedOnce && slowStartup)
    view = (
      <main className="shell center-page">
        <p role="status">Waking up the server…</p>
      </main>
    )
  else if (restoring)
    view = (
      <main className="shell center-page">
        <p role="status">Reconnecting to your room…</p>
      </main>
    )
  else if (replay || (!state && startsOnHost))
    view = (
      <Setup
        replay={replay}
        onCancel={() => {
          setReplay(false)
          setError('')
        }}
        onCreate={(setup) =>
          replay ? host('replay', setup) : command('create', setup)
        }
        pending={pending || !connected}
        error={error}
      />
    )
  else if (!state)
    view = (
      <Join
        initialCode={codeFromUrl}
        onJoin={(data) =>
          command('join', {
            ...data,
            token:
              session.current?.code === data.code
                ? session.current.token
                : undefined,
          })
        }
        pending={pending || !connected}
        error={error}
      />
    )
  else if (state.phase === 'lobby')
    view = <Lobby state={state} host={host} error={error} />
  else if (state.phase === 'question' || state.phase === 'reveal')
    view = (
      <Question
        state={state}
        host={host}
        answer={(choice) => command('answer', { choice, index: state.index })}
        pending={pending || !connected}
        error={error}
      />
    )
  else
    view = (
      <Results
        state={state}
        host={host}
        onReplay={() => {
          setReplay(true)
          setError('')
        }}
        error={error}
      />
    )
  return (
    <>
      <Header state={state} />
      {notice && (
        <p className="connection" role="status">
          {notice}
        </p>
      )}
      {connectedOnce && !connected && (
        <p className="connection" role="status">
          Connection lost. Reconnecting…
        </p>
      )}
      {view}
    </>
  )
}

createRoot(document.getElementById('root')).render(<App />)
