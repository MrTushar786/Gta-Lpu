import {build,context} from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const images={}
for(const f of fs.readdirSync('assets')){
 const full=path.join('assets',f)
 if(fs.statSync(full).isDirectory())continue
 if(f.endsWith('.hdr')){images[f.split('.')[0]]='data:application/octet-stream;base64,'+fs.readFileSync(full).toString('base64');continue}
 const width=f==='sky.jpg'?2048:1024
 const img=sharp(full).resize(width)
 images[f.split('.')[0]]='data:image/jpeg;base64,'+(await img.jpeg({quality:88}).toBuffer()).toString('base64')
}
const {sprint,...worldImages}=images
const options={entryPoints:['src/App.jsx'],bundle:true,minify:true,define:{ASSETS:JSON.stringify(worldImages)}}
const js=await build({...options,write:false})
let page=fs.readFileSync('src/index.html','utf8')
let css=fs.readFileSync('src/game.css','utf8').replace('@sprint@',sprint)
for(const [font,w] of [['barlow-condensed',700],['inter',500]]){
 const encoded=fs.readFileSync('node_modules/@fontsource/'+font+'/files/'+font+'-latin-'+w+'-normal.woff2','base64')
 css=css.replace('@'+font+'@',encoded)
}
const notices=['react','react-dom','scheduler','three','cannon-es','@fontsource/inter','@fontsource/barlow-condensed'].map(name=>name+'\n'+fs.readFileSync('node_modules/'+name+'/LICENSE','utf8')).join('\n\n')
page=page.replace('</body>',()=>'<section hidden>'+notices.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</section></body>')
const html=page.replace('<link rel="stylesheet" href="./game.css">',()=>'<style>'+css+'</style>')
 .replace('<script defer src="./app.js"></script>',()=>'<script>'+js.outputFiles[0].text.replaceAll('</script','<\\/script')+'</script>')
fs.writeFileSync('Play LPU.html',html)
fs.mkdirSync('public',{recursive:true})
fs.writeFileSync('public/index.html',page)
fs.writeFileSync('public/game.css',css)
fs.writeFileSync('public/app.js',js.outputFiles[0].contents)
// Copy optional real .glb models into public/models/ for Vercel / HTTP serving
if(fs.existsSync('assets/models')){
 fs.mkdirSync('public/models',{recursive:true})
 for(const f of fs.readdirSync('assets/models')){
  if(f.endsWith('.glb')||f.endsWith('.gltf')||f.endsWith('.txt'))fs.copyFileSync(path.join('assets/models',f),path.join('public/models',f))
 }
}
if(process.argv.includes('--serve')){
 const dev=await context({...options,outfile:'public/app.js',minify:false,sourcemap:'inline'})
 const {port}=await dev.serve({servedir:'public',host:'127.0.0.1',port:5173})
 console.log('React game running at http://127.0.0.1:'+port)
}
