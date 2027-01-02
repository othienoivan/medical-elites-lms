import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import ts from 'typescript';

const read=p=>readFileSync(p,'utf8');
const source=read('functions/src/index.ts');
const js=src=>ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
class HttpsError extends Error {constructor(code,message){super(message);this.code=code}}
function moduleFrom(path,imports={}){
  const exports={};
  new Function('exports','require',js(read('functions/src/'+path+'.ts')))(exports,n=>imports[n]);
  return exports;
}
const tiers=moduleFrom('tiers');
const policy=moduleFrom('marketplacePolicy',{'./tiers':tiers,'firebase-functions/v2/https':{HttpsError}});
test('hardcoded plan prices, daily allowances, bytes and fee conservation',()=>{
  assert.deepEqual(Object.values(tiers.TIERS).map(t=>[t.price,t.ai,t.storage,t.commission]),[
    [0,10,500*1024**2,30],[99000,100,10*1024**3,15],[299000,-1,-1,5]]);
  for(const rate of [30,15,5])for(const v of [0,1,25,9999,12345]){
    const {seller,platform}=policy.splitFor(v,rate);
    assert.equal(seller+platform,v);
    assert.equal(platform,Math.round(v*rate/100));
  }
  assert.equal(tiers.tier('constructor'),undefined);
  assert.equal(policy.nextMonth(new Date('2028-01-31T12:00Z')).toISOString(),'2028-02-29T12:00:00.000Z');
});
test('discounts cannot exceed the subtotal and use whole UGX',()=>{
  assert.equal(policy.discountFor(155,'percentage',10,0),16);
  assert.equal(policy.discountFor(155,'percentage',100,0),155);
  assert.equal(policy.discountFor(155,'fixed',999,0),155);
  assert.equal(policy.discountFor(500,'fixed',400,50),50);
  for(const v of [-1,NaN,Infinity,101])assert.throws(()=>policy.discountFor(100,'percentage',v,0));
  assert.throws(()=>policy.codeOf('BAD/PATH'));
});
test('guest identity requires the verified billing address',()=>{
  assert.equal(policy.validClaim('Buyer@example.com','buyer@example.com',true),true);
  assert.equal(policy.validClaim('buyer@example.com','other@example.com',true),false);
  assert.equal(policy.validClaim('buyer@example.com','buyer@example.com',false),false);
});
const names=['checkoutCartIds','createMarketplaceCartCheckout','financeText','safeFinanceId','resolveMarketplaceCoupon','reserveDiscount','cartCoupon','settlement','guestKey','releaseDiscount','fulfilCommerceOrder','validateMarketplaceCoupon','createCommerceCheckout','reconcileCommercePayment'];
const file=ts.createSourceFile('index.ts',source,ts.ScriptTarget.Latest,true);
const slice=file.statements.filter(n=>names.includes(n.name?.text??n.declarationList?.declarations[0]?.name?.text)).map(n=>n.getText()).join('\n');
function fixture(envVars={}){
  const docs=new Map(),payments=[];
  function doc(path){
    const value=docs.get(path);
    const obj={id:path.split('/').pop(),path,exists:!!value,
      get:k=>k.split('.').reduce((v,k)=>v?.[k],value),
      updateTime:{toDate:()=>new Date(1000)},set:async data=>write(path,data)};
    return obj;
  }
  function write(path,data){
    const v=docs.get(path)||{};
    for(const [k,x] of Object.entries(data))v[k]=x?.inc!=null?(v[k]??0)+x.inc:x;
    docs.set(path,v);
  }
  const tx={get:async ref=>doc(ref.path),set:(r,v)=>write(r.path,v),update:(r,v)=>write(r.path,v),create:(r,v)=>{assert(!docs.has(r.path));write(r.path,v)}};
  const db={getAll:async(...refs)=>refs.map(r=>doc(r.path)),collection:c=>({doc:(id=randomUUID())=>({...doc(c+'/'+id),get:async()=>doc(c+'/'+id)}),
    where:(k,_,v)=>({get:async()=>({docs:[...docs.keys()].filter(p=>p.startsWith(c+'/')&&docs.get(p)[k]===v).map(doc)})})}),runTransaction:fn=>fn(tx)};
  const item={productId:'p',tutorId:'tutor',amount:10000,currency:'UGX',title:'Book'};
  docs.set('marketplaceCoupons/SAVE',{code:'SAVE',sellerId:'tutor',status:'active',scope:'store',currency:'UGX',value:20,type:'percentage',usageLimit:1});
  const env={process:{env:envVars},db,marketplaceMoney:s=>s.get("price"),financeAmount:Number,...policy,onCall:(_,fn)=>fn,HttpsError,createHash,randomUUID,financeCurrency:x=>x,
    resolveCommerceItem:async(_,id)=>({...item,amount:docs.get('marketplaceProducts/'+id)?.price?.amount??item.amount}),billingTier:async()=>tiers.TIERS.tutor_free,consumeRateLimit:async()=>{},
    financeProfile:async()=>({get:()=>null}),syntheticFinanceProfile:()=>({get:()=>null}),
    getAuth:()=>({getUserByEmail:async()=>null}),claimFinanceCommand:async()=>doc('commands/'+randomUUID()),
    safeCommerceReturnUrl:()=> 'https://example.test/student/purchases',
    FieldValue:{serverTimestamp:()=>123,increment:inc=>({inc})},FLUTTERWAVE_SECRET_KEY:{value:()=>'fake'},
    fetch:async(_,options)=>{payments.push(JSON.parse(options.body));return{ok:true,json:async()=>({status:'success',data:{link:'https://checkout.flutterwave.com/fake'}})}},
    verifyFlutterwaveTransaction:async()=>({status:'successful',tx_ref:payments[0].tx_ref,currency:'UGX',amount:8000}),
    automaticallyDistributeMarketplaceRevenue:async()=>{}};
  const api={};
  new Function('exports',...Object.keys(env),js(slice+'\nexport {cartCoupon,settlement,reserveDiscount,fulfilCommerceOrder};'))(api,...Object.values(env));
  const guest={rawRequest:{ip:'test'},data:{code:' save ',couponCode:'SAVE',purpose:'marketplace',productId:'p',email:'guest@example.com',fullName:'Test',paymentMethod:'card'}};
  return {api,docs,payments,guest};
}
test('guest preview, discounted checkout, verified claim and idempotent replay',async()=>{
  const {api,docs,payments,guest}=fixture();
  const preview=await api.validateMarketplaceCoupon(guest);
  assert.equal(preview.totalAmount,8000);
  const order=await api.createCommerceCheckout(guest);
  assert.equal(payments[0].amount,8000);
  assert.match(payments[0].redirect_url,/marketplace\/claim/);
  assert.equal(docs.get('commerceOrders/'+order.transactionReference).items[0].price.amount,8000);
  assert.equal(payments[0].subaccounts,undefined);
  const claim={auth:{uid:'buyer',token:{email:'guest@example.com',email_verified:false}},data:{transactionReference:order.transactionReference,transactionId:'100'}};
  await assert.rejects(api.reconcileCommercePayment(claim),{code:'permission-denied'});
  assert(!docs.has('commerceEntitlements/buyer_p'));
  claim.auth.token.email_verified=true;
  await api.reconcileCommercePayment(claim);
  await api.reconcileCommercePayment(claim);
  assert.equal(docs.get('commerceEntitlements/buyer_p').status,'active');
  assert.equal(docs.get('marketplaceCoupons/SAVE').redemptions,1);
  assert.equal(docs.get('marketplaceProducts/p').salesCount,1);
});
test('limited coupons are reserved before requesting a second payment',async()=>{
  const {api,payments,guest}=fixture();
  await api.createCommerceCheckout(guest);
  await assert.rejects(api.createCommerceCheckout({...guest,data:{...guest.data,email:'second@example.com'}}),{code:'resource-exhausted'});
  assert.equal(payments.length,1);
});
test('100 percent guest redemption skips the gateway and requires a verified claim',async()=>{
  const {api,docs,payments,guest}=fixture();
  docs.get('marketplaceCoupons/SAVE').value=100;
  const order=await api.createCommerceCheckout(guest);
  assert.equal(payments.length,0);
  assert.equal(docs.get('commerceOrders/'+order.transactionReference).status,'paid_unclaimed');
  const claim={auth:{uid:'buyer',token:{email:'guest@example.com',email_verified:true}},data:{transactionReference:order.transactionReference,transactionId:'coupon-'+order.transactionReference}};
  await api.reconcileCommercePayment(claim);
  assert.equal(docs.get('marketplaceCoupons/SAVE').redemptions,1);
  assert.equal(docs.get('commerceEntitlements/buyer_p').status,'active');
});
test('cart discount applies to eligible items only, mixed sellers use separate payout routes',async()=>{
  const {api,docs}=fixture();
  const lines=['tutor','other','tutor'].map((sellerId,i)=>({productId:'p'+i,sellerId,price:{amount:100,currency:'UGX'}}));
  docs.get('marketplaceCoupons/SAVE').scope='product';
  docs.get('marketplaceCoupons/SAVE').targetId='p0';
  const result=await api.cartCoupon(lines,'SAVE','buyer');
  assert.equal(result.totalAmount,280);
  assert.deepEqual(lines.map(l=>l.price.amount),[80,100,100]);
  docs.set('sellerSettlementAccounts/tutor',{sellerId:'tutor',status:'verified',subaccountId:'RS_TEST'});
  const split=await api.settlement(lines);
  assert.equal(split.subaccounts.length,1);
  assert.equal(split.subaccounts[0].transaction_charge,126);
  assert.equal(split.allocations[1].direct,false);
  assert.equal((await api.settlement([lines[0]])).subaccounts[0].transaction_charge,0.3);
});
test('stale preview cannot turn free access into a charge or reserve a coupon',async()=>{
  const {api,docs,payments,guest}=fixture();
  await assert.rejects(api.createCommerceCheckout({...guest,data:{...guest.data,expectedTotal:0}}),{code:'failed-precondition'});
  assert.equal(payments.length,0);
  assert.equal([...docs.keys()].some(k=>k.startsWith('couponReservations/')),false);
});

