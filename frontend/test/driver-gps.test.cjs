const test = require("node:test"), assert = require("node:assert/strict"), vm = require("node:vm"), fs = require("node:fs"), path = require("node:path");
async function load(file, deps = {}, globals = {}) {
  const context = vm.createContext({ Date, Number, AbortController, queueMicrotask, ...globals });
  const mod = new vm.SourceTextModule(fs.readFileSync(path.join(__dirname, "../src", file), "utf8"), { context });
  await mod.link(name => { const values = deps[name]; return new vm.SyntheticModule(Object.keys(values), function() { for(const key of Object.keys(values)) this.setExport(key, values[key]); }, { context }); });
  await mod.evaluate(); return mod.namespace;
}
async function setup({ permissions, enabled = true, now = () => Date.now(), upload = async () => ({ _id: "bus", lastLocationUpdate: new Date().toISOString() }) } = {}) {
  let offset = 0;
  const ClockDate = class extends Date { static now() { return now() + offset; } };
  const model = await load("lib/transit/driverGps.js", {}, { Date: ClockDate });
  const diagnostics = await load("lib/transit/gpsDiagnostics.js", {}, { process: { env: { NODE_ENV: "test" } }, performance });
  let cadence, options, peak = 0;
  let effect, success, failure, cleanup, watches = 0, clears = 0, retries = 0, signal;
  const calls = [], states = [], updates = [], events = {};
  const timers = new Map();
  let serial = 0;
  const window = { setTimeout: (fn, ms) => { timers.set(++serial, {fn, at: ClockDate.now()+ms}); return serial; }, clearTimeout: id => timers.delete(id), setInterval: (fn, ms) => { assert.equal(ms, 5000); cadence = fn; return 1; }, clearInterval: () => { cadence = null; }, isSecureContext: true, addEventListener: (name, fn) => events[name] = fn, removeEventListener: name => delete events[name] };
  const navigator = { permissions, onLine: true, geolocation: { watchPosition: (ok, fail, opts) => { options = opts; watches++; peak = Math.max(peak, watches - clears); success = ok; failure = fail; return 7; }, clearWatch: () => clears++ } };
  const document = { visibilityState: "visible", addEventListener: (name, fn) => events[name] = fn, removeEventListener: name => delete events[name] };
  let stateIndex = 0;
  const react = { useState: initial => { const index = stateIndex++; return [typeof initial === "function" ? initial() : initial, () => { if (index === 0) retries++; }]; }, useEffect: fn => effect = fn };
  const hook = await load("hooks/useDriverLocation.js", { react, "../lib/transit/gpsDiagnostics": diagnostics, "../lib/transit/driverGps": model, "../services/busService": { busService: { updateLocation: async (...args) => { calls.push(args); signal = args[2].signal; return upload(); } } } }, { window, navigator, document, Date: ClockDate });
  hook.useDriverLocation({ bus: { _id: "bus" }, enabled, onUpdate: value => updates.push(value), onStatusChange: state => states.push(state) });
  cleanup = effect(); await Promise.resolve(); await Promise.resolve();
  return { document, options: () => options, peak: () => peak, callback: () => success, tick: async () => { offset += 5000; for (const [id,timer] of timers) if (timer.at <= ClockDate.now()) { timers.delete(id); timer.fn(); } cadence?.(); await new Promise(resolve=>setImmediate(resolve)); }, calls, states, updates, events, navigator, success: value => success(value), failure: value => failure(value), cleanup: () => cleanup?.(), watches: () => watches, clears: () => clears, retries: () => retries, signal: () => signal };
}
const fix = () => ({ timestamp: Date.now(), coords: { latitude: 31.4, longitude: 73.1, accuracy: 12, speed: 5 } });
test("one watcher, confirmed uploads, units, and cleanup", async () => {
  const rig = await setup(); assert.equal(rig.watches(), 1);
  await rig.success(fix()); assert.equal(rig.calls.length, 1); assert.equal(rig.calls[0][1].speed, 18); assert.equal(rig.calls[0][1].accuracy, 12); assert.ok(Number.isFinite(rig.calls[0][1].timestamp));
  assert.equal(rig.states.at(-1), "sharing"); assert.equal(rig.updates.length, 1);
  rig.cleanup(); assert.equal(rig.clears(), 1); assert.equal(rig.signal().aborted, true); assert.equal(Object.keys(rig.events).length, 0);
});
test("off-duty never starts a watcher; stale or inaccurate fixes never upload", async () => {
  const off = await setup({ enabled: false }); assert.equal(off.watches(), 0);
  const rig = await setup();
  await rig.success({ ...fix(), timestamp: Date.now() - 60000 });
  await rig.success({ ...fix(), coords: { ...fix().coords, accuracy: 500 } });
  assert.equal(rig.calls.length, 0); assert.equal(rig.states.at(-1), "weak"); rig.cleanup();
});
test("denied permission does not auto-reprompt on reconnect or resume", async () => {
  const rig = await setup(); rig.failure({ code: 1 });
  rig.events.online(); rig.events.visibilitychange();
  assert.equal(rig.states.at(-1), "permission-denied"); assert.equal(rig.retries(), 0); rig.cleanup();
});
test("network recovery is event-driven; lost authorization stops uploads", async () => {
  const rig = await setup(); rig.navigator.onLine = false; rig.events.offline(); assert.equal(rig.states.at(-1), "offline"); await rig.success(fix());
  assert.equal(rig.calls.length, 0); rig.navigator.onLine = true; rig.events.online(); assert.equal(rig.watches(), 2); rig.cleanup();
  const denied = await setup({ upload: async () => { throw { response: { status: 403 } }; } });
  await denied.success(fix()); await denied.success(fix());
  assert.equal(denied.calls.length, 1); assert.equal(denied.states.at(-1), "access-ended"); denied.cleanup();
});
test("a request in flight or a callback after cleanup cannot publish extra updates", async () => {
  let resolve;
  const rig = await setup({ upload: () => new Promise(done => resolve = done) });
  const pending = rig.success(fix()); await rig.success(fix()); assert.equal(rig.calls.length, 1);
  rig.cleanup(); resolve({ _id: "bus" }); await pending; assert.equal(rig.updates.length, 0);
});
test("older telemetry cannot replace newer telemetry; route order respects return direction", async () => {
  const model = await load("lib/transit/driverGps.js");
  assert.equal(model.isOlderLocation("2026-10-19T10:00:00Z", "2026-10-19T11:00:00Z"), true);
  const direction = await load("lib/transit/direction.js"), stops = [{ _id: "1" }, { _id: "2" }];
  assert.equal(direction.getStopsInDirection(stops, "outbound")[0]._id, "1");
  assert.equal(direction.getStopsInDirection(stops, "return")[0]._id, "2");
  assert.equal(stops[0]._id, "1");
  assert.equal(direction.getStopsInDirection([stops[0]], "return").length, 1);
});

