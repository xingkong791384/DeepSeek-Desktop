import type { ChatModel } from './api/types.js'

/** 对话模式：快速模式走 flash，专家模式走 v4-pro。 */
export type ChatMode = 'fast' | 'expert'

/** 每个模式对应的服务端模型。 */
export const MODE_MODEL: Record<ChatMode, ChatModel> = {
  fast: 'deepseek-flash',
  expert: 'deepseek-v4-pro',
}

export const isChatMode = (value: unknown): value is ChatMode =>
  value === 'fast' || value === 'expert'
