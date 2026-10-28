const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
async function diagnostics(env={NODE_ENV:"development",NEXT_PUBLIC_GPS_DIAGNOSTICS:"1"}) {
 let now=10,frame,cancelled=0;const window={},logs=[];
 const context=vm.createContext({process:{env},performance:{now:()=>now},window,console:{debug:(...args)=>logs.push(args)},requestAnimationFrame:fn=>{frame=fn;return 1;},cancelAnimationFrame:()=>cancelled++});
 const m=new vm.SourceTextModule(fs.readFileSync(path.join(__dirname,"../src/lib/transit/gpsDiagnostics.js"),"utf8"),{context});
 await m.link(()=>{});await m.evaluate();
 return {h:m.namespace,window,logs,tick:value=>now=value,frame:()=>frame(),cancelled:()=>cancelled};
}
test("development diagnostics correlate receipt to actual marker application using one local monotonic clock",async()=>{
 const d=await diagnostics();
 const update=d.h.receivedGpsUpdate({_gpsTrace:{id:"test",serverElapsedMs:200},latitude:31,longitude:73});
 assert.equal(update._gpsTrace.receivedMono,10);
 d.tick(14);const stop=d.h.traceMarkerPosition({getLatLng:()=>({lat:31,lng:73})},[31,73],update._gpsTrace);
 assert.equal(d.window.__SMART_SAFAR_GPS_TRACE__.at(-1).stage,"leaflet_position");
 assert.equal(d.window.__SMART_SAFAR_GPS_TRACE__.at(-1).sinceReceiptMs,4);
 d.tick(26);d.frame();assert.equal(d.window.__SMART_SAFAR_GPS_TRACE__.at(-1).sinceReceiptMs,16);
 stop();assert.equal(d.cancelled(),1);
});
test("marker timing is not falsely reported before Leaflet has applied coordinates",async()=>{
 const d=await diagnostics();const stop=d.h.traceMarkerPosition({getLatLng:()=>({lat:30,lng:72})},[31,73],{id:"test",receivedMono:10});
 d.frame();assert.equal(d.logs.length,0);stop();
});
test("production diagnostics are disabled even with the diagnostic flag",async()=>{
 const d=await diagnostics({NODE_ENV:"production",NEXT_PUBLIC_GPS_DIAGNOSTICS:"1"});
 const update={_gpsTrace:{id:"test"}};assert.equal(d.h.receivedGpsUpdate(update),update);
 d.h.gpsMark("test","upload_start",{durationMs:5});assert.equal(d.logs.length,0);
});
test("diagnostic buffer is bounded and only approved non-sensitive metrics are retained",async()=>{
 const d=await diagnostics();
 for(let n=0;n<510;n++)d.h.gpsMark("id"+n,"gps_callback",{latitude:31,longitude:73,token:"secret",fixAgeMs:5});
 assert.equal(d.window.__SMART_SAFAR_GPS_TRACE__.length,500);
 const record=d.window.__SMART_SAFAR_GPS_TRACE__.at(-1);assert.equal(record.latitude,undefined);assert.equal(record.token,undefined);assert.equal(record.fixAgeMs,5);
});
test("installed React Leaflet updates positions synchronously without camera animation or a timer",async()=>{
 const source=fs.readFileSync(require.resolve("react-leaflet").replace(/index\.js$/,"Marker.js"),"utf8");
 let updateMarker;const context=vm.createContext({});
 const m=new vm.SourceTextModule(source,{context});
 await m.link(name=>{
  const values=name==="leaflet"?{Marker:class{}}:{createElementObject:()=>{},extendContext:()=>{},createLayerComponent:(_,update)=>{updateMarker=update;return ()=>{};}};
  return new vm.SyntheticModule(Object.keys(values),function(){for(const [key,value]of Object.entries(values))this.setExport(key,value);},{context});
 });
 await m.evaluate();let applied;
 const marker={setLatLng:position=>applied=position};
 const position=[31.4,73.1];updateMarker(marker,{position},{position:[31.3,73]});
 assert.equal(applied,position);
});
