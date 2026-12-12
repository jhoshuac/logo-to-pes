import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {classifyArtwork,localWidth} from '../v2/fidelity.mjs';
import {makeObject,newProject,encodeMask} from '../v2/model.mjs';
import {variant} from '../v2/smart.mjs';
import {createCompiler} from '../v2/digitizer.mjs';
import {inspect} from '../v2/quality.mjs';
const E=createRequire(import.meta.url)('../src/engine.js');
const w=120,h=100,rgba=new Uint8ClampedArray(w*h*4);
for(let i=0;i<w*h;i++)rgba.set([255,255,255,255],i*4);
for(let x=12;x<106;x++){const y=30+Math.round(8*Math.sin(x/11));rgba.set([20,20,20,255],(y*w+x)*4);if(x%2===0)rgba.set([145,145,145,255],((y+1)*w+x)*4);}
for(let y=40;y<75;y++)rgba.set([15,15,15,255],(y*w+65)*4);
const {labels,flat,dark}=classifyArtwork(rgba,w,h,[[20,20,20],[255,255,255]],E,.16,true);assert.ok(flat);assert.equal(dark,0);
for(let x=12;x<106;x++)assert.equal(labels[(30+Math.round(8*Math.sin(x/11)))*w+x],0);
const mask=Uint8Array.from(labels,x=>+(x===0));assert.ok(localWidth(mask,w,h,.16)<.65);
const p=newProject();p.objects.push(makeObject('mask',{w,h,mmPerPixel:.16,runs:encodeMask(mask)},{id:'outline',color:0,transform:{x:20,y:20},settings:{preserveLines:true}}));const v=variant(p,'detail');assert.equal(v.objects[0].settings.mode,'auto');const compiled=createCompiler(E)(v);assert.ok(inspect(compiled,E).ok);assert.ok(compiled.result.stitches>20);
console.log('Thin outline continuity, geometry-aware mode selection and outline PES compilation passed');
