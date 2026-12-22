// D-110 and D-111. Same finished inverts and baffle stations as fishway.py.
// Coordinates in metres, left/right edges looking in the local direction of flow.
function addFishWater(strip, stage) {
  if (!Number.isFinite(stage) || stage <= 12.50) return;
  const head = stage - 12.50;
  const depth = Math.min(.42, head);
  const rows = [];
  const push = (a,b,z,f) => rows.push([a[0],a[1],b[0],b[1],z,f]);
  // Centre X, start and end Y of straight part, upstream and downstream bed EL,
  // lowest baffle Y, count, first slot toward low X, lateral direction at end.
  const lanes = [
    [202.5, 0,    19.5, 12.50,11.33, 1.05,10,true,   1],
    [205,   19.5,  2.5, 11.20,10.03, 3.18, 9,true,   1],
    [207.5, 2.5,  40,    9.90, 7.56, 3.35,19,false, -1],
    [205,   40,   24,    7.43, 6.39,25.10, 8,false, -1],
    [202.5,24,    51.5,  6.26, 4.44,24.85,14,true,  -1]
  ];
  for (let i=0; i<lanes.length; ++i) {
    const [x,y0,y1,z0,z1,first,n,low,side] = lanes[i];
    const d=Math.sign(y1-y0), last=i===lanes.length-1;
    function station(y, foam, cx=x, radius=1) {
      const bed=z0+(z1-z0)*Math.min(1,(y-y0)/(i===4 ? 27 : y1-y0));
      const extra=i===0 ? (head-depth)*Math.max(0,1-y/.64) : 0;
      push([cx-d*radius,y],[cx+d*radius,y],bed+depth+extra,foam);
    }
    if (i===0) {
      station(0,.035);
      station(.64,.16);
    }
    for (let j=0; j<n; ++j) {
      const k=d>0 ? j : n-1-j;
      const y=first+2*k;
      const slot=x+(low !== Boolean(k%2) ? -.65 : .65);
      // Keep the moving surface in the 30 cm opening, between nose and stub.
      station(y-.16*d,.028);
      station(y+.012*d,.065);
      station(y+.036*d,.28,slot,.15);
      if(last && j===n-1) station(51,.46,slot,.15);
      station(y+.38*d,.58,slot,.15);
      station(y+.407*d,.19);
      if (d*(y1-y)>.83) station(y+.8*d,.05);
    }
    station(y1,.045);

    // Sweep each pool through 90 degrees about the divider tip, following
    // the 0.50 m outside fillet. The second pool mirrors the first.
    const corner=x+side, next=corner+.5*side;
    const level=z1+depth, lower=last ? level : lanes[i+1][3]+depth;
    const edge=[[2,0]];
    for(let k=0;k<=8;k++){
      const a=k*Math.PI/16;
      edge.push(last ? [2,2] : [1.5+.5*Math.cos(a),1.5+.5*Math.sin(a)]);
      if(last)break;
    }
    edge.push([0,2]);
    function bend(xx,direction,z,points) {
      for(const [u,v] of points){
        const outer=[xx-direction*u,y1+d*v], inner=[xx,y1];
        if(d*side>0) push(outer,inner,z,.055);
        else push(inner,outer,z,.055);
      }
    }
    bend(corner,side,level,edge.slice(1));
    function transfer(distance,foam) {
      const xx=corner+side*distance, yc=y1+d*1.65;
      const z=level+(lower-level)*Math.min(1,distance/.5);
      push([xx,yc+side*.15],[xx,yc-side*.15],z,foam);
    }
    transfer(.018,.22);
    transfer(.25,.43);
    transfer(last ? .50 : .482,.55);
    if(last) transfer(.60,.35);
    else bend(next,-side,lower,edge.slice().reverse());
  }
  strip('Fish.Flow',rows,{speed:.7,depth,alpha:.78,part:'fish',offset:0});
}
