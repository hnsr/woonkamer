import * as THREE from 'three'

// Dimensions are in metres, with Y up and the front at +Z.
const { abs, sin, cos, exp, sqrt, min, max, PI } = Math
const tau = PI * 2
const bell = q => exp(-q*q)
const crease = q => (1 - 2*q*q)*bell(q)
const smoothMax = (a,b,r) => max(a,b) + max(0, r-abs(a-b)) ** 2 / (4*r)

// One repeat of the linen or herringbone weave. Keep the texture in object
// units so that the different pieces have the same thread count.
function weave(twill) {
  const size = 512
  const pixels = new Uint8Array(size*size*4)
  const normals = new Uint8Array(size*size*4)
  const height = new Float32Array(size*size)
  let seed = 9631
  const fibre = () => (seed = 16807*seed%2147483647)/2147483647 - .5
  const yarn = Float32Array.from({ length:size }, () => fibre())
  for(let y=0;y<size;y++) {
    for(let x=0;x<size;x++) {
      const i = y*size+x
      const u = tau*x/size
      const v = tau*y/size
      const warp = u*64+.28*sin(v*4)+.21*sin(u*6+v*2)
      const weft = v*64+.42*sin(u*3+v)+.16*cos(u*6-v*11)
      const chevron = 2/PI*Math.asin(sin(u*8))
      const ridges = twill ? cos(v*32-PI*chevron*2+.32*cos(u*6+v*6)) : 0
      const texture = .33*cos(warp)+.33*cos(weft)+.34*sin(warp/2)*cos(weft/2)
      const lint = yarn[x]+yarn[y]+1.65*fibre()
      const h = texture + .34*lint + .72*ridges
      height[i] = h
      const color = max(0,min(255,230 + 25*h + 19*lint + .9*sin(u*3+v*5)))
      pixels[i*4] = pixels[i*4+1] = pixels[i*4+2] = color
      pixels[i*4+3] = 255
    }
  }
  for(let i=0;i<height.length;i++) {
    const ix = i*4
    const x = .75*(height[i%size ? i-1 : i+size-1] - height[(i+1)%size ? i+1 : i+1-size])
    const y = .75*(height[(i-size+height.length)%height.length] - height[(i+size)%height.length])
    const k = 127/sqrt(1+x*x+y*y)
    normals[ix] = 128+x*k
    normals[ix+1] = 128+y*k
    normals[ix+2] = 128+k
    normals[ix+3] = 255
  }
  function tile(bytes) {
    const map = new THREE.DataTexture(bytes,size,size)
    map.generateMipmaps = true
    map.minFilter = THREE.LinearMipmapLinearFilter
    map.magFilter = THREE.LinearFilter
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.repeat.setScalar(twill ? 5 : 6)
    map.anisotropy = 4
    map.needsUpdate = true
    return map
  }
  const map = tile(pixels)
  map.colorSpace = THREE.SRGBColorSpace
  return { map, normalMap:tile(normals) }
}
let cloth
function materials() {
  if(cloth) return cloth
  const linen = weave(false)
  const twill = weave(true)
  function fabric(name,color,maps,strength=.34) {
    return new THREE.MeshStandardMaterial({name,color,roughness:.945,...maps,normalScale:new THREE.Vector2(strength,strength)})
  }
  return cloth = {
    linen: fabric('Oatmeal linen',0xd1c9be,linen),
    welt: fabric('Linen piping',0xb7ad9f,linen),
    ivory: fabric('Ivory linen',0xfff3dd,linen),
    rust: fabric('Paprika herringbone',0xd85322,twill,.55),
    base: new THREE.MeshStandardMaterial({name:'Recessed feet',color:0x271f17,roughness:.81})
  }
}

