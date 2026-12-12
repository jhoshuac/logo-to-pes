import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {newProject,makeObject,validateProject} from '../v2/model.mjs';
import {satinRails,traceMask,flattenBezier,optimizeParts} from '../v2/professional.mjs';
import {createCompiler} from '../v2/digitizer.mjs';
import {inspect,exportPES} from '../v2/quality.mjs';
import {segmentsFor} from '../v2/thread3d.mjs';
import {alignObjects,booleanShapes} from '../v2/object-ops.mjs';
import {coverageMap} from '../v2/coverage.mjs';
const E=createRequire(import.meta.url)('../src/engine.js'),compile=createCompiler(E);
const rails=[[[0,0],[8,0],[16,5]],[[0,3],[8,7],[16,9]]];const sat=satinRails(...rails,.4,.1,'heavy');assert.ok(sat.some(x=>x.kind==='underlay'));assert.ok(sat.some(x=>x.kind==='satin'));
const mask=Uint8Array.from([1,1,1,1,0,1,1,1,1]);assert.equal(traceMask(mask,3,3).length,2);assert.equal(traceMask(Uint8Array.from([1,0,0,1]),2,2).length,2);
const bez=flattenBezier([{p:[0,0],in:[0,0],out:[0,10]},{p:[10,0],in:[10,10],out:[10,0]}]);assert.ok(bez.length>3);assert.ok(bez.some(p=>p[1]>5));
const p=newProject();const o=(kind,geometry,id,settings={})=>makeObject(kind,geometry,{id,name:id,transform:{x:15,y:15},settings});
p.objects.push(o('satin',{paths:rails},'satin'),o('appliqueShape',{paths:[[[0,0],[15,0],[18,10],[6,14],[0,8]]],border:2},'applique'));
const r=compile(p);assert.ok(inspect(r,E).ok,JSON.stringify(inspect(r,E)));assert.ok(exportPES(r,E,'PRO').length>500);assert.equal(r.result.threads.length,4);
const q=newProject();q.objects.push(o('path',{paths:[[[0,0],[10,0]]]},'a'),o('path',{paths:[[[0,3],[10,3]]]},'b'));assert.equal(compile(q).result.threads.length,1);
for(const pattern of ['crosshatch','contour']){const x=newProject();x.objects.push(o('shape',{paths:[[[0,0],[12,0],[12,10],[0,10]]]},pattern,{pattern,mode:'fill'}));const c=compile(x);assert.ok(inspect(c,E).ok,pattern+JSON.stringify(inspect(c,E)));}
console.log('Professional geometry, satin, applique, trace, fills, and routing checks passed');

const text=newProject();text.objects.push(o('text',{text:'NIÑO ÁÉ',height:7,arc:45,style:'bean'},'accented'));const rt=compile(text);assert.ok(inspect(rt,E).ok);assert.ok(segmentsFor(rt.result).length>0);assert.equal(segmentsFor(rt.result,0).length,0);

const shapes=[o('shape',{paths:[[[0,0],[10,0],[10,10],[0,10]]]},'left'),o('shape',{paths:[[[5,0],[15,0],[15,10],[5,10]]]},'right')];const combined=booleanShapes(shapes,'union','union');const qp=newProject();qp.objects.push(combined);assert.ok(inspect(compile(qp),E).ok);alignObjects(shapes,'x','start');assert.equal(shapes[0].transform.x,shapes[1].transform.x+5);

const cov=coverageMap(qp,compile(qp).result,E);assert.ok(cov.total>0&&cov.map.length===250*250&&cov.ratio>=0&&cov.ratio<=1);const missing=coverageMap(qp,{...compile(qp).result,cmds:[]},E);assert.equal(missing.ratio,0);
