import {build} from 'esbuild'
import {mkdirSync,readFileSync,writeFileSync,readdirSync} from 'node:fs'
const assets={}
for(const path of readdirSync('assets')){
 if(path.endsWith('.jpg'))assets[path.slice(0,-4)]='data:image/jpeg;base64,'+readFileSync('assets/'+path,'base64')
 if(path==='light.gz')assets.light=readFileSync('assets/light.gz','base64')
}
const code=await build({entryPoints:['src/app.js'],bundle:true,format:'iife',write:false,minify:true,legalComments:'inline',target:'es2022'})
mkdirSync('dist',{recursive:true})
const html=readFileSync('src/index.html','utf8')
  .replace('/*STYLE*/',()=>readFileSync('src/style.css','utf8'))
  .replace('/*ASSETS*/',()=>JSON.stringify(assets))
  .replace('/*APP*/',()=>code.outputFiles[0].text.replaceAll('</script','<\\/script'))
  .replace('THREELICENSE',()=>readFileSync('node_modules/three/LICENSE','utf8'))
writeFileSync('dist/index.html',html)
mkdirSync('docs',{recursive:true})
writeFileSync('docs/index.html',html)
console.log('Built offline viewer ('+(html.length/1048576).toFixed(1)+' MiB)')
