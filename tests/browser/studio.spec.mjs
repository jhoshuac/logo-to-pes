import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
 test('Studio and Quick initialize without module errors',async({page})=>{const errors=[];page.on('pageerror',e=>errors.push(e.message));for(const path of ['/v2/','/v2/quick/']){await page.goto(path);await expect(page.locator('html')).toHaveAttribute('data-app-ready','true',{timeout:10000});await expect(page.locator('#startupError')).toBeHidden();}expect(errors).toEqual([]);});
test('blank, shape, compile, PES export, out-of-field guard',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/v2/');
 await expect(page.locator('#layers button')).toHaveCount(0);
 await expect(page.locator('#export')).toBeDisabled();
 await page.locator('#rect').click();
 await page.locator('#createForm button[type=submit]').click();
 await expect(page.locator('#layers button')).toHaveCount(1);
 await page.locator('#compile').click();
 await expect(page.locator('#export')).toBeEnabled({timeout:30000});
 await expect(page.locator('#quality')).toContainText('Digital validation passed');
 const dl=page.waitForEvent('download');await page.locator('#export').click();
 const pes=await dl;expect(pes.suggestedFilename()).toBe('design.pes');
 const bytes=await readFile(await pes.path());expect(bytes.subarray(0,8).toString()).toBe('#PES0001');
 await page.locator('#x').fill('95');await page.locator('#properties button[type=submit]').click();
 await expect(page.locator('#x')).toHaveValue('95');
 await expect(page.locator('#export')).toBeDisabled();
 await page.locator('#compile').click();await expect(page.locator('#quality')).toContainText('Export blocked',{timeout:30000});
 await expect(page.locator('#export')).toBeDisabled();
 expect(errors).toEqual([]);
});
test('project save and reopen; undo, duplicate and Spanish',async({page})=>{
 await page.goto('/v2/');await page.locator('#ellipse').click();await page.locator('#createForm button[type=submit]').click();
 await page.locator('#name').fill('Logo object');await page.locator('#properties button[type=submit]').click();
 await expect(page.locator('#layers')).toContainText('Logo object');
 await page.locator('#duplicate').click();await expect(page.locator('#layers button')).toHaveCount(2);
 await page.locator('#undo').click();await expect(page.locator('#layers button')).toHaveCount(1);
 const dl=page.waitForEvent('download');await page.locator('#save').click();const project=await dl;const bytes=await readFile(await project.path());
 await page.reload();await expect(page.locator('#layers button')).toHaveCount(0);
 await page.locator('#projectFile').setInputFiles({name:'design.embproj',mimeType:'application/json',buffer:bytes});
 await expect(page.locator('#layers')).toContainText('Logo object');
 await page.locator('#lang').click();await expect(page.locator('#compile')).toHaveText('Crear puntadas');
 await page.locator('#compile').click();await expect(page.locator('#export')).toBeEnabled({timeout:30000});
});
test('unsafe SVG rejected and simple SVG geometry imports',async({page})=>{
 await page.goto('/v2/');await page.locator('#svgFile').setInputFiles({name:'bad.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')});
 await expect(page.locator('#hint')).toContainText('Could not complete');
 await page.locator('#svgFile').setInputFiles({name:'good.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M10 10 L30 20 L50 10"/></svg>')});
 await expect(page.locator('#layers button')).toHaveCount(1);await page.locator('#compile').click();
 await expect(page.locator('#export')).toBeEnabled({timeout:30000});
});

