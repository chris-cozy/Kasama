// Run from the repository root after fetching the Windows x64 release dependencies.
// Verify the WebView2 SDK and workspace notices after updating Cargo.lock.
import {execFileSync} from 'node:child_process'
import {readdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
const roots = join(process.env.CARGO_HOME || join(homedir(), '.cargo'), 'registry', 'src')
const indexes = readdirSync(roots).filter(n=>n.startsWith('index.crates.io-'))
const lines = execFileSync('cargo', ['tree','--locked','--offline','-e','normal','--target','x86_64-pc-windows-msvc','--manifest-path','src-tauri/Cargo.toml','--prefix','none','--format','{p} {l}'], {encoding:'utf8'}).trim().split(/\r?\n/).slice(1)
const packages = new Set(lines.map(l=>l.replace(' (*)','').replace(' (proc-macro)','')))
const licenses = [...packages].sort().map(entry=>{
  const [name,v,...spec] = entry.split(' ')
  const dir = indexes.map(index=>join(roots,index,name+'-'+v.slice(1))).find(existsSync)
  if (!dir) throw new Error('Missing cached source for '+entry)
  const files = readdirSync(dir,{withFileTypes:true}).filter(e=>e.isFile()&&/^(licen[sc]e|copying|notice|copyright|unlicense)/i.test(e.name)).map(e=>e.name)
  return {entry,name,version:v.slice(1),dir,files,spdx:spec.join(' ')}
})
// Some crates publish from a workspace without its root license file.
const text = (dir,file) => readFileSync(join(dir,file),'utf8').replace(/\r/g,'').replace(/[ \t]+$/gm,'').trim()
const workspace = name => text(licenses.find(c=>c.name===name).dir,'LICENSE')
const groups = new Map()
const notices = ['Kasama · Windows x64 · Native dependencies',
  'This index covers the normal Cargo dependency tree, including procedural macros.',
  'Entries show the crate name, version, declared license and relevant notice numbers.',
  'Source archives for unmodified MPL-2.0 components are available at the listed URLs.',
  'WebView2Loader 1.0.3800.47 — Copyright Microsoft Corporation. All rights reserved.',
  'https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.3800.47/License', '']
for (const {name,entry,version,dir,spdx,files} of licenses) {
  const texts = files.filter(f=>!f.endsWith('.spdx')).sort().map(f=>text(dir,f))
  if (!texts.length) {
    if (name==='selectors') texts.push(workspace('cssparser'))
    if (name==='alloc-stdlib') texts.push(workspace('alloc-no-stdlib'))
    if (name.startsWith('webview2-com') && spdx==='MIT') {
      // https://github.com/wravery/webview2-rs/blob/edc2caf886175ccaebe86078c9cfe1ae2a187328/LICENSE
      const mit = workspace('bytes')
      texts.push('MIT License\n\nCopyright (c) 2021 Bill Avery\n\n'+mit.slice(mit.indexOf('Permission is hereby granted')))
    }
    if (!texts.length) throw new Error('Missing notices for '+entry)
  }
  const ids = texts.map(t=>{
    const key = t.replace(/\s+/g,' ')
    if (!groups.has(key)) groups.set(key,{id:groups.size+1,t})
    return groups.get(key).id
  })
  notices.push(entry+'  ['+ids.join(', ')+']')
  if (spdx.includes('MPL-2.0')) notices.push('    https://crates.io/api/v1/crates/'+name+'/'+version+'/download')
}
for (const {id,t} of groups.values()) notices.push('','──── ['+id+'] ────','',t)
writeFileSync('public/NATIVE-NOTICES.txt',notices.join('\n')+'\n')
console.log(licenses.length+' crates, '+groups.size+' notices')
