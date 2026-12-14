import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

const { sin, cos, PI } = Math
const vector = (x, y, z) => new THREE.Vector3(x, y, z)
const up = vector(0, 1, 0)
const finish = (color, roughness = .55, metalness = 0, options = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...options })

function group(name) {
  const part = new THREE.Group()
  part.name = name
  return part
}

function part(parent, geometry, material, x = 0, y = 0, z = 0) {
  const obj = new THREE.Mesh(geometry, material)
  obj.position.set(x, y, z)
  obj.castShadow = !material.transparent
  obj.receiveShadow = !material.transparent
  parent.add(obj)
  return obj
}

// These fittings are static. Keep all the little pieces sharing a finish in one draw.
function assemble(root) {
  const batches = new Map()
  root.updateMatrixWorld(true)
  root.traverse(obj => {
    if (!obj.isMesh) return
    const { material, geometry } = obj
    if (!batches.has(material)) batches.set(material, [])
    const indexed = geometry.index ? geometry : mergeVertices(geometry, 1e-6)
    batches.get(material).push(indexed.applyMatrix4(obj.matrixWorld))
  })
  root.clear()
  for (const [mat, pieces] of batches) {
    part(root, pieces.length === 1 ? pieces[0] : mergeGeometries(pieces), mat)
  }
  return root
}

function block(parent, mat, w, h, d, x, y, z, bevel = 0) {
  return part(parent, bevel ? new RoundedBoxGeometry(w, h, d, 1, bevel) :
    new THREE.BoxGeometry(w, h, d), mat, x, y, z)
}

function rod(parent, mat, a, b, radius, sides = 10) {
  const axis = b.clone().sub(a)
  const obj = part(parent, new THREE.CylinderGeometry(radius, radius, axis.length(), sides), mat)
  obj.quaternion.setFromUnitVectors(up, axis.normalize())
  obj.position.lerpVectors(a, b, .5)
  return obj
}

function vessel(parent, mat, profile, segments = 48) {
  return part(parent, new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments), mat)
}

function randomSequence(seed) {
  return () => {
    seed = Math.imul(1664525, seed) + 1013904223 >>> 0
    return seed / 4294967296
  }
}

function surface() {
  const positions = [], colors = [], indices = [], uvs = []
  function grid(n, m, sample) {
    let v = positions.length / 3
    for (let j = 0; j <= m; ++j) {
      for (let i = 0; i <= n; ++i, ++v) {
        const [p, color] = sample(i / n, j / m, i, j)
        positions.push(p.x, p.y, p.z)
        if (color) colors.push(color.r, color.g, color.b)
        uvs.push(i / n, j / m)
        if (i < n && j < m) indices.push(v, v + 1, v + n + 1, v + 1, v + n + 2, v + n + 1)
      }
    }
  }
  function geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    if (colors.length) g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    g.setIndex(indices)
    g.computeVertexNormals()
    return g
  }
  return { grid, geometry }
}

// The stems follow the slight crooks visible above each planter. The scars of
// older leaves form closely spaced, irregular rings around the cane.
function cane(wood, nodes, radius, random, green = false) {
  const curve = new THREE.CatmullRomCurve3(nodes.map(p => vector(...p)))
  const count = Math.ceil(curve.getLength() / .016)
  const color = new THREE.Color(green ? 0x586128 : 0x89654e)
  const scar = new THREE.Color(green ? 0x7d8038 : 0xcaa783)
  wood.grid(10, count * 3, (u, t, i, j) => {
    const a = u * 2 * PI
    const ring = j % 3 === 1
    const r = radius * (1.22 - .28 * t) * (ring ? 1.08 : 1) * (.93 + .14 * random())
    const p = curve.getPoint(t).add(vector(r * sin(a), .002 * sin(a * 2 + j * .47), r * cos(a)))
    return [p, (ring ? scar : color).clone().multiplyScalar(.68 + .52 * random())]
  })
}

