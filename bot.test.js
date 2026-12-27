const test = require('node:test')
const assert = require('node:assert/strict')
const {target,lookup} = require('./src/api')
const {decision} = require('./index')
const item = target(require('./config.example.json').products[0])
const feed = data => ({response:{results:[{data:{id:'P_'+item.code,nationalInventory:true,price:35,...data}}]}})
test('tracking parameters and untrusted origins',()=>{
  assert.deepEqual(target({...item,url:item.url+'?a=b#test'}),item)
  assert.throws(()=>target({url:item.url.replace('www.','fake.')}))
})
test('never accept a substitute, conflicting ID or unknown inventory',()=>{
  for (const data of [{id:'P_87654321'},{variation_id:87654321},{nationalInventory:null}])
    assert.throws(()=>decision(item,feed(data)))
})
test('price and preorder guards',()=>{
  assert.equal(decision(item,feed({price:'35x'})),'UNKNOWN_PRICE')
  assert.equal(decision(item,feed({price:41})),'OVER_LIMIT')
  assert.equal(decision(item,feed({isPreOrderActive:'true'})),'PREORDER')
  assert.equal(decision(item,feed({price:40})),'AVAILABLE')
})
test('access and rate limits stop polling',async()=>{
  for (const status of [401,403,429,503])
    await assert.rejects(lookup(item.code,'dummy',500,async()=>({status})),{stop:true})
})
