import { useState } from 'react'

// ID photos and verification documents come from a private bucket as presigned
// links that stop working after 5 minutes. When one fails to load, the usual
// cause is an expired link, so ask the owner of the data to refetch (which
// returns freshly signed URLs) instead of leaving a broken image. A link that
// still fails after the refetch shows a message and a manual retry, rather
// than looping.
export function VerificationImage({ src, alt, className, onExpired }) {
  const [failedSrc, setFailedSrc] = useState(null)
  if (!src) return null

  if (failedSrc === src) {
    return (
      <div className="flex flex-col items-center justify-center gap-1 p-4 text-center text-xs text-muted-foreground bg-muted min-h-24" role="status">
        <span>This photo link has expired.</span>
        {onExpired && (
          <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); onExpired() }} className="font-semibold underline">
            Reload
          </button>
        )}
      </div>
    )
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      onError={() => {
        setFailedSrc(src)
        onExpired?.()
      }}
    />
  )
}
