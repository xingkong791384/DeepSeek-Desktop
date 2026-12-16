const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('deepseekDesktop', {
  platform: process.platform,
  /** Subscribe to native-menu actions; returns an unsubscribe function. */
  onAction: (callback) => {
    const listener = (_event, action) => callback(action)
    ipcRenderer.on('desktop:action', listener)
    return () => ipcRenderer.removeListener('desktop:action', listener)
  },
  openExternal: (url) => ipcRenderer.invoke('desktop:open-external', url),
  account: {
    getState: () => ipcRenderer.invoke('account:get-state'),
    getToken: () => ipcRenderer.invoke('account:get-token'),
    signIn: (locale) => ipcRenderer.invoke('account:sign-in', locale),
    signOut: (locale) => ipcRenderer.invoke('account:sign-out', locale),
    refresh: (locale) => ipcRenderer.invoke('account:refresh', locale),
    cancelSignIn: () => ipcRenderer.invoke('account:cancel-sign-in'),
    onState: (callback) => {
      const listener = (_event, state) => callback(state)
      ipcRenderer.on('account:state', listener)
      return () => ipcRenderer.removeListener('account:state', listener)
    },
  },
})