test("a late upload response cannot override denied permission or offline status", async () => {
  for (const loseSignal of [rig => rig.failure({code:1}), rig => { rig.navigator.onLine=false; rig.events.offline(); }]) {
    let resolve;
    const rig=await setup({upload:()=>new Promise(done=>resolve=done)});
    const pending=rig.success(fix()); loseSignal(rig);
    resolve({_id:"bus",lastLocationUpdate:new Date().toISOString()}); await pending;
    assert.notEqual(rig.states.at(-1),"sharing"); assert.equal(rig.updates.length,0);
    rig.cleanup();
  }
});
test("out-of-order rejection does not revoke the shift or permanently halt GPS", async () => {
  let rejected=true;
  const rig=await setup({upload:async()=>{ if(rejected) {rejected=false;throw {response:{status:422}};} return {_id:"bus"}; }});
  const first=fix(); first.timestamp-=1000; await rig.success(first);
  assert.notEqual(rig.states.at(-1),"access-ended");
  await rig.success(fix()); await rig.tick(); assert.equal(rig.calls.length,2); assert.equal(rig.states.at(-1),"sharing");
  rig.cleanup();
});

test("slow upload retains the latest valid fix instead of waiting for another GPS callback", async () => {
 let release, count=0;
 const rig=await setup({upload:()=>++count===1 ? new Promise(resolve=>release=resolve) : Promise.resolve({_id:"bus"})});
 const timestamp=Date.now()-3000;
 const first=rig.success({...fix(),timestamp});
 await rig.success({...fix(),timestamp:timestamp+1000});
 await rig.success({...fix(),timestamp:timestamp+2000});
 assert.equal(rig.calls.length,1);
 release({_id:"bus"});await first;await rig.tick();
 assert.equal(rig.calls.length,2,"newest fix must upload at the next cadence after the slot frees");
 assert.equal(rig.calls[1][1].timestamp,timestamp+2000);
 rig.cleanup();
});

