import { useEffect } from 'react'

/** Names the browser tab. Screen readers read it out first. */
export function PageTitle({ children }: { children: string }) {
  useEffect(() => {
    document.title = `${children} · ChessMentor`
  }, [children])
  return null
}
