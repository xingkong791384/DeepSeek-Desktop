const { app, BrowserWindow, Menu, ipcMain, shell } = require('electron')
const path = require('node:path')
const account = require('./account.cjs')

app.setName('DeepSeek')
// Keep this clone's storage separate from any other DeepSeek tool on the machine.
const userDataOverride = process.env.DS_USER_DATA_DIR
app.setPath(
  'userData',
  userDataOverride && path.isAbsolute(userDataOverride)
    ? userDataOverride
    : path.join(app.getPath('appData'), 'DeepSeek Desktop'),
)
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')
app.setAppUserModelId('com.deepseek.desktop')

const isDev = Boolean(process.env.DS_DESKTOP_DEV_URL && !app.isPackaged)

/** Send a command from the native menu to the focused renderer. */
const sendAction = (action) => {
  const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
  win?.webContents.send('desktop:action', action)
}

const buildMenu = () =>
  Menu.buildFromTemplate([
    {
      label: '文件',
      submenu: [
        {
          label: '开启新对话',
          accelerator: 'CmdOrCtrl+N',
          click: () => sendAction('new-chat'),
        },
        {
          label: '设置',
          accelerator: 'CmdOrCtrl+,',
          click: () => sendAction('open-settings'),
        },
        { type: 'separator' },
        { role: 'quit', label: '退出' },
      ],
    },
    {
      label: '编辑',
      submenu: [
        { role: 'undo', label: '撤销' },
        { role: 'redo', label: '重做' },
        { type: 'separator' },
        { role: 'cut', label: '剪切' },
        { role: 'copy', label: '复制' },
        { role: 'paste', label: '粘贴' },
        { role: 'selectAll', label: '全选' },
      ],
    },
    {
      label: '视图',
      submenu: [
        { role: 'reload', label: '重新加载' },
        { role: 'forceReload', label: '强制重新加载' },
        { role: 'toggleDevTools', label: '开发者工具' },
        { type: 'separator' },
        { role: 'resetZoom', label: '实际大小' },
        { role: 'zoomIn', label: '放大' },
        { role: 'zoomOut', label: '缩小' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: '全屏' },
      ],
    },
    {
      label: '帮助',
      submenu: [
        {
          label: '示例代码（GitHub）',
          click: () => void shell.openExternal('https://github.com/deepseek-ai/chat-demo'),
        },
        {
          label: 'DeepSeek API 文档',
          click: () => void shell.openExternal('https://api-docs.deepseek.com/zh-cn/'),
        },
        { type: 'separator' },
        {
          label: '关于 DeepSeek 桌面版',
          click: () => sendAction('about'),
        },
      ],
    },
  ])

const createWindow = () => {
  const win = new BrowserWindow({
    width: 1200,
    height: 820,
    minWidth: 760,
    minHeight: 560,
    show: false,
    title: 'DeepSeek',
    backgroundColor: '#ffffff',
    icon: path.join(__dirname, 'icon.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  })

  // Local app: only microphone / clipboard permissions are relevant to chat.
  const allowed = new Set(['media', 'clipboard-read', 'clipboard-sanitized-write'])
  win.webContents.session.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(allowed.has(permission))
  })
  win.webContents.session.setPermissionCheckHandler((_wc, permission) => allowed.has(permission))

  win.once('ready-to-show', () => win.show())

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url)
    }
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    const current = win.webContents.getURL()
    if (url !== current && !url.startsWith('file:') && !url.startsWith('http://localhost:')) {
      event.preventDefault()
      if (/^https?:\/\//i.test(url)) {
        void shell.openExternal(url)
      }
    }
  })

  if (isDev) {
    void win.loadURL(process.env.DS_DESKTOP_DEV_URL)
  } else {
    void win.loadFile(path.join(__dirname, 'app', 'index.html'))
  }
}

app.whenReady().then(() => {
  account.registerIpc()
  account.initialize()
  Menu.setApplicationMenu(buildMenu())
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

ipcMain.handle('desktop:open-external', (_event, url) => {
  if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
    return shell.openExternal(url)
  }
  return false
})
