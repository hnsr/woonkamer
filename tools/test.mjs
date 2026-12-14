import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'
import {strict as assert} from 'node:assert'
const out='.cache/review'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/opt/google/chrome/chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']})
try {
 const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce',offline:true})
 const errors=[]
 page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(-1000));errors.push(m.text())}})
 page.on('pageerror',e=>{console.error(e.stack);errors.push(e.message)})
 page.on('request',r=>{if(r.url().startsWith('http'))errors.push('External request')})
 await page.goto(pathToFileURL(process.cwd()+'/dist/index.html').href)
 await page.waitForSelector('body[data-ready]',{timeout:20000})
 async function stable(){await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))}
 async function shot(name){
   await stable()
   await page.screenshot({path:out+'/'+name+'.jpg',quality:93})
   console.log(name)
 }
 async function click(sel){await page.locator('#'+sel).click()}
 await shot('first')
 await click('overhead');await shot('plan')
 await click('top');await shot('top')
 await click('inside')
 await click('reference');await shot('compare')
 for(let i=2;i<=5;i++){
   await page.keyboard.press(''+i)
   await shot('compare'+i)
 }
 await click('reference')
 await page.keyboard.press('1')
 await click('light')
 await shot('day')
 await page.mouse.move(480,410);await page.mouse.down()
 await page.mouse.move(670,392,{steps:4});await page.mouse.up()
 await shot('moved')
 assert.equal(await page.locator('#title').textContent(),'Free view')
 await page.keyboard.down('w')
 await page.waitForTimeout(250)
 await page.keyboard.up('w')
 await page.mouse.wheel(0,-160)
 const downloads=page.waitForEvent('download')
 await click('saveview')
 const png=await downloads
 assert((await png.suggestedFilename()).endsWith('.png'))
 await page.keyboard.press('1')
 await page.keyboard.press('l')
 await page.setViewportSize({width:390,height:844})
 await shot('mobile')
 await click('overhead')
 await shot('mobileplan')
 await click('top')
 await shot('mobiletop')
 await click('inside')
 await click('guide')
 await shot('help')
 await page.keyboard.press('Escape')
 await page.setViewportSize({width:844,height:390})
 await shot('landscape')
 assert.equal(errors.length,0)
 console.log('Interaction checks passed offline.')
}finally{await browser.close()}
