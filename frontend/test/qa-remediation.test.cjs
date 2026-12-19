const {test}=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm"),fs=require("node:fs");
async function model(name){
  const mod=new vm.SourceTextModule(fs.readFileSync(require.resolve("../src/lib/transit/"+name+".js"),"utf8"));
  await mod.link(()=>{});await mod.evaluate();return mod.namespace;
}
test("B01 socket, REST and restored next stop fields are text or null",async()=>{
  const {normalizeBus}=await model("format");
  const id="a".repeat(24);
  for(const [input,label] of [[null,null],[undefined,null],[id,null],["Crossing","Crossing"],[{_id:id,stopName:"Market"},"Market"],[{stopName:{}},null],[{name:"Mall"},"Mall"]]){
    const bus=normalizeBus({nextStop:input,route:{routeName:"Test"}});
    assert.equal(bus.nextStop,label);
    assert.equal(bus.routeName,"Test");
    if(input===id||input?._id)assert.equal(bus.nextStopId,id);
    assert.equal(normalizeBus(bus,{nextStop:null}).nextStop,null);
  }
});
test("B08 shared display boundary across telemetry, driver and heading",async()=>{
  const {hasFreshTelemetry}=await model("liveTelemetry");
  const {driverDisplay}=await model("driverDisplay");
  const {freshMapFix}=await model("mapHeading");
  const now=Date.now();
  for(const {age,fresh} of require("../../qa-freshness.json")){
    const bus={status:"active",position:[0,0],lastLocationUpdate:typeof age==="number"?new Date(now-age).toISOString():age};
    assert.equal(hasFreshTelemetry(bus,now),fresh);
    assert.equal(freshMapFix(bus.position,bus.lastLocationUpdate,now),fresh);
    assert.equal(driverDisplay({bus,now,shiftActive:true,gpsStatus:{state:"sharing"}}).gps==="GPS Connected",fresh);
    assert.equal(hasFreshTelemetry({...bus,status:"idle"},now),false);
  }
});
