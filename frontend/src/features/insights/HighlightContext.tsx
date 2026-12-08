import { createContext, useContext, useState, type ReactNode } from 'react'
import type { ChatHighlight } from '@/types/insights'

interface HighlightContextValue {
  highlight: ChatHighlight | null
  setHighlight: (h: ChatHighlight | null) => void
  clearHighlight: () => void
}

const HighlightContext = createContext<HighlightContextValue>({
  highlight: null,
  setHighlight: () => {},
  clearHighlight: () => {},
})

export function HighlightProvider({ children }: { children: ReactNode }) {
  const [highlight, setHighlight] = useState<ChatHighlight | null>(null)
  return (
    <HighlightContext.Provider
      value={{ highlight, setHighlight, clearHighlight: () => setHighlight(null) }}
    >
      {children}
    </HighlightContext.Provider>
  )
}

export function useChatHighlight() {
  return useContext(HighlightContext)
}
