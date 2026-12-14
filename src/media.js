import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// All dimensions below in millimetres. Batch like finishes into indexed meshes.
// Every assembly has its origin on the floor, against the wall, and faces +Z.
const V = (x,y,z) => new THREE.Vector3(x,y,z)
const satin = (color, roughness=.48, metalness=0, options={}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...options })
const black = satin(0x19191c,.39,.2)
const rubber = satin(0x171719,.77)
const alloy = satin(0xa6a7a5,.25,.72)
const gunmetal = satin(0x37383b,.29,.45)
const bone = satin(0xebeae6,.42)

function assembly(name) {
  const parent = new THREE.Group()
  parent.name = name
  const bins = new Map()
  function place(geo,mat,x,y,z) {
    geo.translate(x,y,z).scale(.001,.001,.001)
    if (!geo.index) geo.setIndex(Array.from({length:geo.attributes.position.count}, (_,i)=>i))
    if (!bins.has(mat)) bins.set(mat,[])
    bins.get(mat).push(geo)
  }
  function block(mat,x,y,z,w,h,d,r=0) {
    place(r ? new RoundedBoxGeometry(w,h,d,1,r) : new THREE.BoxGeometry(w,h,d),mat,x,y,z)
  }
  function orb(mat,x,y,z,w,h,d,tilt=0) {
    place(new THREE.SphereGeometry(1,16,12).scale(w,h,d).rotateZ(tilt),mat,x,y,z)
  }
  function rod(mat,a,b,r,r2=r,n=16) {
    let v=V(...b).sub(V(...a))
    let g=new THREE.CylinderGeometry(r2,r,v.length(),n)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0,1,0),v.normalize()))
    place(g,mat,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2)
  }
  function cable(mat,points,r=2) {
    const path=new THREE.CatmullRomCurve3(points.map(p=>V(...p)))
    place(new THREE.TubeGeometry(path,points.length*5,r,6,false),mat,0,0,0)
  }
  function turn(mat,x,y,z,profile,front=false,n=28) {
    const g=new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),n)
    if (front) g.rotateX(Math.PI/2)
    place(g,mat,x,y,z)
  }
  function finish() {
    for (const [mat,geos] of bins) {
      const m = new THREE.Mesh(geos.length===1 ? geos[0] : mergeGeometries(geos),mat)
      m.castShadow = !mat.transparent && !mat.emissive.getHex()
      m.receiveShadow = !mat.transparent
      parent.add(m)
    }
    return parent
  }
  return {parent,place,block,orb,rod,cable,turn,finish}
}

function printed(color,paint) {
  const mat=satin(color,.54,.04)
  if (typeof document !== 'undefined') {
    const canvas=document.createElement('canvas')
    canvas.width=256
    canvas.height=512
    const c=canvas.getContext('2d')
    c.fillStyle='#'+mat.color.getHexString()
    c.fillRect(0,0,256,512)
    c.textAlign='center'
    c.textBaseline='middle'
    paint(c)
    mat.map=new THREE.CanvasTexture(canvas)
    mat.map.colorSpace=THREE.SRGBColorSpace
    mat.map.anisotropy=4
    mat.color.set(0xffffff)
  }
  return mat
}

