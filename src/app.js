import * as T from 'three'
import {makeRenderer} from './render.js'
import {views,W,H,D} from './room.js'

const $=id=>document.getElementById(id)
const canvas=$('room'),body=document.body
const {sin,cos,PI,atan,tan,max,min,hypot}=Math
const clamp=T.MathUtils.clamp
const vector=(...p)=>new T.Vector3(...p)
const motion=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches
const choice=(id,on)=>$(id).setAttribute('aria-pressed',String(on))
function label(id,name){
 $(id).setAttribute('aria-label',name)
 $(id).title=name
}
function icon(id,name){$(id).querySelector('use').setAttribute('href','#'+name)}
function setWipe(){
 document.documentElement.style.setProperty('--split',$('split').value+'%')
}
$('split').addEventListener('input',setWipe)
$('guide').onclick=()=>$('info').showModal()
$('dismiss').onclick=()=>$('info').close()
$('info').onclick=e=>{if(e.target===$('info')&&!e.target.matches(':hover'))e.target.close()}
$('full').hidden=!document.fullscreenEnabled
$('full').onclick=async()=>{
 if(document.fullscreenElement)await document.exitFullscreen()
 else await document.documentElement.requestFullscreen()
}
document.addEventListener('fullscreenchange',()=>{
 const full=!!document.fullscreenElement
 icon('full',full?'contract':'expand')
 label('full',full?'Exit full screen':'Full screen')
})
// Camera collision bounds in the horizontal plane, including a little breathing space.
const blocks=[
 [.0,.0,.545,3.13],[.0,3.13,.51,4.93],[.0,0,4.6,.335],
 [1.70,0,2.88,1.00],[3.28,.56,4.59,1.134],[3.455,.0,4.60,3.125],
 [3.62,3.03,4.60,3.95],[1.31,3.087,3.455,4.279],[1.24,2.852,1.83,3.55],
 [2.107,1.286,3.05,2.644]
]
function allowed(x,z){
 return x>.18 && x<W-.17 && z>.2 && z<D-.14 && !blocks.some(([a,b,c,d])=>x>a&&x<c&&z>b&&z<d)
}
const unit=val=>val.toFixed(2)+' m'
async function boot(){
 const packed=Uint8Array.from(atob(assets.light),s=>s.charCodeAt(0))
 const data=new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))
 const bytes=new Uint8Array(await new Response(data).arrayBuffer())
 const app=await makeRenderer(canvas,assets,bytes)
 const {camera,day}=app
 let index=0,plan=false,compare=false,top=false,free=false
 let yaw=0,pitch=0,zoom=1,light=0,turn=-.60,elevation=.706,distance=1
 let w,h,currentMove,frame=0,last=0,keys=new Set(),nextLight=0
 const pointers=new Map()
 const mark=()=>body.classList.add('interacted')
 const hint=t=>{body.classList.remove('interacted');$('hint').querySelector('span').textContent=t}
 const aim=vector(W/2,.66,D/2)
 const info=$('info')
 const buttons=views.map((v,i)=>{
  const b=document.createElement('button')
  b.title=v.name
  b.setAttribute('aria-label','View '+(i+1)+' · '+v.name)
  const img=document.createElement('img')
  img.alt='';img.src=assets['view'+i];img.draggable=false
  b.append(img)
  $('stops').append(b)
  b.onclick=()=>{mark();preset(i)}
  return b
 })
 function captions(){
  $('number').textContent=plan?'Estimated dimensions':free?'Walkthrough':'View 0'+(index+1)+' / 05'
  $('title').textContent=plan?'4.60 × 5.28 m':free?'Free view':views[index].name
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(!free&&index===i)))
  choice('inside',!plan);choice('overhead',plan);choice('top',top);choice('oblique',!top)
  choice('reference',compare)
  body.classList.toggle('plan',plan)
  body.classList.toggle('comparing',compare)
  $('wipe').hidden=!compare
  $('reference').querySelector('span').textContent=compare?'Exit comparison':'Compare photo'
  icon('reference',compare?'close':'compare')
  $('target').hidden=true
  $('light').disabled=compare
 }
 function pose(){
   camera.clearViewOffset()
   camera.aspect=w/h
   if(plan){
     // Frame the projected bounding box with room for dimension lines and controls.
   const portrait=w<=770&&(h>550||w<600)
     const center=aim.clone()
     if(top)center.set(W/2,.3,D/2)
     const a=top?0:turn,b=top?PI/2-.0001:elevation
     const dir=vector(sin(a)*cos(b),sin(b),cos(a)*cos(b))
     const side=vector(cos(a),0,-sin(a))
     const up=dir.clone().cross(side)
     const fov=top ? .049 : min(.33,.46/camera.aspect)
     const vSpace=clamp(1-(portrait?364:233)/h,.5,.89)
     const hSpace=(w<750?.82:.855)
     let radius=0
     for(const x of [-.09,W+.09])for(const z of [-.11,D+.09])for(const y of [0,H]){
       const p=vector(x,y,z).sub(center)
       const depth=p.dot(dir)
       radius=max(radius,depth+Math.abs(p.dot(side))/(fov*camera.aspect*hSpace),depth+Math.abs(p.dot(up))/(fov*vSpace))
     }
     if(!top)radius*=portrait ? .985 : .99
     camera.position.copy(center).addScaledVector(dir,radius*distance)
     camera.fov=atan(fov)*360/PI
     camera.near=max(.12,radius*distance-6);camera.far=radius*distance+12
     camera.lookAt(center)
     camera.setViewOffset(w,h,0,portrait?12:0,w,h)
   }else{
     camera.near=.034;camera.far=32
     const halfFov=compare?min(450/476,600/476/camera.aspect):min(1.128,max(.49,1.174/camera.aspect))
     camera.fov=atan(halfFov*(compare?1:zoom))*360/PI
     camera.rotation.set(pitch,-yaw,compare?views[index].roll:0,'YXZ')
   }
   camera.updateProjectionMatrix()
   camera.updateMatrixWorld()
 }
 function measures(){
  if(!plan||distance<.9||w<350){$('dimensions').innerHTML='';return}
  const rx=camera.position.x>W/2?W:0,rz=camera.position.z>D/2?D:0
  const dx=rx?.35:-.35,dz=rz?.35:-.35
  function project(x,z){
    const p=vector(x,.02,z).project(camera)
    return [(1+p.x)*w/2,(1-p.y)*h/2]
  }
  function line(a,b,title){
    const ang=Math.atan2(b[1]-a[1],b[0]-a[0])
    const l=hypot(b[1]-a[1],b[0]-a[0])
    if(l<96||a[0]<4||a[0]>w-4||b[0]<4||b[0]>w-4)return ''
    const x=(a[0]+b[0])*.5,y=(a[1]+b[1])*.5
    const rot=ang*180/PI+(cos(ang)<0?180:0),size=l*.5
    return '<g transform="translate('+x+' '+y+') rotate('+rot+')"><path stroke="#fff9" stroke-width="1" d="M-'+size+' -4v8m0 -4H-32M32 0H'+size+'m0 -4v8"/><text y="4" text-anchor="middle" font-size="12" fill="#fff">'+title+'</text></g>'
  }
  $('dimensions').innerHTML=line(project(0,rz+dz),project(W,rz+dz),unit(W))+line(project(rx+dx,0),project(rx+dx,D),unit(D))
 }
 function draw(settled=true){
  pose()
  app.draw(plan,settled)
  if(plan)measures()

 }
 function request(){
  if(!frame)frame=requestAnimationFrame(update)
 }
 function update(now){
   frame=0
   const dt=min(.055,(now-last)*.001)
   last=now
   let moving=false
   if(currentMove){
     const t=clamp((now-currentMove.time)/currentMove.duration,0,1),s=t*t*(3-2*t)
     camera.position.lerpVectors(currentMove.from,currentMove.to,s)
     yaw=currentMove.start+s*(currentMove.end-currentMove.start)
     pitch=currentMove.low+s*(currentMove.high-currentMove.low)
     if(t>=1)currentMove=null
     else moving=true
   }
   if(nextLight){
     const t=clamp((now-nextLight)/640,0,1)
     day.value=light?t*t*(3-2*t):1-t*t*(3-2*t)
     if(t>=1)nextLight=0
     else moving=true
   }
   if(keys.size&&!plan&&!compare){
     const hit=(a,b)=>keys.has(a)||keys.has(b)?1:0
     const dx=hit('d','arrowright')-hit('a','arrowleft'),dz=hit('w','arrowup')-hit('s','arrowdown')
     const d=dt*1.45/max(1,hypot(dx,dz)),p=camera.position
     let x=p.x+d*(dx*cos(yaw)+dz*sin(yaw)),z=p.z+d*(dx*sin(yaw)-dz*cos(yaw))
     if(allowed(x,p.z))p.x=x
     if(allowed(p.x,z))p.z=z
     moving=true
   }
   draw(!moving&&!pointers.size)
   if(moving)request()
 }
 function cancel(){currentMove=null;keys.clear();pointers.clear()}
 function preset(i,instant=false){
  cancel()
  plan=free=false
  index=(i+views.length)%views.length
  const v=views[index]
  zoom=1
  $('photo').src=assets['view'+index]
  if(compare||instant||!motion()){
    camera.position.set(...v.p);yaw=v.yaw;pitch=v.pitch
  }else{
    currentMove={time:performance.now(),duration:740,from:camera.position.clone(),to:vector(...v.p),start:yaw,end:yaw+Math.atan2(sin(v.yaw-yaw),cos(v.yaw-yaw)),low:pitch,high:v.pitch}
  }
  captions();request()
 }
 function changePlan(on){
   if(plan===on)return
   cancel()
   if(on){
    compare=false
    preset(index,true)
    plan=true
    top=false
    turn=-.60;elevation=.72;distance=1
    hint('Drag to orbit')
    captions();request()
   }else{mark();preset(index,true)}
 }
 function changeCompare(){
   compare=!compare
   if(compare){$('split').value=50;setWipe()}
   mark();preset(index,true)
 }
 function selectLight(){
   if(compare)return
   mark()
   light=1-light
   icon('light',light?'sun':'moon')
   $('light').querySelector('span').textContent=light?'Daylight':'Evening'
   label('light',light?'Switch to evening':'Switch to daylight')
   if(motion()&&!nextLight)nextLight=performance.now()
   else {nextLight=0;day.value=light}
   request()
 }
 $('inside').onclick=()=>{if(compare)changeCompare();else if(plan)changePlan(false);else preset(index,true)}
 $('overhead').onclick=()=>changePlan(true)
 $('oblique').onclick=()=>{top=false;distance=1;captions();request()}
 $('top').onclick=()=>{top=true;distance=1;mark();captions();request()}
 $('resetplan').onclick=()=>{turn=-.60;elevation=.72;distance=1;top=false;captions();request()}
 $('reference').onclick=changeCompare
 $('light').onclick=selectLight
 $('next').onclick=()=>{mark();preset(index+1)}
 $('prev').onclick=()=>{mark();preset(index-1)}
 $('saveview').onclick=()=>{
   draw(true)
   const a=document.createElement('a')
   a.download='Living room - '+(plan?'3D plan':free?'Walkthrough':views[index].name)+' - '+(light?'daylight':'evening')+'.png'
   a.href=canvas.toDataURL('image/png');a.click()
 }
 function resize(){
   w=canvas.clientWidth;h=canvas.clientHeight
   if(w&&h){app.resize(w,h);request()}
 }
 const keyEvents=['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright']
 function explore(){
  if(!free){free=true;captions()}
  mark();currentMove=null
 }
 document.addEventListener('keydown',e=>{
   if(info.open||e.altKey||e.ctrlKey||e.metaKey)return
   const k=e.key.toLowerCase()
   if(k==='escape'){if(compare)changeCompare();else if(plan)changePlan(false);else preset(index,true);return}
   if(k>='1'&&k<='5'&&k.length===1){mark();preset(+k-1,plan);return}
   if(k==='l'&&!e.repeat)selectLight()
   if(k==='p'&&!e.repeat)changePlan(!plan)
   if(k==='c'&&!plan&&!e.repeat)changeCompare()
   if(compare||!keyEvents.includes(k))return
   e.preventDefault()
   if(plan){
     top=false;mark();captions()
     turn+=.08*(+(k==='arrowleft'||k==='a')-+(k==='arrowright'||k==='d'))
     elevation=clamp(elevation+.072*(+(k==='arrowup'||k==='w')-+(k==='arrowdown'||k==='s')),.28,1.53)
   }else{
     explore()
     keys.add(k)
   }
   request()
 })
 document.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
 window.addEventListener('blur',()=>{cancel();request()})
 function floor(e){
  if(plan||compare||currentMove)return
  const p=camera.position
  const dir=vector(e.clientX/w*2-1,1-2*e.clientY/h,.5).unproject(camera).sub(p).normalize()
  if(dir.y>-.03)return
  const q=p.clone().addScaledVector(dir,-p.y/dir.y)
  if(!allowed(q.x,q.z))return
  // Only allow a walk if the route is clear.
  const steps=Math.ceil(p.distanceTo(q)*18)
  for(let i=1;i<steps;i++){
   const t=i/steps
   if(!allowed(p.x+(q.x-p.x)*t,p.z+(q.z-p.z)*t))return
  }
  q.y=1.58
  return q
 }
 let pinch,restTimer
 function scale(factor){
   if(plan)distance=clamp(distance*factor,.40,1.5)
   else zoom=clamp(zoom*factor,.32,1.28)
   mark()
 }
 function separation(){
   const [a,b]=[...pointers.values()]
   return max(1,hypot(a.x-b.x,a.y-b.y))
 }
 canvas.addEventListener('wheel',e=>{
   e.preventDefault()
   scale(Math.exp(clamp(e.deltaY*(e.deltaMode ? .034 : .0011),-.35,.35)))
   $('target').hidden=true
   // Keep the last projective reflections until the end of a zoom gesture.
   if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw(false);if(currentMove||nextLight||keys.size)request()})
   clearTimeout(restTimer);restTimer=setTimeout(request,120)
 },{passive:false})
 canvas.addEventListener('pointerdown',e=>{
   if(e.button!==0)return
   canvas.setPointerCapture(e.pointerId)
   pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,travel:0})
   if(pointers.size>=2){
     pinch=separation()
     for(const p of pointers.values())p.travel=12
   }
   $('target').hidden=true
 })
 canvas.addEventListener('pointermove',e=>{
   const p=pointers.get(e.pointerId)
   if(!p){
     if(pointers.size||e.pointerType!=='mouse')return
     const spot=floor(e)
     $('target').hidden=!spot
     if(spot){$('target').style.left=e.clientX+'px';$('target').style.top=e.clientY+'px'}
     return
   }
   const dx=e.clientX-p.x,dy=e.clientY-p.y
   p.x=e.clientX;p.y=e.clientY;p.travel+=hypot(dx,dy)
   if(pointers.size>1){
    const d=separation();scale(pinch/d);pinch=d
   }else if(plan){
    mark()
    if(top){top=false;turn=0;elevation=1.52;captions()}
    turn-=dx*.0065;elevation=clamp(elevation+dy*.005,.20,1.548)
   }else{
    if(p.travel<3)return
    explore()
    const sensitivity=camera.fov*PI/180/h*1.08
    yaw-=dx*sensitivity;pitch=clamp(pitch+dy*sensitivity,-1.48,1.48)
   }
   request()
 })
 function release(e){
   const p=pointers.get(e.pointerId)
   pointers.delete(e.pointerId)
   if(!p)return
   if(p.travel<6&&e.type==='pointerup'&&!pointers.size){
    const spot=floor(e)
    if(spot){
      explore()
      if(motion())currentMove={from:camera.position.clone(),to:spot,start:yaw,end:yaw,low:pitch,high:pitch,time:performance.now(),duration:clamp(spot.distanceTo(camera.position)*355,330,1250)}
      else camera.position.copy(spot)
    }
   }
   request()
 }
 for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,release)
 canvas.addEventListener('pointerleave',()=>{$('target').hidden=true})
 window.addEventListener('resize',resize)
 resize();preset(0,true)
 draw()
 $('loading').hidden=true
 body.dataset.ready='true'
}
boot().catch(err=>{
 console.error(err)
 $('loading').querySelector('span').textContent='The 3D viewer could not start. Open this file in a recent browser with WebGL 2 and hardware acceleration enabled.'
})
