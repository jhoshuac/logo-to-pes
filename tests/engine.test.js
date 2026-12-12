const assert = require('node:assert/strict');
const E = require('../src/engine.js');
const ok = (condition, message) => assert.ok(condition,message);
const C = [[0,0,E.JUMP],[0,0,E.STITCH],[100,0,E.STITCH],[100,100,E.STITCH],[100,100,E.END]];
const R = {cmds:C,threads:[0x000000]};
ok(E.inspectDesign(R,100,100).ok,'valid single hoop');
ok(!E.inspectDesign(R,5,100).ok,'oversize rejected');
ok(!E.inspectDesign({...R,threads:[]},100,100).ok,'invalid color sequence rejected');
ok(!E.inspectDesign({...R,cmds:C.slice(0,-1)},100,100).ok,'missing end rejected');
ok(!E.inspectDesign({...R,parts:[R,{...R,cmds:[[0,0,E.JUMP],[1010,0,E.STITCH],[1010,0,E.END]]}]},100,172).ok,'each split part checked');
const bytes=E.writePES(C,R.threads,'TEST');
const imported=E.readPES(bytes);
ok(imported.stitches>=3,'PES round trip');
assert.throws(()=>E.readPES(bytes.slice(0,530)));
assert.deepEqual(E._int.beanLine([[0,0],[2,0]],2),[[0,0],[2,0],[0,0],[2,0]]);
ok(E.exportThreadNames([0x123456,0x123457]).length===2,'machine palette');
const W=160,H=160,mmpx=.1, labels=new Int16Array(W*H).fill(-1);
for(let y=20;y<140;y++) for(let x=30;x<100;x++) labels[y*W+x]=0;
for(let y=25;y<135;y++) for(let x=125;x<128;x++) labels[y*W+x]=1;
const params={W,H,mmpx,labels,colors:[{stitch:true,thread:0xe0a000},{stitch:true,thread:0x222222}],order:[0,1],angle:45,satinMax:4.5,density:.35,satinSpacing:.4,pull:.15,fillPull:.1,underlay:'normal',fine:true};
const normal=E.digitize(params), bean=E.digitize({...params,bean:true});
ok(normal.stitches>0 && E.inspectDesign(normal,100,100).ok,'synthetic digitization');
ok(bean.stitches>normal.stitches,'triple running adds stitches');
ok(E.inspectDesign(bean,100,100).ok,'triple running export valid');
ok(E.readPES(E.writePES(bean.cmds,bean.threads,'BEAN')).stitches>0,'triple PES round trip');
console.log('All embroidery regression checks passed');

const close=[0x123456,0x123457]; const colored=[[0,0,E.JUMP],[0,0,E.STITCH],[20,0,E.STITCH],[20,0,E.COLOR_CHANGE],[20,10,E.JUMP],[20,10,E.STITCH],[30,10,E.STITCH],[30,10,E.END]];
ok(E.inspectDesign({cmds:colored,threads:close},100,100).ok,'two color blocks');
const decoded=E.readPES(E.writePES(colored,close,'COLORS'));
assert.deepEqual(decoded.threads.map(c=>E.brotherName(c)),E.exportThreadNames(close));
const cv=E.digitize({...params,coverage:true});ok(cv.coverage.total>0,'coverage measured');
const rgba=new Uint8ClampedArray(80*80*4);
for(let y=0;y<80;y++)for(let x=0;x<80;x++){const p=(y*80+x)*4; const color=x>=35&&x<39&&y>=35&&y<39?[248,220,135]:[240,170,20];rgba.set([...color,255],p);}
const pal=[[240,170,20],[248,220,135],[255,255,255]];
const pin=E._int.labelImage(rgba,80,80,.1,pal,0,null,{pinned:[false,true,false],fabric:[false,false,true]});
ok(pin[36*80+36]===1,'explicitly picked highlight survives cleanup');
console.log('Palette, coverage and pinned color checks passed');

const lettering=E.nativeLettering('RUTH 25',8,0x112233,'bean');ok(lettering.stitches>30&&E.inspectDesign(lettering,100,100).ok,'native lettering');
const applique=E.appliqueRect(30,20,0x345678,2.5);ok(applique.threads.length===3&&E.inspectDesign(applique,100,100).ok,'three-stage applique');
const long=E.pathObject([[[0,0],[0,140]]],0x123456);long.offset=[50,16];const split=E.splitStitchedDesign(long,50,86,36);ok(split&&split.parts.length===3&&split.parts.every(p=>E.inspectDesign(p.res,100,100).ok),'three-position splitting');
const decorated=E.digitize({...params,pattern:'diamond'});ok(decorated.stitches>0&&E.inspectDesign(decorated,100,100).ok,'decorative fill');
console.log('Native lettering, applique, splitting and fill checks passed');

const outside=E.pathObject([[[0,0],[0,10]]],0x123456);outside.offset=[100,0];ok(E.splitStitchedDesign(outside,0,80,36)===null,'outside field rejected');
const mapTest=E.digitize({...params,coverage:true});ok(mapTest.coverage.map.length===mapTest.coverage.w*mapTest.coverage.h,'heat map dimensions');

// Narrow columns: preserve the old behavior unless fine satin is enabled.
for(const width of [.4,.8,1.2]){const W=160,H=50,mmpx=.1,labels=new Int16Array(W*H).fill(-1);for(let y=15;y<15+Math.round(width/mmpx);y++)for(let x=10;x<150;x++)labels[y*W+x]=0;const params={W,H,mmpx,labels,colors:[{rgb:[0,0,0],thread:0,stitch:true}],order:[0],angle:45,satinMax:1.5,density:.35,satinSpacing:.35,pull:.1,fillPull:.1,underlay:'light',fine:true};const r=E.digitize({...params,fineSatin:true});assert.ok(r.cmds.some(c=>c[2]===E.STITCH&&c[3]==='satin'),'fine satin '+width);assert.ok(E.inspectDesign(r,60,20).ok);if(width===.4)assert.ok(!E.digitize(params).cmds.some(c=>c[2]===E.STITCH&&c[3]==='satin'));}
