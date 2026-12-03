/* Browser regression: save/reopen an edited project using the real page controls. */
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const http=require('node:http');
const {chromium}=require('playwright');

(async()=>{
 const html=await fs.readFile(__dirname+'/index.html');
 const server=http.createServer((_req,res)=>{res.writeHead(200,{'content-type':'text/html; charset=utf-8'});res.end(html);});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
  browser=await chromium.launch({headless:true});
  const page=await browser.newPage({acceptDownloads:true});
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await page.waitForFunction(()=>document.querySelector('#outerCount')?.textContent==='2',null,{timeout:30000});
  async function downloadJson(selector){
   const pending=page.waitForEvent('download',{timeout:15000});
   await page.locator(selector).click();
   const file=await pending.catch(async err=>{throw Error(selector+' did not download: '+await page.locator('#projectStatus').textContent()+'; '+await page.locator('#status').textContent(),{cause:err});});
   return JSON.parse(await fs.readFile(await file.path(),'utf8'));
  }
  async function openProject(project){
   const before=await page.locator('#projectStatus').textContent();
   const beforeName=await page.locator('#filename').textContent();
   await page.locator('#projectFile').setInputFiles({name:'project.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
   await page.waitForFunction(({before,beforeName})=>document.querySelector('#projectStatus')?.textContent!==before||document.querySelector('#filename')?.textContent!==beforeName,{before,beforeName},{timeout:30000});
   await page.waitForFunction(name=>{const status=document.querySelector('#projectStatus')?.textContent||'',filename=document.querySelector('#filename')?.textContent||'';return status.startsWith('无法打开工程')||status.startsWith('原图与设置已恢复')||status.startsWith('工程已恢复')&&filename.includes(name);},project.imageName,{timeout:30000});
   return page.locator('#projectStatus').textContent();
  }
  await page.locator('#codeKind').selectOption('step');
  await page.locator('#stepThickness').fill('0.07');
  await page.locator('#codeBuild').click();
  assert((await page.locator('#codeText').inputValue()).includes('THICKNESS_MM = 0.07'),'STEP must use entered thickness');
  await page.locator('#dimensionStep').selectOption('0.0001');
  await page.locator('#reference').selectOption('pattern');
  await page.waitForFunction(()=>document.querySelector('#export')?.getAttribute('aria-disabled')==='false',null,{timeout:30000});
  await page.locator('#width').fill('24');
  const saved=await downloadJson('#projectSave');
  assert.equal(saved.loops.length,3);
  await page.reload();
  await page.waitForFunction(()=>document.querySelector('#outerCount')?.textContent==='2');
  assert((await openProject(saved)).startsWith('工程已恢复'));
  assert.equal(await page.locator('#codeKind').inputValue(),'step');
  assert.equal(await page.locator('#stepThickness').inputValue(),'0.07');
  assert.equal(await page.locator('#dimensionStep').inputValue(),'0.0001');
  assert.equal(await page.locator('#width').getAttribute('step'),'0.0001');
  assert.equal(await page.locator('#width').inputValue(),'24');
  assert(await page.locator('#stepThicknessSetting').isVisible());
  assert(!(await page.locator('#codeGridSetting').isVisible()));
  const edited=structuredClone(saved);
  edited.imageName='edited_island';
  const island=edited.loops.find(l=>!l.hole&&Math.max(...l.points.map(p=>p[0]))<300);
  assert(island,'test image contains an independent metal island');
  island.points.forEach(p=>p[0]+=2);
  assert((await openProject(edited)).startsWith('工程已恢复'));
  assert.deepEqual((await downloadJson('#projectSave')).loops,edited.loops);
  const report=await downloadJson('#report');
  assert.equal(report.size_mm[0],24);
  assert.equal(report.outer_contours,2);
  assert.equal(report.hole_contours,1);
  const prior=await page.locator('#dimensions').textContent();
  const invalid=structuredClone(edited);invalid.settings.file='overwrite';
  assert((await openProject(invalid)).startsWith('无法打开工程'));
  assert.equal(await page.locator('#dimensions').textContent(),prior,'invalid file must not change the current design');
  console.log('Browser project save/open, edited island, settings, STEP thickness, and invalid import passed');
 }finally{
  if(browser)await browser.close();
  await new Promise(resolve=>server.close(resolve));
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
