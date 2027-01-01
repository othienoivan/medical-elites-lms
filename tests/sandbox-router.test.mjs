import test from 'node:test';
import assert from 'node:assert/strict';
import {dispatch,signature,destination} from '../sandbox-router/route.cjs';
const ref="ME-COM-guest_ab-0123456789abcdef01", tg="a".repeat(32);
const request=(ref,key='sender',event='charge.completed')=>{
  const rawBody=Buffer.from(JSON.stringify({event,data:{id:123,tx_ref:ref}},null,2));
  return {method:'POST',rawBody,header:name=>name==="flutterwave-signature"?signature(rawBody,key):undefined};
};
function setup(){
  const seen=new Set(),sent=[];
  return {incoming:'sender',outgoing:r=>r,verify:async()=>true,
    reserve:async id=>seen.has(id)?'complete':'reserved',finish:async(id,ok)=>{if(ok)seen.add(id)},
    sent,send:async(url,opts)=>{sent.push([url,opts]);return new Response("OK")}};
}
test('isolated routes preserve raw bytes, sign separately and ignore duplicates',async()=>{
  const s=setup();
  for(const [id,route] of [[ref,'lms'],[tg,'telegram']]){
    const req=request(id);
    assert.equal(await dispatch(req,s),200);
    assert.equal(await dispatch(req,s),200);
    const [url,opts]=s.sent.at(-1);
    assert(url.endsWith(route==='lms'?'/flutterwaveCommerceWebhook':'/telegramSandboxRelay'));
    assert.equal(opts.body,req.rawBody);assert.equal(opts.headers['flutterwave-signature'],signature(req.rawBody,route));
  }
  assert.equal(s.sent.length,2);
  assert.equal(destination(ref.replace('COM','MKT')),'lms');
});
test('wrong signature, unknown app, unverified charge and cross-route relay do not forward',async()=>{
  const s=setup();
  assert.equal(await dispatch(request(ref,'bad'),s),401);
  assert.equal(await dispatch(request('elsewhere'),s),400);
  assert.equal(await dispatch(request(ref),{...s,relay:true}),400);
  assert.equal(await dispatch(request(tg),{...s,verify:async()=>false}),503);
  assert.equal(await dispatch(request(tg,'sender','transfer.completed'),s),204);
  assert.equal(s.sent.length,0);
});
test('Telegram relay uses a fixed endpoint and rejects a failed acknowledgement',async()=>{
  const s=setup(),req=request(tg);
  assert.equal(await dispatch(req,{...s,relay:true}),200);
  assert.equal(s.sent[0][0],'https://telegram-membership-portal.web.app/api/flutterwave');
  assert.equal(await dispatch(req,{...s,send:async()=>new Response('Unknown reference')}),503);
  assert.equal(await dispatch(req,s),200);
});

test('live routing uses distinct endpoints and sandbox never sends donations to production',async()=>{
  const s=setup();
  const donation='ME-DON-learner1-donation_42';
  assert.equal(await dispatch(request(donation),s),400);
  assert.equal(s.sent.length,0);
  const cases=[
    [ref,'https://us-central1-medical-elites-lms.cloudfunctions.net/flutterwaveCommerceWebhook'],
    [tg,'https://europe-west1-telegram-membership-portal.cloudfunctions.net/telegramLiveRelay'],
    [donation,'https://us-central1-medical-elites-lms.cloudfunctions.net/flutterwaveWebhook']
  ];
  for(const [id,url] of cases){
    assert.equal(await dispatch(request(id),{...s,live:true}),200);
    assert.equal(s.sent.at(-1)[0],url);
  }
});