test('guided satin and persistent needle editing',async({page})=>{
 await page.goto('/v2/');await page.locator('#guided').click();const cv=page.locator('#canvas'),r=await cv.boundingBox();
 const point=async(x,y)=>cv.click({position:{x:r.width*x/100,y:r.height*y/100}});
 await point(20,20);await point(40,20);await page.locator('#finishPath').click();await point(20,24);await point(40,25);await page.locator('#finishPath').click();
 await expect(page.locator('#layers button')).toHaveCount(1);await page.locator('#compile').click();await expect(page.locator('#export')).toBeEnabled({timeout:30000});
 await page.locator('#freeze').click();await expect(page.locator('#needlePanel')).toBeVisible();await expect(page.locator('#export')).toBeDisabled();
 await page.locator('#compile').click();await expect(page.locator('#export')).toBeEnabled({timeout:30000});
});
test('filled SVG shape and editable applique',async({page})=>{
 await page.goto('/v2/');await page.locator('#svgFile').setInputFiles({name:'shape.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="10" y="10" width="35" height="30" fill="#e0a020"/></svg>')});
 await expect(page.locator('#layers button')).toHaveCount(1);page.once('dialog',d=>d.accept('2'));await page.locator('#asApplique').click();await page.locator('#compile').click();await expect(page.locator('#export')).toBeEnabled({timeout:30000});
});

test('production center calculator and sampler download',async({page})=>{
 await page.goto('/v2/production/');await page.locator('#stitches').fill('6000');await page.locator('#rate').fill('600');await page.locator('#hourly').fill('60.30');await page.locator('#materials').fill('5.25');await page.locator('#setup').fill('0');await page.locator('#changes').fill('0');await page.locator('#margin').fill('50');await expect(page.locator('#costResult')).toContainText('15.30 USD');await expect(page.locator('#costResult')).toContainText('30.60 USD');
 const quoteDL=page.waitForEvent('download');await page.locator('#saveQuote').click();const quote=await quoteDL;expect(quote.suggestedFilename()).toBe('embroidery-cost.txt');expect(await readFile(await quote.path(),'utf8')).toContain('30.60 USD');
 const dl=page.waitForEvent('download');await page.locator('#samplerDownload').click();expect((await dl).suggestedFilename()).toBe('calibration-density.zip');
 await page.locator('#language').click();await expect(page.locator('#saveQuote')).toHaveText('Descargar informe de costos');await expect(page.locator('#costResult')).toContainText('30,60 USD');
});
test('smart variation comparison and reversible corrections',async({page})=>{
 await page.goto('/v2/');await page.locator('#rect').click();await page.locator('#createForm button[type=submit]').click();
 await page.locator('summary[data-t=smart]').click();await page.locator('#variants').click();await expect(page.locator('#reviewDialog .variantCard')).toHaveCount(3,{timeout:30000});
 await page.locator('#reviewDialog .variantCard button').first().click();await expect(page.locator('#reviewDialog')).not.toBeVisible();
 await page.locator('#compile').click();await expect(page.locator('#export')).toBeEnabled({timeout:30000});
});

test('quick converter builds three variants from local bitmap',async({page})=>{
 await page.goto('/v2/quick/');const data=await page.evaluate(()=>{const cv=document.createElement('canvas');cv.width=cv.height=96;const ctx=cv.getContext('2d');ctx.fillStyle='#203e75';ctx.fillRect(16,16,64,64);return cv.toDataURL('image/png').split(',')[1];});
 await page.locator('#artwork').setInputFiles({name:'logo.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')});await page.locator('#compare').click();
 await expect(page.locator('#results .card')).toHaveCount(3,{timeout:30000});
 const buttons=page.locator('#results .card button.primary');
 for(let i=0;i<3;i++)await expect(buttons.nth(i)).toBeEnabled();
 const dl=page.waitForEvent('download');await buttons.first().click();const economy=await dl;expect(economy.suggestedFilename()).toBe('economy.pes');
 await expect(buttons.nth(1)).toBeEnabled();
 const dl2=page.waitForEvent('download');await buttons.nth(1).click();expect((await dl2).suggestedFilename()).toBe('balanced.pes');
 for(let i=0;i<3;i++)await expect(buttons.nth(i)).toBeEnabled();
});

