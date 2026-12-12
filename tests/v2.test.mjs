import {fitProject} from '../v2/smart.mjs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {newProject,makeObject,validateProject,encodeProject,decodeProject,rectangle,ellipse,encodeMask,decodeMask,history,clone} from '../v2/model.mjs';
import {polygonRaster} from '../v2/geometry.mjs';
import {createCompiler} from '../v2/digitizer.mjs';
import {inspect,exportPES} from '../v2/quality.mjs';
const E=createRequire(import.meta.url)('../src/engine.js'),compile=createCompiler(E);
const obj=(kind,g,id,settings={},transform={x:15,y:15})=>makeObject(kind,g,{id,name:id,settings,transform});
const p=newProject();p.objects.push(obj('shape',{paths:[rectangle(20,15),rectangle(6,5).map(([x,y])=>[x+5,y+5])]},'hole',{mode:'fill'}),obj('path',{paths:[[[0,0],[10,4],[12,9]]]},'bean',{mode:'bean'},{x:50,y:20}));
assert.deepEqual(decodeProject(encodeProject(p)),p);assert.throws(()=>validateProject({...p,objects:[p.objects[0],p.objects[0]]}));
const hist=history(p);hist.set({...p,name:'Changed'});assert.equal(hist.undo().name,p.name);assert.equal(hist.redo().name,'Changed');
const raster=polygonRaster(p.objects[0].geometry.paths);const sample=(x,y)=>raster.labels[Math.floor((y-raster.oy)/raster.mmpx)*raster.W+Math.floor((x-raster.ox)/raster.mmpx)];assert.equal(sample(2,2),0);assert.equal(sample(7,7),-1);
assert.deepEqual([...decodeMask({w:5,h:1,runs:encodeMask(Uint8Array.from([0,1,1,0,1]))})],[0,1,1,0,1]);
const r=compile(p);assert.ok(inspect(r,E).ok);assert.ok(E.readPES(exportPES(r,E,p.name)).stitches>0);
const outside=clone(p);outside.objects[0].transform.x=95;assert.ok(inspect(compile(outside),E).errors.includes('field'));assert.throws(()=>exportPES(compile(outside),E,'bad'));
const target=process.env.PES_FIXTURES;if(target)mkdirSync(target,{recursive:true});
for(let k=0;k<50;k++){const q=newProject();q.name='fixture-'+k;let o;
 if(k%5===0)o=obj('shape',{paths:[rectangle(5+k%12,6+k%9)]},q.name,{mode:'fill',angle:k*7%180,pattern:['normal','brick','diamond'][k%3]});
 else if(k%5===1)o=obj('shape',{paths:[ellipse(8+k%9,5+k%7)]},q.name,{mode:'auto'});
 else if(k%5===2)o=obj('path',{paths:[[[0,0],[4,k%6],[8,0],[12,5]]]},q.name,{mode:k%2?'bean':'running'});
 else if(k%5===3)o=obj('text',{text:'A'+k,height:5+k%5,style:'bean'},q.name);
 else o=obj('applique',{width:12+k%6,height:10+k%4,border:2},q.name);
 q.objects.push(o);const r=compile(q),quality=inspect(r,E);assert.ok(quality.ok,q.name+': '+quality.errors.join(','));const bytes=exportPES(r,E,q.name);assert.ok(bytes.length>500);if(target)writeFileSync(target+'/'+q.name+'.pes',bytes);}
console.log('50 synthetic design fixtures + model, geometry and export safety tests passed');

const small=newProject();small.hoop='60x20';small.objects=[obj('shape',{paths:[rectangle(35,1.2)]},'fine-satin',{satinMax:1.5,fineSatin:true},{x:30,y:49})];assert.equal(decodeProject(encodeProject(small)).hoop,'60x20');const smallResult=compile(small);assert.ok(inspect(smallResult,E).ok);assert.ok(smallResult.result.cmds.some(c=>c[2]===E.STITCH&&c[3]==='satin'));assert.ok(exportPES(smallResult,E,'small').length>500);small.objects[0].transform.y=25;assert.ok(inspect(compile(small),E).errors.includes('field'));assert.throws(()=>exportPES(compile(small),E,'bad'));assert.ok(inspect(compile(fitProject(small,1.5)),E).ok);assert.throws(()=>validateProject({...small,hoop:'unknown'}));
