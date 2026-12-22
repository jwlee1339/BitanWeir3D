const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const beam=fs.readFileSync(path.join(__dirname,'beam.js'),'utf8');
const {axis,joints}=new Function(beam+';return beamReference()')();
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};
const rows=[['門況','孔號','橋前_X_m','堰軸_X_m','最小墩軸橫距_m','最大相鄰轉角_deg']];
for(const up of [true,false]){
 const spread=up?.45:.78,a=53-15*spread,b=141+14*spread;
 for(const gate of [1,2,3,4,5]){
   const end=gate===5?196:42+22*gate;
   const src=gate===5?196-2.5*spread:a+(gate-.5)*(b-a)/4;
   const pier=joints.reduce((p,q)=>Math.abs(q-src)<Math.abs(p-src)?q:p);
   let min=Infinity,last,prev,max=0,x;
   for(let d=71;d>=0;d-=.25){
     const z=d+axis(pier),r=1.72*smooth(-23,-13.4,z)*(1-smooth(12.1,26,z));
     const target=src+(end-src)*(d>=20.8?0:d<10.4?1-2*(d/20.8)**2:2*(1-d/20.8)**2);
     x=target+r*(Math.sign(target-pier)-(target-pier)/20);
     if(z>=-13.2&&z<=12)min=Math.min(min,Math.abs(x-pier));
     if(last!==undefined){
       const angle=Math.atan((x-last)*4);
       if(prev!==undefined)max=Math.max(max,Math.abs(prev-angle)*180/Math.PI);
       prev=angle;
     }
     last=x;
   }
   assert(Math.abs(x-end)<1e-5&&min>.85&&max<3);
   rows.push([up?'抬升':'全倒',gate,src.toFixed(2),x,min.toFixed(2),max.toFixed(2)]);
 }
}
console.table(rows);
fs.writeFileSync(path.join(__dirname,'../../docs/downstream/pier_guides.csv'),'\ufeff'+rows.map(r=>r.join(',')).join('\r\n'));