test('background editor preserves enclosed white and restores erased pixels',async({page})=>{
 await page.goto('/v2/quick/');const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=100;const x=c.getContext('2d');x.fillStyle='#f6f6f6';x.fillRect(0,0,100,100);x.fillStyle='#000';x.fillRect(20,20,60,60);x.fillStyle='#fff';x.fillRect(24,24,52,52);return c.toDataURL('image/png').split(',')[1];});
 await page.locator('#artwork').setInputFiles({name:'white-logo.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});await page.locator('#editBackground').click();await expect(page.locator('#backgroundEditor')).toBeVisible();
 const pixel=(x,y)=>page.locator('#bgPreview').evaluate((c,p)=>Array.from(c.getContext('2d').getImageData(...p,1,1).data),[x,y]);
 expect((await pixel(0,0))[3]).toBe(0);expect(await pixel(50,50)).toEqual([255,255,255,255]);
 await page.locator('#bgModeerase').click();const cv=page.locator('#bgPreview'),b=await cv.boundingBox();await cv.click({position:{x:b.width/2,y:b.height/2}});expect((await pixel(50,50))[3]).toBe(0);
 await page.locator('#bgModekeep').click();await cv.click({position:{x:b.width/2,y:b.height/2}});expect((await pixel(50,50))[3]).toBe(255);
 await page.locator('#bgUse').click();await expect(page.locator('#backgroundEditor')).toHaveCount(0);await expect(page.locator('#restoreOriginal')).toBeEnabled();
 const alpha=await page.locator('#source').evaluate(async im=>{await im.decode();const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;const x=c.getContext('2d');x.drawImage(im,0,0);return [x.getImageData(0,0,1,1).data[3],x.getImageData(50,50,1,1).data[3]];});expect(alpha).toEqual([0,255]);
 await page.locator('#compare').click();await expect(page.locator('#results .card')).toHaveCount(3,{timeout:30000});
});

test('high fidelity bitmap import retains dark diagonal lines and white regions',async({page})=>{
 await page.goto('/v2/');const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=640;c.height=480;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(80,80,480,320);x.strokeStyle='#101010';x.lineWidth=3;x.strokeRect(80,80,480,320);x.beginPath();x.moveTo(110,110);x.lineTo(530,370);x.stroke();return c.toDataURL('image/png').split(',')[1];});
 await page.locator('#imageFile').setInputFiles({name:'outline.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});await expect(page.locator('#backgroundEditor')).toBeVisible();await page.locator('#bgOriginalUse').click();await expect(page.locator('#layers button').first()).toBeVisible({timeout:30000});
 const dl=page.waitForEvent('download');await page.locator('#save').click();const project=JSON.parse(await readFile(await (await dl).path(),'utf8'));expect(project.objects.some(o=>o.settings.preserveLines&&o.geometry.w>320)).toBeTruthy();expect(project.objects.some(o=>o.color>0xe0e0e0)).toBeTruthy();
});

