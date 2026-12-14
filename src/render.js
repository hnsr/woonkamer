import * as T from 'three'
import {makeRoom,W,H,D} from './room.js'
import {surfaces} from './sampling.js'

const vert=/*glsl*/`
  attribute vec3 evening;
  attribute vec3 daylight;
  uniform float day;
  varying vec2 tex;
  varying vec3 pos,N,L,tint;
  void main(){
    tex=uv;
    pos=(modelMatrix*vec4(position,1.)).xyz;
    N=normalize(mat3(modelMatrix)*normal);
    vec3 a=evening*2.090164, b=daylight*2.090164;
    L=mix(a*a*a,b*b*b,day);
    tint=vec3(1.);
    #ifdef USE_COLOR
      tint=color;
    #endif
    gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
  }`
const frag=/*glsl*/`
  varying vec3 pos,N,L,tint;
  varying vec2 tex;
  uniform sampler2D lightN,lightD,surface,reflected,normalTex;
  uniform vec3 albedo,glow;
  uniform float day,rough,metal,alpha,mode,mirrorPass,isPlan;
  uniform vec2 texScale,grid;
  uniform mat4 capture;
  uniform vec4 clip;
  float noise(vec2 p) {
    vec3 a = fract(vec3(p.xyx) * vec3(.1031,.103,.0973));
    a += dot(a,a.yzx + 33.33);
    return fract((a.x+a.y)*a.z);
  }
  vec3 outside(vec3 ray) {
    // Abstract distant buildings. No daytime view was available in the photographs.
    vec2 view=ray.xy/max(-ray.z,.075);
    float high=smoothstep(.0,.68,ray.y);
    vec3 night=mix(vec3(.008,.015,.024),vec3(.002,.003,.008),high);
    vec3 sky=mix(vec3(2.6,3.2,3.75),vec3(.52,1.1,2.1),high);
    float elevation=pos.y+.83*view.y;
    for(int i=0;i<3;i++){
      float layer=float(i);
      vec2 uv=(view+pos.xy/(94.-layer*25.))*vec2(8.,8.)/(1.+layer*.5)+vec2(7.5*layer,-.025*layer);
      float col=floor(uv.x);
      float key=noise(vec2(col+20.,layer+1.));
      float ht=key*.62-.234-layer*.109;
      if(uv.y<ht){
        vec2 p=vec2(uv.x,uv.y-ht)*vec2(22.,20.);
        vec2 m=fract(p)-.5;
        vec2 address=floor(p);
        float row=noise(vec2(address.y+layer*11.,col));
        float rand=noise(address+layer*21.);
        float strip=noise(vec2(floor(p.x*.25),address.y));
        vec2 q=m*vec2(2.68,6.1);
        float bar=exp(-dot(q,q));
        float lit=bar*pow(rand,7.);
        float band=bar*pow(row,7.)*(.18+.82*strip);
        float shadow=1.-smoothstep(-.64,-.19,ray.y);
        night=vec3(.002,.004,.007)*(.45+1.35*key);
        night+=mix(vec3(.047,.195,.269),vec3(.19,.105,.044),step(.53,row))
         *(lit+band*1.2)*(.75*step(.52,strip)+.25)*(.85-.84*shadow)*(.95-.79*layer*.5);
        sky=mix(vec3(.60,.71,.83),vec3(1.47,1.42,1.29),key)*(1.-bar*.11)*(1.27-.18*layer);
      }
    }
    // Small distant points of light along the horizon beyond the balcony.
    vec2 horizon=(view+pos.xy/145.)*vec2(93.,127.);
    float depth=noise(floor(horizon));
    vec2 dist=fract(horizon)-.5;
    float glow=exp(-dot(dist,dist)*24.)*exp(-abs(horizon.y+14.)*.113)*step(.91,depth);
    night+=glow*mix(vec3(.79,.26,.014),vec3(.07,.48,.81),step(.96,depth));
    vec3 back=mix(night,sky,day);
    float ledge=1.-smoothstep(.013,.021,abs(elevation-1.12));
    float fence=1.-smoothstep(.018,.03,abs(fract((pos.x+.83*view.x)/1.35)-.61));
    back=mix(back,vec3(.004,.007,.01)+.125*day,max(ledge,fence*step(elevation,1.12))*.91);
    if(elevation<.0)back=mix(vec3(.003,.005,.008),vec3(.53,.58,.57),day);
    return back;
  }
  vec3 mapped(vec3 c){
    // Soft shoulder above diffuse white. Keep deep tones and lamp colours.
    c=max(vec3(.0),c);
    return min(vec3(1.),(c*(1.73*c+.153))/(c*(1.75*c+.805)+.205));
  }
  float shine(vec3 p,vec3 r,float gloss){
    vec3 l=p-pos;
    return pow(max(0.,dot(normalize(l),r)),gloss)/(1.+.52*dot(l,l));
  }
  void main(){
    if(mirrorPass>.5 && dot(vec4(pos,1.),clip)<0.)discard;
    vec3 n=normalize(N);
    if(!gl_FrontFacing)n=-n;
    vec3 eye=normalize(cameraPosition-pos),r=reflect(-eye,n);
    float facing=clamp(dot(n,eye),0.,1.);
    float fres=pow(1.-facing,4.);
    vec3 illumination=L;
    #ifdef LIGHT_GRID
      vec2 at=(tex*(grid-1.)+.5)/grid;
      vec3 a=texture2D(lightN,at).rgb*2.090164,b=texture2D(lightD,at).rgb*2.090164;
      illumination=mix(a*a*a,b*b*b,day);
    #endif
    vec3 base=albedo*tint;
    vec2 sampleAt=mode==1.?pos.xz/3.6:tex*texScale;
    #ifdef TEXTURED
      base*=texture2D(surface,sampleAt).rgb;
    #endif
    float grain=noise(gl_FragCoord.xy);
    if(mode==4. || mode==5.)base*=.983+.034*grain;
    #ifdef CLOTH
      vec3 fiber=texture2D(normalTex,sampleAt).rgb-.5;
      base*=1.+dot(fiber,vec3(.135,.12,.016));
      base+=.028*fres;
    #endif
    vec3 irradiance=illumination*mix(vec3(1.135,1.113,.955),vec3(1.01,1.035,1.075),day);
    vec3 c=base*irradiance;
    if(mode==1.)c*=mix(vec3(1.106,1.21,1.02),vec3(1.),day);
    if(mode==5.)c+=.011*pow(1.-facing,1.8)*vec3(.98,.99,1.);
    if(mode==4.){
      // Sharper cut-off of light above and below the tiered linen shade.
      vec3 delta=pos-vec3(4.32,1.40,.486);
      float slope=abs(delta.y)/max(.1,length(delta.xz));
      c+=vec3(1.,.856,.62)*smoothstep(.325,.49,slope)*
        (.185+1.55*max(delta.y,.0))*exp(-dot(delta,delta)*3.2)*(1.-day);
    }
    float opacity=alpha;
    if(mode==5.)c+=.007*pow(abs(n.x),2.5);
    if(dot(glow,glow)>.0){
      float intensity=.68+.32*facing;
      if(glow.r>1.51 && glow.r<1.62 && pos.x<4.6){
        float t=abs(pos.y-1.432);
        intensity=(1.24-3.7*t+.18*(grain-.5))*(.80+.2*facing);
        if(pos.y<1.35)intensity=.91+.15*grain;
      }
      c=mix(c*.5+glow*intensity,base*(illumination+.24),day);
    }
    if(mode==2.)c=outside(-eye);
    if(mode==3.)c=vec3(.002,.0016,.003);
    if(mode==1. || mode==2. || mode==3.){
      if(mirrorPass<.5 && isPlan<.5){
        vec4 mirrorClip=capture*vec4(pos,1.);
        vec2 screen=mirrorClip.xy/mirrorClip.w*.5+.5;
        float mip=mode==1.?2.96:mode==3.?1.18:.18;
        vec2 margin=min(screen,1.-screen);
        float visible=smoothstep(.00,.065,min(margin.x,margin.y))*step(.0,mirrorClip.w);
        vec3 ref=textureLod(reflected,screen,mip).rgb;
        ref=ref*ref*4.;
        if(mode==1.){
          float amt=(.075+.27*fres)*(.70+base.r*.65);
          c+=amt*visible*ref;
          
          vec2 lightSpot=vec2(pos.x-.41,pos.z-1.76);
          c+=vec3(.58,.281,.089)*exp(-15.*abs(lightSpot.x))*(1.-smoothstep(.72,1.,abs(lightSpot.y)))*(.65+.59*cos((pos.z-1.76)*125.66))*(1.-day);
          c+=vec3(.79,.65,.39)*(1.-day)*shine(vec3(.3,1.,4.71),r,280.);
        }else if(mode==2.){
          c+=mix(.080,.062,day)*visible*ref;
        }else c+=visible*ref*(.032+.18*fres);
      }
    }
    if(mode!=2. && rough<.86) {
      float power=mix(180.,12.,rough*rough);
      float s=shine(vec3(4.32,1.425,.486),r,power)+shine(vec3(.19,1.27,4.64),r,power);
      vec3 spec=(vec3(1.,.817,.54)*s*1.1+vec3(1.,.975,.91)*shine(vec3(2.27,2.53,2.59),r,power)*.56)*(1.-day);
      float glint=shine(vec3(1.1,1.4,0.),r,power*.3)+shine(vec3(3.46,1.4,0.),r,power*.3);
      spec+=vec3(.84,.92,1.)*day*glint*.81;
      c+=spec*pow(1.-rough,2.)*(.225+metal+.49*fres);
      c+=irradiance*(.016+metal*.057)*(.6+fres)*pow(1.-rough,2.);
      if(mode==6.){
        float sparkle=pow(max(0.,dot(r,normalize(vec3(.17,1.21,4.52)-pos))),93.);
        c=base*(.105+.15*r.y)+spec*2.48+vec3(.97,.94,.88)*pow(1.-facing,3.);
        c+=vec3(1.,.91,.78)*sparkle*4.;
        opacity=min(1.,alpha+fres*.33+.8*spec.r+sparkle);
      }
    }
    if(mirrorPass>.5){
      gl_FragColor=vec4(sqrt(clamp(c*.25,0.,1.)),opacity);
    }else{
      c=mapped(c*mix(1.,1.13,isPlan));
      gl_FragColor=vec4(c,opacity);
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(grain-.5)/192.;
    }
  }`

