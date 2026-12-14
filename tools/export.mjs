// Run from the project root with node tools/export.mjs.
// The browser supplies Canvas for local labels, texture encoding and glTF I/O.
import {build} from 'esbuild'
import {chromium} from 'playwright'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'

const {outputFiles}=await build({
  entryPoints:['tools/export-scene.js'], bundle:true, format:'iife',
  write:false, target:'es2022'
})
const assets={}
for(const name of ['Oak','Print0','Print1','Print2','Print3']) {
  assets[name]='data:image/jpeg;base64,'+readFileSync('assets/'+name.toLowerCase()+'.jpg','base64')
}
const browser=await chromium.launch({
  executablePath:process.env.CHROME_PATH||'/opt/google/chrome/chrome',
  args:['--disable-dev-shm-usage']
})
try {
  const page=await browser.newPage({offline:true,acceptDownloads:true})
  page.on('console',m=>console.log(m.text().slice(-400)))
  page.on('pageerror',e=>console.error(e))
  await page.addScriptTag({content:outputFiles[0].text})
  const [download,stats]=await Promise.all([
    page.waitForEvent('download',{timeout:90000}),
    page.evaluate(assets=>window.exportRoom(assets),assets)
  ])
  const bytes=readFileSync(await download.path())
  assert.equal(bytes.toString('ascii',0,4),'glTF')
  assert.equal(bytes.readUInt32LE(4),2)
  assert.equal(bytes.readUInt32LE(8),bytes.length)
  const end=20+bytes.readUInt32LE(12)
  assert.equal(bytes.readUInt32LE(16),0x4e4f534a)
  assert.equal(bytes.readUInt32LE(end+4),0x004e4942)
  assert.equal(end+8+bytes.readUInt32LE(end),bytes.length)
  const json=JSON.parse(bytes.toString('utf8',20,end))
  assert.equal(json.buffers.length,1)
  assert.equal(json.buffers[0].uri,undefined)
  assert.equal(json.nodes.filter(n=>n.mesh!==undefined).length,stats.objects)
  assert.equal(json.cameras.length,5)
  for(const view of json.bufferViews) {
    assert.ok((view.byteOffset||0)+view.byteLength<=bytes.length-end-8)
  }
  for(const image of json.images) {
    assert.ok(!image.uri && json.bufferViews[image.bufferView])
  }
  for(const name of Object.keys(assets)) {
    const material=json.materials.find(m=>m.name===name)
    const texture=json.textures[material.pbrMetallicRoughness.baseColorTexture.index]
    assert.equal(json.images[texture.source].mimeType,'image/jpeg')
  }
  mkdirSync('dist',{recursive:true})
  writeFileSync('dist/living-room.glb',bytes)
  console.log('Verified dist/living-room.glb', {
    ...stats,meshes:json.meshes.length, materials:json.materials.length,
    images:json.images.length,bytes:bytes.length
  })
} finally {
  await browser.close()
}
