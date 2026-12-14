// Source UV quadrilaterals, in the coordinates of the original 4000px images.
// Extract just the four print surfaces, and produce metadata-free comparison copies.
import {readdirSync,mkdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
mkdirSync('assets',{recursive:true})
const files=readdirSync('photos').filter(f=>/\.jpg$/i.test(f)).sort().map(f=>'photos/'+f)
const magick=(...args)=>execFileSync('magick',args,{stdio:'inherit'})
for(let i=0;i<5;i++)magick(files[i],'-strip','-resize','1920x1440','-sampling-factor','4:2:0','-quality','85','assets/view'+i+'.jpg')
const prints=[
 [32,43,246,39,256,343,46,348],
 [318,39,533,36,535,340,324,343],
 [603,36,816,34,812,337,601,339],
 [34,39,239,35,249,327,46,330],
]
prints.forEach((rect,i)=>{
 let xy=[]
 const [ox,oy]=i===3?[1440,1220]:[1600,1190]
 for(let j=0;j<4;j++)xy.push(rect[2*j]+ox,rect[2*j+1]+oy,j===1||j===2?249:0,j<2?0:349)
 magick(files[i===3?4:2],'-strip','-define','distort:viewport=250x350+0+0','-distort','Perspective',xy.join(' '),'+repage','-channel','red','-level','5%,86%','-channel','green','-level','5%,78%','-channel','blue','-level','5%,72%','+channel','-quality','97','assets/print'+i+'.jpg')
})
