import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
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
