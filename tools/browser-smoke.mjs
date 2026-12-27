import {chromium} from "@playwright/test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {fileURLToPath} from "node:url";
const dist=fileURLToPath(new URL("../dist/",import.meta.url));
const mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".png":"image/png",".svg":"image/svg+xml"};
const server=createServer(async(req,res)=>{
 try{const url=new URL(req.url,"http://localhost"),path=resolve(dist,"."+decodeURIComponent(url.pathname==="/"?"/index.html":url.pathname));if(!path.startsWith(dist)){res.writeHead(403).end();return;}const bytes=await readFile(path);res.writeHead(200,{"Content-Type":mime[extname(path)]??"application/octet-stream","X-Content-Type-Options":"nosniff"}).end(bytes)}catch{res.writeHead(404).end()}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const url="http://127.0.0.1:"+server.address().port;
const alternative=process.env.CHROMIUM_PACKAGE? (await import(process.env.CHROMIUM_PACKAGE)).default:null;
const options=alternative?{executablePath:await alternative.executablePath(),args:alternative.args,headless:true}:{headless:true};
let browser;
try {
 browser=await chromium.launch(options);
 const page=await browser.newPage({viewport:{width:1440,height:1050},deviceScaleFactor:1});
 page.setDefaultTimeout(60000);const errors=[];page.on("pageerror",e=>{errors.push(String(e));console.log("Page error:",e.stack)});page.on("console",msg=>{if(msg.type()==="error")errors.push(msg.text());if(msg.type()==="warning")console.log("Browser warning:",msg.text().slice(0,400));});
 await page.goto(url);await page.locator("h1").filter({hasText:"See the signal."}).waitFor({timeout:120000});
 await page.locator('canvas').first().waitFor({timeout:120000});
 await page.waitForTimeout(1500);
 const hasCanvas=await page.locator("canvas").count();
 console.log("3D canvas:",hasCanvas>0);
 assert.ok(hasCanvas>0,"Actual WebGL 3D scene required for desktop smoke");
 if(process.env.CAPTURE_WEBGL==="1"){try{await page.screenshot({path:process.env.PREVIEW_PATH??"preview.png",timeout:30000,animations:"disabled"});console.log("3D screenshot saved")}catch(e){console.log("Optional 3D screenshot failed:",e.message)}}
 await page.getByLabel("Scenario",{exact:true}).selectOption("queue");console.log("Scenario changed");
 await page.getByLabel("Detector",{exact:true}).selectOption("MAD");
 await page.getByLabel("Inspect component").selectOption("queue");
 assert.equal(await page.locator(".inspector h3").innerText(),"queue");
 await page.getByRole("button",{name:"Ribbon",exact:true}).click();
 await page.waitForTimeout(1000);
 if(process.env.RIBBON_PREVIEW){try{await page.screenshot({path:process.env.RIBBON_PREVIEW,timeout:30000,animations:"disabled"});console.log("Ribbon screenshot saved")}catch(e){console.log("Optional ribbon screenshot failed:",e.message)}}
 // The draggable plane is centered at approximately the scene target at 1×.
 const before=Number(await page.locator("#threshold").inputValue());
 const rect=await page.locator("canvas").boundingBox();
 assert.ok(rect);
 await page.mouse.move(rect.x+rect.width*.55,rect.y+rect.height*.52);
 await page.mouse.down();await page.mouse.move(rect.x+rect.width*.55,rect.y+rect.height*.52-45,{steps:6});await page.mouse.up();
 const after=Number(await page.locator("#threshold").inputValue());
 assert.ok(after>before,"Dragging the copper threshold plane should increase sensitivity multiplier");
 console.log("3D threshold plane drag passed:",before,"→",after);
 await page.locator("#threshold").fill("1.75");console.log("Threshold changed");
 assert.equal(await page.locator("#threshold").inputValue(),"1.75");
 assert.match(await page.locator(".sensitivity strong").innerText(),/1.75/);
 await page.locator("#time").fill("220");
 await page.getByRole("button",{name:"Play timeline"}).click();
 await page.waitForTimeout(800);
 await page.getByRole("button",{name:"Pause playback"}).click();console.log("Playback tested");
 assert.notEqual(await page.locator("#time").inputValue(),"220");
 await page.getByRole("button",{name:"Stack",exact:true}).click();
 await page.waitForTimeout(500);
 assert.match(await page.locator(".workbench-head h3").innerText(),/stack/i);
 await page.getByRole("button",{name:"Reset view"}).click();
 await page.getByRole("button",{name:"Lite off"}).click();
 assert.equal(await page.locator(".fallback").count(),1);
 console.log("Lite mode active");
 await page.getByRole("button",{name:"Topology",exact:true}).click();
 if(process.env.CAPTURE_LITE==="1"){await page.screenshot({path:process.env.PREVIEW_PATH??"preview.png",timeout:60000,animations:"disabled"});}
 await page.locator(".fallback [aria-label=queue]").click();
 assert.equal(await page.locator(".inspector h3").innerText(),"queue");
 await page.locator("#benchmarks").scrollIntoViewIfNeeded();
 assert.equal(await page.locator("#benchmarks .table-panel tbody tr").count(),4);
 await page.locator("#sql").scrollIntoViewIfNeeded();
 await page.getByRole("button",{name:"benchmark.sql",exact:true}).click();
 assert.match(await page.locator("#sql pre").innerText(),/SELECT/i);
 const d=page.waitForEvent("download");await page.getByRole("button",{name:"Export audit"}).click();assert.equal((await d).suggestedFilename(),"infrapulse-audit.json");
 assert.deepEqual(errors,[]);
 const mobile=await browser.newPage({viewport:{width:390,height:844},reducedMotion:"reduce"});const mobileErrors=[];mobile.on("pageerror",e=>mobileErrors.push(String(e)));
 await mobile.goto(url);await mobile.locator(".fallback").waitFor({timeout:90000});assert.equal(await mobile.getByRole("button",{name:"Lite on"}).count(),1);
 assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"Mobile overflow");
 await mobile.getByLabel("Scenario",{exact:true}).selectOption("memory");assert.equal(await mobile.locator(".inspector h3").innerText(),"email");
 assert.deepEqual(mobileErrors,[]);
 console.log("PASS: desktop WebGL, scenario/detector/service, threshold, playback, mode, reset, lite, SQL, download, mobile reduced-motion; zero page/console errors.");
 await mobile.close();await page.close();
 // Negative-path data corruption must block rendering.
 const bad=await browser.newPage();
 await bad.route("**/exports/quality_report.json",route=>route.fulfill({contentType:"application/json",body:"{}"}));
 await bad.goto(url);await bad.getByRole("heading",{name:"Export verification failed"}).waitFor({timeout:60000});
 console.log("PASS: SHA-256 tamper test");
 await bad.close();
}finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
