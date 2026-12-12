import { toast as sonner, type ExternalToast, type ToasterProps } from 'sonner'

/** 全站共用一個 id：新提示直接取代舊的，手機上不會疊成好幾則 */
export const TOAST_ID = 'app-toast'
export const TOAST_DURATION = 2200

/** 同時最多 1 則；放在頂端，不擋手機底部的內容與儲存列 */
export const TOASTER_PROPS = {
  position: 'top-center',
  visibleToasts: 1,
  duration: TOAST_DURATION,
  mobileOffset: { top: 'calc(env(safe-area-inset-top) + 8px)', left: 16, right: 16 },
} satisfies ToasterProps

type Show = (message: string, data?: ExternalToast) => string | number
const single = (show: Show): Show => (message, data) => show(message, { id: TOAST_ID, ...data })

export const toast = Object.assign(single(sonner), {
  success: single(sonner.success),
  error: single(sonner.error),
})
