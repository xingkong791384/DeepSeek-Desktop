const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const electronVersion = require('electron/package.json').version
const zipName = `electron-v${electronVersion}-win32-x64.zip`

function findCachedZipDir() {
  if (process.env.ELECTRON_ZIP_DIR) {
    return process.env.ELECTRON_ZIP_DIR
  }
  const cacheRoot = path.join(os.homedir(), 'AppData', 'Local', 'electron', 'Cache')
  if (!fs.existsSync(cacheRoot)) {
    return undefined
  }
  for (const entry of fs.readdirSync(cacheRoot)) {
    const dir = path.join(cacheRoot, entry)
    try {
      if (fs.statSync(dir).isDirectory() && fs.existsSync(path.join(dir, zipName))) {
        return dir
      }
    } catch {
      // ignore unreadable cache entries
    }
  }
  return undefined
}

async function main() {
  const { packager } = await import('@electron/packager')
  const zipDir = findCachedZipDir()
  const options = {
    dir: __dirname,
    name: 'DeepSeek',
    platform: 'win32',
    arch: 'x64',
    out: 'release',
    overwrite: true,
    icon: path.join(__dirname, 'icon.ico'),
    asar: true,
    electronVersion,
    ignore: [
      /^\/release(\/|$)/,
      /^\/scripts(\/|$)/,
      /^\/node_modules(\/|$)/,
      /^\/app-src(\/|$)/,
      /^\/package\.cjs$/,
      /^\/.*\.log$/,
    ],
  }
  if (zipDir) {
    options.electronZipDir = zipDir
    console.log(`Using cached Electron zip from ${zipDir}`)
  }
  const paths = await packager(options)
  console.log(`Packaged: ${paths.join('\n')}`)
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