test("pending fixes are cleared on offline, denied permission, shift cleanup and revoked access",async()=>{
 for(const mode of ["offline","permission","cleanup","access"]){
  let release;const rig=await setup({upload:()=>new Promise((resolve,reject)=>release=()=>mode==="access"?reject({response:{status:403}}):resolve({_id:"bus"}))});
  const t=Date.now()-3000;const first=rig.success({...fix(),timestamp:t});await rig.success({...fix(),timestamp:t+1000});
  if(mode==="offline"){rig.navigator.onLine=false;rig.events.offline();}
  if(mode==="permission")rig.failure({code:1});
  if(mode==="cleanup")rig.cleanup();
  release();await first;
  assert.equal(rig.calls.length,1,mode);
  if(mode!=="cleanup")rig.cleanup();
 }
});
test("pending fix is revalidated after a slow request; invalid accuracy never replaces a valid fix",async()=>{
 let release,count=0;const rig=await setup({upload:()=>++count===1?new Promise(resolve=>release=resolve):Promise.resolve({_id:"bus"})});
 const t=Date.now()-3000, newest={...fix(),timestamp:t+1000};
 const first=rig.success({...fix(),timestamp:t});await rig.success(newest);
 await rig.success({...fix(),timestamp:t+2000,coords:{...fix().coords,accuracy:200}});
 newest.coords.accuracy=200; // Simulate a no-longer-usable slot at drain time.
 release({_id:"bus"});await first;await rig.tick();assert.equal(rig.calls.length,1);rig.cleanup();
});
test("out-of-order callbacks cannot replace a newer pending fix and failed fixes are not retried",async()=>{
 let release,count=0;
 const rig=await setup({upload:()=>++count===1?new Promise((_,reject)=>release=()=>reject({response:{status:503}})):Promise.resolve({_id:"bus"})});
 const t=Date.now()-4000,first=rig.success({...fix(),timestamp:t});
 await rig.success({...fix(),timestamp:t+2000});await rig.success({...fix(),timestamp:t+1000});
 release();await first;await rig.tick();assert.equal(rig.calls.length,2);assert.equal(rig.calls[1][1].timestamp,t+2000);rig.cleanup();
});

test("a pending capture that expires while HTTP is slow is never uploaded",async()=>{
 let clock=Date.now(),release;
 const rig=await setup({now:()=>clock,upload:()=>new Promise(resolve=>release=resolve)});
 const first=rig.success({...fix(),timestamp:clock-1000});
 await rig.success({...fix(),timestamp:clock});
 clock+=31000;release({_id:"bus"});await first;
 assert.equal(rig.calls.length,1);rig.cleanup();
});
test("offline recovery does not drain an old queued position after reconnect",async()=>{
 let release;const rig=await setup({upload:()=>new Promise(resolve=>release=resolve)});
 const t=Date.now()-2000,first=rig.success({...fix(),timestamp:t});
 await rig.success({...fix(),timestamp:t+1000});
 rig.navigator.onLine=false;rig.events.offline();
 rig.navigator.onLine=true;rig.events.online();assert.equal(rig.watches(),2);
 release({_id:"bus"});await first;assert.equal(rig.calls.length,1);rig.cleanup();
});

