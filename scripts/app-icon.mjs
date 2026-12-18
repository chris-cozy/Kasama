// Keep the loading screen, favicon and Windows resources in step with Pocket Chat.
import { execFileSync } from 'node:child_process'
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const pixels = readFileSync('src/app/Pixels.tsx', 'utf8').replaceAll('\r', '')
const css = readFileSync('src/app/arcade.css', 'utf8')
const heart = pixels.match(/heart:\s*<>(.*?)<\/>/s)?.[1].trim()
const outline = heart?.match(/^<path d="([^"]+)"/)?.[1]
const color = css.match(/\.arcade \.arc-logo\s*\{\s*color:\s*(#\w+)/)?.[1]
const rim = css.match(/--arc-rim:\s*(#\w+)/)?.[1]
if (!outline || !color || !rim || !/^(\s*<path [^<>]+\/>)+$/.test(heart)) {
  throw new Error('Review the Pocket Chat heart and its colors before regenerating the icons.')
}

// Reserve the bottom two pixels for the same drop shadow as the wordmark.
writeFileSync('public/kasama.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" shape-rendering="crispEdges">
  <path fill="${rim}" transform="translate(0 1)" d="${outline}"/>
  <g fill="${color}" transform="translate(0 -1)">
    ${heart}
  </g>
</svg>
`)
const cli = fileURLToPath(import.meta.resolve('@tauri-apps/cli/tauri.js'))
execFileSync(process.execPath, [cli, 'icon', 'public/kasama.svg', '-o', '.validation/icons'])
copyFileSync('.validation/icons/icon.ico', 'src-tauri/icons/icon.ico')
