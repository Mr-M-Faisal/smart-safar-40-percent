const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
async function load(name) {
  const mod = new vm.SourceTextModule(fs.readFileSync(require.resolve("../src/lib/transit/" + name + ".js"), "utf8"));
  await mod.link(() => {}); await mod.evaluate(); return mod.namespace;
}
const base = Date.parse("2020-12-20T10:00:00Z");
const iso = t => new Date(t).toISOString();
const bus = { _id:"b", status:"active", route:"r", direction:"outbound", position:[31,73], lastLocationUpdate:iso(base) };
const eta = { nextStop:{ _id:"p", stopName:"Market" }, etaMinutes:4, direction:"outbound", lastLocationUpdate:iso(base) };
test("GPS-01 capture deadline, cache origin, timestamps and idle priority", async () => {
  const {hasFreshTelemetry,mergeTelemetry} = await load("liveTelemetry");
  for(const age of [0,10000,15000,20000,29000,29999,30000,30001,31000,45000,60000])
    assert.equal(hasFreshTelemetry({...bus,isStale:true,isError:true},base+age),age<30000);
  for(const fields of [{isSaved:true},{isOfflineCache:true},{lastLocationUpdate:null},{lastLocationUpdate:"bad"},{lastLocationUpdate:iso(base+1)}])
    assert.equal(hasFreshTelemetry({...bus,...fields},base),false);
  assert.equal(mergeTelemetry(bus,{...bus,lastLocationUpdate:iso(base-1)}),bus);
  const ended=mergeTelemetry(bus,{...bus,status:"idle"});
  assert.equal(mergeTelemetry(ended,bus).status,"idle");
});
test("GPS-02 confirmed estimate survives acquisition trouble but cannot outlive its fix",async()=>{
  const {driverDisplay}=await load("driverDisplay");
  const show=(state,patch={})=>driverDisplay({bus,eta,now:base+500,shiftActive:true,gpsStatus:{state},...patch});
  for(const state of ["weak","starting","unavailable","server","database"]) {
    assert.equal(show(state).arrival,"4 min");assert.notEqual(show(state).gps,"GPS Connected");
  }
  for(const state of ["offline","access-ended","permission-denied","stopped"])assert.equal(show(state).arrival,"Not available");
  for(const patch of [{shiftActive:false},{bus:{...bus,status:"idle"}},{eta:{...eta,direction:"return"}},{eta:{...eta,etaMinutes:null}},{eta:{...eta,nextStop:null}},{now:base+30000,bus:{...bus,lastLocationUpdate:iso(base+25000)}}])
    assert.equal(show("sharing",patch).arrival,"Not available");
});
test("GPS-03 render time between ticks, true future timestamps and expired ETA",async t=>{
  const {telemetryNow,hasFreshTelemetry,liveEtaLabel}=await load("liveTelemetry");
  t.mock.timers.enable({apis:["Date"],now:base});
  assert.equal(telemetryNow(0),0);
  for(const offset of [0,1,100,250,500,650,900,999,1000]){
    t.mock.timers.setTime(base+offset);
    const next={...bus,lastLocationUpdate:iso(base+offset)};
    assert.equal(hasFreshTelemetry(next,telemetryNow(base))&&liveEtaLabel(4),"4 min");
    assert.equal(hasFreshTelemetry({...next,lastLocationUpdate:iso(base+offset+1)},telemetryNow(base)),false);
    if(offset===1000)assert.equal(hasFreshTelemetry({...bus,lastLocationUpdate:iso(base+650)},telemetryNow(base))&&liveEtaLabel(4),"4 min");
  }
});
test("GPS-01/03 slow REST and restored data cannot replace a newer socket fix",async()=>{
  const {reconcileBus}=await load("liveTelemetry");
  const live={...bus,etaMinutes:4};
  for(const fields of [{lastLocationUpdate:iso(base-1)},{isOfflineCache:true},{isSaved:true}])
    assert.equal(reconcileBus(live,{...bus,...fields}).etaMinutes,4);
  assert.equal(reconcileBus(live,{...bus,status:"idle"}).status,"idle");
  assert.equal(reconcileBus(live,{...bus,lastLocationUpdate:iso(base+1)}).etaMinutes,undefined);
});
