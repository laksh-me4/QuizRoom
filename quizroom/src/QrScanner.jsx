import React, { useEffect, useRef, useState } from 'react'
import { ScanLine } from 'lucide-react'

export function codeFromQr(text) {
  if (/^\d{6}$/.test(text)) return text
  try {
    const url = new URL(text)
    const code = url.searchParams.get('code')
    if (
      url.origin === window.location.origin &&
      url.pathname.replace(/\/$/, '') === '/join' &&
      /^\d{6}$/.test(code ?? '')
    )
      return code
  } catch {
    // Keep scanning if this QR is unrelated.
  }
  return null
}

export function QrScanner({ onCode }) {
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState('')
  const videoRef = useRef(null)

  useEffect(() => {
    if (!open) return
    let frame
    let stream
    let stopped = false

    async function scan() {
      try {
        if (!navigator.mediaDevices?.getUserMedia)
          throw new Error(
            'Camera scanning needs an HTTPS page. Use your phone’s camera or enter the code.',
          )
        const { default: decode } = await import('jsqr')
        if (stopped) return
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' } },
        })
        if (stopped) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }
        const video = videoRef.current
        video.srcObject = stream
        await video.play()
        if (stopped) return
        const canvas = document.createElement('canvas')
        const context = canvas.getContext('2d', { willReadFrequently: true })
        if (!context)
          throw new Error(
            'Camera scanning is unavailable. Enter the game code instead.',
          )

        let lastScan = 0
        function read(now) {
          if (stopped) return
          if (now - lastScan >= 120 && video.videoWidth) {
            lastScan = now
            canvas.width = Math.min(video.videoWidth, 640)
            canvas.height = Math.round(
              (video.videoHeight * canvas.width) / video.videoWidth,
            )
            context.drawImage(video, 0, 0, canvas.width, canvas.height)
            const pixels = context.getImageData(
              0,
              0,
              canvas.width,
              canvas.height,
            )
            const result = decode(pixels.data, pixels.width, pixels.height)
            if (result) {
              const code = codeFromQr(result.data)
              if (code) {
                onCode(code)
                setMessage('Game code scanned. Enter your nickname to join.')
                setOpen(false)
                return
              }
              setMessage(
                'Point the camera at this site’s Quizroom lobby QR code.',
              )
            }
          }
          frame = requestAnimationFrame(read)
        }
        setMessage('Point your camera at the lobby QR code.')
        frame = requestAnimationFrame(read)
      } catch (failure) {
        if (!stopped) {
          setMessage(
            failure.name === 'Error'
              ? failure.message
              : 'Could not access your camera. Check camera permissions or enter the game code.',
          )
          setOpen(false)
        }
      }
    }

    void scan()
    return () => {
      stopped = true
      cancelAnimationFrame(frame)
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [open, onCode])

  return (
    <div className="qr-scanner">
      <button
        className="button outline wide"
        type="button"
        onClick={() => {
          setMessage(open ? '' : 'Opening camera…')
          setOpen(!open)
        }}
      >
        <ScanLine size={18} aria-hidden="true" />{' '}
        {open ? 'Close camera' : 'Scan QR code'}
      </button>
      {open && (
        <video ref={videoRef} playsInline muted aria-label="Camera preview" />
      )}
      {message && <p role="status">{message}</p>}
    </div>
  )
}