function tower({place,orb,block,turn,rod},x,logo) {
  const copper=satin(0xb4673d,.39,.35)
  const graphite=satin(0x2d2e31,.62)
  const piano=satin(0x101012,.21,.08)
  // Two rounded shoulders and a shallow satin-white wrap around a dark baffle.
  function housing(mat,w,y,top,z,d) {
    const s=new THREE.Shape(), r=23
    s.moveTo(-w,y); s.lineTo(w,y); s.lineTo(w,top-r)
    s.absarc(w-r,top-r,r,0,Math.PI/2)
    s.lineTo(-w+r,top)
    s.absarc(-w+r,top-r,r,Math.PI/2,Math.PI)
    s.closePath()
    place(new THREE.ExtrudeGeometry(s,{depth:d,bevelSegments:1,bevelSize:1,bevelThickness:1,curveSegments:5}),mat,x,0,z)
  }
  block(black,x,12,228,228,24,413,3)
  block(gunmetal,x,27,228,215,7,389,2)
  housing(bone,102,31,1006,28,370)
  housing(piano,100,34,1004,398,5)
  for(const side of [-1,1]) {
    for(const dy of [-12,12]) block(gunmetal,x+side*74,774+dy,404.2,52,1.8,.7)
  }
  for(const [y,high] of [[896,true],[577,false],[394,false]]) {
    // Layered driver, with separate finishes on cone, surround and dust cap.
    turn(black,x,y,403,[[83,0],[83,5],[81,8],[73,8],[71,6]],true,40)
    turn(rubber,x,y,403,[[74,6],[70,9],[68,13],[65,14],[62,13],[60,8],[59,7]],true,40)
    turn(high?copper:graphite,x,y,403,[[60,7],[56,7],[44,5],[27,2],[0,2]],true,40)
    if(high) {
      turn(alloy,x,y,403,[[16,2],[15,9],[12,10],[11,8],[9,9],[8,14],[5,18],[0,19]],true)
      turn(copper,x,y,403,[[20,2],[19,4],[16,5],[15,4]],true)
    } else orb(rubber,x,y,406,29,29,10)
    for(let i=0;i<6;i++) {
      let a=i*Math.PI/3
      rod(gunmetal,[x+77*Math.sin(a),y+77*Math.cos(a),410],[x+77*Math.sin(a),y+77*Math.cos(a),411.5],2,2,6)
    }
  }
  turn(black,x,763,403,[[49,0],[49,4],[47,7],[32,9],[32,6],[17,2],[0,2]],true)
  turn(alloy,x,763,403,[[24,3],[23,7],[21,8],[18,7],[16,3]],true)
  orb(gunmetal,x,763,407,15,15,12)
  for(let i=0;i<4;i++) {
    let a=(i+.5)*Math.PI/2
    rod(black,[x,763,421],[x+24*Math.sin(a),763+24*Math.cos(a),409],1.3,1.2,6)
  }
  place(new THREE.PlaneGeometry(57,21),logo,x,72,404.2)
}

function birds({orb,rod,block}) {
  const ochre=satin(0xbb6d32,.52)
  const ebony=satin(0x242126,.45)
  // Hand-carved sparrow and its taller, wire-legged companion.
  const x=1167,y=1007,z=324
  orb(ochre,x,y+25,z,38,28,23,-.25)
  orb(ochre,x-24,y+49,z,19,19,17)
  rod(ochre,[x+24,y+22,z],[x+69,y+53,z-5],18,3)
  rod(ebony,[x-40,y+54,z],[x-54,y+49,z],5,1.5)
  block(ochre,x-1,y+1,z,36,3,18)
  for(let side of [-1,1]) {
    orb(ebony,x-30,y+55,z+side*15,2.4,2.4,2.4)
    rod(black,[1120,y,171+side*17],[1128,y+50,169+side*12],2,2,8)
    block(black,1117,y+1.5,171+side*17,41,3,9)
  }
  orb(ebony,1127,y+70,169,38,31,27,-.28)
  orb(ebony,1110,y+100,169,20,20,19)
  rod(ebony,[1141,y+70,169],[1177,y+45,168],17,4)
  rod(black,[1097,y+102,169],[1082,y+97,169],5,1.5)
  for(let side of [-1,1]) orb(gunmetal,1103,y+104,169+side*18,3,3,3)
}