test("slow first fix has a full 30 seconds and retries back off without overlap", async () => {
  const rig = await setup();
  assert.equal(rig.options().timeout, 30000);
  assert.equal(rig.options().enableHighAccuracy, true);
  assert.equal(rig.options().maximumAge, 0);
  const obsolete = rig.callback();
  for (let i=0; i<5; i++) await rig.tick();
  assert.equal(rig.states.at(-1), "starting");
  assert.equal(rig.watches(), 1);
  rig.failure({code:3});
  assert.equal(rig.states.at(-1), "weak");
  await rig.tick();
  assert.equal(rig.watches(), 2);
  await obsolete(fix());
  assert.equal(rig.calls.length, 0);
  rig.failure({code:2});
  assert.equal(rig.states.at(-1), "unavailable");
  await rig.tick();
  assert.equal(rig.watches(), 2);
  await rig.tick();
  assert.equal(rig.watches(), 3);
  await rig.success({...fix(), timestamp:Date.now()+39000});
  assert.equal(rig.states.at(-1), "sharing");
  assert.equal(rig.peak(), 1);
  rig.cleanup();
});
test("foreground recovery expires silent telemetry and ignores repeated events", async () => {
  const rig = await setup();
  await rig.success(fix());
  rig.document.visibilityState="hidden";
  for(let i=0;i<7;i++) await rig.tick();
  assert.equal(rig.states.at(-1),"weak");
  assert.equal(rig.watches(),1);
  rig.document.visibilityState="visible";
  rig.events.visibilitychange(); rig.events.visibilitychange(); rig.events.online();
  assert.equal(rig.watches(),2);
  assert.equal(rig.peak(),1);
  rig.cleanup();
  assert.equal(rig.clears(),2);
});
test("network, transaction conflict and database errors do not revoke authorization or restart GPS", async () => {
  for(const [response,expected] of [[undefined,"server"],[{status:409},"server"],[{status:503,data:{code:"DATABASE_UNAVAILABLE"}},"database"]]){
    const rig=await setup({upload:async()=>{throw {response};}});
    await rig.success(fix());
    assert.equal(rig.states.at(-1),expected);
    assert.equal(rig.clears(),0);
    rig.cleanup();
  }
});
test("continuous movement uploads only the latest valid capture each interval", async () => {
  const base=Date.now();
  const rig=await setup({now:()=>base});
  for(let i=0;i<4;i++){
    await rig.success({...fix(),timestamp:base+i*5000-100});
    await rig.success({...fix(),timestamp:base+i*5000});
    await rig.tick();
  }
  assert.equal(rig.calls.length,5);
  assert.equal(rig.calls.at(-1)[1].timestamp,base+15000);
  assert.equal(rig.peak(),1);
  rig.cleanup();
});

test("a previously denied browser permission never starts a watch", async () => {
  const rig=await setup({permissions:{query:async()=>({state:"denied"})}});
  rig.events.online();
  rig.events.visibilitychange();
  await rig.tick();
  assert.equal(rig.states.at(-1),"permission-denied");
  assert.equal(rig.watches(),0);
  rig.cleanup();
});

test("B10/B13 transient provider error immediately followed by a fresh stationary callback keeps its watch",async()=>{
  const now=Date.now(), rig=await setup({now:()=>now});
  await rig.success({...fix(),timestamp:now-1000});
  rig.failure({code:2});
  await rig.success({...fix(),timestamp:now});
  await rig.tick();
  assert.equal(rig.calls.length,2);
  assert.equal(rig.watches(),1);
  assert.equal(rig.states.at(-1),"sharing");
  rig.cleanup();
});
