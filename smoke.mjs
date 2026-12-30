import fs from 'node:fs'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright-core'

// Exercise the actual deployment output, including the CSS and JS requests.
const files=new Map([['/',['index.html','text/html']],['/game.css',['game.css','text/css']],['/app.js',['app.js','text/javascript']]])
const server=createServer((req,res)=>{
 const file=files.get(req.url.split('?')[0])
 if(!file){res.writeHead(404);res.end();return}
 res.setHeader('Content-Type',file[1]+'; charset=utf-8')
 res.end(fs.readFileSync('public/'+file[0]))
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const gpu=process.argv.includes('--gpu')
let browser
try{
 browser=await chromium.launch({channel:process.env.GAME_BROWSER||undefined,args:gpu?[]:['--disable-webgl']})
 const page=await browser.newPage({viewport:{width:1280,height:720}})
 await page.addInitScript(()=>localStorage.setItem('LPU.v1',JSON.stringify({quality:'low',vsr4k:false,mirror:false,graphicsConfigured:true,xp:120})))
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 const click=name=>page.getByRole('button',{name}).first().click()
 await page.goto('http://127.0.0.1:'+server.address().port+'/?safe=1')
 await page.locator('#zone').waitFor({timeout:60000})
 const mode=await page.locator('#perfHud').innerText()
 assert.equal(mode.includes('Software 3D'),!gpu,mode)
 assert.deepEqual(await page.locator('#view').evaluate(c=>[c.width,c.height]),gpu?[3840,2160]:[1280,720])
 assert.equal(await page.locator('#xp').innerText(),'120 XP')
 await page.locator('#pause').click()
 assert.equal(await page.getByText('Graphics & FPS').count(),0)
 assert.equal(await page.getByText('Resolution',{exact:true}).count(),0)
 await click('Character')
 await click('Meera Kaur')
 await page.waitForFunction(()=>document.getElementById('hero').textContent.includes('Meera'))
 await page.keyboard.press('t')
 await page.waitForFunction(()=>document.getElementById('hero').textContent.includes('Arjun'))
 await page.locator('#radar').click()
 await click('Block 34')
 await click('Travel')
 await page.keyboard.press('e')
 await page.waitForFunction(()=>document.getElementById('objective').textContent.includes('Leave building'))
 await page.keyboard.press('Escape')
 await page.keyboard.press('v')
 await click('Sports Car')
 await page.keyboard.down('w')
 await page.waitForFunction(()=>parseInt(document.getElementById('speed').textContent)>0)
 await page.keyboard.up('w')
 await page.keyboard.press('e')
 await page.locator('#audioToggle').click()
 await page.keyboard.press('f')
 await click('Girls Hostels')
 await page.locator('#hud').waitFor({state:'hidden'})
 await page.keyboard.press('Escape')
 await page.locator('#hud').waitFor()
 await page.locator('#pause').click()
 await click('Campus sprint')
 await page.locator('#race').waitFor()
 await page.keyboard.down('w')
 await page.waitForFunction(()=>parseFloat(document.querySelector('#race strong').textContent)>0)
 await page.keyboard.up('w')
 assert.deepEqual(errors,[])
 console.log('React UI, campus travel, driving and camera passed in',mode)
}finally{
 await browser?.close()
 server.close()
}
