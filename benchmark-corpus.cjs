#!/usr/bin/env node
'use strict';
// Run locally against manually labelled PNGs. No source images are uploaded or committed.
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const A=require('./advanced.js'),C=require('./core.js');
const filename=process.argv[2];
if(!filename){console.error('Usage: node benchmark-corpus.cjs /path/to/manifest.json');process.exit(2);}
const manifest=JSON.parse(fs.readFileSync(filename,'utf8'));
if(manifest.version!==1||!Array.isArray(manifest.cases)||!manifest.cases.length)throw Error('Corpus manifest must contain cases and version 1');
const base=path.dirname(path.resolve(filename)),rows=[];
const loader=`import sys,json,struct
from PIL import Image
d=json.load(sys.stdin)
a=Image.open(d['source']).convert('RGBA');b=Image.open(d['mask']).convert('L')
if a.size!=b.size:raise ValueError('source/mask image dimensions differ')
if d.get('crop'):
 x,y,w,h=d['crop'];a=a.crop((x,y,x+w,y+h));b=b.crop((x,y,x+w,y+h))
if a.width*a.height>4194304:raise ValueError('image exceeds 4,194,304 processing pixels')
mask=bytes(1 if v>=128 else 0 for v in b.tobytes())
sys.stdout.buffer.write(struct.pack('<II',a.width,a.height)+a.tobytes()+mask)
`;
for(const item of manifest.cases){
 if(!item.name||!item.source||!item.mask)throw Error('Each case needs name, source and independently labelled mask');
 const input={source:path.resolve(base,item.source),mask:path.resolve(base,item.mask),crop:item.crop};
 const loaded=spawnSync(process.env.PYTHON||(process.platform==='win32'?'python':'python3'),['-c',loader],{input:JSON.stringify(input),maxBuffer:40*1024*1024});
 if(loaded.error)throw Error('Python/Pillow is required: '+loaded.error.message);
 if(loaded.status!==0)throw Error(item.name+': '+loaded.stderr.toString());
 const data=loaded.stdout,w=data.readUInt32LE(0),h=data.readUInt32LE(4),rgba=new Uint8ClampedArray(data.subarray(8,8+4*w*h)),truth=new Uint8Array(data.subarray(8+4*w*h));
 const output=A.generate(rgba,w,h,{vectorMode:item.method||'ransac',boundaryMode:item.boundaryMode||'region',materialMode:item.materialMode||'gray',color:item.color||[0,0,0],colorTolerance:item.colorTolerance??40,threshold:item.threshold??127,light:!!item.light,minPixels:item.minPixels??1,tolerance:item.fitTolerance??1.25});
 const actual=A.rasterize(output.loops,w,h);if(!actual)throw Error(item.name+': invalid exported loops');
 let common=0,union=0;for(let j=0;j<truth.length;j++){common+=truth[j]&actual[j];union+=truth[j]|actual[j];}
 const expected=A.maskTopology(truth,w,h),found=A.maskTopology(actual,w,h);
 const topologicalMatch=String(expected)===String(found),iou=union?common/union:1;
 const row={name:item.name,source:item.source,iou:Number(iou.toFixed(4)),expectedTopology:expected,exportTopology:found,topologicalMatch,accepted:!!output.advanced?.accepted,method:item.method||'ransac'};
 if(item.widthMm&&item.heightMm){const g=C.scale(output,{width:item.widthMm,height:item.heightMm,reference:'image',center:true});row.dxfBytes=Buffer.byteLength(C.dxf(g));}
 rows.push(row);
}
const summary={kind:'independently labelled PNG corpus',count:rows.length,minIoU:Math.min(...rows.map(r=>r.iou)),meanIoU:Number((rows.reduce((a,r)=>a+r.iou,0)/rows.length).toFixed(4)),topologyPass:rows.filter(r=>r.topologicalMatch).length,rows};
console.log(JSON.stringify(summary,null,2));
if(rows.some(r=>!r.topologicalMatch||r.iou<(manifest.minIoU??.95)))process.exitCode=1;