test('direct earnings use the gateway net for a percentage route, never gross or wallet',()=>{
  const route={sellerId:'tutor',commission:15,direct:true,seller:8500};
  const items=[{productId:'p',sellerId:'tutor',price:{amount:10000}}];
  const net=(v,link=route)=>policy.directBreakdown(10000,v,'UGX',[link],items);
  assert.deepEqual(net(9620).get('p'),{fee:380,platform:1443,seller:8177});
  for(const v of [0,-1,undefined,null,NaN,10001])assert.equal(net(v).size,0);
  assert.equal(net(9620,{...route,direct:false}).size,0);
  const cart=[...items,{productId:'q',sellerId:'tutor',price:{amount:1}}];
  const rows=[...policy.directBreakdown(10001,9620,'UGX',[route],cart).values()];
  assert.equal(rows.reduce((v,x)=>v+Math.round(x.seller*100),0),817700);
  cart[1].sellerId='other';
  const mixed=policy.directBreakdown(10001,9620,'UGX',[route,{sellerId:'other',direct:false}],cart);
  assert.deepEqual(mixed.get('p'),{fee:null,platform:null,seller:8500});
  assert.equal(mixed.size,1);
});

test('AI rate enforcement and storage resolve active, expired, and unlimited plans',async()=>{
  const wanted=['consumeRateLimit','consumeMediDailyLimit','resolveTenantStorageQuota','billingTier','financeText'];
  const part=file.statements.filter(n=>wanted.includes(n.name?.text)).map(n=>n.getText()).join('\n');
  for(const [planId,active,limit,bytes] of [['tutor_free',false,10,500*1024**2],['tutor_plus',true,100,10*1024**3],['tutor_pro',true,-1,-1],['tutor_pro',false,10,500*1024**2]]){
    const record={customerUid:'user',planId,status:'active',currentPeriodEnd:new Date(Date.now()+(active?1:-1)*86400000).toISOString()};
    const snap={exists:true,get:k=>record[k]};
    let count=0;
    const db={getAll:async(...refs)=>refs.map(r=>doc(r.path)),collection:()=>({doc:()=>({get:async()=>snap})}),runTransaction:fn=>fn({get:async()=>({exists:true,get:()=>count}),set:(_,v)=>{count=v.count}})};
    const env={db,findTutorSubscription:async()=>snap,...policy,HttpsError,FieldValue:{serverTimestamp:()=>0}};
    const api={};
    new Function('exports',...Object.keys(env),js(part+'\nexport {consumeMediDailyLimit,resolveTenantStorageQuota};'))(api,...Object.values(env));
    assert.equal((await api.resolveTenantStorageQuota('tutor_user')).quotaBytes,bytes);
    for(let i=0;i<(limit<0?105:limit);i++)await api.consumeMediDailyLimit('user','tutor');
    if(limit>0)await assert.rejects(api.consumeMediDailyLimit('user','tutor'),{code:'resource-exhausted'});
    else assert.equal(count,0);
  }
});

