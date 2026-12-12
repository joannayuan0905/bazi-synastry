import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** 合盤 prose 裡的人名：去掉「範例・」前綴（人物清單與標題照原名顯示） */
export const proseName = (text: string) => text.replaceAll('範例・', '')