// Batch sewn panels by fabric. Each panel keeps its UVs, including its
// separate boxing strip. Normals at the cut edges are smoothed together.
function upholstery(name) {
  const group = new THREE.Group()
  group.name = name
  const runs = new Map()
  function batch(material) {
    if(runs.has(material)) return runs.get(material)
    const xyz = [], uv = [], indices = [], smooth = []
    function add(p,x,y) {
      xyz.push(p.x,p.y,p.z)
      uv.push(x,y)
      return xyz.length/3-1
    }
    function quad(a,b,c,d,flip=false) {
      if(flip) indices.push(a,d,b,b,d,c)
      else indices.push(a,b,d,b,c,d)
    }
    runs.set(material,{xyz,uv,indices,smooth,add,quad})
    return runs.get(material)
  }
  function finish() {
    for(const [material,{xyz,uv,indices,smooth}] of runs) {
      const g = new THREE.BufferGeometry()
      g.setIndex(indices)
      g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3))
      g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
      g.computeVertexNormals()
      const n = g.getAttribute('normal')
      const temp = new THREE.Vector3()
      for(const [a,b] of smooth) {
        temp.set(n.getX(a)+n.getX(b),n.getY(a)+n.getY(b),n.getZ(a)+n.getZ(b)).normalize()
        n.setXYZ(a,...temp)
        n.setXYZ(b,...temp)
      }
      const mesh = new THREE.Mesh(g,material)
      mesh.name = material.name
      mesh.castShadow = mesh.receiveShadow = true
      group.add(mesh)
    }
    return group
  }
  return {group,batch,finish}
}

// A closed piped seam follows the actual, deformed fabric edge.
function welt(out,path,radius,radial=5) {
  const count = path.length
  const n = new THREE.Vector3()
  const b = new THREE.Vector3()
  const tangent = new THREE.Vector3()
  const p = new THREE.Vector3()
  const ring = []
  let distance = 0
  for(let i=0; i<count; i++) {
    tangent.subVectors(path[(i+1)%count],path[(i+count-1)%count]).normalize()
    if(i===0) {
      // The first and opposite stitches span the panel diagonal.
      n.subVectors(path[0],path[Math.floor(count*.5)])
    } else distance += path[i].distanceTo(path[i-1])
    b.crossVectors(tangent,n).normalize()
    n.crossVectors(b,tangent)
    for(let j=0;j<radial;j++) {
      const angle = j*tau/radial
      p.copy(path[i]).addScaledVector(n,radius*cos(angle)).addScaledVector(b,radius*sin(angle))
      ring.push(out.add(p,distance,radius*angle))
    }
  }
  for(let i=0;i<count;i++) {
    for(let j=0;j<radial;j++) {
      const a = i*radial, c = ((i+1)%count)*radial, k = (j+1)%radial
      out.quad(ring[a+j],ring[a+k],ring[c+k],ring[c+j])
    }
  }
}

function outline(nx,ny) {
  const edges = []
  for(let i=0;i<nx;i++) edges.push([i,0])
  for(let j=0;j<ny;j++) edges.push([nx,j])
  for(let i=nx;i>0;i--) edges.push([i,ny])
  for(let j=ny;j>0;j--) edges.push([0,j])
  return edges
}

