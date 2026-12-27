const fs = require('node:fs')
const path = require('node:path')
const {setTimeout:wait} = require('node:timers/promises')
const {target,parse,lookup} = require('./src/api')

function decision(item, payload) {
  const {status,price} = parse(payload,item.code)
  if (status !== 'AVAILABLE') return status
  if (price === null) return 'UNKNOWN_PRICE'
  return price > item.maxPrice ? 'OVER_LIMIT' : 'AVAILABLE'
}

async function main(args) {
  if (args.length > 1 || !['--demo','--check','--live',undefined].includes(args[0]))
    throw Error('Use --demo, --check or --live')
  const demo = args[0] === '--demo'
  let config
  try {
    config = JSON.parse(fs.readFileSync(path.join(__dirname,demo?'config.example.json':'config.json'),'utf8').replace(/^\uFEFF/,''))
  } catch { throw Error('Check config.json format or copy config.example.json first') }
  const items = config.products.map(target)
  if (!items.length || new Set(items.map(i=>i.code)).size !== items.length) throw Error('Provide distinct products')
  const {intervalSeconds=30,maxRetries=3,retryDelayMs=2000} = config.polling || {}
  const timeout = config.api?.timeout ?? 15000
  if (![intervalSeconds,maxRetries,retryDelayMs,timeout].every(Number.isSafeInteger) ||
      intervalSeconds<5 || intervalSeconds>86400 || maxRetries<0 || maxRetries>10 ||
      retryDelayMs<0 || retryDelayMs>3600000 || timeout<1 || timeout>120000)
    throw Error('Invalid polling or timeout settings')
  const assist = args[0]==='--live' && config.checkout?.enabled===true
  console.log(items.length,'product(s).',assist?'Checkout assistance enabled.':'Alerts only.','Payment is manual.')
  if (args[0]==='--check') return
  const key = process.env.CONSTRUCTOR_API_KEY
  if (!demo && !key) throw Error('Set CONSTRUCTOR_API_KEY for authorized monitoring or use --demo')
  const fixtures = demo && require('./fixtures.json')
  let attempts = 0
  let delay = 0
  while (items.length) {
    const item = items.shift()
    if (!demo) await wait(delay)
    let status
    try {
      const payload = demo ? fixtures.shift() : await lookup(item.code,key,timeout)
      status = decision(item,payload)
      attempts = 0
      delay = intervalSeconds*1000
    } catch (e) {
      if (demo || e.stop || ++attempts > maxRetries) throw e
      delay = Math.max(intervalSeconds*1000,retryDelayMs*2**(attempts-1))
      console.warn('Lookup failed. Retrying in',delay/1000,'seconds')
      items.unshift(item)
      continue
    }
    const line = [new Date().toISOString(),item.code,status].join(' ')
    console.log(line)
    if (!demo && config.alerts?.logToFile) {
      fs.mkdirSync(path.join(__dirname,'logs'),{recursive:true})
      fs.appendFileSync(path.join(__dirname,'logs','bot.log'),line+'\n')
    }
    if (status !== 'AVAILABLE') {
      items.push(item)
      continue
    }
    console.log('Review',item.url,'quantity',item.quantity)
    if (!demo && config.alerts?.soundEnabled!==false) process.stdout.write('\x07')
    if (assist) await require('./src/checkout').open(item,config.user)
  }
}
if (require.main === module) main(process.argv.slice(2)).catch(e=>{
  console.error(e instanceof SyntaxError || e instanceof TypeError ? 'Invalid input or service response. Check configuration and connectivity.' : e.message)
  process.exitCode=1
})
module.exports = {decision}
