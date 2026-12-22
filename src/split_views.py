"""Generate two portable views from the packaged offline viewer."""
from pathlib import Path
import json
import hashlib
import base64

ROOT = Path(__file__).resolve().parents[1]
WEIR, BASIN = "堰體3D", "碧潭全地形3D"

BASIN_NAV = """
let basinView=0;
const downstreamViews={
 joint:[97,22,8,1.57079,92,16],join1:[64,22,8,1.57079,23,15],join2:[86,22,8,1.57079,23,15],join3:[108,22,8,1.57079,23,15],join4:[130,22,8,1.57079,23,15],baffles:[97,12,9,1.57079,92,16],gap1:[64,12,9,1.57079,22,12],gap2:[86,12,9,1.57079,22,12],gap3:[108,12,9,1.57079,22,12],gap4:[130,12,9,1.57079,22,12],teeth:[196,12,9,1.57079,19,10],combined:[94,145,7,1.57,386,253],chute:[151,69,8,1.5706,192,91],basin:[97,31,9,1.5706,103,76],transfer:[101,16,9,1.56,248,174],westFW:[39,3,9,1.56,151,93],eastFW:[166,3,9,1.56,151,93],corridor:[-60,260,8,1.553,1840,590],seam:[99,20,9,1.557,337,239],fwy:[57,-245,13,1.559,520,238],poolwide:[55,-272,14,1.53,729,304],piers:[104,-44,13,1.56,235,105],
 outlets:[97,99,7,1.54,320,232],reach:[-64,535,5,1.54,1330,490],overview:[99,204,7,1.18,460,215],
 merge:[103,106,7,.64,277,144],
 main:[97,80,7,.86,196,94],
 apron:[97,43,7,.56,120,62],
 right:[148,65,7,1.04,183,88],
 fixed:[44,58,7,1.04,173,81],
 gravel:[50,56,7,1.34,105,50],
 channel:[57,430,7,1.31,478,202],exit:[-262,1025,4.2,1.53,260,125],tip:[-238,978,4.2,1.51,150,70],leftarm:[-216,929,4.4,1.53,179,83],narrow:[-151,937,4.4,1.52,214,99],shoal:[-187,925,4.6,1.36,309,146],bar:[102,214,7,1.32,269,133],
 fifth:[150,68,7,1.18,181,86],
 bend:[164,75,7,1.37,116,56]
};
let downstreamView=Object.hasOwn(downstreamViews,cParams.get('outflow'))?cParams.get('outflow'):'overview';
function setDownstreamView(key){
 downstreamView=key;
 const upstream=key==='poolwide'||key==='piers';
 city?.focus(key==='poolwide'||key==='corridor'?14:15);
 city?.cut(key==='fwy'?'fwy':key==='piers'||['joint','join1','join2','join3','join4','baffles','gap1','gap2','gap3','gap4','teeth','combined','chute','basin','transfer','westFW','eastFW','seam'].includes(key));
 if(key==='poolwide'||key==='corridor')for(const id of ['cityOn','bridges'])if(!$(id).checked)$(id).click();
 const [x,y,h,a]=downstreamViews[key];
 center.set(x,h,-y);
 yaw=key==='combined'?1.59:key==='chute'?2.17:key.startsWith('join')||key==='baffles'||key.startsWith('gap')||key==='transfer'||key==='basin'?0:key==='corridor'?1.765:key==='fwy'?1.31:key==='piers'?0:key==='poolwide'?1.39:key==='reach'?1.94:key==='exit'?2.35:key==='tip'?2.29:key==='leftarm'?2.29:key==='narrow'?2.32:key==='shoal'?2.31:key==='channel'?1.81:key==='right'?2.08:key==='fifth'?2.17:key==='bend'?2.43:key==='fixed'?1.14:key==='gravel'?1.27:Math.PI/2;pitch=a;zoom=1;
 const main=key==='main'||key==='apron';
 const right=key==='right';
 const fixed=right||key==='fixed'||key==='gravel';
 const river=['joint','join1','join2','join3','join4','baffles','gap1','gap2','gap3','gap4','teeth','combined','chute','basin','transfer','westFW','eastFW','corridor','seam','outlets','channel','shoal','bar','narrow','leftarm','tip','exit','reach','poolwide','piers','fwy'].includes(key);
 const close=river||main||fixed||key==='fifth'||key==='bend';
 $('gateNote').hidden=!close;
 $('gateCaption').textContent=key==='fwy'?'標示繞墩流線':upstream?'標示五孔進流線':river?'標示匯流後代表流線':right?'標示右岸固定堰越流':fixed?'標示左岸固定堰越流':main?'標示第一至第四孔中心流線':'標示第五孔中心流線';
 $('gateHint').textContent=key==='fwy'?'由左向右流向碧潭大橋。隱藏國道橋面及拱肋，保留四座主墩。':upstream?'金線標示五孔進流方向。橋墩近景隱藏橋面，保留模型墩柱。':river?'金線為匯流後代表流線。沙洲兩側流路依 PHOTO2 與 P02 斷面推估，金線不代表分流量。':right?'FW-3 鄰接第四孔，FW-4 鄰接第五孔。平時 5、6 全倒時兩段固定堰均未越流。':fixed?'左岸礫灘在上方。平時 5、6 抬升時金線標示兩段固定堰出流，全倒時固定堰未越流。':main?'平時 5、6 由上至下為第一至第四孔，依序經過消能池、護床與下游深槽。':'平時 5、6 可見金色流線，右岸礫灘在畫面下方。';
 $('outLink').href='../docs/downstream/index.html'+(close?'?view='+key:'');
 for(const btn of document.querySelectorAll('[data-down-view]'))
   btn.setAttribute('aria-pressed',String(btn.dataset.downView===key));
 fit();
}
for(const btn of document.querySelectorAll('[data-down-view]'))btn.onclick=()=>setDownstreamView(btn.dataset.downView);
let suspView=Math.max(0,Math.min(5,parseInt(new URLSearchParams(location.search).get('suspView'),10)||0));
const suspCameras=[
 [124.8,50.1,24,.057,.43,243,85],
 [124.8,50.1,29,-.184,.149,242,67],
 [25,43,31,2.07,.59,65,39],
 [222,59,30,-1.03,.57,74,43],
 [115,49,28,-1.17,.31,36,19],
 [124.8,50.1,26,-.184,Math.PI/2-.00001,253,96]
];
function setSuspView(n){
 suspView=n;
 const [e,north,h,a,b]=suspCameras[n];
 const [x,y]=reach.frame.local(304000+e,2761000+north);
 center.set(x,h,-y);yaw=a;pitch=b;zoom=1;
 document.querySelectorAll('#suspViews button').forEach((btn,i)=>btn.classList.toggle('active',i===n));
 fit();
}
document.querySelectorAll('#suspViews button').forEach((b,i)=>b.onclick=()=>setSuspView(i));
let archView=0;
const archCameras=[
 [97,316,28,-.54,.15,391,123],
 [28,334,27,-.24,.117,172,78],
 [-343,621,30,-1.035,.72,404,159],
 [475,306,44,-2.09,.31,125,79],
 [30,460,35,-.68,.78,1130,528],
 [95,318,27,-.54,Math.PI/2-.00001,485,222]
];
function setArchView(n){
 archView=n;
 const [e,north,h,a,b]=archCameras[n];
 const [x,y]=reach.frame.local(304000+e,2761000+north);
 center.set(x,h,-y);yaw=a;pitch=b;zoom=1;
 document.querySelectorAll('#archViews button').forEach((btn,i)=>btn.classList.toggle('active',i===n));
 fit();
}
document.querySelectorAll('#archViews button').forEach((b,i)=>b.onclick=()=>setArchView(i));
let beamView=0;
const beamCameras=[
 [44,44,22,3.28,.28,446,145],
 [110,44,20,3.18,.125,265,87],
 [-145,44,25,3.51,.88,126,76],
 [231,44,23,-.47,.76,116,78],
 [44,44,23,0,Math.PI/2-.00001,512,170]
];
function setBeamView(n){
 beamView=n;
 const [x,z,h,a,b]=beamCameras[n];
 center.set(x,h,z);yaw=a;pitch=b;zoom=1;
 document.querySelectorAll('#beamViews button').forEach((btn,i)=>btn.classList.toggle('active',i===n));
 fit();
}
document.querySelectorAll('#beamViews button').forEach((b,i)=>b.onclick=()=>setBeamView(i));
const areas=['全地形','上下游河道','上游蓄水區','下游深槽','C 區近看','A 區礫灘','B 區彎道','堰前右岸','堰前左岸','街區鳥瞰','碧潭三橋','市道 110 碧潭大橋','國道 3 號碧潭橋','碧潭吊橋','堰前流向'];
function showArea(j){
 $('downViews').hidden=j!==15;
 $('stage').classList.toggle('outletView',j===15);
 if(j!==13)suspView=0;
 $('suspPanel').hidden=j!==13;
 if(j!==12)archView=0;
 $('archPanel').hidden=j!==12;
 if(j!==11)beamView=0;
 basinView=j;
 $('beamPanel').hidden=j!==11;
 city?.cut(false);city?.focus(j);
 if(j>=10&&j!==15){
   if(!$('terrain').checked)$('terrain').click();
   if(!$('cityOn').checked)$('cityOn').click();
   if(!$('bridges').checked)$('bridges').click();
 }
 document.querySelectorAll('#bridgeViews button').forEach((b,i)=>b.classList.toggle('active',i===j-11));
 $('leftPanel').hidden=j!==8;
 for(const key of ['upPanel','abPanel','cPanel'])$(key).hidden=j===8;
 view(CHANNEL);
 const [x,y]=reach.frame.node(39480);
 const [eastX,eastY]=reach.frame.node(39481);
 if(j===0){
   center.set(x,10,-y);
   pitch=Math.PI/2-.00001;
   yaw=Math.atan2(eastY-y,eastX-x);
 }else if(j===11)setBeamView(beamView);
 else if(j===12)setArchView(archView);
 else if(j===13)setSuspView(suspView);
 else if(j===14){
   center.set(104.5,13,30);pitch=Math.PI/2-.00001;yaw=0;
 }
 else if(j===15)setDownstreamView(downstreamView);
 else if(j>=9){
   const [cx,cy]=reach.frame.local(304095,j===9?2761570:2761360);
   center.set(cx,26,-cy);pitch=j===9?.79:.48;yaw=j===9?-1.15:-1.38;
 }else if(j===2)center.set(100,10,465);
 else if(j===7){
   center.set(161,11,51);
   pitch=1.32;
   yaw=Math.PI/2;
 }
 else if(j===8){
   center.set(10,12,28);
   pitch=1.36;
   yaw=Math.PI/2;
 }
 else if(j===3)center.set(0,8,-575);
 else if(j===4){
   const [cx,cy]=reach.frame.local(303748,2762247);
   center.set(cx,6,-cy);
   pitch=1.34;
   yaw=Math.PI/2+.40;
 }else if(j===5||j===6){
   const [cx,cy]=j===5?reach.frame.local(303892,2762152):reach.frame.local(303835,2762227);
   center.set(cx,6,-cy);
   pitch=1.32;
   yaw=Math.PI/2+(j===5?.32:.42);
 }
 $('title').textContent=j===15?'下游匯流':areas[j];
 $('desc').textContent=[
 '北方朝上，顯示 1.4 km × 1.4 km 地形圖幅。可切換至河道視角查看水際線。',
 presets[CHANNEL][3],
 '水流由左向右。RS 6092 以上以吊橋下游水位水平延伸至南界。',
 '水流由左向右。RS 5131 以下依後續斷面推估水面，倒伏時各情境尾水固定。',
 '由左向右流。畫面上方為左岸。比較時僅切換 C 區顯示面，北延段採 PHOTO2 與 P02 斷面推估。',
 '右岸在畫面下方。保留 RS 5131 控制線，沿下游岸坡逐漸銜接。中央淺瀨並未全數判定為乾灘。',
 '右岸在畫面下方。依正射影像岸緣及 P02 內插斷面調整顯示面，平時 5、6 分別沿用原尾水。',
 '右岸在畫面下方，水流向右。護坦依 D-115、D-116、D-124 推估，原斷面及魚道入口高程另保留。',
 '左岸在畫面上方，水流向右。近堰陡岸依 P02 斷面 RS 5691 補入岸頂與坡腳，護坦接回原地形。',
 '地上物依開放街圖定位。點選查詢地表高程，建築與橋面高度為示意。',
 '由下游往上游依序為市道 110 碧潭大橋、國道 3 號碧潭橋、碧潭吊橋。',
 '市道 110 跨越碧潭堰上游。P1 至 P9 由左岸向右岸編號。點選高程為地表，橋面請看墩位標示。',
 '雙向高架橋依開放街圖線位建模，主河段呈現三跨拱橋。',
 '西岸至東岸，橋長 186.6 m、橋寬 3.5 m。高程標示為模型值，點選查詢為地表高程。',
 '上方為攔河堰，下方為碧潭大橋。粒子亮端朝堰，兩側較慢。橫向速度分布為示意。',
 '由左往右流。上方是左岸，右岸第五孔沿獨立溢槽匯入深槽。粒子為示意。'
 ][j];
 [...$('nav').children].forEach((b,i)=>b.classList.toggle('active',i===j));
 fit();
}
areas.forEach((name,i)=>{
 if(i===14)return;
 const btn=document.createElement('button');
 if(i>=11){
   btn.textContent=['碧潭大橋','國道 3 號','碧潭吊橋'][i-11];btn.title=name;
   btn.onclick=()=>showArea(i);$('bridgeViews').appendChild(btn);return;
 }
 btn.textContent=name;btn.onclick=()=>showArea(i);$('nav').appendChild(btn);
});
"""
STYLE = """
header .switch{color:#086862;background:#edf6f4;border:1px solid #badad4;border-radius:6px;padding:7px 11px;font-size:13px;font-weight:600;text-decoration:none;white-space:nowrap}
header .switch:hover{background:#d6eeea}
@media(max-width:700px){header h1{font-size:15px;letter-spacing:0}header .switch{font-size:12px;padding:6px}header{flex-wrap:wrap;height:auto;min-height:58px;padding-block:5px}}
"""