// The local XY faces are the two wide panels of the cushion. Rounded
// corners and fillets shrink together across each cross-section.
function panel(builder,{size,at,angle=[0,0,0],kind,seed=0,grid,round,inset,slack=0}) {
  const fabric = materials(), out = builder.batch(fabric.linen)
  const [w,h,d] = size.map(x=>x/2)
  const [nx,ny,nz] = grid
  const rot = new THREE.Quaternion().setFromEuler(new THREE.Euler(...angle))
  const origin = new THREE.Vector3(...at)
  const seat = kind==='seat' || kind==='ottoman'
  const back = kind==='pillow'
  const arm = kind==='arm'
  const plinth = kind==='skirt'
  const s = seed
  const r = inset
  const edge = outline(nx,ny)
  const coords = (i,n,half) => {
    const a = i < 2 ? i : n-i
    if(a<2) return (i===a ? -1 : 1)*(1-a*.5*(round-r)/(half-r))
    return (2*(i-2)/(n-4)-1)*(half-round)/(half-r)
  }
  const xx = Array.from({length:nx+1},(_,i)=>coords(i,nx,w))
  const yy = Array.from({length:ny+1},(_,i)=>coords(i,ny,h))
  function point(i,j,z,offset) {
    const u = xx[i], v = yy[j]
    const du = 1-abs(u), dv = 1-abs(v)
    const zx = z/d
    const belt = max(0,1-zx*zx)
    const fill = (1-u**6)*(1-v**6)
    let x = u*(w-r), y = v*(h-r)
    const x0 = w-round, y0 = h-round
    const a = max(0,(abs(x)-x0)/(round-r))
    const b = max(0,(abs(y)-y0)/(round-r))
    const c = round-r+offset
    if(a>0) x = Math.sign(u)*(x0+a*c*sqrt(1-.5*b*b))
    if(b>0) y = Math.sign(v)*(y0+b*c*sqrt(1-.5*a*a))
    // Puffiness, sag and cloth gathers. Short creases run inwards
    // from the seams and into the compressed corners of each cushion.
    if(back) {
      const q = exp(-7*du)
      const edgePull = exp(-8*dv)
      const folds = crease((v+.55+du*.9+.075*sin(s+u*5))/.064)
        + .7*crease((v+.77+du*1.14+.025*sin(s+u*4))/.045)
        + .55*crease((v-.49-du*.86+.15*cos(s+u*4))/.067)
      const sag = .5+.5*sin(u*3.1+s)
      const gathered = cos(u*37+v*3+s)*cos(u*12-v+s)+.5*sin(u*63+v*6)
      const dent = bell((u-.24*cos(s)) * 1.95)*bell(1.7*v)
      z += zx*(slack*fill - .012*dent -.014*q*folds + .0038*edgePull*gathered)
      z += .008*(sin(4*u+s)*.6+cos(v*4+u*3-s)*.4)
      y += v*(.013*belt + .001*q + .00155*edgePull*gathered)
      y -= (.008 + .022*sag)*(1-u*u)*max(0,v)
      y += .002*sin(u*14+s)*cos(2*v+s)
      x += u*(.011*belt*(1-v*v) -.003*q*folds + .002*sin(11*v+s))
      x += .007*v*sin(s)
    } else if(seat) {
      const gather = exp(-6*du)*(sin(14*u+3*zx+s)+.55*sin(u*33+5*zx))
      z += zx*(slack*fill + .003*cos(5*v+s)*sin(u*3) + .002*gather)
      y += v*(.007*belt + .004*gather + .005*sin(4*u+s))
      x += u*(.004*belt + .003*cos(4*v+s))
      if(kind==='seat') {
        z -= .014*bell(1.68*u)*bell(1.7*v)*max(0,zx)
        z += .003*sin(6*u+s)*cos(4*v+s)
        y -= .002*crease((u-.6+zx*.04)/.065)
      }
    } else {
      const edgePull = exp(-8*du)
      const folds = crease((du-.11+.035*v+.033*sin(s+2*v))/.043)
        + .42*crease((du-.29+.06*v)/.059)
      const wrinkle = .53*sin(7*u+3*v+s)+.47*sin(14*u+v+s)
      z += zx*(slack*fill + .002*wrinkle + .002*edgePull*sin(11*v+s))
      x += u*(.002*belt+.0018*wrinkle)
      if(plinth) {
        z += zx*(.011*edgePull*wrinkle - .007*folds)
        y += .0025*sin(8*u+s)+.0018*sin(15*u+s)
      } else if(arm) {
        y += v*(.003*belt+.002*wrinkle)
        z -= .004*zx*edgePull*folds
      } else {
        z -= .026*(v+1)*.5
        y += v*(.006*belt+.002*wrinkle)
      }
    }
    return new THREE.Vector3(x,y,z).applyQuaternion(rot).add(origin)
  }
  const faces = []
  for(const sign of [1,-1]) {
    const ids = []
    for(let j=0;j<=ny;j++) {
      for(let i=0;i<=nx;i++) {
        const id = out.add(point(i,j,sign*d,0),xx[i]*w,yy[j]*h)
        ids.push(id)
        if(i && j) out.quad(id-nx-2,id-nx-1,id,id-1,sign<0)
      }
    }
    faces.push(edge.map(([i,j])=>ids[j*(nx+1)+i]))
  }
  const steps = []
  for(let k=0;k<=3;k++) steps.push([d-r+r*cos(k*PI/6),r*sin(k*PI/6)])
  for(let k=1;k<nz;k++) steps.push([(d-r)*(1-2*k/nz),r])
  for(let k=3;k>=0;k--) steps.push([-(d-r+r*cos(k*PI/6)),r*sin(k*PI/6)])
  let prev
  for(let k=0;k<steps.length;k++) {
    const [z,offset] = steps[k]
    const path = edge.map(([i,j])=>point(i,j,z,offset))
    const ids = []
    let distance = 0
    for(let l=0;l<=path.length;l++) {
      const p = path[l%path.length]
      if(l) distance += path[l-1].distanceTo(p)
      ids.push(out.add(p,distance,z))
      if(prev && l) out.quad(prev[l-1],ids[l-1],ids[l],prev[l])
      if(l<path.length && (k===0 || k===steps.length-1)) {
        out.smooth.push([ids[l],faces[k===0 ? 0 : 1][l]])
      }
    }
    out.smooth.push([ids[0],ids.at(-1)])
    const seam = k===2 || k===steps.length-3
    if(seam && (seat || back || arm || kind==='spine')) {
      const trimPath = edge.map(([i,j])=>point(i,j,z+Math.sign(z)*.001,offset+.0016))
      welt(builder.batch(fabric.welt),trimPath,back||seat ? .0031 : .0021)
    }
    prev = ids
  }
}