export function media() {
  const kit=assembly('BESTÅ · TV and stereo')
  const {parent,block,rod,finish}=kit
  // Floating unit. The small gap reveals a recessed, darker carcass edge.
  block(bone,0,290,200,1800,380,400,1.5)
  block(satin(0x786e64),0,290,400,1795,373,3)
  for(let x of [-600,0,600]) block(bone,x,289.5,411,596,377,18,1.25)
  const led=satin(0xffffff,.5,0,{emissive:0xffac55,emissiveIntensity:5})
  block(bone,0,98,295,1630,4,12)
  for(let i=-16;i<=16;i++) block(led,i*50,95,295,10,2,8)

  // Slim 55" television on two folded metal feet.
  block(black,0,866,218,1242,707,32,5)
  block(rubber,0,768,191,990,445,29,7)
  block(gunmetal,0,866,231,1244,711,10,2)
  block(black,0,866,236,1237,705,1)
  block(alloy,0,512,236.5,1237,1,1.4)
  const screen=new THREE.Mesh(new THREE.PlaneGeometry(1.218,.685),satin(0x08070b,.115,.22))
  screen.name='Screen'
  screen.position.set(0,.866,.237)
  parent.add(screen)
  for(const side of [-1,1]) {
    let x=365*side
    block(black,x,519,197,18,68,31,2)
    for (const end of [94,319]) {
      const b=[x+side*20,485,end]
      rod(gunmetal,[x,510,197],b,7,6,6)
      block(black,b[0],481,end,18,2,18)
      block(alloy,b[0],484,end,18,4,19,1)
    }
  }
  const logo=printed(0x101012,c=>{
    c.scale(1,5.4)
    c.fillStyle='#ebe3d2'
    c.font='italic 800 72px serif'
    c.fillText('Teufel',128,48)
  })
  for(const side of [-1,1]) tower(kit,side*1155,logo)
  birds(kit)
  return finish()
}

function drinks({block,rod,orb,turn,place,cable}) {
  const crystal=satin(0x9ab8b7,.09,.04,{opacity:.135,transparent:true,side:THREE.DoubleSide,depthWrite:false,envMapIntensity:2.4})
  const rim=satin(0xe4faf4,.12,.24,{opacity:.68,transparent:true,depthWrite:false,envMapIntensity:2,
    emissive:0xd9e4c6,emissiveIntensity:.13})
  const stopper=satin(0xcd9a69,.73)
  function lip(x,y,z,r,thickness=.85) {
    place(new THREE.TorusGeometry(r,thickness,5,24).rotateX(Math.PI/2),rim,x,y,z)
  }

  // Stemware, cut crystal and low tumblers on the two upper glass shelves.
  const wine=[[.1,0],[35,.8],[35,2.4],[29,3.8],[11,4.7],[5,7],[3.3,12],[3.3,83],
    [5.4,87],[18,92],[31,101],[42,116],[45,128],[46,143],[44,155],[34,191]]
  for (const [x,z,s] of [[-98,95,1.08],[0,101,1.03],[102,111,1.06],[79,222,1.12],[-12,209,.88]]) {
    turn(crystal,x,1124,z,wine.map(([r,y])=>[r*s,y*s]))
    lip(x,1124+191*s,z,34*s)
    lip(x,1126,z,34*s,1.6)
    rod(rim,[x,1130,z],[x,1211,z],2)
    // Narrow catches of light along the curved sides of the thin glass.
    for (const [a,start,end] of [[-1.11,7,13],[1.35,10,14]]) {
      cable(rim,wine.slice(start,end).map(([r,h])=>
        [x+s*r*Math.sin(a),1124+h*s,z+s*r*Math.cos(a)]),.89)
    }
  }
  for(const [x,z] of [[-117,181],[-119,252],[-53,270]]) {
    turn(crystal,x,1124,z,[[1,0],[21,1],[22,4],[20,10],[14,14],[24,18],[29,24],[29,34],[24,56],[23,72],[24,77]])
    lip(x,1201,z,24)
    lip(x,1127,z,21,1.8)
  }
  for(const x of [-84,72]) {
    turn(crystal,x,756,245,[[0,0],[39,1],[41,5],[42,18],[42,29],[43,55],[42,73],[41,75]])
    lip(x,831,245,41,1.25)
    lip(x,769,245,41,2)
    for (let i=0;i<10;i++) {
      let a=i*Math.PI/5
      let p=x+41*Math.sin(a),q=245+41*Math.cos(a)
      rod(rim,[p,760,q],[p,784,q],1.3,1,6)
    }
  }

  // Globe decanter with a curved black cradle and an adjacent corked bottle.
  const cx=-70,cy=883,cz=121
  orb(crystal,cx,cy,cz,65,65,65)
  place(new THREE.TorusGeometry(65,1.4,5,32),rim,cx,cy,cz)
  const rail=[]
  for(let i=0;i<=12;i++) {
    const a=1+i*.265
    rail.push([cx-78*Math.sin(a),cy+78*Math.cos(a),cz])
  }
  cable(black,rail,5)
  rod(black,[cx,756,cz],[cx,766,cz],67,63,28)
  rod(gunmetal,[cx,766,cz],[cx,809,cz],12,5)
  rod(crystal,[cx-51,cy+35,cz],[cx-93,cy+63,cz],12)
  rod(rim,[cx-92,cy+62,cz],[cx-101,cy+69,cz],14)
  turn(crystal,76,756,115,[[1,0],[51,0],[57,8],[57,138],[54,148],[49,153],[22,169],[18,177],[17,194],[21,197],[21,204],[16,205]])
  lip(76,760,115,56,2); lip(76,950,115,19,1.5)
  for (const sign of [-1,1]) {
    const side=r=>76+sign*r
    cable(rim,[[side(54),767,132],[side(54),874,132],[side(53),898,132],
      [side(46),908,130],[side(15),930,123]],1)
  }
  rod(stopper,[76,956,115],[76,973,115],23)
  const wax=satin(0xa32a20,.39)
  turn(crystal,-76,387,123,[[0,0],[47,0],[48,7],[35,13],[25,24],[25,40],[50,76],
    [60,107],[59,127],[51,145],[22,185],[19,195],[18,259],[23,262],[23,275],[17,276]])
  lip(-76,392,123,47,2)
  rod(wax,[-76,646,123],[-76,673,123],23,23)
  rod(rim,[-76,673,123],[-76,705,123],9,14)
  orb(rim,-76,709,123,19,19,19)
  cable(wax,[[-76,646,145],[-73,631,145],[-59,617,142]],4)
  // Two dark bar tools rest along the front of the shelf.
  block(black,-8,394,261,231,13,35,3)
  rod(alloy,[-113,403,263],[104,403,254],4,5)
}

