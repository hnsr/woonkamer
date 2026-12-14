import * as T from 'three'

// Tessellate broad faces of the casing, steelwork and speaker shells.
// Work in object space so the browser and the offline light bake share indices.
function split(g) {
 const {position,normal,uv,color}=g.attributes, src=g.index?.array
 let longest=false
 const p=Array.from(position.array)
 function d(a,b){return (p[3*a]-p[3*b])**2+(p[3*a+1]-p[3*b+1])**2+(p[3*a+2]-p[3*b+2])**2}
 const indices=src||Array.from({length:position.count},(_,i)=>i)
 for(let i=0;i<indices.length;i+=3)if(d(indices[i],indices[i+1])>.09**2||d(indices[i+1],indices[i+2])>.09**2){longest=true;break}
 if(!longest||color)return g
 const n=Array.from(normal.array),t=uv?Array.from(uv.array):null,idx=[],cache=new Map()
 function mid(a,b){
  const k=Math.min(a,b)*10000000+Math.max(a,b)
  if(cache.has(k))return cache.get(k)
  const m=p.length/3
  for(let i=0;i<3;i++){p.push((p[3*a+i]+p[3*b+i])/2);n.push((n[3*a+i]+n[3*b+i])/2)}
  if(t)for(let i=0;i<2;i++)t.push((t[2*a+i]+t[2*b+i])/2)
  cache.set(k,m);return m
 }
 function tri(a,b,c,area){
  let x=d(a,b),y=d(b,c),z=d(c,a)
  if(y>x&&y>=z){[a,b,c]=[b,c,a];x=y}
  else if(z>x&&z>=y){[a,b,c]=[c,a,b];x=z}
  if(area<.00075&&x<.116**2){idx.push(a,b,c);return}
  const i=mid(a,b)
  tri(a,i,c,area/2);tri(i,b,c,area/2)
 }
 for(let i=0;i<indices.length;i+=3){
  const a=indices[i],b=indices[i+1],c=indices[i+2]
  const x=d(a,b),y=d(b,c),z=d(c,a)
  tri(a,b,c,.25*Math.sqrt(Math.max(0,4*x*z-(x+z-y)**2)))
 }
 const geo=new T.BufferGeometry()
 geo.setIndex(idx)
 geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
 geo.setAttribute('normal',new T.Float32BufferAttribute(n,3))
 if(t)geo.setAttribute('uv',new T.Float32BufferAttribute(t,2))
 return geo
}
export function surfaces(room,bake=false){
 const list=[]
 room.traverse(obj=>{
  if(!obj.isMesh)return
  const g=obj.geometry, m=obj.material
  const transparent=m.transparent||m.name==='Outside'||m.emissiveIntensity>1.01||obj.name==='Screen'
  let nx=0,ny=0
  if(!transparent && obj.userData.step){
    const {width:w,height:h}=g.parameters
    nx=Math.ceil(w/obj.userData.step)+1
    ny=Math.ceil(h/obj.userData.step)+1
    if(bake)obj.geometry=new T.PlaneGeometry(w,h,nx-1,ny-1)
  }else if(!transparent && !m.normalMap && m.name!=='Drapery')obj.geometry=split(g)
  list.push({obj,nx,ny,count:transparent?0:nx*ny||obj.geometry.attributes.position.count})
 })
 return list
}