// Each blade curls around its central vein, twists toward the tip and has its
// own growth angle. Older, lower leaves arch down more than the new shoots.
function crown(leaves, center, size, number, broad, random) {
  for (let index = 0; index < number; ++index) {
    const age = index / number
    const angle = index * 2.4 + (random() - .5) * .52
    const out = vector(sin(angle), 0, cos(angle))
    const across = vector(cos(angle), 0, -sin(angle))
    const turn = (random() - .5) * 1.7
    const vertical = age < (broad ? .065 : .105)
    const length = size * (.73 + .36 * random()) * (vertical ? .78 : 1)
    const span = (broad ? .028 : .0078) * (.67 + .48 * random()) * (vertical ? .66 : 1)
    const slope = (vertical ? 1.37 : .98 - age * .93) + (random() - .5) * .53
    const bend = vertical ? .45 : 1.63 + age * .37 + (random() - .5) * .82
    const joint = .25 + random() * .28
    const origin = center.clone().addScaledVector(up, -age * (broad ? .405 : .10))
    const base = new THREE.Color(broad ? 0x365622 : 0x365126)
    base.lerp(new THREE.Color(0x9ca849), vertical ? .38 : random() * .21)
    base.multiplyScalar((.76 + .47 * random()) * (1.13 - .27 * age))
    const points = [origin]
    const divisions = broad ? 20 : 13
    for (let i = 1; i <= divisions; ++i) {
      const t = (i - .5) / divisions
      const curve = broad ? .32 * t + .68 * THREE.MathUtils.smoothstep(t, joint - .12, joint + .10) : 1.65 * t - .65 * t * t + .052 * sin(t*11+angle)
      const a = Math.max(-1.68, slope - bend * curve)
      const direction = out.clone().multiplyScalar(cos(a)).addScaledVector(up, sin(a))
      direction.addScaledVector(across, turn * t * .41)
      points.push(points[i - 1].clone().addScaledVector(direction, length / divisions))
    }
    leaves.grid(broad ? 6 : 4, divisions, (u, t, i, j) => {
      const q = 2 * u - 1
      const tangent = points[Math.min(j + 1, divisions)].clone().sub(points[Math.max(j - 1, 0)]).normalize()
      const side = across.clone().applyAxisAngle(tangent, turn * t + .093 * sin(7 * t))
      const face = tangent.clone().cross(side)
      const width = span * (.29 + .71 * Math.min(1, t * 5)) *
        (.008 + .992 * Math.pow(1 - t ** (broad ? 3.2 : 1.6), .79))
      const p = points[j].clone().addScaledVector(side, width * q)
        .addScaledVector(face, width * (q * q * .20 - Math.abs(q) * .12 + .12 * q * sin(17 * t)))
      const color = base.clone()
      if (q === 0) color.multiplyScalar(1.38)
      if (Math.abs(q) === 1) color.lerp(new THREE.Color(broad ? 0x7f8733 : 0x833e28), broad ? .15 : .31)
      if (j === divisions) color.lerp(new THREE.Color(0x815635), age * .75)
      return [p, color.multiplyScalar((.68 + .32 * Math.min(1, 3 * t)) * (.96 + .08 * random()))]
    })
  }
}

function foliage(root, broad) {
  const random = randomSequence(broad ? 139 : 213)
  const wood = surface(), leaves = surface()
  if (broad) {
    cane(wood, [[0,.175,0],[.018,.34,-.012],[.057,.55,-.021],[.068,.78,-.023],[.036,1,-.01]], .0165, random)
    cane(wood, [[.039,.98,-.01],[.018,1.15,.016],[-.015,1.39,.025]], .016, random, true)
    crown(leaves, vector(-.015,1.39,.025), .51, 35, true, random)
  } else {
    cane(wood, [[.031,.422,0],[.043,.76,-.003],[.045,1.079,-.019]], .0125, random)
    cane(wood, [[-.031,.421,.009],[-.045,.603,.018],[-.078,.71,.022]], .011, random)
    for (const [start, tip, scale, n] of [
      [[.045,1.055,-.019],[.09,1.145,-.005],.32,38],
      [[.045,1.045,-.019],[.006,1.132,-.023],.33,37],
      [[-.078,.70,.022],[-.115,.783,.032],.257,29],
      [[-.075,.694,.022],[-.042,.763,.019],.23,28]
    ]) {
      cane(wood, [start, tip], .0065, random, true)
      crown(leaves, vector(...tip), scale, n, false, random)
    }
  }
  // Stretch the stems above the lip, preserving planter and stand dimensions.
  for (const mesh of [wood,leaves]) {
    const geometry = mesh.geometry()
    const pos = geometry.attributes.position
    const base = broad ? .195 : .447
    for (let i=0; i<pos.count; ++i) {
      pos.setY(i,base + (pos.getY(i) - base) * (broad ? 1.04 : 1.085))
    }
    geometry.computeVertexNormals()
    const mat = mesh === wood ? finish(0xffffff, .83, 0, {vertexColors:true}) :
      finish(0xffffff, .48, 0, {vertexColors:true, side:THREE.DoubleSide})
    part(root, geometry, mat)
  }
}

