import { maxQuizTitleLength, validateQuestions } from '../shared/questions.js'
import { port, socketOptions } from './config.js'
import { createCommunity } from './community.js'
import express from 'express'
import { createServer } from 'node:http'
import { randomInt, randomUUID } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Server } from 'socket.io'

const app = express()
app.disable('x-powered-by')
app.get('/health', (_request, response) => {
  response.set('Cache-Control', 'no-store').json({ status: 'ok' })
})
const http = createServer(app)
const io = new Server(http, socketOptions)
const community = createCommunity(io)
const topicsDir = new URL('../topics/', import.meta.url)
const topics = new Map(
  readdirSync(topicsDir)
    .filter((file) => file.endsWith('.json'))
    .map((file) => [
      file.slice(0, -5),
      JSON.parse(readFileSync(new URL(file, topicsDir))),
    ]),
)
// This shared Map requires one server process/replica. Horizontal scaling
// requires shared authoritative game state. A process restart clears all rooms.
const rooms = new Map()
const roomLifetime = 30 * 60 * 1000
const hostGrace = 60_000
const lobbyGrace = 20_000

function shuffle(questions) {
  const shuffled = [...questions]
  for (let index = shuffled.length - 1; index > 0; index--) {
    const swap = randomInt(index + 1)
    ;[shuffled[index], shuffled[swap]] = [shuffled[swap], shuffled[index]]
  }
  return shuffled
}

function leaderboard(room) {
  return [...room.players.values()]
    .sort((a, b) => b.score - a.score || a.time - b.time || a.order - b.order)
    .map((player, index) => ({
      id: player.id,
      name: player.name,
      rank: index + 1,
      score: player.score,
      correct: player.correct,
      online: Boolean(player.socket),
      change: room.previousRanks.get(player.id)
        ? room.previousRanks.get(player.id) - index - 1
        : 0,
    }))
}

// Every recipient gets a fresh view. Correct answers and response counts are
// withheld until scoring has closed the round.
function publish(room) {
  if (room.phase !== 'final') room.activity = Date.now()
  const { phase, code, index, topic, seconds, started, deadline } = room
  const question = room.questions[index]
  const results = ['reveal', 'scoreboard', 'final'].includes(phase)
  const rows = leaderboard(room)
  const byId = new Map(rows.map((row) => [row.id, row]))
  const common = {
    phase,
    code,
    index,
    total: room.questions.length,
    topic,
    seconds,
    started,
    deadline,
    now: Date.now(),
    answered: room.answers.size,
    count: rows.length,
    ...(question && phase !== 'final'
      ? {
          question: question.question,
          options: question.options,
          ...(results
            ? { correctIndex: question.correctIndex, counts: room.counts }
            : {}),
        }
      : {}),
  }
  room.hostSocket?.emit('state', {
    ...common,
    role: 'host',
    ...(phase === 'lobby' ? { players: rows } : {}),
    ...(results ? { rows } : {}),
  })
  for (const player of room.players.values()) {
    player.socket?.emit('state', {
      ...common,
      role: 'player',
      me: byId.get(player.id),
      ...(phase === 'scoreboard' ? { rows: rows.slice(0, 5) } : {}),
      selected: room.answers.get(player.id)?.choice ?? null,
      points: player.points,
    })
  }
}

// Phase flow: lobby → question → reveal → scoreboard → question/final.
// Only the server clock can close or score a question.
function reveal(room) {
  if (room.phase !== 'question') return
  clearTimeout(room.timer)
  const correctIndex = room.questions[room.index].correctIndex
  room.counts = [0, 0, 0, 0]
  for (const player of room.players.values()) {
    const answer = room.answers.get(player.id)
    player.points = 0
    if (!answer) {
      player.time += room.seconds * 1000
      continue
    }
    room.counts[answer.choice]++
    player.time += answer.elapsed
    if (answer.choice === correctIndex) {
      player.points = Math.round(
        1000 * (1 - answer.elapsed / (room.seconds * 2000)),
      )
      player.score += player.points
      player.correct++
    }
  }
  room.phase = 'reveal'
  publish(room)
}

function nextQuestion(room) {
  room.previousRanks =
    room.index < 0
      ? new Map()
      : new Map(leaderboard(room).map((row) => [row.id, row.rank]))
  room.index++
  room.phase = 'question'
  room.answers = new Map()
  room.started = Date.now()
  room.deadline = room.started + room.seconds * 1000
  room.timer = setTimeout(() => reveal(room), room.seconds * 1000)
  publish(room)
}

