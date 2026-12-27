const {chromium} = require('playwright')
const {origin,target} = require('./api')

async function prepare(page,item,user={},timeout=20000) {
  let stage = 'PRODUCT'
  const at = path => page.waitForURL(url => url.origin===origin && url.pathname.replace(/\/$/,'')===path)
  const button = name => page.getByRole('button',{name})
  page.setDefaultTimeout(timeout)
  try {
    const response = await page.goto(item.url,{waitUntil:'domcontentloaded'})
    if (!response?.ok() || target({url:page.url()}).code!==item.code ||
        /access denied|captcha|verify you are human/i.test(await page.title()))
      throw Error()
    stage = 'ADD_TO_BAG'
    const add = button(/^add to (?:bag|cart|basket)$/i)
      .or(page.locator('button[data-testid="add-to-cart-button"],button.add-to-bag,button.add-to-cart'))
      .filter({visible:true})
    await add.first().waitFor()
    if (await add.count()!==1) throw Error()
    if (item.quantity>1) {
      stage = 'QUANTITY'
      await page.getByRole('combobox',{name:/quantity/i}).selectOption(String(item.quantity))
    }
    stage = 'ADD_TO_BAG'
    if (target({url:page.url()}).code!==item.code) throw Error()
    await add.click()
    stage = 'BAG_CONFIRMATION'
    if (!page.url().startsWith(origin+'/checkout/bag')) {
      const view = button(/^view (?:bag|cart)$/i).or(page.locator('a[href="/checkout/bag"]'))
      await view.filter({visible:true}).first().click()
    }
    await at('/checkout/bag')
    stage = 'VERIFY_ITEM'
    const lines = page.locator('[data-testid*=cart-item], [data-testid*=bag-item], .cart-item, .bag-item, [aria-label="Bag items"]')
    await lines.locator('a[href*="/product/"][href*="'+item.code+'"]').first().waitFor()
    const links = await lines.locator('a[href*="/product/"]:visible').evaluateAll(nodes=>nodes.map(n=>n.href))
    if (!links.some(url=>{try{return target({url}).code===item.code}catch{return false}})) throw Error()
    stage = 'CHECKOUT'
    await button(/^(?:secure )?checkout$/i).click()
    await at('/checkout/details')
    stage = 'CONTACT'
    for (const id of ['email','firstName','lastName','phone']) {
      if (!user[id]) return 'CONTACT'
      await page.locator('#'+id).fill(String(user[id]))
    }
    await button(/^continue to delivery$/i).click()
    await at('/checkout/delivery')
    stage = 'DELIVERY'
    if (!user.address) return 'DELIVERY'
    await page.locator('#addressInfo').fill(user.address)
    const suggestion = page.getByRole('option',{name:user.address,exact:true})
    await suggestion.click()
    stage = 'PAYMENT_HANDOFF'
    await button(/^continue to payment$/i).click()
    await at('/checkout/payment')
    return 'PAYMENT'
  } catch {
    throw Error(stage+' failed. Inspect the open page for availability, changed controls or an access prompt. No automatic retry.')
  }
}

async function open(item,user) {
  const browser = await chromium.launch({channel:'chrome',headless:false}).catch(()=>{
    throw Error('Cannot start Google Chrome. Check its installation.')
  })
  const page = await browser.newPage({serviceWorkers:'block'})
  await page.route('**/*',route=>{
    const r = route.request()
    if (r.isNavigationRequest() && r.frame()===page.mainFrame() && new URL(r.url()).origin!==origin)
      return route.abort()
    return route.continue()
  })
  try {
    console.log('Manual review at',await prepare(page,item,user))
  } catch (e) { console.error(e.message); process.exitCode=1 }
  console.log('Check the item, quantity, delivery and total. Close this window to resume monitoring.')
  if (!page.isClosed()) await new Promise(resolve=>page.once('close',resolve))
  await browser.close()
}
module.exports = {open,prepare}
