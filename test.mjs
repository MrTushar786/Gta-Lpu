import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'
const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader','--enable-webgl','--use-angle=swiftshader']})
try{
const page=await browser.newPage({viewport:{width:1366,height:768}})
page.on('pageerror',e=>console.error('Page error:',e))
page.on('console',m=>console.log(m.text().slice(0,400)))
const shot=async n=>{await page.waitForTimeout(350);await page.screenshot({path:'review/'+n+'.jpg',quality:88})}
mkdirSync('review',{recursive:true})
await page.goto(pathToFileURL('Play LPU.html').href)
await page.waitForSelector('#zone',{state:'visible',timeout:50000})
console.log('booted')
await shot('start')
if(process.argv.includes('views')){
 await page.keyboard.press('f')
 await page.getByRole('button',{name:'Girls Hostels'}).click()
 await shot('hostel-view')
 await page.keyboard.press('Escape')
 await page.keyboard.down('w');await page.waitForTimeout(1350);await page.keyboard.up('w')
 await shot('walk')
}
if(process.argv.includes('more')){
 await page.keyboard.press('m')
 await shot('map')
 const click=async label=>page.getByRole('button',{name:label}).first().click({timeout:45000})
 const key=async k=>{await page.keyboard.press(k);await page.waitForTimeout(220)}
 const travel=async name=>{if(!await page.locator('#atlas').count()||!await page.locator('#overlay').isVisible())await key('m');await click(name);await click('Travel');await key('e');console.log('enter',name,await page.locator('#zone').textContent())}
 await travel('Block 34');await shot('class');await key('e');await shot('quiz')
 const choices=await page.locator('#panel .option').allTextContents()
 await click(choices.find(x=>['6 N','6 m/s','It quadruples'].includes(x)))
 await key('Escape')
 await travel('Indoor Stadium');await key('e');await shot('pool');await key('Escape')
 await travel('Uni Mall');await shot('mall');await key('Escape')
 await travel('Uni Hospital');await key('e');await click('Start assignment');await shot('van')
 await key('v');await click('E-cart');await shot('cart');await key('v');await click('Bicycle');await shot('bike')
 await key('Escape');await click('Change time');await click('Night');await shot('night')
 await page.reload();await page.waitForSelector('#zone',{state:'visible',timeout:60000})
 if(await page.locator('#xp').textContent()!=='35 XP')throw Error('Saved XP check failed')
 console.log('Saved XP after reload passed')
}
}finally{await browser.close()}
