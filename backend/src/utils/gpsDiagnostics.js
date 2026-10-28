const { performance } = require('node:perf_hooks');
const enabled = () => process.env.NODE_ENV === 'development' && process.env.GPS_DIAGNOSTICS === '1';
const pool = { waiting: 0, inUse: 0 };
const clients = new WeakSet();
function observePool(client) {
 if (!enabled() || !client || clients.has(client)) return;
 clients.add(client);
 client.on('connectionCheckOutStarted', () => pool.waiting++);
 client.on('connectionCheckedOut', () => { pool.waiting = Math.max(0,pool.waiting-1); pool.inUse++; });
 client.on('connectionCheckOutFailed', () => { pool.waiting = Math.max(0,pool.waiting-1); });
 client.on('connectionCheckedIn', () => { pool.inUse = Math.max(0,pool.inUse-1); });
}
function createGpsTrace(id) {
 if (!enabled() || typeof id !== 'string' || !/^[a-f0-9-]{36}$/i.test(id)) return null;
 const start = performance.now(), cpu = process.cpuUsage();
 let attempt = 0;
 const mark = (stage, metrics = {}) => console.debug('[gps-latency]', JSON.stringify({id,stage,elapsedMs:performance.now()-start,attempt,...metrics}));
 return {
  mark,
  attempt: () => { attempt++; mark('transaction_attempt'); },
  measure: async (stage, work) => { const begin=performance.now(); try {return await work();} finally {mark(stage,{durationMs:performance.now()-begin});} },
  payload: () => ({id,serverElapsedMs:performance.now()-start}),
  finish: status => { const usage=process.cpuUsage(cpu); mark('response_finish',{status,cpuUserMs:usage.user/1000,cpuSystemMs:usage.system/1000,rssMiB:process.memoryUsage().rss/1048576,poolWaiting:pool.waiting,poolInUse:pool.inUse}); }
 };
}
function gpsDiagnostics(req,res,next) {
 if (req.method === 'PATCH' && /^\/api\/buses\/[^/]+\/location$/.test(req.path)) {
  req.gpsTrace = createGpsTrace(req.body?.gpsTraceId);
  if (req.gpsTrace) {
   const queued=performance.now(); setImmediate(()=>req.gpsTrace.mark('event_loop_turn',{durationMs:performance.now()-queued}));
   req.gpsTrace.mark('request_received');
   res.once('finish',()=>req.gpsTrace.finish(res.statusCode));
  }
 }
 next();
}
module.exports={enabled,observePool,createGpsTrace,gpsDiagnostics};
