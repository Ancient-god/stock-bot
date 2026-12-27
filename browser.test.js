const test = require('node:test')
const assert = require('node:assert/strict')
const {chromium} = require('playwright')
const {prepare} = require('./src/checkout')
const {target,origin} = require('./src/api')
const item = target(require('./config.example.json').products[0])
const user = {email:'demo@example.invalid',firstName:'Test',lastName:'Demo',phone:'000',address:'Fixture'}
const go = (text,path) => '<button onclick="location.href=\'/checkout/'+path+'\'">'+text+'</button>'
const pages = {
  '/checkout/bag':'<div class="bag-item"><a href="'+item.url+'">Item</a></div>'+go('Checkout','details'),
  '/checkout/details':Object.keys(user).map(id=>'<input id="'+id+'">').join('')+go('Continue to delivery','delivery'),
  '/checkout/delivery':'<input id="addressInfo"><div role="option">Fixture</div>'+go('Continue to payment','payment'),
  '/checkout/payment':'<button onclick="document.title=\'unexpected\'">Place order</button>'
}
test('offline Chrome checkout',async t=>{
  const browser = await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking']})
  t.after(()=>browser.close())
  const page = await browser.newPage({serviceWorkers:'block'})
  let html = '<script>setTimeout(()=>document.body.innerHTML=`<button onclick="this.outerHTML=\x27<a href=/checkout/bag>View bag</a>\x27">Add to cart</button>`,600)</script><body>Loading'
  await page.route('**/*',route=>{
    const u = new URL(route.request().url())
    if (u.origin!==origin) return route.abort()
    return route.fulfill({contentType:'text/html',body:pages[u.pathname]||html})
  })
  await page.goto(item.url)
  assert.equal(await page.locator('button').isVisible({timeout:2000}),false)
  assert.equal(await prepare(page,item,user,4000),'PAYMENT')
  assert.equal(await page.title(),'')
  html = '<button disabled>Add to bag</button>'
  await assert.rejects(prepare(page,item,user,600),/ADD_TO_BAG/)
  html = '<button>Add to bag</button>'
  await assert.rejects(prepare(page,item,user,600),/BAG_CONFIRMATION/)
  html = '<title>Access Denied</title>'
  await assert.rejects(prepare(page,item,user,600),/PRODUCT/)
})
