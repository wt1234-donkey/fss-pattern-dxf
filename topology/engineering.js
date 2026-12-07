/* Geometry-only engineering checks for the square periodic workbench.
   Width values are raster/skeleton estimates, not a CAD manufacturing certificate. */
(function(root){'use strict';
const B=typeof module!=='undefined'&&module.exports?require('./branches.js'):root.FSSBranches;
const contexts=['periodic-square','local'];
const policies=['any','same','isolated','x','y','two'];
function settings(v={},period=16){
 const out={context:v.context??'periodic-square',period:v.period??period,minWidth:v.minWidth??0,minGap:v.minGap??0,enforceFeatures:v.enforceFeatures??false,periodicPolicy:v.periodicPolicy??'any'};
 if(!contexts.includes(out.context)||!policies.includes(out.periodicPolicy)||!Number.isFinite(out.period)||out.period<1||out.period>200||typeof out.enforceFeatures!=='boolean'||[out.minWidth,out.minGap].some(x=>!Number.isFinite(x)||x<0||x>out.period/2))throw Error('工程检查设置无效；最小尺寸须为 0–周期的一半。');
 if(out.context==='local'&&out.periodicPolicy!=='any')throw Error('局部图案模式不能约束无限周期贯通类型。');
 return out;
}
function lattice(symmetry,s){
 s=settings(s);if(!['none','C2','C3','C4','C6','C8','D4'].includes(symmetry))throw Error('未知对称方式。');if(s.context==='local')return{compatible:true,arrayCertified:false,message:'局部图案探索：旋转对称仅针对图案，不代表周期阵列。'};
 if(['C3','C6'].includes(symmetry))return{compatible:false,arrayCertified:false,message:'正方形晶格不兼容整体 '+symmetry+' 对称。三重/六重阵列需要匹配的三角/六角晶格或正确超胞；本阶段尚未实现这些晶格的物理导出。可改选 C2 / C4 / D4，或切换局部图案探索。'};
 if(symmetry==='C8')return{compatible:false,arrayCertified:false,message:'普通二维周期晶格不具有整体八重旋转对称。C8 可用于局部图案探索，不能认证为八重周期 FSS 阵列。'};
 if(!['none','C2','C4','D4'].includes(symmetry))throw Error('未知对称方式。');
 return{compatible:true,arrayCertified:false,message:'正方形晶格与当前旋转设置兼容；仍须分别核验图案几何、材料层叠及入射条件。'};
}
function gcd(a,b){a=Math.abs(a);b=Math.abs(b);while(b)[a,b]=[b,a%b];return a||1;}
function direction(v){const g=gcd(v[0],v[1]);let x=v[0]/g,y=v[1]/g;if(x<0||x===0&&y<0){x=-x;y=-y;}return[x,y];}
function span(vectors){const unique=new Map();for(const v of vectors)if(v[0]||v[1]){const d=direction(v);unique.set(d.join(','),d);}const a=[...unique.values()].sort((a,b)=>Math.abs(a[0])+Math.abs(a[1])-Math.abs(b[0])-Math.abs(b[1])||a[0]-b[0]||a[1]-b[1]),basis=[];for(const v of a){if(!basis.length)basis.push(v);else if(basis[0][0]*v[1]-basis[0][1]*v[0]!==0){basis.push(v);break;}}return{rank:basis.length,directions:basis,wrapsX:a.some(v=>v[0]!==0),wrapsY:a.some(v=>v[1]!==0)};}
function periodicPaths(mask,n){
 const seen=new Uint8Array(n*n),px=new Int32Array(n*n),py=new Int32Array(n*n),queue=new Int32Array(n*n),components=[],all=[];
 for(let start=0;start<mask.length;start++)if(mask[start]&&!seen[start]){
  let head=0,tail=1;queue[0]=start;seen[start]=1;px[start]=start%n;py[start]=(start/n)|0;const cycles=new Map();
  while(head<tail){const i=queue[head++],x=i%n,y=(i/n)|0;for(const [dx,dy]of [[1,0],[-1,0],[0,1],[0,-1]]){const xx=(x+dx+n)%n,yy=(y+dy+n)%n,j=yy*n+xx;if(!mask[j])continue;const nx=px[i]+dx,ny=py[i]+dy;if(!seen[j]){seen[j]=1;px[j]=nx;py[j]=ny;queue[tail++]=j;}else{const wx=(nx-px[j])/n,wy=(ny-py[j])/n;if(wx||wy){const d=direction([wx,wy]);cycles.set(d.join(','),d);}}}}
  const vectors=[...cycles.values()],s=span(vectors);components.push({pixels:tail,...s});all.push(...vectors);
 }
 const total=span(all),fingerprint=total.rank===0?'isolated':total.rank===2?'rank2':'rank1:'+total.directions[0].join(',');
 return{...total,components,periodicComponents:components.length,fingerprint};
}
function policyPass(base,next,policy){if(policy==='any')return true;if(policy==='same')return base.fingerprint===next.fingerprint;if(policy==='isolated')return next.rank===0;if(policy==='x')return next.wrapsX;if(policy==='y')return next.wrapsY;if(policy==='two')return next.rank===2;throw Error('未知周期贯通条件。');}
function validZones(v,n,mask){if(v==null)return null;if(!Array.isArray(v)&&!(v instanceof Uint8Array))throw Error('区域约束格式无效。');if(v.length!==n*n||Array.from(v).some(x=>!Number.isInteger(x)||x<0||x>4))throw Error('区域约束尺寸或标签无效。');const z=new Uint8Array(v);if(mask&&!zonesPass(mask,mask,z))throw Error('保留导体/禁止布金属区域与当前图案冲突。');return z;}
function zonesPass(base,m,z){if(!z)return true;if(z.length!==m.length)throw Error('区域约束尺寸不一致。');for(let i=0;i<m.length;i++){if(z[i]===1&&!m[i]||z[i]===2&&m[i]||z[i]===3&&m[i]<base[i]||z[i]===4&&m[i]>base[i])return false;}return true;}
// Squared Euclidean distance transform on a 3x3 periodic tiling.
function edt1d(f,len){const d=new Float64Array(len),v=new Int32Array(len),z=new Float64Array(len+1);let k=0;v[0]=0;z[0]=-Infinity;z[1]=Infinity;for(let q=1;q<len;q++){let s;do{s=((f[q]+q*q)-(f[v[k]]+v[k]*v[k]))/(2*(q-v[k]));if(s<=z[k])k--;else break;}while(k>=0);if(k<0){k=0;v[0]=q;z[0]=-Infinity;z[1]=Infinity;}else{k++;v[k]=q;z[k]=s;z[k+1]=Infinity;}}k=0;for(let q=0;q<len;q++){while(z[k+1]<q)k++;d[q]=(q-v[k])**2+f[v[k]];}return d;}
function distanceToOpposite(mask,n,value,periodic=true){const size=periodic?n*3:n+2,offset=periodic?n:1,big=1e12,a=new Float64Array(size*size),f=new Float64Array(size);let targets=0;for(let y=0;y<size;y++)for(let x=0;x<size;x++){const xx=periodic?x%n:x-1,yy=periodic?y%n:y-1,inCell=xx>=0&&yy>=0&&xx<n&&yy<n,solid=inCell?mask[yy*n+xx]:0;const target=solid!==value;a[y*size+x]=target?0:big;if(target)targets++;}const out=new Float64Array(n*n);if(!targets){out.fill(Infinity);return out;}for(let y=0;y<size;y++){f.set(a.subarray(y*size,(y+1)*size));a.set(edt1d(f,size),y*size);}for(let x=0;x<size;x++){for(let y=0;y<size;y++)f[y]=a[y*size+x];const d=edt1d(f,size);for(let y=0;y<size;y++)a[y*size+x]=d[y];}for(let y=0;y<n;y++)for(let x=0;x<n;x++)out[y*n+x]=Math.sqrt(a[(y+offset)*size+x+offset]);return out;}
function phaseFeature(mask,n,value,pixel,required,periodic,full=false){
 const phase=new Uint8Array(mask.length);let occupied=0;for(let i=0;i<mask.length;i++){phase[i]=mask[i]===value?1:0;occupied+=phase[i];}
 if(!occupied)return{state:required?'absent':'unset',requiredMm:required,estimateLowMm:null,estimateHighMm:null,points:[],samples:0};
 const d=distanceToOpposite(mask,n,value,periodic),iterations=full?n*2:Math.max(4,Math.ceil(required/pixel)+2),skel=B.thin(phase,n,periodic,iterations);let lo=Infinity,hi=Infinity,samples=0;const pts=[];
 for(let i=0;i<phase.length;i++)if(skel[i]&&Number.isFinite(d[i])){const lower=Math.max(pixel,(2*d[i]-1)*pixel),upper=2*d[i]*pixel;samples++;lo=Math.min(lo,lower);hi=Math.min(hi,upper);if(required&&lower+1e-10<required&&pts.length<512)pts.push(i);}
 if(!samples)return{state:required?'uniform':'unset',requiredMm:required,estimateLowMm:null,estimateHighMm:null,points:[],samples:0};
 let state=!required?'unset':required<2*pixel-1e-10?'unresolved':hi+1e-10<required?'fail':lo+1e-10>=required?'pass':'uncertain';
 return{state,requiredMm:required,estimateLowMm:lo,estimateHighMm:hi,points:pts,samples};
}
function featureCheck(mask,n,input={},full=false){const s=settings(input),pixel=s.period/n,periodic=s.context==='periodic-square',width=phaseFeature(mask,n,1,pixel,s.minWidth,periodic,full),gap=phaseFeature(mask,n,0,pixel,s.minGap,periodic,full),passed=[width,gap].every(x=>['pass','unset','uniform','absent'].includes(x.state));return{pixelMm:pixel,width,gap,passed,method:'periodic-edt-digital-skeleton-screen',cadCertified:false};}
function assess(mask,n,input={},symmetry='none',base=mask,full=false){const s=settings(input),compatibility=lattice(symmetry,s),periodic=periodicPaths(mask,n),basePaths=s.periodicPolicy==='same'?periodicPaths(base,n):null,periodicPassed=policyPass(basePaths,periodic,s.periodicPolicy),features=featureCheck(mask,n,s,full);return{settings:s,compatibility,periodic,periodicPassed,features,passed:compatibility.compatible&&periodicPassed&&(!s.enforceFeatures||features.passed)};}
function geometryKey(mask,period){let h=2166136261;for(const x of mask){h^=x;h=Math.imul(h,16777619);}for(const c of String(period)){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return'square-'+(h>>>0).toString(16)+'-'+period+'mm';}
const api={settings,lattice,periodicPaths,policyPass,validZones,zonesPass,distanceToOpposite,featureCheck,assess,geometryKey};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.FSSEngineering=api;
})(typeof self!=='undefined'?self:globalThis);