// Two gathered faces meet around a single pinched edge. Fold the low
// corners over the seat or armrest, according to each pillow's pose.
function throwPillow(builder,{at,angle,cream=false,seed,spread=.407,seat,arm,inside,short}) {
  const N = 40
  const origin = new THREE.Vector3(...at)
  const rot = new THREE.Quaternion().setFromEuler(new THREE.Euler(...angle,'YXZ'))
  const out = builder.batch(cream ? materials().ivory : materials().rust)
  function point(u,v,sign) {
    const s = seed
    const du = 1-abs(u), dv = 1-abs(v)
    const loft = ((1-u*u)*(1-v*v))**.61
    const tuck = exp(-7*du)
    const trap = exp(-8*dv)
    const pleat = crease((v+.31-du*.79-.19*sin(s+u*3))/.092) + .66*crease((v-.74+du*.82)/.12)
    const ripples = .7*sin(12*u+4*v+s)+.36*cos(17*u-6*v+s)
    const x = spread*.5*u*(1-.071*(1-v*v)) + .003*tuck*sin(11*v+s)
    const y = spread*.5*v*(1-.079*(1-u*u)) + .0038*trap*ripples + .009*u*v*cos(s)
    let z = (cream?.108:.094)*loft
    z += .022*loft*(trap*ripples-tuck*pleat) + .008*loft*sin(3*u-2*v+s)
    z = sign*z + .014*(u*u+v*v) + .013*sin(2*u+4*v+s) + .011*trap*ripples - .016*tuck*pleat
    const p = new THREE.Vector3(x,y,z).applyQuaternion(rot).add(origin)
    if(short || origin.x>0) {
      // The side-by-side pair compress into one another where they meet.
      const side = Math.sign(origin.x)
      const contact = inside-.154+.24*(p.z-.09)+.38*(p.y-seat-.06)
      const direction = cream ? 1 : -1
      const q = side*direction*p.x
      const compression = smoothMax(q,direction*contact-.004,.074)-q
      p.x += side*direction*compression
      p.y -= direction*compression*.16
      p.z -= direction*compression*.14
    }
    const k = .5+.5*Math.tanh((abs(p.x)-inside)*24)
    const floor = seat-.001 + (arm-seat-.006)*k
    const rise = smoothMax(p.y,floor,.072)-p.y
    p.y += rise*(.993+sign*.051*loft)
    p.z += rise*(.41+sign*.37*loft)
    p.z += .01*bell((p.y-floor-.032)/.019)*sin(21*p.x+seed)
    return p
  }
  const f = Array.from({length:N+1},(_,i)=>sin(PI*(i/N-.5)))
  const edge = outline(N,N)
  for(const sign of [1,-1]) {
    for(let j=0;j<=N;j++) {
      for(let i=0;i<=N;i++) {
        const u=f[i], v=f[j]
        const id = out.add(point(u,v,sign),u*spread*.5,v*spread*.5)
        if(i && j) out.quad(id-N-2,id-N-1,id,id-1,sign<0)
      }
    }
  }
  welt(out,edge.map(([i,j])=>point(f[i],f[j],0)),.0023)
}

