import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'
import {strict as assert} from 'node:assert'
const out='.cache/review'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/opt/google/chrome/chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']})
try{
 const page=await browser.newPage({viewport:{width:1600,height:1000},offline:true})
 const errors=[]
 page.on('pageerror',e=>{console.error(e.stack);errors.push(e.message)})
 page.on('console',m=>{if(m.type()==='error'){console.log(m.text());errors.push(m.text())}})
 await page.goto(pathToFileURL(process.cwd()+'/dist/index.html').href)
 await page.waitForSelector('body[data-ready]',{timeout:20000})
 const press=key=>page.keyboard.press(key)
 const click=sel=>page.locator('#'+sel).click()
 async function stable(){
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
 }
 async function grab(name,viewer=false){
   await stable()
   if(viewer){
     const download=page.waitForEvent('download')
     await click('saveview')
     await (await download).saveAs('dist/'+name+'.png')
   }else await page.screenshot({path:out+'/'+name+'.jpg',quality:92})
   console.log('Saved',name)
 }
 await grab('evening',true)
 await grab('home')
 await press('2')
 await page.waitForTimeout(1100)
 await grab('corner')
 await press('l')
 await page.waitForTimeout(900)
 await grab('daylight',true)
 await click('reference')
 await page.mouse.move(800,500);await page.mouse.down()
 await page.mouse.move(1140,500,{steps:3});await page.mouse.up()
 await grab('slider')
 assert(Number(await page.locator('#split').inputValue())>65)
 await press('Escape')
 await click('overhead')
 await page.mouse.move(50,450)
 await grab('model')
 await page.mouse.down()
 await page.mouse.move(273,460,{steps:4})
 await page.mouse.up()
 await grab('orbit')
 await page.setViewportSize({width:390,height:844})
 await click('top')
 await grab('fixed-top')
 await click('inside')
 await grab('portrait')
 assert.equal(errors.length,0)
}finally{await browser.close()}
