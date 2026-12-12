import {hoopField} from './model.mjs';
export function inspect(compiled,E){
 const r=compiled.result,errors=[],warnings=[],locations=[];let density=0,longJumps=0,short=0,threadMM=0;
 if(!r)return {ok:false,errors:['empty'],warnings,locations,stitches:0,threadMM,short,longJumps,density};
 const field=hoopField(compiled),q=E.inspectDesign(r,field.width,field.height);errors.push(...q.errors);warnings.push(...q.warnings);
 if(compiled.omitted.length)errors.push('omitted');
 for(const p of compiled.parts)for(const c of p.cmds)if(c[0]<field.x-1e-6||c[1]<field.y-1e-6||c[0]>field.x+field.width+1e-6||c[1]>field.y+field.height+1e-6){if(!errors.includes('field'))errors.push('field');if(locations.length<100)locations.push({kind:'field',x:c[0],y:c[1],id:p.id});}
 const bins=new Map();let last=null;
 for(const c of r.cmds){const x=c[0]/10+r.offset[0],y=c[1]/10+r.offset[1];if(last){const len=Math.hypot(c[0]-last[0],c[1]-last[1])/10;if(c[2]===E.JUMP&&len>5)longJumps++;if(c[2]===E.STITCH){threadMM+=len;if(len>0&&len<.3&&c[3]!=='tie')short++;}}
 if(c[2]===E.STITCH){const key=Math.floor(x)+','+Math.floor(y),n=(bins.get(key)||0)+1;bins.set(key,n);if(n===26){density++;if(locations.length<100)locations.push({kind:'density',x,y});}}last=c;}
 if(density)warnings.push('density');if(longJumps)warnings.push('jumps');
 return {ok:!errors.length,errors:[...new Set(errors)],warnings:[...new Set(warnings)],locations,stitches:r.stitches,threadMM,short,longJumps,density,colorChanges:r.colorChanges,estimatedMinutes:r.stitches/550+r.colorChanges*.35+longJumps*.04};
}
export function exportPES(compiled,E,name){if(!inspect(compiled,E).ok)throw Error('export-blocked');const r=compiled.result,bytes=E.writePES(r.cmds,r.threads,(name||'DESIGN').replace(/[^a-z0-9]/gi,'').slice(0,8)||'DESIGN');const d=E.readPES(bytes);if(!d.stitches||d.threads.length!==r.threads.length)throw Error('roundtrip');return bytes;}