function resolveSetup({ topic, seconds, custom }) {
  if (!Number.isInteger(seconds) || seconds < 30 || seconds > 40)
    return { error: 'Choose a timer from 30 to 40 seconds.' }
  if (topic !== 'custom') {
    const preset = topics.get(topic)
    if (!preset)
      return { error: 'Choose a topic or upload your own questions.' }
    return { topic: preset.topic, questions: preset.questions, seconds }
  }

  const title = typeof custom?.title === 'string' ? custom.title.trim() : ''
  if (!title || title.length > maxQuizTitleLength)
    return {
      error: `Enter a quiz title of 1–${maxQuizTitleLength} characters.`,
    }
  const result = validateQuestions(custom.questions)
  if (result.error) return result
  return { topic: title, questions: result.questions, seconds }
}

function configure(room, { topic, seconds, questions }) {
  Object.assign(room, {
    topic,
    seconds,
    phase: 'lobby',
    index: -1,
    questions: shuffle(questions),
    answers: new Map(),
    previousRanks: new Map(),
    counts: [],
    started: null,
    deadline: null,
  })
  for (const [token, player] of room.players) {
    Object.assign(player, { score: 0, correct: 0, time: 0, points: 0 })
    if (!player.socket) scheduleLobbyRemoval(room, token, player)
  }
}

function scheduleLobbyRemoval(room, token, player) {
  clearTimeout(player.lobbyTimer)
  player.lobbyTimer = setTimeout(() => {
    if (room.phase !== 'lobby' || player.socket) return
    room.players.delete(token)
    publish(room)
  }, lobbyGrace).unref()
}

function scheduleExpiry(room) {
  const remaining = roomLifetime - (Date.now() - room.activity)
  if (remaining <= 0) {
    closeRoom(room, 'This room expired.')
    return
  }
  room.expiryTimer = setTimeout(() => scheduleExpiry(room), remaining).unref()
}

function closeRoom(room, message) {
  if (!rooms.delete(room.code)) return
  clearTimeout(room.timer)
  clearTimeout(room.hostTimer)
  clearTimeout(room.expiryTimer)
  room.hostSocket?.emit('exit', message)
  for (const player of room.players.values()) {
    clearTimeout(player.lobbyTimer)
    player.socket?.emit('exit', message)
  }
}

