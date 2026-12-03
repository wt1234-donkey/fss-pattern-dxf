'use strict';
// Reproducible synthetic ground truths; no claim that these are literature images.
const assert=require('node:assert/strict');
const C=require('./core.js'),A=require('./advanced.js');
const n=96,sq=(x,y,x0,y0,x1,y1)=>x>=x0&&x<x1&&y>=y0&&y<y1;
const cases=[
 ['square ring', (x,y)=>sq(x,y,12,12,84,84)&&!sq(x,y,30,30,66,66)],
 ['ring with island', (x,y)=>(sq(x,y,12,12,84,84)&&!sq(x,y,30,30,66,66))||sq(x,y,43,43,53,53)],
 ['annulus', (x,y)=>{let d=Math.hypot(x-48,y-48);return d<39&&d>22;}],
 ['diagonal', (x,y)=>x>10&&x<86&&y>10&&y<86&&Math.abs(x-y)<6],
 ['cross', (x,y)=>sq(x,y,42,10,54,86)||sq(x,y,10,42,86,54)],
 ['1px slit', (x,y)=>sq(x,y,10,10,86,86)&&!(x===48&&y<78)],
 ['2px slit', (x,y)=>sq(x,y,10,10,86,86)&&!(x>=47&&x<49&&y<78)],
 ['parallel traces', (x,y)=>[18,31,44,57,70].some(a=>sq(x,y,a,12,a+5,84))],
 ['diagonal touch', (x,y)=>sq(x,y,20,20,42,42)||sq(x,y,42,42,64,64)],
 ['nested holes', (x,y)=>sq(x,y,5,5,91,91)&&!sq(x,y,15,15,81,81)||sq(x,y,25,25,71,71)&&!sq(x,y,38,38,58,58)],
 ['asymmetric notch', (x,y)=>sq(x,y,8,8,88,88)&&!sq(x,y,35,8,61,52)],
 ['small island', (x,y)=>sq(x,y,12,12,40,40)||sq(x,y,68,68,71,71)],
 ['offset ring', (x,y)=>sq(x,y,7,18,65,84)&&!sq(x,y,19,30,53,72)],
 ['diamond', (x,y)=>Math.abs(x-48)+Math.abs(y-48)<37&&Math.abs(x-48)+Math.abs(y-48)>17],
 ['U shape', (x,y)=>sq(x,y,12,10,24,85)||sq(x,y,72,10,84,85)||sq(x,y,12,73,84,85)]
];
function fixture(fn){let rgba=new Uint8ClampedArray(n*n*4),truth=new Uint8Array(n*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const metal=!!fn(x,y),i=y*n+x;truth[i]=Number(metal);rgba.set([metal?0:255,metal?0:255,metal?0:255,255],i*4);}return {rgba,truth};}
const rows=[];
for(const [name,fn] of cases){
 const {rgba,truth}=fixture(fn),out=A.generate(rgba,n,n,{vectorMode:'ransac',boundaryMode:'region',threshold:127,minPixels:1,tolerance:1.25});
 const actual=A.rasterize(out.loops,n,n);assert(actual,name+' invalid geometry');
 let intersection=0,union=0,diff=0;for(let i=0;i<truth.length;i++){intersection+=truth[i]&&actual[i]?1:0;union+=truth[i]||actual[i]?1:0;diff+=truth[i]!==actual[i]?1:0;}
 const iou=intersection/union,expected=A.maskTopology(truth,n,n),found=A.maskTopology(actual,n,n);
 assert.deepEqual(found,expected,name+' changed connectivity / holes');
 assert(iou>=.94,name+' IoU '+iou.toFixed(4));
 const g=C.scale(out,{width:9.6,height:9.6,reference:'image',center:true});assert(C.dxf(g).includes('METAL_HOLE'));
 rows.push({name,iou:Number(iou.toFixed(4)),differentPixels:diff,topology:found});
}
console.log(JSON.stringify({kind:'synthetic fixtures',count:rows.length,minIoU:Math.min(...rows.map(r=>r.iou)),meanIoU:Number((rows.reduce((s,r)=>s+r.iou,0)/rows.length).toFixed(4)),rows},null,2));
