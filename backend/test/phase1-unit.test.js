const { test } = require('node:test');
const assert = require('node:assert/strict');
const { routeDistanceKm } = require('../src/utils/routeDistance');
const { haversineDistanceKm } = require('../src/utils/geo');
const { independentDatabase } = require('../src/config/db');
const { parseGpsFix, hasFreshLocation } = require('../src/utils/gps');
test('FR-24 road chainage exceeds a straight diagonal and works in return direction', () => {
 const road=[[31,73],[31,73.01],[31.01,73.01]], from={latitude:31,longitude:73}, to={latitude:31.01,longitude:73.01};
 const distance=routeDistanceKm(road,from,to);
 assert.ok(distance>haversineDistanceKm(31,73,31.01,73.01)*1.3);
 assert.ok(Math.abs(routeDistanceKm([...road].reverse(),to,from)-distance)<0.001);
 assert.equal(routeDistanceKm([],from,to),null);
 assert.equal(routeDistanceKm(road,{latitude:40,longitude:80},to),null);
 assert.equal(routeDistanceKm(road,to,from),null);
});
test('database isolation ignores original MONGO_URI and refuses other database names',()=>{
 assert.throws(()=>independentDatabase({MONGO_URI:'mongodb://production/db'}));
 assert.throws(()=>independentDatabase({PHASE1_MONGO_URI:'mongodb://localhost/',PHASE1_DB_NAME:'production'}));
 assert.equal(independentDatabase({PHASE1_MONGO_URI:'mongodb://localhost/',PHASE1_DB_NAME:'smart_safar_40_percent_demo'}).dbName,'smart_safar_40_percent_demo');
});
test('GPS heading validation and stale boundaries remain explicit',()=>{
 const now=Date.now();
 assert.equal(parseGpsFix({latitude:31,longitude:73,heading:270,timestamp:now},now).heading,270);
 assert.throws(()=>parseGpsFix({latitude:31,longitude:73,heading:360}));
 assert.equal(hasFreshLocation({status:'active',currentLocation:{latitude:31,longitude:73},lastLocationUpdate:new Date(now-30001)},now),false);
});
