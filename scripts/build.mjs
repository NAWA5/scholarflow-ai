import { mkdir, rm, copyFile, cp, readFile, writeFile } from 'node:fs/promises'
import { build } from 'esbuild'
import postcss from 'postcss'
import tailwindcss from 'tailwindcss'
import colors from 'tailwindcss/colors.js'
await rm('dist', { recursive: true, force: true })
await mkdir('dist', { recursive: true })
await cp('assets','dist/assets',{recursive:true})
const html = (await Promise.all(['index.html','assets/app.js','assets/workspace.js'].map(f=>readFile(f,'utf8')))).join(' ')
await copyFile('index.html','dist/index.html')
await copyFile('robots.txt','dist/robots.txt')
const css = await postcss([tailwindcss({
  content: ['./index.html','./assets/*.js'],
  theme: {extend:{colors:{teal:colors.violet}}}
})]).process('@tailwind base; @tailwind components; @tailwind utilities;', {from:undefined})
await writeFile('dist/base.css',css.css)
const icons = new Set([...html.matchAll(/(?:data-lucide=|icon: )"([a-z0-9-]+)"/g)].map(m=>m[1].replace(/(^|-)(.)/g,(_,s,c)=>c.toUpperCase())))
for(const icon of ['Check','Circle','CheckCircle2','CircleCheck','Lock','CheckSquare','Square','User','UserCheck','BookOpen','Microscope','PenTool','Languages','ChartNoAxesCombined','BookMarked','ClipboardCheck','FileSearch','FileCheck','Brain','ListChecks']) icons.add(icon)
await build({stdin:{contents:'import {diffWordsWithSpace} from "diff";window.diffWordsWithSpace=diffWordsWithSpace;import {createIcons,'+[...icons]+'} from "lucide";window.lucide={createIcons:()=>createIcons({icons:{'+[...icons]+'}})};',resolveDir:process.cwd()},bundle:true,minify:true,outfile:'dist/vendor.js'})
await build({entryPoints:['scripts/read-word.js'],bundle:true,minify:true,format:'esm',outfile:'dist/assets/read-word.js'})
for(const w of [400,500,600,700]) await copyFile('node_modules/@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-'+w+'-normal.woff2','dist/arabic-'+w+'.woff2')
await copyFile('node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2','dist/manrope.woff2')
for (const pkg of ['@fontsource/ibm-plex-sans-arabic','@fontsource-variable/manrope','lucide','fflate','diff','tailwindcss']) await copyFile('node_modules/'+pkg+'/LICENSE','dist/'+pkg.split('/').pop()+'-license.txt')
