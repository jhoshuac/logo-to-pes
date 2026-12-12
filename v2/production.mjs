import {newProject,makeObject,rectangle,validateProject} from './model.mjs';
import {FABRIC_GUIDE} from './smart.mjs';
export function costEstimate({stitches=0,rate=550,hourly=0,materials=0,setup=10,margin=40,changes=0,changeMinutes=.35}){const values=[stitches,rate,hourly,materials,setup,margin,changes,changeMinutes];if(!values.every(Number.isFinite)||stitches<0||rate<=0||hourly<0||materials<0||setup<0||margin<0||margin>=100||changes<0||changeMinutes<0)throw Error('cost');const sewing=stitches/rate,minutes=sewing+setup+changes*changeMinutes,cost=minutes/60*hourly+materials;return {sewing,minutes,cost,price:cost/(1-margin/100)};}
export const CALIBRATION=['density','satin','pull','lettering','registration'];
export function calibrationProject(kind,fabric='cotton'){
 if(!CALIBRATION.includes(kind)||!FABRIC_GUIDE[fabric])throw Error('calibration');const p=newProject();p.name='Calibration '+kind;p.fabric=fabric;let index=0;
 const add=(type,g,x,y,settings={},color=0x203e75,name='')=>p.objects.push(makeObject(type,g,{id:'cal-'+(++index),name:name||kind+' '+index,color,transform:{x,y},settings:{...FABRIC_GUIDE[fabric],...settings}}));
 if(kind==='density'||kind==='pull'){const vals=kind==='density'?[.30,.35,.40,.45,.50,.55]:[0,.10,.20,.30,.40,.50];vals.forEach((v,i)=>{const x=9+(i%3)*30,y=10+Math.floor(i/3)*39;add('shape',{paths:[rectangle(18,20)]},x,y,{mode:'fill',...(kind==='density'?{spacing:v}:{pull:v})},0x203e75,String(v));add('text',{text:v.toFixed(2),height:4,style:'single'},x,y+24,{},0x212121);});}
 if(kind==='satin'){[1,2,3,4,6,8].forEach((v,i)=>{const x=8+(i%3)*30,y=12+Math.floor(i/3)*37;add('satin',{paths:[[[0,0],[18,0]],[[0,v],[18,v]]]},x,y,{spacing:.4},0x203e75,v+' mm');add('text',{text:String(v)+' MM',height:4,style:'single'},x,y+12,{},0x212121);});}
 if(kind==='lettering'){[3,4,5,6,8,10].forEach((v,i)=>add('text',{text:'ABC '+v,height:v,style:'bean'},10,8+i*14,{},0x203e75,v+' mm'));}
 if(kind==='registration'){for(const [x,y] of [[15,15],[65,15],[15,65],[65,65]]){add('shape',{paths:[rectangle(20,20)]},x,y,{mode:'fill'},0x203e75);add('path',{paths:[[[0,0],[20,0],[20,20],[0,20],[0,0]],[[0,10],[20,10]],[[10,0],[10,20]]]},x,y,{mode:'running'},0xd94636);}}
 return validateProject(p);
}
export function calibratedSettings({spacing,pull,measuredWidth,nominalWidth,underlay='normal'}){if(![spacing,pull,measuredWidth,nominalWidth].every(Number.isFinite)||spacing<.25||spacing>.65||pull<0||pull>.8||measuredWidth<=0||nominalWidth<=0||!['light','normal','heavy'].includes(underlay))throw Error('calibration-input');return {spacing,pull:Math.max(0,Math.min(.8,pull+(nominalWidth-measuredWidth)/2)),underlay};}