io.on('connection', (socket) => {
  community.send(socket)
  socket.on('community:subscribe', () => community.send(socket))
  // A private token binds each reconnect to its existing seat or host session.
  // A nickname by itself never grants access to someone else's score.
  function detach() {
    const { code, token } = socket.data
    delete socket.data.code
    delete socket.data.token
    const room = rooms.get(code)
    if (!room) return
    if (room.hostSocket === socket) {
      room.hostSocket = null
      room.hostTimer = setTimeout(() => {
        closeRoom(room, 'The host disconnected. This game has ended.')
      }, hostGrace).unref()
    } else {
      const player = room.players.get(token)
      if (player?.socket !== socket) return
      player.socket = null
      if (room.phase === 'lobby') scheduleLobbyRemoval(room, token, player)
    }
    publish(room)
  }

  function attach(room, token, player) {
    if (socket.data.code !== room.code || socket.data.token !== token) detach()
    const previous = player ? player.socket : room.hostSocket
    if (previous && previous !== socket) {
      delete previous.data.code
      delete previous.data.token
      previous.emit('exit', 'This session was opened on another device.')
    }
    if (player) {
      clearTimeout(player.lobbyTimer)
      player.socket = socket
    } else {
      clearTimeout(room.hostTimer)
      room.hostSocket = socket
    }
    Object.assign(socket.data, { code: room.code, token })
    return { code: room.code, token }
  }

  // Client commands return acknowledgements for inline errors. State broadcasts
  // are the only way clients advance to another gameplay screen.
  function command(event, handler) {
    socket.on(event, (data, ack) => {
      if (typeof ack !== 'function') return
      const result = handler(data && typeof data === 'object' ? data : {})
      ack(result)
    })
  }

  command('create', (input) => {
    const setup = resolveSetup(input)
    if (setup.error) return setup
    let code
    do code = String(randomInt(100000, 1000000))
    while (rooms.has(code))
    const room = {
      code,
      hostToken: randomUUID(),
      players: new Map(),
      sequence: 0,
      activity: Date.now(),
    }
    configure(room, setup)
    rooms.set(code, room)
    scheduleExpiry(room)
    const session = attach(room, room.hostToken)
    publish(room)
    return { session }
  })

  command('join', ({ code, name, token }) => {
    const room = rooms.get(code)
    if (!room)
      return {
        error: 'Game code not found. Check the six digits and try again.',
      }
    const player = room.players.get(token)
    if (player) {
      const session = attach(room, token, player)
      publish(room)
      return { session }
    }
    if (room.phase !== 'lobby')
      return { error: 'This game has already started.' }
    const nickname =
      typeof name === 'string' ? name.trim().normalize('NFKC') : ''
    if (!nickname) return { error: 'Enter a nickname to join the game.' }
    if (nickname.length > 24)
      return { error: 'Enter a nickname between 1 and 24 characters.' }
    if (
      [...room.players.values()].some(
        (row) => row.name.toLowerCase() === nickname.toLowerCase(),
      )
    ) {
      return { error: 'That nickname is already taken in this room.' }
    }
    const id = randomUUID()
    const secret = randomUUID()
    const newPlayer = {
      id,
      name: nickname,
      order: room.sequence++,
      score: 0,
      correct: 0,
      time: 0,
      points: 0,
    }
    room.players.set(secret, newPlayer)
    community.record('players')
    const session = attach(room, secret, newPlayer)
    publish(room)
    return { session }
  })

  command('resume', ({ code, token }) => {
    const room = rooms.get(code)
    const player = room?.players.get(token)
    if (!room || (room.hostToken !== token && !player))
      return { error: 'This session has ended.' }
    const session = attach(room, token, player)
    publish(room)
    return { session }
  })

  command('answer', ({ index, choice }) => {
    const room = rooms.get(socket.data.code)
    const player = room?.players.get(socket.data.token)
    const now = Date.now()
    if (
      player?.socket !== socket ||
      room.phase !== 'question' ||
      index !== room.index ||
      now >= room.deadline
    ) {
      return { error: 'This question is closed.' }
    }
    if (room.answers.has(player.id))
      return { error: 'Your answer is already locked in.' }
    if (!Number.isInteger(choice) || choice < 0 || choice > 3)
      return { error: 'Select an answer.' }
    room.answers.set(player.id, {
      choice,
      elapsed: Math.max(0, now - room.started),
    })
    community.record('answers')
    if (room.answers.size === room.players.size) reveal(room)
    else publish(room)
    return {}
  })

  command('host', ({ action, id, topic, seconds, custom, phase, index }) => {
    const room = rooms.get(socket.data.code)
    if (room?.hostSocket !== socket)
      return { error: 'Host session unavailable.' }
    if (phase !== room.phase || index !== room.index)
      return { error: 'The game has moved on.' }
    if (action === 'remove' && room.phase === 'lobby') {
      for (const [token, player] of room.players) {
        if (player.id !== id) continue
        room.players.delete(token)
        clearTimeout(player.lobbyTimer)
        player.socket?.emit('exit', 'The host removed you from the lobby.')
        break
      }
    } else if (
      action === 'start' &&
      room.phase === 'lobby' &&
      [...room.players.values()].some((player) => player.socket)
    ) {
      nextQuestion(room)
      return {}
    } else if (action === 'next' && room.phase === 'reveal') {
      room.phase = 'scoreboard'
    } else if (action === 'next' && room.phase === 'scoreboard') {
      if (room.index === room.questions.length - 1) {
        room.phase = 'final'
        room.activity = Date.now()
        community.record(
          'games',
          leaderboard(room)
            .slice(0, 3)
            .map(({ name, score }) => ({
              name,
              score,
              topic: room.topic,
            })),
        )
      } else {
        nextQuestion(room)
        return {}
      }
    } else if (action === 'replay' && room.phase === 'final') {
      const setup = resolveSetup({ topic, seconds, custom })
      if (setup.error) return setup
      configure(room, setup)
    } else if (action === 'end') {
      closeRoom(room, 'The host ended the game.')
      return {}
    } else return { error: 'That action is unavailable right now.' }
    publish(room)
    return {}
  })

  socket.on('leave', detach)
  socket.on('disconnect', detach)
})

if (process.argv.includes('--dev')) {
  const { createServer: createVite } = await import('vite')
  const vite = await createVite({
    server: { middlewareMode: true, hmr: { server: http } },
  })
  app.use(vite.middlewares)
} else {
  const dist = fileURLToPath(new URL('../dist/', import.meta.url))
  app.use(express.static(dist))
  // Direct navigation to SPA routes works while missing assets still return 404.
  app.get('/{*path}', (request, response, next) => {
    if (request.path.startsWith('/assets/') || !request.accepts('html'))
      return next()
    response.sendFile('index.html', { root: dist, maxAge: 0 })
  })
}
http.listen(port, '0.0.0.0')