function soil(parent, y, r) {
  const earth = finish(0x37281b, .99), grit = finish(0x73523c, .94)
  part(parent, new THREE.CylinderGeometry(r, r, .024, 40), earth, 0, y - .012, 0)
  const random = randomSequence(81)
  for (let i = 0; i < 68; ++i) {
    const a = random() * PI * 2, d = (r - .01) * Math.sqrt(random())
    const chip = part(parent, new THREE.IcosahedronGeometry(.003 + .006 * random(), 0),
      i % 4 === 0 ? grit : earth, sin(a) * d, y, cos(a) * d)
    chip.scale.set(1, .62, 1.19)
    chip.rotation.y = a
  }
}

export function dracaena() {
  const plant = group('Dracaena marginata')
  const steel = finish(0x212020, .4, .44)
  for (let i = 0; i < 4; ++i) {
    const a = i * PI / 2 + .47
    const x = .142 * sin(a), z = .142 * cos(a)
    rod(plant, steel, vector(x,0,z), vector(x,.397,z), .0075)
    rod(plant, steel, vector(0,.29,0), vector(x,.29,z), .006)
  }
  vessel(plant, finish(0x973b26, .26), [
    [0,.297],[.103,.297],[.108,.298],[.111,.302],[.117,.471],
    [.116,.474],[.11,.474],[.109,.472],[.106,.425],[0,.424]
  ])
  soil(plant,.448,.108)
  foliage(plant,false)
  return assemble(plant)
}

export function yucca() {
  const plant = group('Yucca')
  vessel(plant, finish(0xe4ded3, .46), [
    [0,0],[.095,0],[.101,.003],[.103,.009],[.129,.223],
    [.129,.227],[.122,.227],[.12,.224],[.115,.165],[0,.164]
  ])
  soil(plant,.197,.119)
  foliage(plant,true)
  return assemble(plant)
}

// Longitudinal stations of the molded shell. Each cross-section specifies
// z, y, half-width, lift at each side, and the bow of the backrest.
const section = [
  [.249,.392,.115,-.004,0], [.243,.397,.166,.003,0], [.224,.404,.205,.009,0],
  [.184,.407,.233,.021,0], [.11,.397,.246,.038,.002], [.013,.386,.248,.055,.006],
  [-.085,.383,.241,.069,.009], [-.147,.389,.227,.072,.013], [-.182,.41,.214,.062,.021],
  [-.197,.45,.201,.043,.039], [-.203,.527,.185,.021,.048], [-.218,.622,.165,.010,.044],
  [-.246,.733,.155,.001,.038], [-.258,.782,.152,-.004,.034], [-.261,.803,.144,-.006,.032],
  [-.263,.815,.117,-.005,.023], [-.264,.821,.067,-.002,.01]
]

function shellPoint(q, station) {
  const end = section.length - 1
  const i = Math.min(end - 1, Math.floor(station)), t = station - i
  const a = section[Math.max(i - 1, 0)], b = section[i], c = section[i+1], d = section[Math.min(i+2,end)]
  const [z,y,w,lift,bow] = b.map((v,k) => {
    const m = (c[k] - a[k]) * .5, n = (d[k] - v) * .5
    return v + m * t + ((c[k] - v) * 3 - 2 * m - n) * t * t + ((v - c[k]) * 2 + m + n) * t ** 3
  })
  return vector(w * q, y + lift * (.66 * q * q + .34 * q ** 4), z + bow * q * q)
}

