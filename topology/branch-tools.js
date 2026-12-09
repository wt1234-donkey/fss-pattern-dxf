/* Terminal-branch editing and structural diversity. Geometry only, on the current grid. */
(function(root){'use strict';
const node=typeof module!=='undefined'&&module.exports;
const D=node?require('./design.js'):root.FSSDesign,E=node?require('./engineering.js'):root.FSSEngineering,S=node?require('./symmetry.js'):root.FSSSymmetry,T=node?require('../topology-core.js'):root.FSSTopology;
function network(g){const degree=g.nodes.map(()=>0);for(const e of g.edges){degree[e.from]++;degree[e.to]++;}return [g.components,g.cycleRank,degree.sort((a,b)=>a-b).join(',')].join('|');}
function structure(mask,n,period=1,periodic=false){const g=D.graph(mask,n,period),t=T.analyze(mask,n),p=periodic?E.periodicPaths(mask,n):null,degree=g.nodes.map(()=>0);for(const e of g.edges){degree[e.from]++;degree[e.to]++;}const histogram=new Map();for(const d of degree)histogram.set(d,(histogram.get(d)||0)+1);const degreeLabel=[...histogram].sort((a,b)=>a[0]-b[0]).map(([d,c])=>d+'×'+c).join(' / ');return {key:[t.b0,t.b1,network(g),p?.fingerprint||'local'].join('/'),b0:t.b0,b1:t.b1,endpoints:g.endpoints,junctions:g.junctions,cycleRank:g.cycleRank,branches:g.edges.length,length:g.totalLengthMm,periodic:p?.fingerprint||null,degrees:degree.sort((a,b)=>a-b),label:`${t.b0} 连通 / ${t.b1} 孔 · ${g.endpoints} 端 / ${g.junctions} 叉 · 图环秩 ${g.cycleRank} · 节点度 ${degreeLabel}${p?' · '+p.fingerprint:''}`};}
function terminal(g,id){const e=g.edges.find(e=>e.id===id);if(!e||e.from===e.to)throw Error('请选择开放端支路；闭环不能按端支路编辑。');const a=g.nodes[e.from],b=g.nodes[e.to];if(a.type!=='endpoint'&&b.type!=='endpoint')throw Error('当前只编辑含开放端点的支路，分叉之间的路径保持。');const reverse=a.type==='endpoint'&&b.type!=='endpoint',pixels=reverse?[...e.pixels].reverse():[...e.pixels];return {edge:e,root:reverse?b:a,tip:reverse?a:b,pixels};}
function planFor(n,options){const mode=options.symmetry||'none';if(!['none','C2','C4','D4'].includes(mode))throw Error('支路精调仅支持自由变化及栅格严格 C2 / C4 / D4。');return S.plan(n,{mode,center:options.symmetryCenter});}
function orbit(mask,n,edgeId,options={}){const g=D.graph(mask,n,options.period||1),a=terminal(g,edgeId),p=planFor(n,options),path=new Uint8Array(n*n);for(const i of a.pixels)path[i]=1;const all=S.applyEdits(new Uint8Array(n*n),path,p),near=E.distanceToOpposite(all,n,0,false);const edges=g.edges.filter(e=>e.pixels.filter(i=>near[i]<=1.5).length/e.pixels.length>.6);return {graph:g,edges:edges.map(e=>e.id),path:all,root:a.root.point,tip:a.tip.point};}
function signedField(mask,n){const a=E.distanceToOpposite(mask,n,1,false),b=E.distanceToOpposite(mask,n,0,false);return Float64Array.from(mask,(v,i)=>v?a[i]-.5:-(b[i]-.5));}
function sample(f,n,x,y){if(x<0||y<0||x>n-1||y>n-1)return -n;const xx=Math.floor(x),yy=Math.floor(y),x1=Math.min(n-1,xx+1),y1=Math.min(n-1,yy+1),u=x-xx,v=y-yy;return f[yy*n+xx]*(1-u)*(1-v)+f[yy*n+x1]*u*(1-v)+f[y1*n+xx]*(1-u)*v+f[y1*n+x1]*u*v;}
function edit(base,n,v={}){
 const engineering=E.settings(v.engineering),pixel=engineering.period/n,scale=v.lengthScale??1,offset=v.offsetMm??0,boundaryPixels=v.boundaryPixels??0,edgeId=v.edgeId;
 if(!Number.isInteger(edgeId)||edgeId<0||!Number.isFinite(scale)||scale<.5||scale>1.5||!Number.isFinite(offset)||Math.abs(offset)>engineering.period/4||!Number.isInteger(boundaryPixels)||Math.abs(boundaryPixels)>3)throw Error('长度比例须在 0.5–1.5，错位不超过周期的 1/4，局部边界偏移为 ±3 px 内整数。');
 if(scale===1&&offset===0&&boundaryPixels===0)throw Error('请至少改变一项支路参数。');
 const p=planFor(n,v),compatibility=E.lattice(p.mode,engineering);if(!compatibility.compatible)throw Error(compatibility.message);
 if(!S.verify(base,n,{mode:p.mode,center:p.center}).passed)throw Error('当前图案不满足所选对称；支路编辑不先重建原图，请选择对称候选或自由变化。');
 if(engineering.enforceFeatures&&[engineering.minWidth,engineering.minGap].some(x=>x>0&&x<2*pixel-1e-10))throw Error('所设最小尺寸不足 2 像素，不能严格筛查。');
 E.validZones(v.zones,n,base);if(v.designDomain&&(v.designDomain.length!==base.length||v.designDomain.some(x=>x!==0&&x!==1)))throw Error('冻结设计域无效。');
 const g=D.graph(base,n,engineering.period),arm=terminal(g,edgeId),points=arm.pixels,rootIndex=points[0],tipIndex=points.at(-1),rx=rootIndex%n,ry=Math.floor(rootIndex/n),tx=tipIndex%n,ty=Math.floor(tipIndex/n),length=Math.hypot(tx-rx,ty-ry);
 if(length<4)throw Error('端支路过短，无法稳定编辑。');
 const ux=(tx-rx)/length,uy=(ty-ry)/length,vx=-uy,vy=ux,offsetPx=offset/pixel;
 const selected=new Uint8Array(n*n),rest=new Uint8Array(n*n);for(const i of points)selected[i]=1;for(const e of g.edges)if(e.id!==edgeId)for(const i of e.pixels)rest[i]=1;
 const da=E.distanceToOpposite(selected,n,0,false),db=E.distanceToOpposite(rest,n,0,false),inside=E.distanceToOpposite(base,n,1,false),radii=points.map(i=>inside[i]).sort((a,b)=>a-b),width=Math.max(2,2*radii[Math.floor(radii.length/2)]-1),guard=Math.max(2,width*.8),region=new Uint8Array(n*n),protect=new Uint8Array(n*n);
 for(let i=0;i<base.length;i++){const x=i%n,y=Math.floor(i/n),r=Math.hypot(x-rx,y-ry);if(r<=guard)protect[i]=base[i];if(base[i]&&r>guard&&da[i]<db[i]-1e-9)region[i]=1;}
 if(!region.some(Boolean))throw Error('无法从相邻支路中分离当前端支路。');
 const field=signedField(region,n),trial=base.slice();for(let i=0;i<region.length;i++)if(region[i])trial[i]=0;
 // Inverse affine warp preserves the source branch outline; the root disk stays fixed.
 for(let i=0;i<region.length;i++)if(region[i]){const x=i%n-rx,y=Math.floor(i/n)-ry,a=x*ux+y*uy,b=x*vx+y*vy,aa=a*scale,bb=b+offsetPx*Math.max(0,Math.min(1,a/length)),xx=rx+aa*ux+bb*vx,yy=ry+aa*uy+bb*vy;if(xx-boundaryPixels<0||yy-boundaryPixels<0||xx+boundaryPixels>n-1||yy+boundaryPixels>n-1)throw Error('参数会使支路越出单元边界，请减小长度或错位。');}
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const dx=x-rx,dy=y-ry,a=(dx*ux+dy*uy)/scale,b=dx*vx+dy*vy-offsetPx*Math.max(0,Math.min(1,a/length)),sx=rx+a*ux+b*vx,sy=ry+a*uy+b*vy;if(sample(field,n,sx,sy)+boundaryPixels>0)trial[y*n+x]=1;}
 for(let i=0;i<trial.length;i++)if(protect[i])trial[i]=1;
 const mask=S.applyEdits(base,trial,p);if(mask.every((x,i)=>x===base[i]))throw Error('变化不足一个可分辨栅格，请增大参数。');
 if(!E.zonesPass(base,mask,v.zones)||v.designDomain&&mask.some((x,i)=>!v.designDomain[i]&&x!==base[i]))throw Error('支路或旋转副本与区域保护 / 冻结域冲突，原图保持。');
 const symmetry=S.verify(mask,n,{mode:p.mode,center:p.center});if(!symmetry.passed)throw Error('结果未通过实际对称检查。');
 const after=T.analyze(mask,n),before=T.analyze(base,n),nextGraph=D.graph(mask,n,engineering.period);
 if(!after.b0||before.b0!==after.b0||before.b1!==after.b1||network(g)!==network(nextGraph))throw Error('编辑改变了连通、孔洞或支路节点度数，请减小变化；需要改拓扑时使用形态探索。');
 if(engineering.context==='periodic-square'){const a=E.periodicPaths(base,n),b=E.periodicPaths(mask,n);if(a.periodicComponents!==b.periodicComponents||a.fingerprint!==b.fingerprint)throw Error('编辑改变了周期分量或绕行类型，请减小变化。');}
 const audit=E.assess(mask,n,engineering,p.mode,base,true);if(!audit.periodicPassed)throw Error('结果不符合所选周期贯通条件。');if(engineering.enforceFeatures&&!audit.features.passed)throw Error('结果未通过最小金属宽度 / 间隙筛查。');
 let added=0,removed=0;for(let i=0;i<mask.length;i++){if(mask[i]>base[i])added++;if(mask[i]<base[i])removed++;}
 const record={version:1,baseGeometryKey:E.geometryKey(base,engineering.period),edgeId,lengthScale:scale,offsetMm:offset,boundaryPixels,symmetry:p.mode,symmetryCenter:p.center};
 return {mask,before,after,width,referenceWidth:width,engineeringSettings:engineering,difference:{added,removed,changed:added+removed,relative:(added+removed)/Math.max(1,base.reduce((a,b)=>a+b,0))},branchEditInfo:record,symmetryInfo:p.mode==='none'?null:{mode:p.mode,center:p.center,phase:0,sectorDegrees:360/p.order/(p.mode==='D4'?2:1),sectorOnly:false,exact:symmetry.certified,score:symmetry.score,projectionChanged:0},orbit:orbit(base,n,edgeId,{...v,period:engineering.period}).edges};
}
function verifyEdit(v,base,mask,n,engineering,zones,domain){if(!v)return null;if(v.version!==1||!base||!engineering||v.baseGeometryKey!==E.geometryKey(base,engineering.period))throw Error('支路编辑基准记录无效。');const actual=edit(base,n,{...v,engineering,zones,designDomain:domain});if(actual.mask.some((x,i)=>x!==mask[i]))throw Error('支路编辑记录与实际几何不一致。');return actual.branchEditInfo;}
const api={network,structure,terminal,orbit,edit,verifyEdit};if(node)module.exports=api;else root.FSSBranchTools=api;
})(typeof self!=='undefined'?self:globalThis);