function feet(group,width,depth,gap) {
  const shoe = new THREE.BoxGeometry(.061,gap+.012,.061)
  for(const a of [-1,1]) for(const b of [-1,1]) {
    const foot = new THREE.Mesh(shoe,materials().base)
    foot.position.set(a*(width*.5-.083),gap*.5+.006,b*(depth*.5-.082))
    foot.name='Foot'
    foot.castShadow = foot.receiveShadow = true
    group.add(foot)
  }
}

export function sofa(width,depth,height,variant) {
  const short = variant==='short'
  const builder = upholstery(short ? 'Two-seater' : 'Three-seater')
  const s = short ? 5.2 : 1.5
  const armWidth = .235*depth/.95
  const arm = .607*height, gap=.022
  const inside = width*.5-armWidth
  const seat = .506*height, deck = .262*height
  const rail = depth*.145, span = depth-rail
  feet(builder.group,width,depth,gap)
  panel(builder,{kind:'spine',size:[width-.01,height*.79-gap,rail],at:[0,(height*.79+gap)/2,-span/2+.013],
    seed:s,grid:[60,19,5],round:.044,inset:.024,slack:.003})
  panel(builder,{kind:'skirt',size:[2*inside-.002,deck-gap,span-.018],at:[0,(deck+gap)/2,rail*.5-.006],
    seed:s,grid:[64,9,15],round:.022,inset:.011,slack:.002})
  for (const side of [-1,1]) {
    const seed = s+side*2.7
    const x = side*inside*.5
    panel(builder,{kind:'arm',size:[span-.013,arm-gap,armWidth-.002],
      at:[side*(width-armWidth)*.5,(arm+gap)/2,rail*.5+.004],angle:[0,PI/2,0],
      grid:[26,17,6],round:.033,inset:.016,slack:.003,seed})
    panel(builder,{kind:'seat',size:[inside-.009,span-.014,seat-deck-.021],
      at:[x,deck+(seat-deck-.018)*.5,rail*.5+.01+.009*sin(seed)],angle:[-PI/2,0,0],
      grid:[39,33,7],round:.042,inset:.021,slack:.029,seed})
    panel(builder,{kind:'pillow',size:[inside-.014,height-seat+.011,.179],
      at:[x,height-(height-seat+.034)*.5,-depth*.243], angle:[-.206+sin(seed)*.023,0,.009*cos(seed)],
      grid:[52,28,8],round:.043,inset:.025,slack:.033,seed})
  }
  function pillow(cream,x,y,z,rx,ry,rz,seed,spread) {
    throwPillow(builder,{at:[x,seat+y,z],angle:[rx,ry,rz],cream,seed,spread,seat,arm,inside,short})
  }
  if(short) {
    pillow(true,-inside+.021,.078,.077,-1.19,1.34,-.12,1.4,.394)
    pillow(true, inside-.063,.109,.049,-.934,-1.29,-.45,3.8,.397)
    pillow(false,-inside+.349,.084,.102,-1.08,.12,-.36,8.2,.408)
    pillow(false, inside-.317,.082,.107,-.846,-.32,.68,2.1,.401)
  } else {
    pillow(true,-inside+.126,.156,.001,-.334,.42,.273,1.5,.389)
    pillow(true, inside-.037,.084,.062,-.973,-1.19,.26,4.7,.404)
    pillow(false,-inside+.236,.123,.16,-.324,.31,.454,6.6,.414)
    pillow(false, inside-.331,.059,.11,-1.03,-.21,.766,2.4,.41)
  }
  return builder.finish()
}

export function ottoman(width,depth,height) {
  const builder = upholstery('Footstool')
  const gap = .029
  const deck = height*.565
  feet(builder.group,width,depth,gap)
  panel(builder,{kind:'skirt',size:[width-.016,deck-gap,depth-.019],
    at:[0,(deck+gap)/2,0],grid:[27,10,19],round:.036,inset:.019,seed:4})
  panel(builder,{kind:'ottoman',size:[width-.012,depth-.009,height-deck-.026],
    at:[0,(height+deck)/2-.007,0],angle:[-PI/2,0,0],
    grid:[33,27,6],round:.047,inset:.025,slack:.022,seed:2.4})
  return builder.finish()
}