function moldedShell(root) {
  const poly = finish(0x19191b, .39)
  const shell = surface()
  const n = 30, m = 64
  shell.grid(n, m, (u,v) => [shellPoint(2*u - 1, v * (section.length-1))])
  const front = shell.geometry()
  const rear = front.clone()
  const { position, normal } = rear.attributes
  const rim = []
  for (let i = 0; i < position.count; ++i) {
    const p = vector().fromBufferAttribute(position, i)
    const inward = vector().fromBufferAttribute(normal, i).negate()
    const mid = p.addScaledVector(inward, .0038)
    const u = i % (n + 1), v = Math.floor(i / (n + 1))
    if (v === 0) rim[u] = mid.clone()
    else if (u === n) rim[n + v] = mid.clone()
    else if (v === m) rim[2 * n + m - u] = mid.clone()
    else if (u === 0) rim[2 * n + 2 * m - v] = mid.clone()
    p.addScaledVector(inward, .0038)
    position.setXYZ(i, p.x, p.y, p.z)
    normal.setXYZ(i, inward.x, inward.y, inward.z)
  }
  rear.index.array.reverse()
  part(root, front, poly)
  part(root, rear, poly)
  part(root, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim, true), 224, .0043, 10, true), poly)

  const pad = surface()
  // The inset vinyl pad follows the same curvature as the polypropylene shell.
  pad.grid(68, 13, (u,v) => {
    const a = u * 2 * PI
    const radius = Math.max(.001, sin(v * PI))
    const x = .91 * radius * cos(a)
    const y = 5.2 + 3.43 * radius * sin(a)
    const p = shellPoint(x, y)
    p.y += .011 + Math.tanh((v - .5) * 8) * .013
    p.z += Math.max(0, y - 7) * .004
    return [p]
  })
  part(root, pad.geometry(), finish(0x202021, .44))
}

export function chair() {
  const chair = group('Black molded side chair')
  const steel = finish(0x1d1b1b, .33, .53), plastic = finish(0x151515, .6)
  moldedShell(chair)
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const foot = vector(.186*x, .008, z*.191 + .009)
    const mount = vector(.103*x,.367,.10*z + .014)
    const knuckle = foot.clone().lerp(mount, .18)
    const alongX = vector(-.103*x,.352,.10*z + .014)
    const alongZ = vector(.103*x,.352,-.10*z + .014)
    rod(chair, steel, foot, mount, .0054)
    rod(chair, steel, knuckle, alongX, .0028, 8)
    rod(chair, steel, foot.clone().lerp(mount, .09), alongZ, .0028, 8)
    rod(chair, steel, alongX, mount, .003, 8)
    rod(chair, plastic, mount, mount.clone().addScaledVector(up, .035), .018, 20)
    rod(chair, plastic, foot.clone().setY(0), foot, .013, 16)
  }
  return assemble(chair)
}

// The two pairs of uprights are at the +Z end. The other end cantilevers
// over the sofa arm, leaving the feet free to slip beneath the sofa.
export function sideTable(width = .30, depth = .56, height = .62) {
  const table = group('Inset glass side table')
  const frame = finish(0x201f1e, .4, .45)
  const glass = finish(0xa6c9bf, .095, .25, {transparent:true,opacity:.22,depthWrite:false})
  const pad = finish(0x62615b, .43)
  const t = .015, x = (width - t) / 2, z = (depth - t) / 2
  for (const sign of [-1,1]) {
    block(table,frame,width,t,t,0,height - t/2,sign*z,.0009)
    block(table,frame,t,t,depth - 2*t,sign*x,height - t/2,0,.0009)
    block(table,frame,t,t,depth,sign*x,t/2,0,.0009)
    for (const p of [-1,0,1]) {
      block(table,pad,.016,.005,.009,sign*(x - .008),height - .009,p * (z-.03),.001)
    }
  }
  for (const front of [z,z-depth*.23]) {
    block(table,frame,width - 2*t,t,t,0,t/2,front,.0009)
    for (const sign of [-1,1]) {
      block(table,frame,t,height - 2*t,t,sign*x,height/2,front,.001)
    }
  }
  block(table,glass,width - 2*t - .001,.005,depth - 2*t - .001,0,height - .004,0,.0008)
  return assemble(table)
}

function blackOak() {
  const size = 512, random = randomSequence(75)
  const data = new Uint8Array(size * size * 4)
  const fibre = Array.from({length: size * 2}, random)
  for (let y = 0; y < size; ++y) {
    for (let x = 0; x < size; ++x) {
      const row = 2 * y + 3 * sin(x * .019 + y * .025) + 1.5 * sin(x * .043 + y * .013)
      const pore = fibre[Math.floor(row + size * 2) % (2 * size)]
      const tone = 199 + 18 * sin(row * .13) + 39 * pore + (random() - .5) * 24
      const k = 4 * (y * size + x)
      data[k] = data[k+1] = data[k+2] = tone
      data[k+3] = 255
    }
  }
  const grain = new THREE.DataTexture(data, size, size)
  grain.generateMipmaps = true
  grain.minFilter = THREE.LinearMipmapLinearFilter
  grain.magFilter = THREE.LinearFilter
  grain.anisotropy = 4
  grain.needsUpdate = true
  return finish(0x252327, .48, .02, { map:grain, bumpMap:grain, bumpScale:.00033 })
}

