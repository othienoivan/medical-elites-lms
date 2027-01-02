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
const names=['postWithdrawal','sandboxPhone','sandboxApi','sandboxEnabled','startSandboxPayout','checkSandboxPayout','payoutNotice','tutorMinimum','automaticThreshold','checkTutorMinimum','assertActiveFinanceProfile','queueTutorPayout','mobileWithdrawalQuote','quoteTutorWithdrawal','requestFinanceWithdrawal','reviewFinanceWithdrawal','airtelDestination','completeFinanceWithdrawal','automaticallyDistributeMarketplaceRevenue','financePeriod','sellerSettlementStatus','checkoutCartIds','createMarketplaceCartCheckout','financeText','safeFinanceId','resolveMarketplaceCoupon','reserveDiscount','cartCoupon','settlement','guestKey','releaseDiscount','fulfilCommerceOrder','validateMarketplaceCoupon','createCommerceCheckout','reconcileCommercePayment'];
const file=ts.createSourceFile('index.ts',source,ts.ScriptTarget.Latest,true);
const slice=file.statements.filter(n=>names.includes(n.name?.text??n.declarationList?.declarations[0]?.name?.text)).map(n=>n.getText()).join('\n');
function fixture(quote,project='medical-elites-lms-staging',provider){
  const docs=new Map(),payments=[];
  function doc(path){
    const value=docs.get(path);
    const obj={id:path.split('/').pop(),path,exists:!!value,
      get:k=>k.split('.').reduce((v,k)=>v?.[k],value),
      update:async data=>write(path,data),updateTime:{toDate:()=>new Date(1000)},set:async data=>write(path,data)};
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
  const env={process:{env:{GCLOUD_PROJECT:project}},db,marketplaceMoney:s=>s.get("price"),financeAmount:Number,...policy,onCall:(_,fn)=>fn,HttpsError,createHash,randomUUID,financeCurrency:x=>x,
    resolveCommerceItem:async(_,id)=>({...item,amount:docs.get('marketplaceProducts/'+id)?.price?.amount??item.amount}),billingTier:async()=>tiers.TIERS.tutor_free,consumeRateLimit:async()=>{},
    assertFinancePlatformAdmin:async uid=>{if(uid!=="finance")throw new HttpsError("permission-denied")},
    financeProfile:async uid=>({get:k=>k==="role"&&["tutor","second"].includes(uid)?"tutor":null}),syntheticFinanceProfile:()=>({get:()=>null}),
    getAuth:()=>({getUserByEmail:async()=>null}),claimFinanceCommand:async()=>doc('commands/'+randomUUID()),
    safeCommerceReturnUrl:()=> 'https://example.test/student/purchases',
    FieldValue:{serverTimestamp:()=>123,increment:inc=>({inc}),delete:()=>null},FLUTTERWAVE_SECRET_KEY:{value:()=>provider?.key??'fake'},
    fetch:async(_,options)=>{if(provider && !_.includes("/fee?"))return provider.fetch(_,options);if(quote)return {ok:true,json:async()=>({status:'success',data:quote(Number(new URL(_).searchParams.get('amount')))})};payments.push(JSON.parse(options.body));return{ok:true,json:async()=>({status:'success',data:{link:'https://checkout.flutterwave.com/fake'}})}},
    verifyFlutterwaveTransaction:async()=>({status:'successful',tx_ref:payments[0].tx_ref,currency:'UGX',amount:8000}),
    };
  const api={};
  new Function('exports',...Object.keys(env),js(slice+'\nexport {startSandboxPayout,checkSandboxPayout,queueTutorPayout,automaticallyDistributeMarketplaceRevenue,cartCoupon,settlement,reserveDiscount,fulfilCommerceOrder};'))(api,...Object.values(env));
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

test('mixed carts conserve wallet shares across interleaved items and retries',async()=>{
  for(const commission of [30,15,5]){
    const {api,docs}=fixture();
    const items=['a','direct','b','a','b','a','a'].map((sellerId,i)=>({
      sellerId,productId:'item'+i,price:{amount:1003,currency:'UGX'}
    }));
    const order={purpose:'marketplace',status:'pending',amount:{currency:'UGX'},items,
      allocations:['a','b','direct'].map(sellerId=>({sellerId,commission,direct:sellerId==='direct'}))};
    docs.set('commerceOrders/test',order);
    const post=()=>api.automaticallyDistributeMarketplaceRevenue('test');
    await post();
    assert.equal([...docs.keys()].some(k=>k.startsWith("wallets/")),false);
    order.status='paid_unclaimed';
    await post();
    const posted=structuredClone(docs);
    order.status='fulfilled';
    posted.get('commerceOrders/test').status='fulfilled';
    await post();
    assert.deepEqual(docs,posted);
    assert(!docs.has('wallets/tutor_direct_UGX'));
    const a=policy.splitFor(4012,commission),b=policy.splitFor(2006,commission);
    assert.equal(docs.get('wallets/tutor_a_UGX').availableBalance,a.seller);
    assert.equal(docs.get('wallets/tutor_b_UGX').availableBalance,b.seller);
    assert.equal(docs.get('wallets/platform_medical-elites_UGX').availableBalance,a.platform+b.platform);
    assert.equal([...docs.keys()].filter(k=>k.startsWith('journals/')).length,6);
  }
});

test('Airtel linking requires separate finance review, exact number and current revision',async()=>{
  const {api,docs}=fixture();
  const call=(uid,action,extra={},email_verified=true)=>api.airtelDestination({auth:{uid,token:{email_verified}},data:{action,...extra}});
  const phone='0700000000';
  await assert.rejects(call('tutor','submit',{phone},false),{code:'failed-precondition'});
  await assert.rejects(call('buyer','submit',{phone}),{code:'permission-denied'});
  await assert.rejects(call('tutor','submit',{phone:'invalid'}),{code:'invalid-argument'});
  const pending=await call('tutor','submit',{phone});
  assert.equal(pending.status,'pending');
  assert(!JSON.stringify(pending).includes('256700000000'));
  await call('tutor','submit',{phone:'+256 700 000 000'});
  const view=await call('finance','inspect',{sellerId:'tutor'});
  const approval={sellerId:'tutor',phone,ownershipChecked:true,revision:view.revision};
  assert.equal([...docs.keys()].filter(k=>k.startsWith('financeEvents/')).length,1);
  await assert.rejects(call('tutor','approve',approval),{code:'permission-denied'});
  for(const override of [{phone:'0701000000'},{revision:'old'},{ownershipChecked:false}])
    await assert.rejects(call('finance','approve',{...approval,...override}),{code:'failed-precondition'});
  assert.equal((await call('finance','approve',approval)).status,'verified');
  await assert.rejects(call('finance','approve',approval),{code:'failed-precondition'});
  await call('second','submit',{phone});
  const second=await call('second','status');
  await assert.rejects(call('finance','approve',{...approval,sellerId:'second',revision:second.revision}),{code:'already-exists'});
  await call('finance','reject',{sellerId:'second',revision:second.revision});
  assert.equal((await call('second','status')).masked,'');
  assert(![...docs.keys()].some(k=>k.startsWith('wallets/')));
});

test('one payment reference cannot settle two approved withdrawals',async()=>{
  const {docs,api}=fixture();
  docs.set('wallets/w',{frozenBalance:20000,currency:'UGX',ownerId:'tutor'});
  for(const id of ['one','two'])docs.set('withdrawals/'+id,{walletId:'w',ownerId:'tutor',status:'approved',amount:{amount:10000,currency:'UGX'}});
  const pay=(withdrawalId,externalReference)=>api.completeFinanceWithdrawal({auth:{uid:'finance'},data:{withdrawalId,externalReference}});
  await pay('one','ABC-100');
  await assert.rejects(pay('two',' abc-100 '),{code:'already-exists'});
  assert.equal(docs.get('wallets/w').frozenBalance,10000);
  assert.equal(docs.get('withdrawals/two').status,'approved');
});

function withdrawalFixture(){
  let fee=1000;
  const {api,docs}=fixture(()=>[{currency:'UGX',fee_type:'value',fee},{currency:'UGX',fee_type:'percentage',fee:0}]);
  const wallet={ownerId:'tutor',ownerType:'tutor',status:'active',currency:'UGX',availableBalance:60000,frozenBalance:0};
  docs.set('wallets/w',wallet);
  docs.set('airtelDestinations/tutor',{status:'verified',phone:'256700000000'});
  docs.set('airtelOwners/'+createHash('sha256').update('256700000000').digest('hex'),{tutor:'tutor'});
  const request=(terms)=>api.requestFinanceWithdrawal({auth:{uid:'tutor'},data:{
    amount:50000,walletId:'w',currency:'UGX',payoutMethod:'airtel',payoutDestination:'0700000000',...terms}});
  const preview=amount=>api.quoteTutorWithdrawal({auth:{uid:'tutor'},data:{amount}});
  const review=(withdrawalId,decision)=>api.reviewFinanceWithdrawal({auth:{uid:'finance'},data:{withdrawalId,decision}});
  return {api,docs,wallet,request,preview,review,changeFee:v=>{fee=v}};
}
test('tutor fee preview reserves nothing and paid ledger balances gross, net and fee',async()=>{
  const {api,docs,wallet,request,preview,review}=withdrawalFixture();
  const terms=await preview(50000);
  assert.deepEqual(terms,{transferFee:1000,netPayout:49000});
  assert.equal(wallet.frozenBalance,0);
  const {withdrawalId}=await request(terms);
  assert.equal(wallet.frozenBalance,50000);
  assert.equal(docs.get('withdrawals/'+withdrawalId).feePayer,'tutor');
  await review(withdrawalId,'approve');
  await api.completeFinanceWithdrawal({auth:{uid:'finance'},data:{withdrawalId,externalReference:'M1'}});
  assert.equal(wallet.lifetimeDebits,50000);
  assert.equal(wallet.availableBalance,10000);
  assert.equal(wallet.frozenBalance,0);
  const journal=[...docs].find(([key])=>key.startsWith('journals/'))[1];
  assert.deepEqual(journal.lines.map(l=>l.amount),[50000,49000,1000]);
});
test('rejection releases the entire gross amount including the fee',async()=>{
  const {wallet,request,preview,review}=withdrawalFixture();
  await review((await request(await preview(50000))).withdrawalId,'reject');
  assert.equal(wallet.availableBalance,60000);
  assert.equal(wallet.frozenBalance,0);
});
test('small, stale, forged and unverified payout requests cannot freeze funds',async()=>{
  const {wallet,request,preview,changeFee}=withdrawalFixture();
  for(const n of [700,1000]) await assert.rejects(preview(n),{code:'failed-precondition'});
  const terms=await preview(50000);
  for(const data of [{},{...terms,netPayout:50000},{...terms,payoutDestination:'0700000001'}])
    await assert.rejects(request(data),{code:'failed-precondition'});
  changeFee(1200);
  await assert.rejects(request(terms),{code:'failed-precondition'});
  assert.equal(wallet.frozenBalance,0);
});
test('unexpected provider responses fail closed and fee bands are checked against net',async()=>{
  const preview=rows=>fixture(rows).api.quoteTutorWithdrawal({auth:{uid:'tutor'},data:{amount:150000}});
  for(const data of [[],[{fee_type:'value',currency:'USD',fee:10}],[{fee_type:'unknown',currency:'UGX',fee:1}]])
    await assert.rejects(preview(()=>data),{code:'unavailable'});
  const result=await preview(()=>[{fee_type:'percentage',currency:'UGX',fee:0.012}]);
  assert.deepEqual(result,{transferFee:1779,netPayout:148221});
  await assert.rejects(preview(()=>[{fee_type:'percentage',currency:'UGX',fee:1.2}]),{code:'unavailable'});
  assert.equal(result.transferFee,Math.ceil(result.netPayout*0.012));
  assert.equal(result.netPayout+result.transferFee,150000);
});

test('UGX tutor minimum applies before fees and cannot be bypassed by skipping preview',async()=>{
  const {preview,request,wallet}=withdrawalFixture();
  await assert.rejects(preview(9999),{code:'failed-precondition'});
  for(const payoutMethod of ['airtel','mobile_money','bank_transfer'])
    await assert.rejects(request({amount:9999,payoutMethod,transferFee:1000,netPayout:8999}),{code:'failed-precondition'});
  const terms=await preview(10000);
  assert.equal(terms.netPayout,9000);
  await request({amount:10000,...terms});
  assert.equal(wallet.frozenBalance,10000);
  await assert.rejects(request({amount:10000,...terms}),{code:'failed-precondition'});
});

function autoFixture(balance,project,provider){
  const f=fixture(()=>[{currency:'UGX',fee_type:'value',fee:1000}],project,provider);
  const phone='256700000000';
  const wallet={ownerId:'tutor',ownerType:'tutor',currency:'UGX',status:'active',availableBalance:balance,lifetimeCredits:balance,frozenBalance:0};
  f.docs.set('wallets/tutor_tutor_UGX',wallet);
  f.docs.set('users/tutor',{role:'tutor'});
  f.docs.set('airtelDestinations/tutor',{status:'verified',phone,revision:'v1'});
  f.docs.set('airtelOwners/'+createHash('sha256').update(phone).digest('hex'),{tutor:'tutor'});
  return {...f,wallet,queue:()=>f.api.queueTutorPayout('tutor_tutor_UGX')};
}
test('threshold queues full tutor balance only once, including after rejection and replay',async()=>{
  for(const amount of [50000,60000]){
    const {docs,wallet,api,queue}=autoFixture(amount);
    await queue();await queue();
    const records=[...docs].filter(([k])=>k.startsWith('withdrawals/'));
    assert.equal(records.length,1);
    const [[path,request]]=records;
    assert.equal(request.netPayout,amount-1000);
    assert.equal(request.status,'requested');
    assert.equal(wallet.frozenBalance,amount);
    assert.equal(wallet.availableBalance,0);
    await api.reviewFinanceWithdrawal({auth:{uid:'finance'},data:{withdrawalId:path.split('/')[1],decision:'reject'}});
    await queue();
    assert.equal(wallet.availableBalance,amount);
    assert.equal(wallet.frozenBalance,0);
  }
});
test('below threshold, unverified, frozen, wrong ownership and live wallets retain earnings',async()=>{
  for(const f of [autoFixture(49999),autoFixture(50000,'medical-elites-lms'),...['pending','frozen','owner'].map(mode=>{
    const f=autoFixture(50000);
    if(mode==='pending')f.docs.get('airtelDestinations/tutor').status='pending';
    if(mode==='frozen')f.wallet.frozenBalance=10000;
    if(mode==='owner')f.docs.get([...f.docs.keys()].find(k=>k.startsWith('airtelOwners/'))).tutor='other';
    return f;
  })]){
    const prior=structuredClone(f.docs);
    await f.queue();
    assert.deepEqual(f.docs,prior);
  }
});

async function payoutTest(status,override={},lost=false){
  const provider={key:'FLWSECK_TEST-fixture',sends:0,async fetch(url,options){
    if(options.method==='POST'){
      provider.sends++;
      provider.record={...JSON.parse(options.body),id:123,status,fee:1000,bank_code:'AIRTEL',...override};
      if(lost)throw Error('timeout');
    }
    return {ok:true,json:async()=>({status:'success',data:url.includes('?reference=')?[provider.record]:provider.record})};
  }};
  const f=autoFixture(50000,undefined,provider);
  await f.queue();
  const [path,row]=[...f.docs].find(([k])=>k.startsWith('withdrawals/'));
  const id=path.split('/')[1];
  return {...f,provider,row,send:()=>f.api.startSandboxPayout(id),check:()=>f.api.checkSandboxPayout(id)};
}
test('lost response reconciles by reference, never resends or double debits',async()=>{
  const f=await payoutTest('SUCCESSFUL',{},true);
  await f.send();await f.send();await f.check();
  assert.equal(f.provider.sends,1);
  assert.equal(f.row.status,'paid');
  assert.equal(f.wallet.lifetimeDebits,50000);
  assert.equal(f.wallet.frozenBalance,0);
  assert.equal([...f.docs.keys()].filter(k=>k.startsWith('notifications/')).length,2);
});
test('verified failure returns the whole debit once and notifies the tutor',async()=>{
  const f=await payoutTest('FAILED');
  await f.send();await f.check();
  assert.equal(f.row.status,'failed');
  assert.equal(f.wallet.availableBalance,50000);
  assert.equal(f.wallet.frozenBalance,0);
  assert.equal(f.wallet.lifetimeDebits,undefined);
  assert([...f.docs.keys()].some(k=>k.endsWith('_failed')));
});
test('provider mismatches keep money reserved and escalate without sending again',async()=>{
  for(const override of [{amount:1},{reference:'different'},{account_number:'256700000001'},{currency:'USD'},{fee:1},{bank_code:'MTN'},{status:'PENDING'}]){
    const f=await payoutTest('SUCCESSFUL',override);
    await f.send();
    for(let i=0;i<11;i++)await f.check();
    assert.equal(f.wallet.frozenBalance,50000);
    assert.equal(f.row.needsReview,true);
    assert.equal(f.provider.sends,1);
  }
});
test('live keys and changed destinations never dispatch',async()=>{
  for(const change of [f=>f.provider.key='live',f=>f.docs.get('airtelDestinations/tutor').revision='changed']){
    const f=await payoutTest('SUCCESSFUL');
    change(f);await f.send();
    assert.equal(f.provider.sends,0);
  }
});
