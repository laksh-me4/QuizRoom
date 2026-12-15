import { loadEnvFile } from 'node:process'
import { fileURLToPath } from 'node:url'

try {
  loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)))
} catch (error) {
  if (error.code !== 'ENOENT') throw error
}

export const port = Number(process.env.PORT || 3000)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535.')
}

const clientOrigin = process.env.CLIENT_ORIGIN?.trim()
if (clientOrigin) {
  const url = new URL(clientOrigin)
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.origin !== clientOrigin.replace(/\/$/, '')
  ) {
    throw new Error(
      'CLIENT_ORIGIN must be a single HTTP(S) origin without a path.',
    )
  }
}

function allowedOrigin(request) {
  const origin = request.headers.origin
  if (!origin) return true
  if (clientOrigin) return origin === clientOrigin.replace(/\/$/, '')
  // Same-origin browser requests work by default, including behind a TLS proxy
  // that preserves the public Host header. Polling GETs may omit Origin.
  try {
    const url = new URL(origin)
    return (
      ['http:', 'https:'].includes(url.protocol) &&
      url.origin === origin &&
      url.host === request.headers.host
    )
  } catch {
    return false
  }
}

export const socketOptions = {
  // CORS covers polling. Engine.IO's handshake check also covers WebSocket.
  cors: (request, callback) =>
    callback(null, {
      origin: allowedOrigin(request) ? request.headers.origin || false : false,
      methods: ['GET', 'POST'],
    }),
  allowRequest: (request, callback) => callback(null, allowedOrigin(request)),
}
