import { build } from 'esbuild'
import { readFileSync, writeFileSync } from 'fs'

const out = await build({
  entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm',
  target: ['es2020'], write: false
})
let js = out.outputFiles[0].text
if (js.includes('</script')) js = js.replaceAll('</script', '<\\/script')
const html = readFileSync('src/page.html', 'utf8').replace('/*BUNDLE*/', () => js)
writeFileSync('index.html', html)
console.log('index.html', (html.length / 1024).toFixed(0) + ' KB')
