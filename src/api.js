const origin = 'https://www.kmart.com.au'

function target(product) {
  const u = new URL(product.url)
  const code = u.pathname.match(/^\/product\/(?:[^/]+-)?(\d{5,})\/?$/)?.[1]
  if (!code || ![origin, 'https://kmart.com.au'].includes(u.origin) || u.username || u.password)
    throw Error('Expected a Kmart Australia product URL ending in its numeric ID')
  const {quantity = 1, maxPrice = Infinity} = product
  if (!Number.isSafeInteger(quantity) || quantity < 1 || typeof maxPrice !== 'number' || !(maxPrice > 0))
    throw Error('Invalid quantity or price limit')
  return {code, url: origin + u.pathname, quantity, maxPrice}
}

function parse(payload, code) {
  const results = payload?.response?.results
  if (!Array.isArray(results)) throw Error('Unexpected search response')
  const exact = results.filter(({data:d}) => {
    if (!d) return false
    const ids = [d.variation_id, d.id].filter(x => x != null).map(x => String(x).replace(/^P_/, ''))
    if (d.url) {
      try { ids.push(target({url:new URL(d.url, origin).href}).code) }
      catch { return false }
    }
    return ids.length && ids.every(id => id === code)
  })
  if (exact.length !== 1) throw Error('No unique exact product match')
  const d = exact[0].data
  if (![true,false,'true','false'].includes(d.nationalInventory)) throw Error('Unknown inventory')
  const raw = d.prices?.find(p => p.type === 'list')?.amount ?? d.price
  const price = /^(?:\d+)(?:\.\d+)?$/.test(String(raw)) && Number.isFinite(Number(raw)) && Number(raw)>0 ? Number(raw) : null
  if (![undefined,false,'false'].includes(d.isPreOrderActive)) return {status:'PREORDER',price}
  return {status:String(d.nationalInventory)==='true' ? 'AVAILABLE' : 'OUT',price}
}

async function lookup(code, key, timeout, request = fetch) {
  const url = new URL('https://ac.cnstrc.com/search/' + code)
  url.search = new URLSearchParams({key,section:'Products',page:1,num_results_per_page:5})
  const res = await request(url,{signal:AbortSignal.timeout(timeout),redirect:'error'})
  if (!res.ok) {
    const e = Error('Stock service HTTP ' + res.status)
    e.stop = res.status < 500 || res.status === 503
    throw e
  }
  if (!res.headers.get('content-type')?.includes('application/json'))
    throw Object.assign(Error('Expected JSON. Check service access.'),{stop:true})
  return res.json()
}
module.exports = {target,parse,lookup,origin}
