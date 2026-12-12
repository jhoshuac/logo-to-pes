import assert from 'node:assert/strict';
import {autoMask,edgeColor,floodMask,applyMask,brushMask} from '../v2/background.mjs';
const w=30,h=30,rgba=new Uint8ClampedArray(w*h*4);
for(let y=0;y<h;y++)for(let x=0;x<w;x++){const inside=x>=6&&x<=23&&y>=6&&y<=23,border=inside&&(x===6||x===23||y===6||y===23),v=border?0:inside?254:246;rgba.set([v,v,v,255],(y*w+x)*4);}
const at=(x,y)=>y*w+x,mask=autoMask(rgba,w,h);
assert.equal(mask[at(0,0)],1);assert.equal(mask[at(10,10)],0);assert.equal(mask[at(6,10)],0);
const same=rgba.slice();for(let y=7;y<23;y++)for(let x=7;x<23;x++)same.set([246,246,246,255],at(x,y)*4);
assert.equal(autoMask(same,w,h)[at(10,10)],0);
assert.equal(floodMask(rgba,w,h,[254,254,254],14,[at(10,10)])[at(10,10)],1);
brushMask(mask,w,h,0,0,2,false);assert.equal(mask[0],0);brushMask(mask,w,h,10,10,2,true);assert.equal(mask[at(10,10)],1);
const out=applyMask(rgba,mask);assert.equal(out[at(10,10)*4+3],0);assert.equal(rgba[at(10,10)*4+3],255);
const transparent=rgba.slice();for(let x=0;x<w;x++)transparent[x*4+3]=0;assert.equal(edgeColor(transparent,w,h),null);assert.equal(autoMask(transparent,w,h).some(Boolean),false);
console.log('Background masking: enclosed white, same-color islands, manual region, brush, transparency passed');
