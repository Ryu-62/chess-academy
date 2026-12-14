import { useState, useEffect } from 'react'
export function Offline() {
  const [status, setStatus] = useState(''),
    [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    let live = true
    navigator.serviceWorker
      .getRegistration()
      .then((r) => {
        if (!live || !r) return
        const show = () => {
          if (live)
            setStatus(
              r.waiting
                ? '更新を受信しました。このアプリのタブをすべて閉じ、開き直してください。'
                : 'オフライン教材を準備済みです。',
            )
        }
        show()
        r.addEventListener('updatefound', () =>
          r.installing?.addEventListener('statechange', show),
        )
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])
  async function prepare() {
    setBusy(true)
    try {
      const reg = await navigator.serviceWorker.register('/sw.js')
      await reg.update()
      const worker = reg.installing
      if (worker)
        await new Promise<void>((resolve, reject) => {
          function check() {
            if (worker!.state === 'redundant') reject(Error())
            if (['installed', 'activated'].includes(worker!.state)) resolve()
          }
          worker.addEventListener('statechange', check)
          check()
        })
      setStatus(
        reg.waiting
          ? '更新を受信しました。すべてのタブを閉じて開き直してください。'
          : '講義・演習・CPU対局のオフライン準備が完了しました。',
      )
    } catch {
      setStatus(
        '準備できませんでした。接続と空き容量を確認して再試行してください。',
      )
    } finally {
      setBusy(false)
    }
  }
  if (!import.meta.env.PROD) return null
  return (
    <section>
      <h2>オフライン学習</h2>
      <p>教材と解析エンジンをこのブラウザに保存します。</p>
      <button
        disabled={busy || !('serviceWorker' in navigator)}
        onClick={prepare}
      >
        {busy ? '保存中…' : 'オフライン教材を準備・更新'}
      </button>
      {status && <p role="status">{status}</p>}
    </section>
  )
}
