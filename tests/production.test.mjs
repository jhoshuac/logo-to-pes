import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {newProject,makeObject,rectangle} from '../v2/model.mjs';
import {createCompiler} from '../v2/digitizer.mjs';
import {inspect,exportPES} from '../v2/quality.mjs';
import {variant,routeObjects,removeCovered,fitProject,regionStats} from '../v2/smart.mjs';
import {costEstimate,calibrationProject,calibratedSettings,CALIBRATION} from '../v2/production.mjs';
const E=createRequire(import.meta.url)('../src/engine.js'),compile=createCompiler(E);
const p=newProject(),obj=(id,x,y,color)=>makeObject('shape',{paths:[rectangle(20,15)]},{id,color,transform:{x,y},settings:{mode:'fill'}});
p.objects=[obj('a',10,10,0x123456),obj('b',20,12,0x345678),obj('c',55,60,0x123456)];
assert.ok(regionStats(p.objects[0]).area>0);
for(const level of ['economy','balanced','detail'])assert.ok(inspect(compile(variant(p,level)),E).ok);
assert.ok(routeObjects(p).objects.findIndex(o=>o.id==='a')<routeObjects(p).objects.findIndex(o=>o.id==='b'));
assert.equal(removeCovered(p).objects[0].kind,'mask');assert.equal(p.objects[0].kind,'shape');
const outside=newProject();outside.objects=[obj('x',90,90,0x123456)];assert.ok(inspect(compile(fitProject(outside)),E).ok);
for(const pattern of ['radial','spiral','motif','gradient']){const q=newProject();q.objects=[obj(pattern,25,25,0x123456)];q.objects[0].settings.pattern=pattern;assert.ok(inspect(compile(q),E).ok,pattern);}
for(const kind of CALIBRATION){const q=calibrationProject(kind);const c=compile(q);assert.ok(inspect(c,E).ok,kind+JSON.stringify(inspect(c,E)));assert.ok(exportPES(c,E,q.name).length>500);}
assert.equal(costEstimate({stitches:6000,rate:600,hourly:60000,materials:5000,setup:0,margin:50}).price,30000);
assert.equal(calibratedSettings({spacing:.35,pull:.2,nominalWidth:20,measuredWidth:19.8}).pull.toFixed(2),'0.30');
console.log('Smart variants, routing, overlap, decorative patterns, cost and five calibration samplers passed');

const letters=newProject();letters.objects=[makeObject('text',{text:'Ruth niño',height:5,style:'single',baseline:[[0,0],[40,0],[50,8]]},{id:'letters',transform:{x:10,y:20}})];assert.ok(inspect(compile(letters),E).ok);
