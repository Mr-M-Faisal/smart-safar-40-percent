const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
test('Phase 2 routes have no page entrypoints',()=>{
 for(const route of ['booking','my-trips','safety','reports','admin/alerts','admin/reports','driver/seats','settings/data-saver']) assert.equal(fs.existsSync(path.join(__dirname,'../src/app',route,'page.js')),false,route);
});
test('transit snapshots no longer access IndexedDB and service worker does not cache requests',()=>{
 const storage=fs.readFileSync(path.join(__dirname,'../src/lib/live-map/liveMapStorage.js'),'utf8');
 const worker=fs.readFileSync(path.join(__dirname,'../public/service-worker.js'),'utf8');
 assert.doesNotMatch(storage,/indexedDB/);
 assert.doesNotMatch(worker,/cache\.put|cache\.add|caches\.open|syncPending/);
});
