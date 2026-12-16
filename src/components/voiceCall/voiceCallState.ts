import { create } from 'zustand'

/** 语音通话浮层开合状态。 */
export const useVoiceCall = create<{ open: boolean }>(() => ({ open: false }))

export const openVoiceCall = () => useVoiceCall.setState({ open: true })
export const closeVoiceCall = () => useVoiceCall.setState({ open: false })