function remote(parent, x, z, angle, kind, palette) {
  const keys = group('Remote')
  parent.add(keys)
  keys.position.set(x,0,z)
  keys.rotation.y = angle
  const { charcoal, key, gray, ivory, red } = palette
  const white = kind === 'white'
  const large = kind === 'keypad'
  const d = white ? .217 : large ? .198 : .168
  const w = white ? .041 : .045, h = white ? .012 : .017
  block(keys,charcoal,w,h,d,0,h/2,0,.005)
  block(keys,white ? ivory : charcoal,w,.005,d,0,h,0,.0024)
  const level = h + .003
  const center = large ? -.012 : .019
  for (const [radius,height,material] of [[.014,.002,gray],[.008,.003,white ? ivory : key]]) {
    part(keys,new THREE.CylinderGeometry(radius,radius,height,24),material,0,level+height/2-.0006,center)
  }
  for (const side of [-1,1]) {
    for (let row = 0; row < 3; ++row) {
      block(keys,white ? gray : key,.009,.0018,.005,side*.012,level,center - .034 + row*.008,.00075)
    }
    block(keys,white ? gray : key,.010,.0018,.009,.012*side,level,center + .022,.0008)
  }
  if (large) {
    for (let row = 0; row < 4; ++row) for (let col = -1; col <= 1; ++col) {
      block(keys,key,.011,.0023,.0075,col*.013,level,.039+row*.012,.001)
      block(keys,gray,.002,.001,.0035,col*.013,level+.001,.039+row*.012)
    }
    for (let i = 0; i < 4; ++i) {
      block(keys,[red,finish(0x56834a),finish(0xb78d38),finish(0x4f7593)][i],
        .008,.002,.004,(i - 1.5)*.0095,level,-.066,.0008)
    }
  } else {
    for (let i = 0; i < 2; ++i) {
      block(keys, white ? gray : ivory,.019,.0016,.006,0,level,-.045+i*.009,.0008)
      if (!white) block(keys,red,.011,.0006,.002,0,level+.001,-.045+i*.009)
    }
  }
  part(keys,new THREE.CylinderGeometry(.0036,.0036,.0018,12),white ? gray : red,-.011,level,-d*.405)
  block(keys,gray,.016,.001,.0018,0,level,d*.435)
}

// Plaited, nearly black storage baskets. Each pass of the weave alternates
// around the vertical reeds and has a slight ridge along its edge.
function basket(parent, x, z, w, d, h, palette, large) {
  const bin = group('Woven basket')
  bin.position.set(x,0,z)
  bin.rotation.y = large ? .046 : .027
  parent.add(bin)
  const wicker = surface(), random = randomSequence(large ? 39 : 12)
  const rows = large ? 12 : 10, sides = 104
  const tint = new THREE.Color(0x3c3028)
  const profile = (u, y, offset) => {
    const s = sin(u * 2 * PI), c = cos(u * 2 * PI)
    const length = (Math.abs(s) ** 13 + Math.abs(c) ** 13) ** (-1/13)
    return vector(length * s * (w/2 + offset), y, length * c * (d/2 + offset))
  }
  wicker.grid(sides,rows * 2,(u,v,i,j) => {
    const weave = sin((j * .5 + i * .5) * PI) * .0014
    const radius = (j % 2 ? .001 : -.0008) + weave
    const color = tint.clone().multiplyScalar((j % 2 ? 1 : .53) * (.79 + random() * .41))
    return [profile(u, v * h, radius),color]
  })
  wicker.grid(sides,3,(u,v,i,j) => {
    const [y,margin] = [[h,0],[h+.002,-.002],[h,-.005],[.003,-.005]][j]
    return [profile(u,y,margin),tint.clone().multiplyScalar(j === 3 ? .40 : .83)]
  })
  part(bin,wicker.geometry(),palette.wicker)
  block(bin,palette.charcoal,w-.006,.008,d-.006,0,.004,0,.003)
  if (large) {
    const bronze = finish(0x79523b, .36, .51)
    for (const [cx,cz] of [[-.034,-.047],[.033,-.027]]) {
      const cup = vessel(bin,bronze,[[0,.009],[.025,.009],[.028,.013],[.03,.099],
        [.031,.102],[.030,.103],[.028,.102],[.026,.018],[0,.018]],32)
      cup.position.set(cx,0,cz)
    }
    for (let i = 0; i < 5; ++i) {
      block(bin,palette.key,.096,.006,.072,0,.012 + i * .006,.060,.002).rotation.y = .08*i
    }
  } else {
    const slate = finish(0x475161,.8)
    for (let i = 0; i < 3; ++i) {
      const obj = block(bin,slate,.056,.025,.113,.013-i*.012,.028+i*.017,-.008,.012)
      obj.rotation.set(-.24,.35,.15+i*.13)
    }
    block(bin,palette.key,.02,.023,.10,.01,.063,.029,.006).rotation.y = -.54
  }
}

