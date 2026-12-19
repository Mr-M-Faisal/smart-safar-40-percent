const {test}=require('node:test');
const assert=require('node:assert/strict');
const {hasFreshLocation,parseGpsFix}=require('../src/utils/gps');
const {passedTargets}=require('../src/utils/routeDistance');
test('B08 display boundary is independent of input validation',()=>{
  const now=Date.now(),currentLocation={latitude:0,longitude:0};
  for(const {age,fresh} of require('../../qa-freshness.json')){
    const lastLocationUpdate=typeof age==='number'?new Date(now-age):age;
    assert.equal(hasFreshLocation({status:'active',currentLocation,lastLocationUpdate},now),fresh);
  }
  assert.equal(parseGpsFix({...currentLocation,timestamp:now-30000},now).timestamp,now-30000);
});
const line=[0,.01,.02,.03].map(x=>[0,x]);
const point=(longitude,time,accuracy=8,latitude=0)=>({latitude,longitude,time,accuracy});
const stops=line.map(p=>point(p[1]));
test('B09 measured passage handles gaps in either direction and multiple missed targets',()=>{
  assert.equal(passedTargets(line,stops,1,point(.009,0),point(.012,10000)),2);
  assert.equal(passedTargets(line,stops,1,point(.009,0),point(.022,45000)),3);
  assert.equal(passedTargets([...line].reverse(),[...stops].reverse(),1,point(.021,0),point(.018,12000)),2);
});
test('B09 excludes jumps, noise, U-turns, overlapping legs, stationary and off-road fixes',()=>{
  for(const fix of [point(.012,500),point(.012,15000,80),point(.009,15000),point(.008,15000),point(.0101,15000),point(.012,15000,8,.003)]){
    assert.equal(passedTargets(line,stops,1,point(.009,0),fix),1);
  }
  assert.equal(passedTargets([...line,...[...line].reverse()],stops,1,point(.009,0),point(.012,15000)),1);
});
