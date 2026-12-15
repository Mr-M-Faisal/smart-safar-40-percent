// Optional local browser integration check. Requires Playwright on NODE_PATH,
// a frontend at localhost:3000, and a disposable replica set on localhost:27028.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { chromium } = require('playwright');
const mongoose = require('../backend/node_modules/mongoose');
const jwt = require('../backend/node_modules/jsonwebtoken');
process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
process.env.CORS_ORIGINS = 'http://127.0.0.1:3000,http://localhost:3000,http://127.0.0.1:3001';
require('../backend/src/services/routeGeometryService').queueRouteGeometryRefresh = () => {};
const { server, io } = require('../backend/src/server');
const User = require('../backend/src/models/User');
const Route = require('../backend/src/models/Route');
const Bus = require('../backend/src/models/Bus');
const Shift = require('../backend/src/models/Shift');
const Stop = require('../backend/src/models/Stop');
const RouteStop = require('../backend/src/models/RouteStop');
const dbName = 'smart_safar_40_percent_browser_' + crypto.randomBytes(6).toString('hex');
const out = path.resolve(__dirname, '../output/phase1/browser'); fs.mkdirSync(out, { recursive: true });
const evidence = { kind: 'Local automated simulation; emulated GPS, real REST/MongoDB/Socket.IO/Chromium', checks: [], pageErrors: [] };
const record = name => { evidence.checks.push(name); console.log('PASS ' + name); };
let browser; const pages=[];
async function api(url, method='GET', body, token) {
  const response = await fetch('http://127.0.0.1:5000/api' + url, { method, signal: AbortSignal.timeout(15000), headers: { 'Content-Type':'application/json', ...(token ? { Authorization:'Bearer '+token } : {}) }, ...(body ? { body:JSON.stringify(body) } : {}) });
  const data = await response.json(); assert.ok(response.ok, JSON.stringify(data)); return data;
}
async function pageFor(token, url, gps=false) {
  const context = await browser.newContext({ viewport: { width:1440,height:1000 }, ...(gps ? { geolocation:{latitude:31.418,longitude:73.079,accuracy:10}, permissions:['geolocation'] } : {}) });
  await context.addInitScript(token => {localStorage.setItem('smart-safar-theme-v1','blue');if(token)localStorage.setItem('smart-safar-phase1-access-token',token);},token);
  const page = await context.newPage(); pages.push(page); page.on('pageerror', error => evidence.pageErrors.push(error.message));
  await page.goto('http://127.0.0.1:3000'+url, {waitUntil:'domcontentloaded'}); return {context,page};
}
async function until(predicate, message, timeout=15000) {
  const end=Date.now()+timeout; while(Date.now()<end){if(await predicate())return;await new Promise(r=>setTimeout(r,100));}throw Error(message);
}
const marker = page => page.locator('.leaflet-marker-icon').filter({has:page.locator('.transit-map-marker--bus')});
(async()=>{
  assert.match(process.env.TEST_MONGO_URI || '', /^mongodb:\/\/(127\.0\.0\.1|localhost):27028\//);
  await mongoose.connect(process.env.TEST_MONGO_URI,{dbName});
  await Promise.all([User,Route,Bus,Shift,Stop,RouteStop].map(m=>m.init()));
  const account = await User.create({name:'Browser QA Admin',email:'browser-admin@qa.example',password:crypto.randomBytes(20).toString('hex'),role:'admin'});
  const adminToken=jwt.sign({id:account._id,role:'admin'},process.env.JWT_SECRET,{expiresIn:'1h'});
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(5000,resolve);});
  const route=await api('/routes','POST',{routeNumber:'QA-01',routeName:'QA Browser Route',startPoint:'Start',endPoint:'Terminal'},adminToken);
  await api('/stops','POST',{route:route._id,stopName:'Start',latitude:31.418,longitude:73.079,stopOrder:1},adminToken);
  await api('/stops','POST',{route:route._id,stopName:'Terminal',latitude:31.420,longitude:73.083,stopOrder:2},adminToken);
  const road=[[31.418,73.079],[31.418,73.083],[31.420,73.083]];
  await Route.updateOne({_id:route._id},{$set:{geometry:{outbound:road,return:[...road].reverse()},geometryStatus:'ready'}});
  const password=crypto.randomBytes(20).toString('hex');
  const driver=await api('/admin/drivers','POST',{name:'Browser QA Driver',email:'browser-driver@qa.example',password},adminToken);
  const bus=await api('/buses','POST',{busNumber:'QA-BROWSER',route:route._id,driver:driver._id},adminToken);
  const driverToken=(await api('/auth/login','POST',{email:driver.email,password})).token;
  record('Admin creates route, ordered stops, driver, assigned bus through real APIs');
  browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_PATH}:{})});
  const passenger=await pageFor(null,'/live-map');
  const admin=await pageFor(adminToken,'/admin/dashboard');
  const operator=await pageFor(driverToken,'/driver/dashboard',true);
  await operator.page.getByRole('button',{name:'Start Shift',exact:true}).first().click();
  await operator.page.locator('dialog').getByRole('button',{name:'Start Shift',exact:true}).click();
  await until(async()=>Boolean(await Shift.exists({bus:bus._id,status:'active'})), 'Shift did not start');
  await operator.context.setGeolocation({latitude:31.418,longitude:73.079,accuracy:10});
  await until(async()=>Boolean((await Bus.findById(bus._id)).lastLocationUpdate),'Driver did not submit a GPS fix',20000);
  record('Driver confirms Start Shift in browser; HTML5 Geolocation sends accepted GPS');
  await until(async()=>await marker(passenger.page).count()===1 && await marker(admin.page).count()===1,'Active bus missing from passenger or admin map');
  record('Real Socket.IO update displays passenger and administrator Leaflet markers');
  const previous=await marker(admin.page).evaluate(el=>el.style.transform);
  const passengerBefore=await marker(passenger.page).evaluate(el=>el.style.transform);
  await operator.context.setGeolocation({latitude:31.418,longitude:73.081,accuracy:10});
  await until(async()=>(await Bus.findById(bus._id)).currentLocation.longitude===73.081,'Five-second GPS update missing',20000);
  await until(async()=>(await marker(admin.page).evaluate(el=>el.style.transform))!==previous,'Admin marker did not move');
  await until(async()=>(await marker(passenger.page).evaluate(el=>el.style.transform))!==passengerBefore,'Passenger marker did not move');
  record('Passenger marker moves after the subsequent accepted GPS update');
  const details=await api('/buses/'+bus._id+'/eta'); assert.ok(details.etaMinutes>0); record('Subsequent browser GPS is saved; administrator marker moves and route ETA is available');
  await passenger.page.screenshot({path:path.join(out,'passenger-live.png'),fullPage:true});
  await admin.page.screenshot({path:path.join(out,'admin-live.png'),fullPage:true});
  await operator.context.setGeolocation({latitude:31.420,longitude:73.083,accuracy:10});
  await until(async()=>(await Bus.findById(bus._id)).direction==='return','Terminal did not switch return',20000);
  record('Emulated terminal arrival switches bus and active shift to return');
  await operator.page.getByRole('button',{name:'End Shift',exact:true}).first().click();
  await operator.page.locator('dialog').getByRole('button',{name:'End Shift',exact:true}).click();
  await until(async()=>await marker(passenger.page).count()===0 && await marker(admin.page).count()===0,'Idle bus remains on live maps');
  assert.equal((await Bus.findById(bus._id)).status,'idle');record('Driver confirms End Shift; both live maps remove bus without reload');
  await operator.page.goto('http://127.0.0.1:3000/driver/tracking');
  await operator.page.locator('.leaflet-container').waitFor();record('Driver live tracking map remains accessible');
  await operator.page.screenshot({path:path.join(out,'driver-tracking.png'),fullPage:true});
  await passenger.page.goto('http://127.0.0.1:3000/routes');
  await passenger.page.getByText('QA-01 · QA Browser Route',{exact:true}).waitFor();record('Public route listing includes route number without authentication');
  await operator.page.goto('http://127.0.0.1:3000/admin/dashboard');
  await operator.page.getByText("You don't have permission to access this page.",{exact:true}).waitFor();record('Frontend denies administrator workspace to driver role');
  for(const url of ['/booking','/my-trips','/safety','/reports','/admin/reports','/admin/alerts','/driver/seats','/settings/data-saver']){
    const result=await passenger.page.goto('http://127.0.0.1:3000'+url);assert.equal(result.status(),404,url);
  }record('Removed Phase 2 frontend URLs return 404');
  assert.deepEqual(evidence.pageErrors,[]);record('No uncaught browser page errors');
})().catch(error=>{evidence.error=error.stack;console.error(error);process.exitCode=1;}).finally(async()=>{
  if(evidence.error)for(let i=0;i<pages.length;i++){await pages[i].screenshot({path:path.join(out,`failure-${i}.png`),fullPage:true}).catch(()=>{}); evidence[`failurePage${i}`]=await pages[i].locator("body").innerText().catch(()=>"");}
  if(browser)await browser.close();
  if(server.listening){server.closeAllConnections();await new Promise(resolve=>io.close(resolve));}
  if(mongoose.connection.readyState===1){assert.equal(mongoose.connection.name,dbName);await mongoose.connection.dropDatabase();}
  await mongoose.disconnect();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(evidence,null,2));
});