def build(source):
    for name, other in [(WEIR,BASIN),(BASIN,WEIR)]:
        page=source
        def swap(old,new):
            nonlocal page
            if page.count(old)!=1:
                raise ValueError(f"Viewer template changed near {old[:50]}")
            page=page.replace(old,new)
        swap('<title>碧潭堰｜倒伏過程與三維水流</title>',f'<title>{name}｜新店溪碧潭堰</title>')
        swap('<h1>碧潭堰<span>新店溪　／　地形與水流示意</span></h1>',
             f'<h1>{name}<span>新店溪　／　碧潭堰</span></h1><a class="switch" href="{other}.html">{other} ↗</a>')
        swap('</style>',STYLE+'</style>')
        if name==WEIR:
            swap('resize();view(CHANNEL);scenario()', 'resize();view(0);scenario()')
            swap('id="terrain" checked','id="terrain"')
            swap('id="contours" checked','id="contours"')
            swap('for(const [i,p] of presets.entries()){','for(const [i,p] of presets.entries()){if(i===CHANNEL)continue;')
            swap("i===j));","i===(j>=CHANNEL?j+1:j)));")
        else:
            photo=(ROOT/'src/photo.js').read_text(encoding='utf8')
            correction=json.loads((ROOT/'QA/c_zone.json').read_text())
            if correction['source_sha256']!=json.loads((ROOT/'QA/channel.json').read_text())['sha256']:
                raise ValueError('Regenerate C-zone display patch for this DEM')
            c_layer=(ROOT/'src/c_layer.js').read_text(encoding='utf8').replace(
                '@@PATCH@@',json.dumps(correction,separators=(',',':')))
            ab=json.loads((ROOT/'QA/ab_zone.json').read_text())
            for file,key in [('QA/c_zone.json','c_sha256'),('src/display_bank.js','bank_sha256')]:
                if hashlib.sha256((ROOT/file).read_bytes()).hexdigest()!=ab[key]:
                    raise ValueError('Regenerate AB display patch for '+file)
            assert ab['source_sha256']==correction['source_sha256']
            assert not set(dict(correction['rows'])).intersection(dict(ab['rows']))
            c_layer=c_layer.replace('@@AB_PATCH@@',json.dumps(ab,separators=(',',':')))
            c_layer=c_layer.replace('@@NORTH@@',(ROOT/'QA/north.json').read_text())
            left=json.loads((ROOT/'QA/left_approach.json').read_text())
            assert left['source_sha256']==correction['source_sha256']
            c_layer=c_layer.replace('@@LEFT_PATCH@@',json.dumps(left,separators=(',',':')))
            swap('const reach=createReach(T,scene,water,',c_layer+'\nlet reach=createReach(T,scene,water,')
            swap('<section id="flowPanel">','''<section id="leftPanel" style="padding:10px 0" hidden>
<div class="spread"><b>堰前左岸地形</b><button id="leftLow">全倒近看</button></div>
<div class="row" style="margin-top:6px"><button id="leftBefore">修正前</button><button id="leftAfter">修正後</button></div>
<p id="leftNote" style="font-size:12px"></p>
</section><section id="upPanel" style="padding:10px 0">
<div class="spread"><b>堰前右岸地形</b><button id="upLow">全倒近看</button></div>
<div class="row" style="margin-top:6px"><button id="upBefore">修正前</button><button id="upAfter">修正後</button></div>
<p id="upNote" style="font-size:12px"></p>
</section><section id="abPanel" style="padding:10px 0">
<b>A、B 區右岸地形</b>
<div class="row" style="margin-top:6px"><button id="abBefore">修正前</button><button id="abAfter">修正後</button></div>
<p id="abNote" style="font-size:12px"></p>
</section><section id="cPanel" style="padding:10px 0">
<div class="spread"><b>C 區左岸與河中灘地</b><button id="cFocus">定位</button></div>
<div class="row" style="margin-top:6px"><button id="cBefore">修正前</button><button id="cAfter">修正後</button></div>
<p style="font-size:12px">修正後採 P02 內插斷面與影像岸線推估地形，未經實測。兩版沿用同一尾水。</p>
</section><section id="flowPanel">''')
            swap('<aside>','''<aside>
<section id="photoPanel" style="padding:12px 0">
<label style="font-weight:bold"><input type="checkbox" id="photoOn">國土測繪中心正射影像</label>
<label style="margin:6px 0">透明度<input style="flex:1;min-width:45px" id="photoAlpha" type="range" min="0" max="100" value="25" disabled><output id="photoValue">25%</output></label>
<p id="photoStatus" role="status"></p>
<p style="font-size:12px">關閉「顯示水流」可看影像原有水際線。</p>
</section>''')
            swap('<div id="tags">','''<a id="photoCredit" hidden target="_blank" rel="noopener" href="https://maps.nlsc.gov.tw/S09SOA/pro/Wmts_ajax_list.jsp" style="position:absolute;right:10px;top:70px;z-index:3;background:#ffffffeb;color:#174847;border-radius:4px;padding:3px 6px;font-size:11px">影像 © 內政部國土測繪中心 · PHOTO2</a><div id="tags">''')
            context=json.loads((ROOT/'QA/city.json').read_text(encoding='utf8'))
            del context['roads']  # draped from the corresponding offline texture
            city=(ROOT/'src/beam.js').read_text(encoding='utf-8-sig')+'\n'
            city+=(ROOT/'src/freeway.js').read_text(encoding='utf-8-sig')+'\n'
            city+=(ROOT/'src/suspension.js').read_text(encoding='utf-8-sig')+'\n'
            city+=(ROOT/'src/city.js').read_text(encoding='utf-8-sig').replace(
                '@@CITY_DATA@@',json.dumps(context,ensure_ascii=False,separators=(',',':'))).replace(
                '@@ROAD_IMG@@',base64.b64encode((ROOT/'QA/streets.png').read_bytes()).decode())
            surfaces=(ROOT/'src/downstream.js').read_text(encoding='utf-8-sig')+'\n'+(ROOT/'src/scenery.js').read_text(encoding='utf8').replace(
                '@@COVER@@',base64.b64encode((ROOT/'QA/cover.png').read_bytes()).decode())
            swap('new ResizeObserver(resize)',photo+'\nconst ortho=addPhoto(T,reach.ground,request);\n'+city+
                 '\nvar city=addCity(T,scene,reach,request);\n'+surfaces+
                 '\nvar scenery=installScenery();\nnew ResizeObserver(resize)')
            swap('if(playing)water.time.value+=dt;',
                 'if(playing){water.time.value+=dt;scenery.advance(dt)}')
            swap('cam.bottom=-cam.top;cam.updateProjectionMatrix();',
                 'cam.bottom=-cam.top;cam.updateProjectionMatrix();scenery.prepare();')
            swap('window.review={nodes:', 'window.review={scenery,nodes:')
            swap('floor.visible=!active;', 'floor.visible=!active;city?.sync(active);')
            swap('!reach.ground.visible?[]:Object.entries(reach.sections)',
                 '!reach.ground.visible||basinView>=14?[]:basinView>=9?(city?.names()||[]):Object.entries(reach.sections)')
            swap("const margin=['pool','initial','section'].includes(k)?69:28;",
                 "const margin=k==='bridgeName'?(W<520?45:60):['pool','initial','section'].includes(k)?69:28;")
            swap('</style>', '''#bridgeViews{display:flex;gap:4px;margin:8px 0}
#bridgeViews button{flex:1;padding:6px 1px;font-size:12px;white-space:nowrap}
#beamPanel{padding:12px 0;border-bottom:1px solid #d9e2df}
#beamViews{display:flex;gap:3px;margin:8px 0}#beamViews button{flex:1;font-size:12px;padding:5px 1px;white-space:nowrap}
#beamPanel p{font-size:12px;margin:6px 0}#beamPanel .row{margin:8px 0}
#archPanel,#suspPanel{padding:12px 0;border-bottom:1px solid #d9e2df}
#archViews,#suspViews{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin:8px 0}
#archViews button,#suspViews button{font-size:12px;padding:5px;white-space:nowrap}
#archPanel p,#suspPanel p{font-size:12px;margin:6px 0}#archPanel .row,#suspPanel .row{margin:8px 0}
@media(max-width:700px){#stage #caseFlag{bottom:74px}#stage #hint{bottom:17px}#stage nav{gap:3px;left:8px;right:6px}#stage nav button{font-size:12px;padding:5px 6px}#stage .tools{bottom:40px}}
</style>''')
            swap('Math.min(130,Math.max(25,span*.58))','Math.min(1150,Math.max(25,span*.66))')
            swap('near:2,far:620','near:2,far:3100')
            swap('new V(-155,205,-62)','new V(-155,205,-62).multiplyScalar(5)')
            swap('<aside>','''<aside>
<section hidden id="suspPanel">
<div class="spread"><b>碧潭吊橋</b><label><input type="checkbox" id="suspMarks">橋面高程</label></div>
<div class="row"><button id="suspBefore">修正前</button><button id="suspAfter">修正後</button></div>
<div id="suspViews"><button>全橋</button><button>主索側視</button><button>西岸</button><button>東岸</button><button>橋面</button><button>俯視</button></div>
<p id="suspNote" aria-live="polite"></p>
</section>
<section hidden id="archPanel">
<div class="spread"><b>國道 3 號 · 碧潭橋</b><label><input type="checkbox" id="archMarks">墩位</label></div>
<div class="row"><button id="archBefore">修正前</button><button id="archAfter">修正後</button></div>
<div id="archViews"><button>主橋</button><button>倒三角拱</button><button>安坑端</button><button>隧道口</button><button>全橋</button><button>俯視</button></div>
<p id="archNote" aria-live="polite"></p>
<p>S 南下、N 北上。修正後可標示墩軸處的橋面推估高程。洞口僅展示入口段。點選地圖仍查詢地表。</p>
</section>
<section hidden id="beamPanel">
<div class="spread"><b>碧潭大橋 · 市道 110</b><label><input type="checkbox" id="beamMarks">墩位</label></div>
<div class="row"><button id="beamBefore">修正前</button><button id="beamAfter">修正後</button></div>
<div id="beamViews"><button>全橋</button><button>橋墩</button><button>左岸</button><button>右岸</button><button>俯視</button></div>
<p id="beamNote" aria-live="polite"></p>
<p>墩位標示為橋面推估高程，P1 從左岸起算。點選地圖仍查詢地表。俯視時可關閉地上物，比對下方正射影像。</p>
</section>
<section id="cityPanel" style="padding:12px 0">
<div class="spread"><label style="font-weight:bold"><input type="checkbox" checked id="cityOn">地上物</label><button id="cityView">街區鳥瞰</button></div>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;margin:8px 0">
<label><input type="checkbox" checked id="bridges">跨河橋梁</label>
<label><input type="checkbox" checked id="buildings">周邊建築</label>
<label><input type="checkbox" checked id="streets">道路與步道</label>
<label><input type="checkbox" checked id="dykes">堤岸與擋土牆</label>
<label><input type="checkbox" checked id="trees">樹木</label>
</div>
<div id="bridgeViews" aria-label="橋梁近看"></div>
<p style="font-size:12px">依開放街圖已繪範圍展示。缺值樓高、橋面、墩位、路寬及堤頂尺寸為推估。岸線近看時自動隱藏，可手動開啟。</p>
</section>''')
            swap('<nav id="nav">','''<a id="osmCredit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener" style="position:absolute;bottom:2px;right:6px;z-index:3;background:#ffffffdf;color:#245253;font-size:10px;padding:1px 4px">© OpenStreetMap contributors · ODbL</a><nav id="nav">''')
            bank=(ROOT/'src/display_bank.js').read_text(encoding='utf8')
            swap('function createReach(T,scene,water,grid,heights){',bank+"""
const smoothBank=new URLSearchParams(location.search).get('bank')!=='original';
function buildReach(T,scene,water,grid,heights,refineLeft){

""")
            swap('const g=new T.PlaneGeometry(1,1,size-1,size-1);', '''const g=new T.PlaneGeometry(1,1,size-1,size-1);
  const extra=refineLeft(T,g,frame,grid,heights,tailProfile(grid,5).level);
  const numPoints=g.attributes.position.count;''')
            swap('new Float32Array(3*heights.length)','new Float32Array(3*numPoints)')
            swap('for(let i=0;i<heights.length;i++){','for(let i=0;i<numPoints;i++){')
            swap('const [x,y]=frame.node(i),h=heights[i];',
                 'const [x,y,h]=i<heights.length?[...frame.node(i),heights[i]]:extra[i-heights.length];')
            swap('<section id="terrainPanel">','''<section id="terrainPanel">
<div class="line"><b id="bankMode"></b><a id="bankSwitch"></a></div>
<p class="fine">右岸平滑僅供視覺比較，點選為顯示面高程。原始地形檔與尾水條件不變。</p>''')
            swap('resize();view(CHANNEL);scenario()',"""resize();
 $('bankMode').textContent=smoothBank?'右岸平滑顯示':'原斷面修整版';
 $('bankSwitch').textContent=smoothBank?'查看改善前':'查看改善後';
 $('bankSwitch').href=smoothBank?'?bank=original':'?bank=smooth';
 if(cParams.get('flow')==='6')$('reportFlow').value='5';
 $('cityView').onclick=()=>{showArea(9);if(!$('terrain').checked)$('terrain').click();if(!$('cityOn').checked)$('cityOn').click()};
 showArea(cParams.has('arch')?12:cParams.has('beam')?11:cParams.has('left')?8:cParams.has('up')?7:cParams.has('ab')?(cParams.get('ab')==='A'?5:6):cParams.has('cz')?4:cParams.has('bank')?3:cParams.has('city')?(cParams.get('city')==='bridges'?10:9):0);scenario(cParams.has('up')||cParams.has('left')?1:0);
 initCViews();
 if(cParams.has('outflow')){
   if($('otherLine').checked)$('otherLine').click();
   if(cParams.get('gate')==='down')scenario(1);
   const initialAngle=Number(cParams.get('angle'));
   if(['joint','join1','join2','join3','join4','baffles','gap1','gap2','gap3','gap4','teeth','combined','chute','basin','transfer','westFW','eastFW','corridor','seam','reach','channel','shoal','exit','tip','outlets','fwy','poolwide','piers'].includes(cParams.get('outflow'))&&cParams.has('angle')&&initialAngle>=0&&initialAngle<=40)scenario(1-initialAngle/40);
   if(['joint','join1','join2','join3','join4','baffles','gap1','gap2','gap3','gap4','teeth','combined','chute','basin','transfer','westFW','eastFW','corridor','seam','outlets','channel','shoal','narrow','leftarm','tip','exit','reach','poolwide','piers','fwy'].includes(cParams.get('outflow'))&&cParams.has('alpha')){
     $('photoAlpha').value=cParams.get('alpha');$('photoOn').click();
   }
   if(cParams.get('outflow')==='compare'&&window.parent!==window){
     document.body.classList.add('comparisonFrame');
     playing=false;ren.setPixelRatio(1);resize();
     let queued=false;
     window.addEventListener('message',event=>{
  const m=event.data;
       if(event.source!==window.parent||m?.type!=='bitan-down'||!Object.hasOwn(downstreamViews,m.view)
          ||!Number.isFinite(m.time)||m.time<0)return;
       if(['joint','join1','join2','join3','join4','baffles','gap1','gap2','gap3','gap4','teeth','combined','chute','basin','transfer','westFW','eastFW','corridor','seam','reach','channel','shoal','exit','tip','outlets','poolwide','piers','fwy'].includes(m.view)&&Number.isFinite(m.angle)&&m.angle>=0&&m.angle<=40&&Math.abs(frame.angle-m.angle)>.00001)
         setProgress(1-m.angle/40);
       if(m.view==='fwy'&&['both','left','right'].includes(m.bank)){
         const camera={both:[45,-290,13,1.559,342,211],left:[-22,-251,13,1.559,156,83],right:[107,-333,13,1.559,156,83]}[m.bank];
         if(downstreamViews.fwy[0]!==camera[0]){
           downstreamViews.fwy=camera;setDownstreamView('fwy');
         }
       }
       if(m.view!==downstreamView)setDownstreamView(m.view);
       if(m.view==='poolwide'&&['wide','join'].includes(m.bank)){
         const camera=m.bank==='join'?[78,-151,13,1.557,327,215]:[55,-272,14,1.53,729,304];
         if(downstreamViews.poolwide[0]!==camera[0]){
           downstreamViews.poolwide=camera;setDownstreamView('poolwide');
         }
       }
       const enablePhoto=['joint','join1','join2','join3','join4','baffles','gap1','gap2','gap3','gap4','teeth','combined','chute','basin','transfer','westFW','eastFW','corridor','seam','outlets','channel','shoal','narrow','leftarm','tip','exit','reach','poolwide','piers','fwy'].includes(m.view)&&m.photo===true;
       if(enablePhoto!==$('photoOn').checked)$('photoOn').click();
       if(enablePhoto&&Number.isFinite(m.alpha)&&Number($('photoAlpha').value)!==m.alpha){
          $('photoAlpha').value=m.alpha;$('photoAlpha').dispatchEvent(new Event('input'));
       }
       if(typeof m.trace==='boolean'&&$('gateMark').checked!==m.trace){
         $('gateMark').checked=m.trace;
         request();
       }
       scenery.isolate(['joint','join1','join2','join3','join4','baffles','gap1','gap2','gap3','gap4','teeth','combined','chute','basin'].includes(m.view) && m.isolate===true);
       scenery.seek(m.time);
       if(!queued&&!dirty){
         queued=true;
         requestAnimationFrame(()=>{queued=false;if(!dirty)ren.render(scene,cam)});
       }
     });
     requestAnimationFrame(()=>window.parent.postMessage({type:'bitan-ready',
       flow:String(Number($('reportFlow').value)+1),gate:frame.progress===1?'down':'up'},'*'));
   }
 }""")
            swap('running=true;hold=1.6;displayFrame();','running=!cParams.has("arch")&&!cParams.has("beam")&&!cParams.has("cz")&&!cParams.has("ab")&&!cParams.has("up")&&!cParams.has("left");hold=1.6;displayFrame();')
            swap("terrainPick?'5 m DEM · 斷面修整'","terrainPick?(basinView===8&&leftOn?'左岸局部三角網 · RS 5691':'5 m DEM · 斷面修整'+(abOn?' + AB':'')+(cOn?' + C':'')+(upOn?' + 堰前右岸':''))")
            start=page.index('for(const [i,p] of presets.entries()){')
            end=page.index('for(let j=1;j<=5;j++)',start)
            page=page[:start]+BASIN_NAV+page[end:]
            swap('function fit(){const p=',"""function fit(){
 if(preset===CHANNEL){
   if(basinView===15){
     const [w,h]=downstreamViews[downstreamView].slice(-2);
     span=Math.max(w,h*W/H)/zoom;request();return;
   }
   const [w,h]=basinView===13?suspCameras[suspView].slice(-2):basinView===12?archCameras[archView].slice(-2):basinView===11?beamCameras[beamView].slice(-2):[[1520,1580],[1573,475],[780,410],[815,460],[332,213],[215,122],[245,133],[226,148],[120,54],[1690,1080],[875,430],null,null,null,[242,102]][basinView];
   span=Math.max(w,h*W/H)/zoom;request();return;
 }
 const p=""")
            swap("$('home').onclick=()=>view(preset,Number($('gateSel').value));","$('home').onclick=()=>showArea(basinView);")
            swap('if(k)view(k===5?5:4,k);else track()', 'track()')
            swap('75,-75,.1,1500','75,-75,.1,3800')
            swap('multiplyScalar(430).add(center)','multiplyScalar(1700).add(center)')
            swap('cam.lookAt(center);','''cam.lookAt(center);
 // Keep continuous terrain and water in the two low-angle bridge views.
 if(city){
   const archFront=basinView===12&&archView<2&&Math.abs(yaw-archCameras[archView][3])<.07&&pitch<.33;
   const suspFront=basinView===13&&suspView<2&&Math.abs(yaw-suspCameras[suspView][3])<.07&&pitch<.48;
   city.foreground.value=archFront?1650:suspFront?(suspView===1?1694:1675):0;
 }''')
            swap('aria-label="碧潭堰三維構造物"','aria-label="碧潭全地形與上下游河道"')
            swap('<aside>','''<aside>
<section id="look">
 <div class="spread"><h2>地表與水流</h2><label><input type="checkbox" id="natural" checked>自然材質</label></div>
 <div class="spread">
  <label><input type="checkbox" id="particles" checked>流向粒子</label>
  <button id="seePool">堰前流向</button>
  <button id="seeFlow">河道近看</button>
 </div>
 <div class="spread"><button id="seeTail">下游匯流</button><a id="outLink" href="../docs/downstream/index.html" target="_blank" rel="noopener">平時 5、6 四格比較 ↗</a></div>
 <div id="downViews" hidden>
 <div class="spread"><button data-down-view="corridor">吊橋至出口</button><button data-down-view="seam">跨堰銜接</button></div>
<div class="spread"><button data-down-view="poolwide">上游蓄水區</button><button data-down-view="fwy">國3橋墩</button><button data-down-view="piers">橋墩繞流</button></div>
 <div class="spread"><button data-down-view="channel">深槽彎道</button><button data-down-view="shoal">C 區沙洲</button></div>
 <div class="spread"><button data-down-view="leftarm">左汊近看</button><button data-down-view="narrow">右汊近看</button><button data-down-view="tip">洲尾匯流</button><button data-down-view="exit">深槽出口</button></div>
<div class="spread"><button data-down-view="reach">全河道</button><button data-down-view="overview">堰下全景</button><button data-down-view="merge">閘門匯流</button><button data-down-view="bar">礫灘深槽</button></div>
 <div class="spread"><button data-down-view="main">第一至第四孔</button><button data-down-view="apron">消能池與護床</button></div>
 <div class="spread"><button data-down-view="fixed">左岸固定堰</button><button data-down-view="gravel">左灘近看</button><button data-down-view="right">右岸固定堰</button></div>
 <div class="spread"><button data-down-view="fifth">第五孔全段</button><button data-down-view="bend">出口近看</button></div>
 <div class="spread"><button data-down-view="joint">出口至護床</button><button data-down-view="combined">五孔至深槽</button></div>
 <div id="gateNote" hidden>
  <label><input id="gateMark" type="checkbox" checked><span id="gateCaption"></span></label>
  <p id="gateHint"></p>
 </div>
 <p>橋墩近景由下向上流，其餘視角由左向右流。兩岸及淺灘減速為示意，未計算分孔流量。</p>
 </div>
 <div class="spread"><a href="../docs/downstream/release.html" target="_blank" rel="noopener">全河道三門況比較 ↗</a>
 <label title="固定視角重用地形與橋梁，依裝置限制畫素數。關閉可檢視原解析度。"><input type="checkbox" id="fastView" checked>流暢模式</label></div>
 <label>速度<input type="range" id="particleRate" min="1" max="40" step="1" value="16"><output for="particleRate" id="speedOut">16×</output></label>
 <label>密度<input type="range" id="particleDensity" min="25" max="200" step="5" value="100"><output for="particleDensity" id="densityOut">100%</output></label>
 <p><i aria-hidden="true"></i>亮端朝下游。堰前朝攔河堰，中央快、兩岸慢，速度分布為示意。平時 5、6 下游依斷面均速推估。</p>
</section>''')
            swap('</style>','''#look{padding:12px 0 10px}#look .spread{margin-bottom:8px}
#look h2{margin:0}#look button{font-size:12px;padding:3px 9px}
#downViews .spread{gap:4px}
#downViews button{flex:1;padding-inline:3px}
#downViews button[aria-pressed=true]{background:#006c65;color:white}
#look a{color:#05655e;font-size:12px}
#stage.outletView #hint{display:none}
.comparisonFrame header,.comparisonFrame aside,.comparisonFrame #workbench>:not(#stage),.comparisonFrame #stage>:not(canvas):not(#osmCredit):not(.bayNumber){display:none!important}
#stage .bayNumber{position:absolute;transform:translate(-50%,-50%);border-radius:50%;width:23px;height:23px;font:bold 14px/21px system-ui;text-align:center;color:#fffada;background:#083638e6;border:1px solid #ffe5a2;pointer-events:none;z-index:2}
.comparisonFrame #stage .bayNumber{width:19px;height:19px;font-size:12px;line-height:17px}
@media(max-width:470px){.comparisonFrame #stage .bayNumber{width:15px;height:15px;font-size:10px;line-height:13px}}
#stage .bayNumber.fixedSpan,.comparisonFrame #stage .bayNumber.fixedSpan{width:auto;padding:0 5px;white-space:nowrap;border-radius:5px;font-size:11px}
@media(max-width:470px){.comparisonFrame #stage .bayNumber.fixedSpan{padding:0 3px;font-size:9px}}
body.comparisonFrame,.comparisonFrame main,.comparisonFrame #workbench,.comparisonFrame #stage{width:100%!important;height:100%!important;min-height:0!important;max-height:none!important;margin:0!important;padding:0!important;display:block!important;overflow:hidden!important}
.comparisonFrame #stage{position:fixed!important;inset:0;pointer-events:none}
.comparisonFrame #osmCredit{font-size:8px!important}
#look>label{margin:5px 0;gap:10px}#look input[type=range]{flex:1;min-width:40px}
#look output{width:42px;text-align:right;color:#05655e;font-size:13px}
#look p{font-size:12px;line-height:1.55;margin:7px 0 0}
#look i{display:inline-block;width:41px;background:linear-gradient(90deg,#c2d9d4,#067769 91%,#11484d);height:4px;border-radius:4px;margin:0 6px 3px 0}
</style>''')
            swap('<button id="pairDown">','<button id="pairHalf">半倒 20°</button><button id="pairDown">')
            swap("$('pairUp').onclick=()=>scenario(0);","$('pairUp').onclick=()=>scenario(0);$('pairHalf').onclick=()=>scenario(.5);")
            swap("$('pairDown').setAttribute('aria-pressed',String(atEnd));","$('pairDown').setAttribute('aria-pressed',String(atEnd));$('pairHalf').setAttribute('aria-pressed',String(Math.abs(angle-20)<1e-6));")
            swap('if(now-last>=31){','if(now-last>=31&&frameAvailable()){')
            swap('setProgress(1-m.angle/40);','setProgress(1-m.angle/40,false);')
            swap('canvas,antialias:true,alpha:true', "canvas,antialias:new URLSearchParams(location.search).get('quality')==='full',alpha:true")
            swap("new ResizeObserver(resize)",(ROOT/'src/performance.js').read_text(encoding='utf8')+'\nnew ResizeObserver(resize)')
            swap('ren.setSize(W,H,false);fit()', 'fitBuffer();fit()')
            swap('ren.setPixelRatio(1);resize()', 'resize()')
            swap('requestAnimationFrame(draw)', 'requestAnimationFrame(()=>{if(dirty)draw()})')
            swap('ren.shadowMap.needsUpdate=true;', 'valid=false;ren.shadowMap.needsUpdate=true;')
            swap(' ren.render(scene,cam);\n const m=', ' stripDetail();\n if(animated===true)ren.render(scene,cam);else paintFlow();\n const m=')
            swap('if(playing&&!moving&&!dirty)ren.render(scene,cam);','if(playing&&!moving&&!dirty)paintFlow();markFrame();')
            swap('if(!dirty)ren.render(scene,cam)', 'if(!dirty)paintFlow()')
            swap("playing?'暫停水紋':'播放水紋'","playing?'暫停水紋與粒子':'播放水紋與粒子'")
            swap('showArea(cParams.has(\'arch\')?12:',"showArea(cParams.has('outflow')?15:cParams.has('forebay')?14:cParams.has('river')?1:cParams.has('susp')?13:cParams.has('arch')?12:")
            swap('running=!cParams.has("arch")','running=!cParams.has("outflow")&&!cParams.has("forebay")&&!cParams.has("river")&&!cParams.has("susp")&&!cParams.has("arch")')
        (ROOT/f'{name}.html').write_text(page,encoding='utf8')

if __name__=='__main__':
    build((ROOT/'碧潭堰_互動檢視.html').read_text(encoding='utf8'))