function map(bytes,nx,ny,start){
 const a=new Uint8Array(nx*ny*4)
 for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
  const p=6*((ny-y-1)*nx+x)+start,i=4*(y*nx+x)
  a[i]=bytes[p];a[i+1]=bytes[p+1];a[i+2]=bytes[p+2];a[i+3]=255
 }
 const tex=new T.DataTexture(a,nx,ny)
 tex.minFilter=T.LinearFilter;tex.magFilter=T.LinearFilter;tex.needsUpdate=true
 return tex
}

const val=value=>({value})
function mirror(normal,d){
 const vec=new T.Vector3(...normal)
 const rt=new T.WebGLRenderTarget(640,384,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
 const [x,y,z]=normal
 const reflection=new T.Matrix4().set(
  1-2*x*x,-2*x*y,-2*x*z,2*d*x,
  -2*y*x,1-2*y*y,-2*y*z,2*d*y,
  -2*z*x,-2*z*y,1-2*z*z,2*d*z,0,0,0,1)
 return {rt,reflection,projection:val(new T.Matrix4()),ref:val(null),clip:new T.Vector4(...normal,-d-.0001),surfaces:[],normal:vec,d}
}
export async function makeRenderer(canvas,assets,bytes){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance',preserveDrawingBuffer:true})
 renderer.setClearColor(0,0)
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(67,1,.028,40)
 const {room,parts}=makeRoom()
 scene.add(room)
 const day=val(0),clip=val(new T.Vector4()),mirrorPass=val(0),plan=val(0)
 const mirrors=[null,mirror([0,1,0],.0001),mirror([0,0,1],-.107),mirror([1,0,0],.243)]
 const textures=await Promise.all(['oak','print0','print1','print2','print3'].map(async name=>{
   const tex=await new T.TextureLoader().loadAsync(assets[name])
   tex.colorSpace=T.SRGBColorSpace
   tex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
   if(name==='oak')tex.wrapS=tex.wrapT=T.RepeatWrapping
   return tex
 }))
 let offset=0
 for(const {obj,count,nx,ny} of surfaces(room)){
   const g=obj.geometry,m=obj.material,grid=nx>0
   let mode=0
   if(m.name==='Oak')mode=1
   if(m.name==='Outside')mode=2
   if(obj.name==='Screen')mode=3
   if(m.name==='Plaster')mode=4
   if(m.name==='Drapery')mode=5
   if(m.transparent)mode=6
   const mirror=mirrors[mode]
   if(mirror)mirror.surfaces.push(obj)
   let texture=m.map
   if(mode===1)texture=textures[0]
   if(m.name.startsWith('Print'))texture=textures[1+Number(m.name.slice(-1))]
   const defines={}
   if(grid)defines.LIGHT_GRID=1
   else if(count){
    const inter=new T.InterleavedBuffer(bytes.subarray(offset,offset+count*6),6)
    g.setAttribute('evening',new T.InterleavedBufferAttribute(inter,3,0,true))
    g.setAttribute('daylight',new T.InterleavedBufferAttribute(inter,3,3,true))
   }
   if(texture)defines.TEXTURED=1
   if(m.normalMap)defines.CLOTH=1
   const shader=new T.ShaderMaterial({
     uniforms:{
       day,clip,mirrorPass,isPlan:plan,
       mode:val(mode),albedo:val(mode===1||obj.name==='Art'?new T.Color(0xffffff):m.color),
       glow:val(m.emissive.clone().multiplyScalar(m.emissiveIntensity)),
       metal:val(m.metalness),rough:val(m.roughness),alpha:val(m.opacity),
       surface:val(texture),texScale:val(texture?.repeat||new T.Vector2(1,1)),normalTex:val(m.normalMap),
       reflected:mirror?.ref||val(null),capture:mirror?.projection||val(new T.Matrix4()),
       lightN:val(grid?map(bytes,nx,ny,offset):null),lightD:val(grid?map(bytes,nx,ny,offset+3):null),
       grid:val(new T.Vector2(nx,ny))
     },
     defines,vertexShader:vert,fragmentShader:frag,vertexColors:m.vertexColors,
     side:m.side,transparent:m.transparent,depthWrite:m.depthWrite
   })
   shader.defaultAttributeValues.evening=shader.defaultAttributeValues.daylight=[.385,.37,.36]
   obj.material=shader
   obj.frustumCulled=true
   offset+=count*6
 }
 if(offset!==bytes.length)throw Error('Lighting is out of sync. Re-run the light bake.')
 const flip=new T.Matrix4().makeScale(-1,1,1)
 const reflectionCamera=new T.PerspectiveCamera()
 reflectionCamera.matrixAutoUpdate=false
 reflectionCamera.matrixWorldAutoUpdate=false
 const box=new T.Frustum(),vp=new T.Matrix4()
 function reflections(){
  box.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  mirrorPass.value=1
  for(const m of mirrors.slice(1))m.ref.value=null
  for(const m of mirrors.slice(1)){
    if(camera.position.dot(m.normal)<m.d||!m.surfaces.some(s=>box.intersectsObject(s)))continue
    clip.value.copy(m.clip)
    const cam=reflectionCamera
    cam.matrixWorld.multiplyMatrices(m.reflection,camera.matrixWorld).multiply(flip)
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert()
    cam.projectionMatrix.copy(camera.projectionMatrix)
    cam.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
    m.projection.value.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
    renderer.setRenderTarget(m.rt)
    renderer.render(scene,cam)
  }
  renderer.setRenderTarget(null)
  for(const m of mirrors.slice(1))m.ref.value=m.rt.texture
  mirrorPass.value=0
 }
 // Local lens scatter around the string, shades and exposed GU10s.
 const points=[],colors=[],sizes=[]
 function haze(x,y,z,color,size){
   points.push(x,y,z);colors.push(...color);sizes.push(size)
 }
 room.traverse(o=>{
   if(!o.isMesh||o.material.uniforms.glow.value.r+o.material.uniforms.glow.value.b<3.6)return
   if(o.parent!==parts.windows)return
   const a=o.geometry.getAttribute('position')
   for(let p=0;p<a.count;p+=48){
     const x=a.getX(p),y=a.getY(p)-.0085
     if(y<.01||!isFinite(x))continue
     const f=new T.Vector3().fromArray(o.material.uniforms.glow.value.toArray()).normalize()
     haze(x,y,.075,[.41*f.x,.35*f.y,.53*f.z],.215)
   }
 })
 haze(4.15,1.42,.665,[.18,.147,.09],.97)
 haze(.336,.9,4.76,[.18,.19,.2],.235)
 haze(.234,1.602,4.74,[.09,.075,.05],.29)
 haze(2.05,2.55,2.515,[.09,.10,.12],.21)
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(points,3))
 g.setAttribute('diffusion',new T.Float32BufferAttribute(colors,3))
 g.setAttribute('diameter',new T.Float32BufferAttribute(sizes,1))
 const halos=new T.Points(g,new T.ShaderMaterial({
   transparent:true,blending:T.AdditiveBlending,depthWrite:false,
   uniforms:{pixels:val(1),day,mirrorPass},
   vertexShader:`attribute vec3 diffusion;attribute float diameter;uniform float pixels; varying vec3 light;
     void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;
     gl_PointSize=clamp(.5*pixels*projectionMatrix[1][1]*diameter/(-p.z),1.,380.);light=diffusion;}`,
   fragmentShader:`varying vec3 light;uniform float day,mirrorPass;
     void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(light,(1.-day)*(1.-mirrorPass)*pow(max(0.,1.-d*2.),3.8));}`
 }))
 halos.renderOrder=10
 scene.add(halos)
 const plinth=new T.Group()
 function solid(x,y,z,w,h,d,color){
   const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({color}))
   mesh.position.set(x,y,z)
   plinth.add(mesh);return mesh
 }
 solid(W/2,-.076,D/2,W+.18,.145,D+.18,0x64594e)
 solid(W/2,-.155,D/2,W+.05,.028,D+.05,0x392f2a)
 const walls=[
   solid(-.045,H/2,D/2,.089,H,D+.18,0xe2d9c9),
   solid(W+.045,H/2,2.135,.089,H,4.27,0xd1c4b5),
   solid(2.865,H/2,D+.045,3.47,H,.089,0xd7cbbb)
 ]
 for(let [x,w] of [[.26,.52],[2.29,1.26],[4.31,.58]])walls.push(solid(x,H/2,-.047,w,H,.089,0xdad1c2))
 scene.add(plinth)
 function draw(overhead,settled=true){
  camera.updateMatrixWorld()
  plan.value=overhead?1:0
  parts.ceiling.visible=parts.passages.visible=!overhead
  plinth.visible=overhead
  const p=camera.position
  parts.left.visible=walls[0].visible=!overhead||p.x>.05
  parts.right.visible=walls[1].visible=!overhead||p.x<W-.05
  parts.end.visible=walls[2].visible=!overhead||p.z<D-.05
  parts.windows.visible=!overhead||p.z>.05
  for(let i=3;i<walls.length;i++)walls[i].visible=parts.windows.visible
  if(settled&&!overhead)reflections()
  halos.visible=!overhead
  halos.material.uniforms.pixels.value=canvas.height
  renderer.render(scene,camera)
 }
 function resize(w,h){
   const scale=Math.min(2.1,Math.max(1.25,window.devicePixelRatio||1),Math.sqrt(4.8e6/(w*h)))
   renderer.setSize(Math.round(w*scale),Math.round(h*scale),false)
   camera.aspect=w/h
   camera.updateProjectionMatrix()
   for(const m of mirrors.slice(1)){
     const a=Math.min(1,850/Math.max(w,h))
     m.rt.setSize(Math.round(a*w),Math.round(a*h))
   }
 }
 return {renderer,scene,room,camera,parts,day,draw,resize}
}
