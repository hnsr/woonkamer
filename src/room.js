import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {sofa, ottoman} from './seating.js'
import {media,vitrine,floorSpots} from './media.js'
import {dracaena,yucca,coffeeTable,chair,sideTable} from './details.js'

export const W=4.60,D=5.28,H=2.66
export const views=[
  {name:'Entrance', p:[.64,1.77,5.072],yaw:.5805,pitch:-.0924,roll:.0031},
  {name:'Window corner', p:[4.174,1.762,4.735],yaw:-.7694,pitch:-.1241,roll:.0266},
  {name:'Gallery wall', p:[.927,1.579,1.886],yaw:1.5688,pitch:-.0753,roll:-.0094},
  {name:'TV wall', p:[3.196,1.332,1.878],yaw:-1.5983,pitch:-.0171,roll:.0011},
  {name:'From the window',p:[2.324,1.605,1.347],yaw:3.1521,pitch:-.072,roll:-.0126}
]
const {sin,cos,PI}=Math, half=PI/2
const v=(...args)=>new T.Vector3(...args)
const mat=(color,roughness=.7,extra={})=>new T.MeshStandardMaterial({color,roughness,...extra})
const lamp=(color,energy)=>mat(0xf6f1e7,.65,{emissive:color,emissiveIntensity:energy})
const wall=mat(0xf2f0e9,.9,{name:'Plaster'}),white=mat(0xece9e0,.47),black=mat(0x19191b,.32),gun=mat(0x272528,.46)
const oak=mat(0xaa784d,.37,{name:'Oak'}),wood=mat(0x916442,.52),steel=mat(0xa6a7a5,.31,{metalness:.78})
const trim=mat(0x393435,.45),dark=mat(0x444549,.96,{side:T.DoubleSide,name:'Drapery'}),off=mat(0xe2ddd1,.7)
const lens=lamp(0xfffaf3,4),shade=lamp(0xffbf76,1.56),frosted=lamp(0xffeaaf,2.4)
const sky=mat(0x151720,.12,{name:'Outside'})
const V=()=>new T.Vector3()
// Batch the millwork, window mullions and lamp hardware by material.
function kit(name){
 const root=new T.Group(),bins=new Map()
 root.name=name
 const add=(m,g,x=0,y=0,z=0)=>{
  g.translate(x,y,z)
  if(!bins.has(m))bins.set(m,[])
  bins.get(m).push(g)
 }
 const box=(m,x,y,z,w,h,d)=>add(m,new T.BoxGeometry(w,h,d),x,y,z)
 const post=(m,x,y,z,r,h,rTop=r,s=32)=>add(m,new T.CylinderGeometry(rTop,r,h,s),x,y,z)
 function rod(m,a,b,r,n=10){
  const A=v(...a),B=v(...b),dir=B.clone().sub(A),p=A.clone().lerp(B,.5)
  const g=new T.CylinderGeometry(r,r,dir.length(),n)
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(v(0,1,0),dir.normalize()))
  add(m,g,p.x,p.y,p.z)
 }
 function plane(m,x,y,z,w,h,ry=0,rx=0,spacing=.022,tag=''){
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),m)
  mesh.position.set(x,y,z);mesh.rotation.set(rx,ry,0,'YXZ')
  mesh.userData.step=spacing
  mesh.name=tag
  root.add(mesh)
  return mesh
 }
 function finish(){
  for(const [m,gs] of bins){
    const geometry=gs.length===1?gs[0]:mergeGeometries(gs)
    const mesh=new T.Mesh(geometry,m)
    root.add(mesh)
  }
  return root
 }
 return {root,add,box,post,rod,plane,finish}
}
function shell(){
 const slab=kit('Oak planks')
 slab.plane(oak,W/2,0,D/2,W,D,0,-half,.0105,'Floor')
 const left=kit('TV wall'),right=kit('Gallery wall'),end=kit('Back wall')
 left.plane(wall,0,H/2,D/2,D,H,half,0,.014)
 right.plane(wall,W,H/2,2.135,4.27,H,-half,0,.012)
 end.plane(wall,(W+1.13)/2,H/2,D,W-1.13,H,PI,0,.021)
 // Raised white skirting, oak floor strip and its shadow line
 for(let [part,x,z,len,d] of [[left,.008,D/2,D,1],[right,W-.008,2.135,4.27,-1]]){
  part.box(white,x,.028,z,.016,.056,len)
  part.box(wood,x+.012*d,.006,z,.017,.012,len)
  part.box(off,x,.057,z,.012,.003,len)
 }
 end.box(white,2.865,.028,D-.008,3.47,.056,.016)
 end.box(wood,2.865,.006,D-.023,3.47,.012,.016)
 // Thermostat, intercom and rocker switches
 const display=mat(0x343738)
 for(let [x,y,w,h,d] of [[3.93,1.51,.094,.185,.032],[1.99,1.52,.092,.109,.032],[1.84,1.52,.081,.081,.015],[1.853,1.079,.163,.08,.019]]){
  end.box(white,x,y,D-d/2,w,h,d)
 }
 end.box(display,3.93,1.553,D-.033,.062,.047,.003)
 end.box(lamp(0x66c7ff,.72),1.99,1.54,D-.034,.015,.017,.004)
 end.rod(black,[1.84,1.52,D-.016],[1.84,1.52,D-.025],.025,20)
 for(const x of [1.813,1.893])end.box(off,x,1.079,D-.02,.063,.061,.01)
 right.box(white,W-.009,1.055,3.892,.018,.084,.236)
 for(let j=0;j<3;j++)right.box(off,W-.02,1.055,3.814+j*.078,.009,.06,.062)
 function print(part,i,x,y,z,yaw){
  const m=mat(0xddd4c6,.4,{name:'Print'+i})
  const wide=yaw===PI
  const frame=(u,dy,f,w,h,d)=>part.box(black,x+u*cos(yaw)+f*sin(yaw),y+dy,z-u*sin(yaw)+f*cos(yaw),wide?w:d,h,wide?d:w)
  frame(0,0,.009,.516,.716,.016)
  for(const s of [-1,1]){
   frame(s*.25,0,.02,.016,.716,.026)
   frame(0,s*.35,.02,.49,.016,.026)
  }
  part.plane(m,x+.022*sin(yaw),y,z+.022*cos(yaw),.486,.686,yaw,0,.026,'Art')
 }
 for(let i=0;i<3;i++)print(right,i,W,1.58,1.299+i*.635,-half)
 print(end,3,3.108,1.556,D,PI)
 return {slab:slab.finish(),left:left.finish(),right:right.finish(),end:end.finish()}
}
function entry(){
 const {plane,box,post,rod,finish}=kit('Passages')
 // Only the visible returns are reconstructed. Close distant openings quietly.
 plane(oak,.565,0,D+1.9,1.13,3.8,0,-half,.04)
 plane(wall,.565,H,D+1.9,1.13,3.8,0,half,.05)
 for(const x of [0,1.13]){
  plane(wall,x,H/2,D+1.9,3.8,H,x===0?half:-half,0,.042)
  box(white,x===0?.008:1.122,.027,D+1.9,.016,.054,3.8)
 }
 plane(wall,.565,H/2,D+3.8,1.13,H,PI,0,.06)
 plane(oak,5.50,0,4.775,1.80,1.01,0,-half,.035)
 plane(wall,5.50,H,4.775,1.80,1.01,0,half,.05)
 plane(wall,5.50,H/2,4.27,1.8,H,0,0,.04)
 plane(wall,5.50,H/2,D,1.8,H,PI,0,.04)
 plane(wall,6.40,H/2,4.775,1.01,H,-half,0,.04)
 box(white,5.50,.027,D-.009,1.8,.054,.018)
 box(wall,4.648,1.33,4.33,.096,2.66,.125)
 box(white,4.70,2.35,4.48,.085,.037,.24)
 box(white,4.70,1.33,4.62,.085,H,.052)
 // Tripod lamp just beyond the opening
 post(shade,5.34,1.14,5.037,.19,.85,.177,36)
 for(let i=0;i<3;i++)rod(black,[5.34,.9,5.037],[5.34+.24*sin(i*2.094),.002,5.037+.24*cos(i*2.094)],.01)
 // Dark acoustic guitar and stand visible through the return.
 const edge=mat(0x876441)
 for(const [y,r] of [[.247,.167],[.432,.123]]){
  rod(edge,[6.27,y,4.497],[6.156,y,4.497],r,48)
  rod(black,[6.154,y,4.497],[6.151,y,4.497],r-.006,48)
 }
 rod(edge,[6.15,.39,4.497],[6.147,.39,4.497],.056,32)
 rod(gun,[6.145,.39,4.497],[6.144,.39,4.497],.05,32)
 box(trim,6.159,.764,4.497,.038,.55,.055)
 box(black,6.16,1.062,4.497,.033,.125,.076)
 for(let i=0;i<6;i++)box(steel,6.138,.65,4.479+i*.006,.001,.79,.001)
 rod(black,[6.17,.54,4.497],[6.275,.01,4.33],.013)
 rod(black,[6.17,.54,4.497],[6.275,.01,4.663],.013)
 return finish()
}
function curtains(k,a,b,n,phase){
 const cols=n*10, rows=56, g=new T.PlaneGeometry(b-a,H-.025,cols,rows)
 const attr=g.attributes.position
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
  const t=i/cols,u=j/rows
  const ripple=sin(u*3.1+phase+t*8)*u
  const q=(t*n+.045*sin(t*34+u*5)+.093*ripple+.10*sin(t*24+phase)+.055*cos(31*t+4.5*u))*PI*2
  const x=a+(b-a)*t+.012*sin(t*21+u*3)*u+.009*sin(q)*cos(q)
  const z=.113+(.042+.024*u)*cos(q)+.014*sin(q*2+.3)+.011*sin(t*47+phase+u*4)+.040*ripple
  attr.setXYZ(j*(cols+1)+i,x,H-.016-(H-.032)*u+.01*sin(q*1.6)*u**14,z)
 }
 g.computeVertexNormals()
 k.add(dark,g)
}
function windows(){
 const k=kit('Windows and velvet curtains')
 const {box,post,rod,plane,add}=k
 const vent=mat(0xbcb8ae),slots=mat(0x807d77),wire=mat(0xa69783)
 const pale=lamp(0xfff0cb,6),amber=lamp(0xff8c32,7),ice=lamp(0x99c6ff,5)
 for(const [left,right] of [[0,.52],[1.66,2.92],[4.02,W]])plane(wall,(left+right)/2,H/2,0,right-left,H,0,0,.012)
 for(const [a,b] of [[.52,1.66],[2.92,4.02]]){
  const x=(a+b)/2,w=b-a
  plane(wall,x,(H+2.19)/2,0,w,H-2.19,0,0,.011)
  box(white,x,.035,-.072,w,.07,.17)
  box(off,x,2.148,-.059,w,.074,.154)
  box(white,x,2.18,.01,w+.04,.035,.038)
  box(vent,x,2.224,.016,w-.032,.058,.048)
  for(let i=0;i<6;i++)box(slots,x,2.202+.0086*i,.041,w-.039,.002,.003)
  for(let i of [a,b]){
   box(white,i,1.094,-.067,.023,2.188,.141)
   box(trim,i===a?a+.044:b-.044,1.093,-.055,.065,2.106,.084)
  }
  for(const y of [.098,.962,2.079])box(trim,x,y,-.049,w-.12,.078,.099)
  box(black,x,.923,-.022,w-.132,.012,.045)
  box(steel,a+.088,1.563,.009,.023,.14,.037)
  box(off,a+.09,1.56,.034,.019,.13,.021)
  plane(sky,x,1.085,-.107,w,2.13,0,0,.08,'Window')
  // Powder-coated radiator with grille, end caps, pipes and feet
  const rw=a<1?.75:1.08,z=.193
  box(white,x,.296,z,rw,.284,.168)
  for(let side of [-1,1]){
   const end=x+side*(rw*.5-.005)
   box(off,end,.296,z,.013,.283,.176)
   box(off,end,.106,z,.019,.21,.057)
   post(white,end-side*.042,.082,z,.012,.164)
   rod(steel,[end,.21,z],[end+side*.026,.21,z],.019)
  }
  for(let y of [.248,.34])box(vent,x,y,z+.084,rw-.01,.0035,.002)
  box(vent,x,.438,z,rw-.022,.003,.15)
  for(let i=0;i<=14;i++)box(white,x,.442,z-.074+.01055*i,rw-.018,.006,.007)
 }
 box(white,W/2,H-.012,.112,W,.021,.022)
 curtains(k,.005,.414,5,0)
 curtains(k,1.777,2.82,10,1)
 curtains(k,4.107,W-.026,5,3.4)
 let i=0,prev
 for(const [ax,ay,bx,by,count] of [[.47,.055,.47,2.29,36],[.47,2.29,1.71,2.29,21],[1.71,2.29,1.71,.055,36]]){
  for(let j=0;j<=count;j++,i++){
   const t=j/count,p=[ax+t*(bx-ax)+.008*sin(i*2.4),ay+t*(by-ay)+.009*cos(i*2.6),.053+.008*sin(i*1.8)]
   if(prev)rod(wire,prev,p,.0017,5)
   prev=p
   add([amber,pale,ice,pale,amber][i%5],new T.SphereGeometry(.0085,7,5),...p)
  }
 }
 return k.finish()
}
function lighting(){
 const c=kit('Ceiling')
 c.plane(wall,W/2,H,D/2,W,D,0,half,.021)
 for(let x of [1.20,3.6])c.box(off,x,H-.001,D/2,.003,.001,D)
 c.box(off,W/2,H-.001,3.86,W,.001,.003)
 c.post(off,2.30,H-.016,3.33,.058,.032,.065,40)
 c.post(white,2.30,H-.039,3.33,.054,.014,.059,40)
 c.post(ventColor,2.30,H-.047,3.33,.028,.004)
 c.post(black,2.269,H-.019,2.594,.125,.036,.125,56)
 for(const [x,y,z,dx,dy,dz] of [[2.10,2.56,2.53,-1,-.195,-.32],[2.426,2.505,2.66,.96,-.55,.09],[2.239,2.458,2.72,.03,-1,-.16]]){
  const pt=v(x,y,z),axis=v(dx,dy,dz).normalize(),at=d=>pt.clone().addScaledVector(axis,d).toArray()
  const b=at(-.079)
  c.rod(black,[b[0],H-.027,b[2]],b,.014)
  c.rod(black,at(-.091),at(-.005),.033,32)
  c.rod(gun,at(-.006),at(-.004),.032,32)
  c.rod(lens,at(-.004),at(-.002),.026,32)
 }
 const l=kit('Reading light')
 const x=4.32,z=.486
 l.post(black,x,.012,z,.15,.024,.145,40)
 l.post(black,x,.69,z,.010,1.36)
 for(let [y,r,h] of [[1.432,.215,.164],[1.306,.169,.089]]){
  l.post(shade,x,y,z,r,h,r,64)
  for(let s of [-1,1])l.post(off,x,y+s*h*.5,z,r+.001,.003,r+.001,64)
  l.post(frosted,x,y+h*.5+.002,z,r-.004,.002,r-.004,64)
  l.post(frosted,x,y-h*.5-.002,z,r-.004,.002,r-.004,64)
 }
 return {ceiling:c.finish(),standing:l.finish()}
}
const ventColor=mat(0xc3bfb7)
export function makeRoom(){
 const room=new T.Group(),parts={...shell(),windows:windows(),passages:entry(),...lighting()}
 room.add(...Object.values(parts))
 const place=(obj,x,z,yaw=0)=>{
  obj.rotation.y=yaw;obj.position.set(x,0,z);room.add(obj);return obj
 }
 place(media(),.006,1.76,half)
 place(vitrine(),.01,4.12,half)
 place(floorSpots(),0,4.64,half)
 place(dracaena(),.267,3.55,half)
 place(yucca(),4.31,3.68)
 place(chair(),4.005,3.475,-1.84)
 place(sofa(2.28,.95,.86,'long'),4.053,1.885,-half)
 place(sofa(1.9,.95,.86,'short'),2.39,3.69,PI)
 place(ottoman(.89,.70,.405),2.29,.552)
 place(coffeeTable(1.075,.665,.37),2.58,1.965,-half)
 place(sideTable(.33,.56,.615),3.70,.85,-half)
 place(sideTable(.33,.56,.615),1.535,3.255,PI)
 room.updateMatrixWorld(true)
 return {room,parts}
}