test('recovery checks only local orders and verifies the exact reference before fulfilment',async()=>{
  const fn=file.statements.find(n=>n.name?.text==='recoverCommercePayment');
  const id='ME-COM-qa-123', order={id,ref:{},get:k=>({purpose:'marketplace',status:'pending',checkoutUrlCreated:true,transactionReference:id})[k]};
  let calls=0,fulfilments=0,credits=0;
  const data={id:123,tx_ref:id,status:'pending'};
  const env={FLUTTERWAVE_SECRET_KEY:{value:()=> 'test'},fetch:async url=>{
    calls++;assert.equal(url.searchParams.get('tx_ref'),id);
    return {ok:true,json:async()=>({status:'success',data})}},
    fulfilCommerceOrder:async(ref,tx)=>{assert.equal(tx,'123');fulfilments++},
    automaticallyDistributeMarketplaceRevenue:async()=>{credits++}};
  const api={};
  new Function('exports',...Object.keys(env),js(fn.getText()+'\nexport {recoverCommercePayment};'))(api,...Object.values(env));
  const recover=api.recoverCommercePayment;
  await assert.rejects(recover({...order,id:'other-app'}));assert.equal(calls,0);
  assert.equal(await recover(order),false);
  data.status='successful';data.tx_ref='unrelated';assert.equal(await recover(order),false);
  assert.equal(fulfilments,0);data.tx_ref=id;
  assert.equal(await recover(order),true);assert.equal(fulfilments,1);
  assert.equal(await recover({...order,get:k=>k==='status'?'fulfilled':order.get(k)}),true);
  assert.equal(credits,1);assert.equal(calls,3);
});