test('import groups resize together, undo, and individual region editing',async({page})=>{
 await page.goto('/v2/');const data=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=120;const x=c.getContext('2d');x.fillStyle='#ed2222';x.fillRect(10,10,45,90);x.fillStyle='#2222ed';x.fillRect(65,10,45,90);return c.toDataURL('image/png').split(',')[1];});
 await page.locator('#imageFile').setInputFiles({name:'two-colors.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')});await page.locator('#bgOriginalUse').click();await expect(page.locator('#layers button')).toHaveCount(2,{timeout:30000});
 const save=async()=>{const dl=page.waitForEvent('download');await page.locator('#save').click();return JSON.parse(await readFile(await (await dl).path(),'utf8'));};
 const before=await save();expect(before.objects[0].group).toBeTruthy();expect(before.objects[0].group).toBe(before.objects[1].group);
 const w=Number(await page.locator('#selectionW').inputValue());await page.locator('#selectionW').fill(String(w*.7));await page.locator('#applySize').click();const after=await save();for(const o of after.objects)expect(o.transform.scale).toBeCloseTo(.7,2);expect(after.objects[1].transform.x-after.objects[0].transform.x).toBeCloseTo((before.objects[1].transform.x-before.objects[0].transform.x)*.7,1);
 await page.locator('#undo').click();const restored=await save();expect(restored.objects.map(o=>o.transform)).toEqual(before.objects.map(o=>o.transform));
 await page.locator('#individual').check();await page.locator('#layers button').first().click();await page.locator('#smaller').click();const one=await save();expect(one.objects[0].transform.scale).toBeCloseTo(.9);expect(one.objects[1].transform.scale).toBe(1);
});
test('freehand pencil and brush create editable objects',async({page})=>{
 await page.goto('/v2/');await expect(page.locator('html')).toHaveAttribute('data-app-ready','true');const cv=page.locator('#canvas');
 for(const [i,id] of ['pencil','brush'].entries()){await page.locator('#'+id).click();await expect(page.locator('#'+id)).toHaveAttribute('aria-pressed','true');await cv.scrollIntoViewIfNeeded();await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const b=await cv.boundingBox();await page.mouse.move(b.x+b.width*.25,b.y+b.height*.3);await page.mouse.down();await page.mouse.move(b.x+b.width*.5,b.y+b.height*.5,{steps:12});await page.mouse.up();await expect(page.locator('#layers button')).toHaveCount(i+1);}
 await expect(page.locator('#layers button')).toHaveCount(2);const dl=page.waitForEvent('download');await page.locator('#save').click();const p=JSON.parse(await readFile(await (await dl).path(),'utf8'));expect(p.objects.map(o=>o.kind)).toEqual(['path','mask']);
});

test('group duplicate and delete preserve entire artwork',async({page})=>{
 await page.goto('/v2/');for(const id of ['rect','ellipse']){await page.locator('#'+id).click();await page.locator('#createForm button[type=submit]').click();}
 await page.locator('#selectAll').click();await page.locator('#group').click();await page.locator('#duplicate').click();await expect(page.locator('#layers button')).toHaveCount(4);await page.locator('#remove').click();await expect(page.locator('#layers button')).toHaveCount(2);await page.locator('#undo').click();await expect(page.locator('#layers button')).toHaveCount(4);
});

test('SA431 hoop selection, field guard, fit and fine satin project settings',async({page})=>{await page.goto('/v2/');await page.locator('#hoop').selectOption('60x20');await expect(page.locator('#hoopDimensions')).toContainText('60 × 20 mm');await page.locator('#rect').click();await page.locator('#createForm button[type=submit]').click();await page.locator('#compile').click();await expect(page.locator('#compile')).toBeEnabled({timeout:30000});await expect(page.locator('#export')).toBeDisabled();await page.locator('#fitHoop').click();await page.locator('#reviewCards button').click();await page.locator('#satinMax').fill('1.5');await page.locator('#fineSatin').check();await page.locator('#properties button[type=submit]').click();await page.locator('#compile').click();await expect(page.locator('#export')).toBeEnabled({timeout:30000});const dl=page.waitForEvent('download');await page.locator('#save').click();const p=JSON.parse(await readFile(await (await dl).path(),'utf8'));expect(p.hoop).toBe('60x20');expect(p.objects[0].settings.satinMax).toBe(1.5);expect(p.objects[0].settings.fineSatin).toBe(true);});

test('startup failure exposes diagnostic and app-only recovery link',async({page})=>{await page.route('**/v2/render.mjs?v=14',r=>r.abort());await page.goto('/v2/');await expect(page.locator('#startupError')).toBeVisible();await expect(page.locator('#startupDetails')).not.toHaveText('');await page.locator('#startupError a[href*="recover"]').click();await expect(page.locator('#repair')).toBeVisible();await page.unroute('**/v2/render.mjs?v=14');await page.locator('#repair').click();await expect(page.locator('html')).toHaveAttribute('data-app-ready','true',{timeout:15000});});
