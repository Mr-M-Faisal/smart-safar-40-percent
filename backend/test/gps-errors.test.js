const {test}=require('node:test');
const assert=require('node:assert/strict');
const {sendApiError}=require('../src/utils/apiError');
test('database connection failures are distinguishable without leaking server details',()=>{
  for(const name of ['MongoNetworkTimeoutError','MongooseServerSelectionError','MongoServerSelectionError','MongoNetworkError','MongooseError']){
    const res={status(code){this.code=code;return this;},json(body){this.body=body;}};
    sendApiError(res,{name,message:'sensitive database details buffering timed out'},'Upload failed');
    assert.equal(res.code,503);
    assert.deepEqual(res.body,{code:'DATABASE_UNAVAILABLE',message:'Database temporarily unavailable.'});
  }
});

test('database outage never clears a valid login or authorizes an upload', async () => {
  const jwt=require('jsonwebtoken');
  const {protect}=require('../src/middleware/auth');
  process.env.JWT_SECRET=require('node:crypto').randomBytes(32).toString('hex');
  const token=jwt.sign({id:'test'},process.env.JWT_SECRET);
  const res={status(code){this.code=code;return this;},json(body){this.body=body;}};
  const check=value=>protect({method:'PATCH',route:{path:'/:id/location'},headers:{authorization:'Bearer '+value}},res,()=>assert.fail('unexpected access'));
  await check(token);
  assert.equal(res.code,503);
  assert.equal(res.body.code,'DATABASE_UNAVAILABLE');
  await check('invalid');
  assert.equal(res.code,401);
});
