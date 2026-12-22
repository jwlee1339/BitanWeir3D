// Only the display copy changes. Smooth parallel to the right bank, taper
// across the beach and toward the upstream end. Keep water and land coincident.
function displayBank(grid,source){
  const out=source.slice(), w=grid.size, step=grid.spacing;
  const [east,north]=grid.first;
  const ramp=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)};
  // Approximate corridor from original wet/dry crossings every 20 m.
  const guide=[785,797,816,832,846,861,875,887,901,916,927,939,950,961];
  function line(r){
    const t=r*step/20,i=Math.floor(t);
    return 303000+guide[i]+(guide[i+1]-guide[i])*(t-i);
  }
  for(let r=0;r*step<230;r++){
    const center=line(r),slope=(line(r+4)-line(Math.max(0,r-4)))/(4+Math.min(r,4))/step;
    for(let c=0;c<w;c++){
      const k=r*w+c,d=east+c*step-center;
      const weight=ramp((d+17)/12)*ramp((42-d)/20)*ramp((230-r*step)/38);
      if(!weight)continue;
      let sum=0,total=0;
      for(let j=Math.max(-5,-r);j<=5;j++){
        for(let i=-5;i<=5;i++){
          const q=Math.exp(-.5*((i-j*slope)**2/.78**2+j*j/2.15**2));
          sum+=q*source[k+j*w+i];total+=q;
        }
      }
      out[k]+=weight*Math.max(-.32,Math.min(.32,sum/total-source[k]));
    }
  }
  return out;
}
