const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
(async()=>{
 const browser=await chromium.launchPersistentContext(path.resolve(__dirname, "../output/phase1/pwa-browser-profile"), {headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_PATH}:{})});
 try{
 const page=await browser.newPage();
 await page.addInitScript(()=>localStorage.setItem('smart-safar-theme-v1','blue'));
 await page.goto('http://127.0.0.1:3001/live-map',{waitUntil:'networkidle'});
 const sw=await page.evaluate(async()=>{const registration=await navigator.serviceWorker.ready;return {scope:registration.scope,active:registration.active?.state,script:registration.active?.scriptURL};});
 assert.equal(sw.active,'activated');
 const session=await page.context().newCDPSession(page);
 const result=await session.send('Page.getAppManifest');assert.deepEqual(result.errors,[]);
 const manifest=JSON.parse(result.data);assert.equal(manifest.start_url,'/live-map');assert.equal(manifest.display,'standalone');
 for(const icon of manifest.icons){const response=await page.request.get(new URL(icon.src,'http://127.0.0.1:3001').href);assert.equal(response.status(),200);}
 const install=await session.send('Page.getInstallabilityErrors');
 assert.deepEqual(install.installabilityErrors,[]);
 const caches=await page.evaluate(()=>window.caches.keys());assert.deepEqual(caches,[]);
 assert.equal(await page.locator('footer').count(),0);
 const evidence={kind:'Production build on loopback secure context; headless Chromium, not physical installation',serviceWorker:sw,startUrl:manifest.start_url,display:manifest.display,icons:manifest.icons,installabilityErrors:install.installabilityErrors,caches,marketingFooter:false};
 const out=path.resolve(__dirname,'../output/phase1');fs.writeFileSync(path.join(out,'pwa.json'),JSON.stringify(evidence,null,2));
 await page.screenshot({path:path.join(out,'production-pwa.png'),fullPage:true});console.log(JSON.stringify(evidence));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