function packaging({block,place}) {
  const gold=satin(0xb78c51,.3,.43)
  block(gold,77,503,123,145,232,140,11)
  const tin=printed(0xb78c51,c=>{
    c.strokeStyle='#764d26'
    c.lineWidth=5
    c.strokeRect(7,7,242,498)
    c.translate(123,256)
    c.rotate(Math.PI/2)
    c.fillStyle='#372415'
    c.font='bold 80px serif'
    c.fillText('ABERFELDY',0,-35,448)
    c.font='bold 54px serif'
    c.fillText('12',0,40)
  })
  place(new THREE.PlaneGeometry(127,212),tin,77,503,193.3)
  const cartons=[
    [-79,105,107,299,0x713729,''],
    [-79,227,103,263,0x543b28,'MONKEY'],
    [46,182,117,287,0x292321,'TOMATIN']
  ]
  for (const [x,z,w,h,color,title] of cartons) {
    const y=25+h/2
    block(satin(color),x,y,z,w,h,w,1.4)
    if(!title) continue
    const front=printed(color,c=>{
      c.fillStyle='#b5945f'
      if(x<0) c.fillRect(0,342,256,172)
      c.strokeStyle='#aa8756'
      c.lineWidth=2
      c.strokeRect(12,12,232,488)
      c.strokeRect(21,21,214,470)
      c.fillStyle='#ecd2a2'
      c.font='bold 47px serif'
      c.fillText(title,128,168,198)
      if(x<0) c.fillText('SHOULDER',128,207,198)
      c.font='bold 16px serif'
      c.fillText('SCOTCH WHISKY',128,246)
      for(let j=0;j<4;j++) c.fillRect(57,364+9*j,142,2)
      c.beginPath(); c.arc(128,91,30,0,Math.PI*2); c.stroke()
      c.font='bold 28px serif'
      c.fillText(x<0?'III':'12',128,94)
    })
    place(new THREE.PlaneGeometry(w-2,h-2),front,x,y,z+w/2+.2)
  }
}

