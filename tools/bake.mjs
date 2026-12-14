import {makeRoom} from '../src/room.js'
import {surfaces} from '../src/sampling.js'
import {mkdirSync,writeFileSync,readFileSync,openSync,closeSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {gzipSync} from 'node:zlib'
import {DoubleSide} from 'three'
mkdirSync('.cache',{recursive:true})
const {room}=makeRoom()
const list=surfaces(room,true).filter(o=>o.count)
let nv=0,nf=0
for(const {obj,count} of list){nv+=count;nf+=(obj.geometry.index?.count||count)/3}
const data=new Float32Array(nv*10),tris=new Uint32Array(nf*3)
let base=0,corner=0,k=0
for(const {obj,count} of list){
 const g=obj.geometry.clone().applyMatrix4(obj.matrixWorld),m=obj.material,{position,normal,color}=g.attributes
 const rho=m.color.clone()
 if(m.name==='Oak')rho.multiplyScalar(.905)
 if(m.name.startsWith('Print'))rho.multiplyScalar(.55)
 if(m.normalMap)rho.multiplyScalar(.8)
 for(let i=0;i<count;i++){
  data[k++]=position.getX(i);data[k++]=position.getY(i);data[k++]=position.getZ(i)
  data[k++]=normal.getX(i);data[k++]=normal.getY(i);data[k++]=normal.getZ(i)
  data[k++]=rho.r*(color?color.getX(i):1)
  data[k++]=rho.g*(color?color.getY(i):1)
  data[k++]=rho.b*(color?color.getZ(i):1)
  data[k++]=m.side===DoubleSide?.5:0
 }
 const idx=g.index?.array
 for(let i=0;i<(idx?.length||count);i++)tris[corner++]=base+(idx?idx[i]:i)
 base+=count
}
if(!data.every(Number.isFinite))throw Error('Invalid mesh data')
const file='.cache/geometry.bin'
writeFileSync(file,Buffer.concat([new Uint32Array([nv,nf]),data,tris].map(ar=>Buffer.from(ar.buffer))))
execFileSync('g++',['-std=c++17','-O3','-march=native','-fopenmp','-ffast-math','tools/illuminate.cpp','-l:libembree4.so.4','-o','.cache/illuminate'])
const input=openSync(file,'r'),out=openSync('.cache/light.bin','w')
execFileSync('.cache/illuminate',[process.argv[2]||'1'],{stdio:[input,out,'inherit'],env:{...process.env,OMP_NUM_THREADS:process.env.OMP_NUM_THREADS||'16'}})
closeSync(input);closeSync(out)
const baked=readFileSync('.cache/light.bin')
if(baked.byteLength!==nv*6) throw Error('Incomplete light data')
const zip=gzipSync(baked,{level:7})
writeFileSync('assets/light.gz',zip)
console.log('Lighting archive',zip.length)