test('guest cart reprices products, accepts a store coupon and requires verified ownership for both items',async()=>{
  const {api,docs,payments,guest}=fixture();
  for(const id of ['p','q']) docs.set('marketplaceProducts/'+id,{status:'published',sellerId:'tutor',price:{amount:5000,currency:'UGX'}});
  docs.set('marketplaceCarts/buyer',{items:[{productId:'untouched'}]});
  const data={...guest.data,cart:true,productIds:['p','q'],expectedTotal:8000,paymentMethod:'mobile_money',phoneNumber:'256770000000'};
  const request={...guest,data};
  assert.equal((await api.validateMarketplaceCoupon(request)).totalAmount,8000);
  await assert.rejects(api.createMarketplaceCartCheckout({...guest,data:{...data,expectedTotal:1}}),{code:'failed-precondition'});
  const order=await api.createMarketplaceCartCheckout(request);
  assert.equal(payments.length,1);
  assert.equal(payments[0].amount,8000);
  assert.equal(payments[0].payment_options,'mobilemoneyuganda');
  assert.match(payments[0].redirect_url,/marketplace\/claim/);
  const claim={auth:{uid:'buyer',token:{email:'other@example.com',email_verified:true}},data:{transactionReference:order.transactionReference,transactionId:'100'}};
  await assert.rejects(api.reconcileCommercePayment(claim),{code:'permission-denied'});
  claim.auth.token={email:guest.data.email,email_verified:false};
  await assert.rejects(api.reconcileCommercePayment(claim),{code:'permission-denied'});
  assert(!docs.has('commerceEntitlements/buyer_p'));
  claim.auth.token.email_verified=true;
  await api.reconcileCommercePayment(claim);
  await api.reconcileCommercePayment(claim);
  for(const id of ['p','q']){
    assert.equal(docs.get('commerceEntitlements/buyer_'+id).status,'active');
    assert.equal(docs.get('marketplaceProducts/'+id).salesCount,1);
  }
  assert.equal(docs.get('marketplaceCoupons/SAVE').redemptions,1);
  assert.equal(docs.get('marketplaceCarts/buyer').items[0].productId,'untouched');
});
test('guest carts reject invalid IDs, duplicate items and unpublished resources before payment',async()=>{
  const {api,guest,payments}=fixture();
  for(const productIds of [[],['a/b'],['p','p'],[{}],Array.from({length:51},(_,i)=>String(i)),['missing']]){
    await assert.rejects(api.createMarketplaceCartCheckout({...guest,data:{...guest.data,productIds,expectedTotal:100}}),{code:productIds[0]==='missing'?'failed-precondition':'invalid-argument'});
  }
  assert.equal(payments.length,0);
});

