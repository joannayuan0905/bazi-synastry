import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react'
import { createReadingController, type ReadingTarget } from './aiReading'
import { aiConfigStore } from './llmConfig'

export const useAiConfig = () => useSyncExternalStore(aiConfigStore.subscribe, aiConfigStore.get, aiConfigStore.get)

/** 由 App 提供：任何 AI 卡片都能打開「AI 設定」 */
export const AiSettingsContext = createContext<{ open: () => void }>({ open: () => {} })
export const useOpenAiSettings = () => useContext(AiSettingsContext).open

/** 卡片只是背景 job 的 view：卸載或 target 改變只換訂閱，不中止請求；viewKey（未設 Key 時也算得出）改變也重設畫面 */
export function useAiReading(target: ReadingTarget | null, viewKey: string | null) {
  const [ctrl] = useState(() => createReadingController())
  const state = useSyncExternalStore(ctrl.subscribe, ctrl.getState, ctrl.getState)
  useEffect(() => {
    ctrl.setTarget(target)
  }, [ctrl, target, viewKey])
  useEffect(() => () => ctrl.dispose(), [ctrl])
  return { state, ctrl }
}

const DESKTOP = '(min-width: 640px)'

export function useIsDesktop(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(DESKTOP)
      m.addEventListener('change', cb)
      return () => m.removeEventListener('change', cb)
    },
    () => window.matchMedia(DESKTOP).matches,
    () => true,
  )
}
