const test=require('node:test'),assert=require('node:assert/strict');
const {createGpsTrace}=require('../src/utils/gpsDiagnostics');
test('GPS diagnostics are opt-in development only, including when flag exists in production',async()=>{
 const env=process.env.NODE_ENV,flag=process.env.GPS_DIAGNOSTICS;
 try{
  process.env.GPS_DIAGNOSTICS='1';process.env.NODE_ENV='production';
  assert.equal(createGpsTrace('00000000-0000-0000-0000-000000000001'),null);
  process.env.NODE_ENV='development';assert.equal(createGpsTrace('not a trace UUID'),null);
  delete process.env.GPS_DIAGNOSTICS;assert.equal(createGpsTrace('00000000-0000-0000-0000-000000000001'),null);
 }finally{if(env===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=env;if(flag===undefined)delete process.env.GPS_DIAGNOSTICS;else process.env.GPS_DIAGNOSTICS=flag;}
});