function pilotFixture(enabled=true){
  const f=fixture(enabled?{SPLIT_PILOT_BUYER:'buyer',SPLIT_PILOT_PRODUCT:'p'}:{});
  const permit={status:'armed',buyerUid:'buyer',sellerId:'tutor',productId:'p',subaccountId:'RS_test',
    commission:30,expiresAt:{toMillis:()=>Date.now()+600000}};
  f.docs.set('settlementPilots/singleTutorV1',permit);
  f.docs.set('sellerSettlementAccounts/tutor',{sellerId:'tutor',status:'verified',subaccountId:'RS_test'});
  f.docs.set('settlementAccountOwners/RS_test',{sellerId:'tutor'});
  f.docs.set('marketplaceProducts/p',{sellerId:'tutor',status:'published',price:{amount:1000,currency:'UGX'}});
  const request={auth:{uid:'buyer',token:{email_verified:true,email:'buyer@example.com'}},
    data:{purpose:'marketplace',productId:'p',paymentMethod:'mobile_money',phoneNumber:'256770000000',email:'buyer@example.com'}};
  return {...f,permit,request};
}
test('one approved checkout reserves the pilot and replay cannot issue a second payment link',async()=>{
  const {api,permit,request,payments,docs}=pilotFixture();
  const result=await api.createCommerceCheckout(request);
  assert.equal(permit.orderId,result.transactionReference);
  assert.equal(docs.get('commerceOrders/'+permit.orderId).settlementMode,'flutterwave_split');
  assert.equal(payments[0].amount,1000);
  assert.deepEqual(payments[0].subaccounts,[{id:'RS_test',transaction_charge_type:'percentage',transaction_charge:0.3}]);
  await assert.rejects(api.createCommerceCheckout(request),{code:'failed-precondition'});
  assert.equal(payments.length,1);
});
test('pilot rejects changed recipient, terms, listing, payment method and expired permits',async()=>{
  for(const change of [
    f=>f.permit.subaccountId='RS_other',f=>f.permit.commission=5,f=>f.permit.status='off',
    f=>f.permit.expiresAt={toMillis:()=>0},f=>f.request.data.paymentMethod='card',
    f=>f.request.auth.token.email_verified=false,f=>f.request.data.couponCode='SAVE',
    f=>f.docs.delete('settlementAccountOwners/RS_test'),f=>f.docs.delete('sellerSettlementAccounts/tutor'),
    f=>f.docs.get('marketplaceProducts/p').price.amount=1001,f=>f.docs.get('marketplaceProducts/p').institutionId='school'
  ]){
    const f=pilotFixture();change(f);
    await assert.rejects(f.api.createCommerceCheckout(f.request),{code:'failed-precondition'});
    assert.equal(f.payments.length,0);
    assert.equal(f.permit.orderId,undefined);
  }
});
test('disabled pilot, guests and unrelated buyers stay on legacy wallet routing',async()=>{
  for(const mode of ['disabled','guest','other']){
    const f=pilotFixture(mode!=='disabled');
    if(mode==='guest'){delete f.request.auth;f.request.rawRequest={ip:'test'};f.request.data.fullName='Guest'}
    if(mode==='other') f.request.auth.uid='other';
    await f.api.createCommerceCheckout(f.request);
    assert.equal(f.payments[0].subaccounts,undefined);
    assert.equal(f.permit.status,'armed');
  }
});