function tabletop(width,depth,height) {
  const tray = group('Tabletop')
  tray.position.y = height
  const palette = {
    charcoal:finish(0x1e1e21, .5), key:finish(0x49474b, .56),
    gray:finish(0xa6a7a4, .45), ivory:finish(0xe4e1d8, .46),
    red:finish(0xae4835), wicker:finish(0xffffff,.82,0,{vertexColors:true})
  }
  remote(tray,-.29 * width,.006,-.29,'keypad',palette)
  remote(tray,.317 * width,-.284 * depth,.015,'white',palette)
  remote(tray,.273 * width,.264 * depth,.067,'stream',palette)
  basket(tray,-.055 * width,.145 * depth,.154,.218,.115,palette,true)
  basket(tray,-.055 * width + .154,.15 * depth,.134,.204,.095,palette,false)

  const candle = group('Votive')
  tray.add(candle)
  candle.position.set(-width * .407,0,depth * .363)
  vessel(candle,finish(0x692432,.19,.12),[[0,0],[.033,0],[.035,.004],[.037,.091],
    [.0365,.093],[.034,.093],[.033,.091],[.031,.066],[0,.066]])
  part(candle,new THREE.CylinderGeometry(.032,.032,.009,36),palette.ivory,0,.07,0)
  rod(candle,palette.key,vector(0,.074,0),vector(.002,.081,0),.0008,6)

  const cards = group('Coasters')
  tray.add(cards)
  cards.position.set(width * .405,0,depth * .393)
  for (let i=0; i<5; ++i) {
    block(cards,i % 2 === 0 ? palette.gray : palette.key,.083,.003,.085,0,.0015+.003*i,0,.001)
      .rotation.y = .049 * sin(4*i)
  }
  return tray
}

// Only the upward-facing panel needs millimetre-scale samples for shadows
// cast by the small tabletop objects. Leave the underside and bevels coarse.
function oakPanel(parent, width, depth, thickness, y) {
  const oak = blackOak()
  const bevel = .0015
  const rim = mergeVertices(new RoundedBoxGeometry(width,thickness,depth,1,bevel),1e-6)
  const indices = rim.index.array, retained = []
  for (let i=0; i<indices.length; i+=3) {
    const tri = [indices[i],indices[i+1],indices[i+2]]
    if (!tri.every(k => rim.attributes.normal.getY(k) > .9999)) retained.push(...tri)
  }
  rim.setIndex(retained)
  part(parent,rim,oak,0,y - thickness/2,0)
  const top = new THREE.PlaneGeometry(width - 2*bevel,depth - 2*bevel,162,100)
  top.rotateX(-PI/2)
  part(parent,top,oak,0,y,0)
}

export function coffeeTable(width = 1.075, depth = .665, height = .355) {
  const table = group('Black oak coffee table')
  const steel = finish(0x1d1b1b,.39,.45)
  const tube = .022, top = .039
  const x = (width - tube) / 2, z = (depth - tube) / 2
  for (const side of [-1,1]) {
    block(table,steel,width,tube,tube,0,tube/2,side*z,.0011)
    block(table,steel,tube,tube,depth - 2*tube,side*x,tube/2,0,.0011)
    for (const end of [-1,1]) {
      block(table,steel,tube,height - tube - top,tube,side*x,(height - top + tube)/2,end*z,.0011)
    }
  }
  oakPanel(table,width,depth,top,height)
  table.add(tabletop(width,depth,height))
  return assemble(table)
}