export function vitrine() {
  const kit=assembly('Glass display cabinet')
  const {block,rod,turn,place,cable,finish}=kit
  const glass=satin(0xc7e6e2,.06,.025,{transparent:true,opacity:.049,depthWrite:false,side:THREE.DoubleSide})
  const edge=satin(0x688d85,.21,.21,{transparent:true,opacity:.58,depthWrite:false})
  block(black,0,14,164,350,22,320,1.5)
  block(black,0,1500,164,350,20,320,1.5)
  for(const x of [-166,166]) {
    for(const z of [13,315]) {
      block(black,x,756,z,18,1472,18,1)
      block(black,x,2,z,15,4,15)
      for(let y of [381,750,1118]) block(gunmetal,x*.938,y,z,10,7,15)
    }
    place(new THREE.PlaneGeometry(286,1465).rotateY(Math.PI/2),glass,x,756,164)
  }
  for(const z of [14,316]) place(new THREE.PlaneGeometry(314,1465),glass,0,756,z)
  for(const y of [385,754,1122]) {
    place(new THREE.PlaneGeometry(314,298).rotateX(-Math.PI/2),glass,0,y,164)
    for(const z of [15,313]) block(edge,0,y,z,313,4,2)
    for(const x of [-156,156]) block(edge,x,y,164,2,4,298)
  }
  for(const y of [191,752,1313]) block(gunmetal,-169,y,323,11,45,7,1)
  block(black,166,758,329,10,38,10,1)
  drinks(kit)
  packaging(kit)

  // Small puck and its power lead on top.
  turn(black,-43,1510,176,[[23,0],[20,19],[48,20],[56,25],[60,33],[60,43],[54,53],[42,57],[1,58]],false,32)
  rod(rubber,[-43,1567,176],[-43,1569,176],42)
  cable(black,[[-43,1545,120],[-45,1541,77],[-74,1514,45],[-148,1514,7],[-161,1500,3]],1.65)
  return finish()
}

export function floorSpots() {
  const kit=assembly('Three-way floor reading lamp')
  const {block,rod,orb,turn,cable,finish}=kit
  const lens=satin(0xfffcf4,.46,0,{emissive:0xfff8ef,emissiveIntensity:7})
  const inner=satin(0xe4e1dd,.39,.45)
  turn(black,0,0,196,[[1,0],[161,0],[166,4],[166,15],[163,19],[158,21],[14,21],[13,26],[1,26]],false,48)
  rod(black,[0,20,196],[0,1560,196],10.5,10.5,22)
  for(const y of [562,1065]) rod(gunmetal,[0,y,196],[0,y+1.6,196],10.6)
  function spot(x,y,z,aim) {
    const front=V(x,y,z),axis=V(...aim).normalize()
    const pos=d=>front.clone().addScaledVector(axis,d).toArray()
    const [u,v,w]=pos(-55)
    rod(black,[0,v,196],[u,v,w],5.5)
    orb(black,u,v,w,14,14,14)
    rod(black,pos(-89),pos(-84),36,42,32)
    rod(black,pos(-84),pos(0),42,42,32)
    rod(inner,pos(0),pos(1.2),36,35,32)
    rod(lens,pos(1.3),pos(2),31,31,32)
  }
  spot(-92,1560,196,[0,1,-.03])
  spot(118,1195,172,[.66,-.67,-.34])
  spot(-86,950,295,[-.28,-.85,.44])

  // Outlet and leads sitting against the skirting.
  block(bone,91,262,8,83,83,16,5)
  rod(bone,[91,262,16],[91,262,31],32)
  rod(black,[91,262,31],[91,262,54],18)
  cable(black,[[91,262,54],[90,225,59],[111,180,52],[119,116,43],[137,44,40],
    [149,8,52],[135,3,68],[84,3,95],[52,6,103]],2.6)
  cable(bone,[[98,294,21],[116,316,15],[154,307,12],[227,316,12],
    [288,314,9],[348,331,5],[357,351,2]],2.2)
  return finish()
}
