import * as THREE from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { makeRoom, views } from '../src/room.js'

function stats(scene) {
  let objects=0, triangles=0, cameras=0, textured=0
  scene.traverse(obj => {
    if(obj.isMesh) {
      const g=obj.geometry
      objects++
      triangles+=(g.index || g.attributes.position).count/3
      if(obj.material.map) textured++
      for(const a of Object.values(g.attributes)) {
        if(a.array.some(x => !Number.isFinite(x))) throw Error('Non-finite attribute on '+obj.name)
      }
    }
    if(obj.isCamera) cameras++
  })
  return {objects,triangles,cameras,textured}
}

window.exportRoom = async function(assets) {
  const scene=new THREE.Scene()
  scene.name='Living room'
  const {room}=makeRoom()
  room.name='Interior'
  scene.add(room)

  const textures={}
  await Promise.all(Object.entries(assets).map(async ([name,url]) => {
    const texture=await new THREE.TextureLoader().loadAsync(url)
    texture.name=name
    texture.userData.mimeType='image/jpeg'
    texture.colorSpace=THREE.SRGBColorSpace
    if(name==='Oak') texture.wrapS=texture.wrapT=THREE.RepeatWrapping
    textures[name]=texture
  }))

  // Use the original PBR surfaces so the scene can be relit in an editor.
  // Transfer the viewer's world-space wood mapping to ordinary mesh UVs.
  const p=new THREE.Vector3()
  room.traverse(obj => {
    if(!obj.isMesh) return
    const m=obj.material
    // Merging the round details can collapse adjacent vertices at a pole.
    // Exclude those empty triangles, just as Blender's importer does.
    const indices=obj.geometry.index?.array
    if(indices) {
      let clean
      for(let i=0;i<indices.length;i+=3) {
        const a=indices[i], b=indices[i+1], c=indices[i+2]
        if(a===b || b===c || c===a) clean ??= Array.from(indices.subarray(0,i))
        else if(clean) clean.push(a,b,c)
      }
      if(clean) obj.geometry.setIndex(clean)
    }
    if(m.name==='Oak') {
      const {position,uv}=obj.geometry.attributes
      for(let i=0;i<position.count;i++) {
        p.fromBufferAttribute(position,i).applyMatrix4(obj.matrixWorld)
        uv.setXY(i,p.x/3.6,p.z/3.6)
      }
    }
    if(textures[m.name]) {
      m.map=textures[m.name]
      m.color.set(0xffffff)
    }
    if(!m.name) {
      const type=m.transparent ? 'Glass' : m.emissive.getHex() ? 'Lamp' : m.metalness>.5 ? 'Metal' : 'Finish'
      m.name=type+' '+m.color.getHexString()
    }
    if(!obj.name) obj.name=obj.parent.name+' · '+m.name
    delete obj.userData.step
  })
  const viewpoints=new THREE.Group()
  viewpoints.name='Photograph viewpoints'
  scene.add(viewpoints)
  for(const view of views) {
    const camera=new THREE.PerspectiveCamera(Math.atan(450/476)*360/Math.PI,4/3,.034,32)
    camera.name=view.name
    camera.position.set(...view.p)
    camera.rotation.set(view.pitch,-view.yaw,view.roll,'YXZ')
    viewpoints.add(camera)
  }
  scene.updateMatrixWorld(true)
  const exporter=new GLTFExporter()
  exporter.register(writer => ({
    afterParse() {
      // r172 sets the camera type as its data-block label. Match its node.
      const {nodes,cameras}=writer.json
      for(const node of nodes) if(node.camera!==undefined) cameras[node.camera].name=node.name
    }
  }))
  const glb=await exporter.parseAsync(scene,{binary:true,onlyVisible:false,trs:true})
  const original=stats(scene)
  const loaded=await new GLTFLoader().parseAsync(glb,'')
  const checked=stats(loaded.scene)
  if(JSON.stringify(original)!==JSON.stringify(checked)) throw Error('GLB round trip changed the scene '+JSON.stringify({original,checked}))

  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([glb],{type:'model/gltf-binary'}))
  link.download='living-room.glb'
  link.click()
  return checked
}
