/* Seasonal site themes: client-side only, live Google Sheet.
   Preview with ?theme=christmas|easter|melbourne-cup|new-year|chinese-new-year|diwali|halloween|working-bee
   or a slam name (ao, australian-open, rg, roland-garros, wim, wimbledon, us, us-open)
   (persists for this tab via sessionStorage).
   ?theme=none or ?theme=auto clears the preview and returns to the sheet (none also
   forces the normal site on that one page). Christmas and New Year support ?fx=now (Christmas also ?santa=now).

   A seasonal theme (festive or slam) first overrides any saved colour-picker
   choice. Once that period has been shown, a visitor's picker choice sticks
   until the next seasonal period starts (the same theme next year is a new
   period). When no period is active, the saved picker choice applies as usual.
   ?theme= previews are unchanged and do not write those localStorage flags. */
(function(){
  var CONTENT='1VqoOP7ec88J1Rl-DN7PtynWBuAoA3McwAMSIjn8o-FA';
  var KEYS={
    christmas:{cls:'theme-christmas', def:'Merry Christmas from DTC'},
    easter:{cls:'theme-easter', def:'Happy Easter from DTC'},
    'melbourne-cup':{cls:'theme-melbourne-cup', def:'Happy Cup Day from DTC'},
    'new-year':{cls:'theme-new-year', def:'Happy New Year from DTC'},
    'chinese-new-year':{cls:'theme-chinese-new-year', def:'Happy Chinese New Year from DTC'},
    diwali:{cls:'theme-diwali', def:'Happy Diwali from DTC'},
    halloween:{cls:'theme-halloween', def:'Happy Halloween from DTC'},
    ao:{cls:'theme-ao', def:'Australian Open time at DTC', slam:true},
    rg:{cls:'theme-rg', def:'Roland-Garros time at DTC', slam:true},
    wim:{cls:'theme-wim', def:'Wimbledon time at DTC', slam:true},
    us:{cls:'theme-us', def:'US Open time at DTC', slam:true},
    'working-bee':{cls:'theme-working-bee', def:'Lend a hand — working bee time at DTC'}
  };
  var CACHE='dtc-season-theme';
  var root=document.documentElement;
  var override=null, current=null, pending=false, season=null, lastRows=null, sheetReady=false;
  var PRESENTED='dtc-season-presented';
  var DISMISSED='dtc-season-dismissed';

  function normKey(s){
    s=(s||'').toString().trim().toLowerCase().replace(/[_\s]+/g,'-').replace(/['’]/g,'');
    if(s==='cup'||s==='melbournecup'||s==='melbourn-cup')s='melbourne-cup';
    if(s==='spooky'||s==='halloweeen'||s==='hallowe-en')s='halloween';
    if(s==='newyear'||s==='nye'||s==='new-years'||s==='new-years-eve')s='new-year';
    if(s==='cny'||s==='lunar-new-year'||s==='lunar'||s==='chinese-newyear'||s==='chinesenewyear')s='chinese-new-year';
    if(s==='deepavali'||s==='deepawali')s='diwali';
    if(s==='australian-open'||s==='australianopen'||s==='aussie-open'||s==='australian')s='ao';
    if(s==='roland-garros'||s==='rolandgarros'||s==='french-open'||s==='frenchopen'||s==='roland')s='rg';
    if(s==='wimbledon')s='wim';
    if(s==='us-open'||s==='usopen'||s==='u-s-open'||s==='uso')s='us';
    if(s==='workingbee'||s==='working-bees'||s==='workingbees')s='working-bee';
    return KEYS[s]?s:'';
  }
  function pickerChoice(){
    try{
      var t=localStorage.getItem('dtc-theme');
      return t===null?null:t;
    }catch(e){return null}
  }
  function restorePickerTheme(){
    var choice=pickerChoice();
    if(choice)root.dataset.theme=choice;
    else delete root.dataset.theme;
  }
  function syncPickerPressed(){
    var cur=root.dataset.theme||'';
    document.querySelectorAll('.themes button,.tpop button').forEach(function(x){
      if(x.dataset&&('t' in x.dataset))x.setAttribute('aria-pressed',x.dataset.t===cur);
    });
  }
  function readLS(k){try{return localStorage.getItem(k)}catch(e){return null}}
  function writeLS(k,v){try{if(v)localStorage.setItem(k,v);else localStorage.removeItem(k)}catch(e){}}
  function periodId(key,start){
    key=normKey(key);
    if(!key||!start)return '';
    return key+':'+start.getFullYear()+'-'+String(start.getMonth()+1).padStart(2,'0')+'-'+String(start.getDate()).padStart(2,'0');
  }
  var PREVIEW='dtc-theme-preview';
  function queryTheme(){
    try{
      var m=location.search.match(/[?&]theme=([^&]*)/i);
      if(!m)return null;
      var raw=decodeURIComponent(m[1].replace(/\+/g,' ')).trim().toLowerCase();
      if(raw==='auto'||raw==='default'||raw==='sheet')return 'auto';
      if(raw===''||raw==='none'||raw==='off'||raw==='0'||raw==='normal')return '';
      return normKey(raw)||null;
    }catch(e){return null}
  }
  function readPreview(){
    try{
      var k=sessionStorage.getItem(PREVIEW);
      return k?normKey(k):'';
    }catch(e){return ''}
  }
  function writePreview(key){
    try{
      if(key)sessionStorage.setItem(PREVIEW,key);
      else sessionStorage.removeItem(PREVIEW);
    }catch(e){}
  }
  function melbourneToday(){
    try{
      var s=window.__dtcToday;
      if(typeof s!=='string'||!s)s=sessionStorage.getItem('__dtcToday')||'';
      if(typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)){
        var a=s.split('-');
        return new Date(+a[0],+a[1]-1,+a[2]);
      }
    }catch(e){}
    var p=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Melbourne',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()).split('-');
    return new Date(+p[0],+p[1]-1,+p[2]);
  }
  function ymd(d){return d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate()}
  function parseDate(c){
    if(!c)return null;
    var v=c.v;
    if(typeof v==='string'){
      var m=v.match(/^Date\((\d+),(\d+),(\d+)/);
      if(m)return new Date(+m[1],+m[2],+m[3]);
    }
    if(typeof v==='number'&&isFinite(v)){
      var epoch=new Date(Date.UTC(1899,11,30));
      epoch.setUTCDate(epoch.getUTCDate()+Math.floor(v));
      return new Date(epoch.getUTCFullYear(),epoch.getUTCMonth(),epoch.getUTCDate());
    }
    var s=((c.f!=null?c.f:v)||'')+'';
    var dm=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    return dm?new Date(+dm[3],+dm[2]-1,+dm[1]):null;
  }
  function cell(c){
    if(!c||c.v==null||c.v==='')return '';
    return String(c.v).trim();
  }
  function isYes(c){
    var s=cell(c).toLowerCase();
    if(!s&&c&&c.f)s=String(c.f).trim().toLowerCase();
    return s==='yes'||s==='y'||s==='true';
  }
  function inRange(start,end,today){
    if(!start||!end)return false;
    var t=ymd(today);
    return ymd(start)<=t&&t<=ymd(end);
  }
  function apply(key,msg,opts){
    opts=opts||{};
    key=normKey(key);
    Object.keys(KEYS).forEach(function(k){root.classList.remove(KEYS[k].cls)});
    restorePickerTheme();
    var id=periodId(key,opts.start);
    season=key?{key:key,msg:(msg&&String(msg).trim())||KEYS[key].def,start:opts.start||null,id:id}:null;
    var show=false;
    if(key){
      if(opts.force)show=true;
      else if(id){
        if(readLS(PRESENTED)!==id){
          writeLS(PRESENTED,id);
          if(readLS(DISMISSED)!==id)writeLS(DISMISSED,'');
          show=true;
        }else show=readLS(DISMISSED)!==id;
      }else show=true;
    }
    if(show){
      delete root.dataset.theme;
      root.classList.add(KEYS[key].cls);
      current=season;
    }else{
      current=null;
      restorePickerTheme();
    }
    if(document.body){mountRibbon();syncCopy();syncPickerPressed()}
  }
  function syncCopy(){
    var cny=current&&current.key==='chinese-new-year';
    document.querySelectorAll('p.note').forEach(function(el){
      if(!el.dataset.dtcNote)el.dataset.dtcNote=el.textContent;
      el.textContent=cny?el.dataset.dtcNote.replace('in red','in gold'):el.dataset.dtcNote;
    });
  }
  function mountRibbon(){
    var el=document.getElementById('dtc-season');
    if(!current){if(el)el.parentNode.removeChild(el);syncFx();return}
    if(!el){
      el=document.createElement('div');
      el.id='dtc-season';
      el.className='season-ribbon';
      el.setAttribute('role','status');
      el.innerHTML='<span class="season-ribbon-icon" aria-hidden="true"></span><span class="season-ribbon-msg"></span><span class="season-ribbon-icon" aria-hidden="true"></span>';
      var header=document.querySelector('header');
      if(header&&header.parentNode)header.parentNode.insertBefore(el,header.nextSibling);
      else document.body.insertBefore(el,document.body.firstChild);
    }
    el.querySelector('.season-ribbon-msg').textContent=current.msg;
    syncFx();
  }

  /* ---- Working Bee: small bees wandering across the viewport ---- */
  var bees=null;
  function beeMode(){
    var w=document.documentElement.clientWidth||window.innerWidth;
    return w<=700?'mobile':w<=1100?'tablet':'desktop';
  }
  function startBees(){
    function rand(a,b){return a+Math.random()*(b-a)}
    function clamp(v,a,b){return Math.max(a,Math.min(b,v))}
    var layer=document.createElement('div');
    layer.id='dtc-bees';
    layer.setAttribute('aria-hidden','true');
    document.body.appendChild(layer);
    bees={layer:layer};
    var state=bees,list=[],mode='',W=0,H=0,top=0,bottom=0,last=0,raf=0,boundsAge=0;
    var header=document.querySelector('header'),mbar=document.querySelector('.mbar');

    function measure(){
      W=document.documentElement.clientWidth||window.innerWidth;
      H=window.innerHeight;
      top=0;bottom=H;
      var els=[document.querySelector('.dtc-test'),header,document.getElementById('dtc-season')];
      els.forEach(function(el){
        if(!el)return;
        var r=el.getBoundingClientRect();
        if(r.bottom>0&&r.top<H)top=Math.max(top,r.bottom);
      });
      if(document.getElementById('dtc-season'))top+=12;
      if(mbar){
        var m=mbar.getBoundingClientRect();
        if(m.height&&getComputedStyle(mbar).display!=='none')bottom=Math.min(bottom,m.top);
      }
      top=clamp(top,0,H);
      bottom=Math.max(top,bottom);
      layer.style.clipPath='inset('+top.toFixed(1)+'px 0 '+(H-bottom).toFixed(1)+'px 0)';
    }
    function limits(b){
      var pad=b.size/2+8;
      var x0=Math.min(pad,W/2),x1=Math.max(x0,W-pad);
      var y0=Math.min(top+pad,(top+bottom)/2);
      var y1=Math.max(y0,bottom-pad-12);
      return {x0:x0,x1:x1,y0:y0,y1:y1};
    }
    function bind(b,x,y){
      var l=limits(b);
      return {x:clamp(x,l.x0,l.x1),y:clamp(y,l.y0,l.y1)};
    }
    function sidePoint(b,side){
      var l=limits(b),fx;
      /* Mostly wander toward the sides, leaving the central text easy to read. */
      if(Math.random()<(mode==='mobile'?.92:.82)){
        if(side===undefined)side=Math.random()<.5?0:1;
        fx=side===0?rand(0,.28):rand(.72,1);
      }else fx=rand(.25,.75);
      return {
        x:l.x0+(l.x1-l.x0)*fx,
        y:l.y0+(l.y1-l.y0)*Math.random()
      };
    }
    function destination(b){
      var hero=document.querySelector('.hero'),p=null;
      if(hero&&Math.random()<(mode==='mobile'?.25:.48)){
        var r=hero.getBoundingClientRect(),x,y;
        if(W>1100){
          var mid=W<=1320;
          var size=mid?160:clamp(W*.18,145,240);
          var inset=mid?10:Math.max(W*.015,W/2-710);
          x=(Math.random()<.5)?inset+size/2:W-inset-size/2;
          y=r.top+(mid?(r.height-size)*.35: (r.height-size)/2)+size*.35;
        }else{
          var mobile=W<=700,total=mobile?238:280;
          var i=Math.floor(Math.random()*5);
          x=W/2-total/2+(28+i*56)*total/280;
          y=r.top+(mobile?32:40);
        }
        if(y>top+b.size&&y<bottom-b.size-20)p=bind(b,x+rand(-18,18),y-rand(5,20));
      }
      if(!p){
        function choose(){
          if(mode==='mobile'&&Math.random()<.88){
            var l=limits(b);
            var f=b.home===0?rand(0,.09):rand(.91,1);
            return {x:l.x0+(l.x1-l.x0)*f,y:l.y0+(l.y1-l.y0)*Math.random()};
          }
          return sidePoint(b);
        }
        p=choose();
        /* Avoid repeatedly choosing a destination right beside the bee. */
        for(var n=0;n<4&&Math.hypot(p.x-b.x,p.y-b.y)<Math.min(180,W*.3);n++)p=choose();
      }
      return p;
    }
    function fly(b){
      var p=destination(b),dx=p.x-b.x,dy=p.y-b.y,d=Math.hypot(dx,dy)||1;
      b.sx=b.x;b.sy=b.y;b.tx=p.x;b.ty=p.y;
      b.bend=rand(-1,1)*Math.min(d*.32,mode==='mobile'?25:110);
      b.wave=rand(3,mode==='mobile'?6:11);
      b.waves=Math.floor(rand(1,4));
      b.t=0;
      b.dur=Math.max(1.2,d/(b.speed));
      b.phase='fly';
      b.work.classList.remove('is-working');
    }
    function draw(b,bob){
      b.el.style.transform='translate3d('+(b.x-b.size/2).toFixed(2)+'px,'+(b.y-b.size/2+(bob||0)).toFixed(2)+'px,0)';
      var tilt=b.tilt.toFixed(1);
      b.flip.style.transform='scaleX('+b.dir+') rotate('+tilt+'deg)';
    }
    var beeSvg="<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48' focusable='false'>"+
      "<g class='dtc-bee-wing dtc-bee-wing-back'><ellipse cx='30' cy='13' rx='7' ry='11' transform='rotate(28 30 13)' fill='#FFFFFF' stroke='#FFF4D4' stroke-width='2'/></g>"+
      "<g class='dtc-bee-wing'><ellipse cx='17' cy='13' rx='7.5' ry='11' transform='rotate(-30 17 13)' fill='#F2FBFF' stroke='#294B32' stroke-width='1.6'/></g>"+
      "<path d='M11 28L3 31l8 4z' fill='#2B3525'/>"+
      "<ellipse cx='23' cy='31' rx='14' ry='11' fill='#FFC83D' stroke='#2B3525' stroke-width='1.8'/>"+
      "<path d='M18 20.6c-3.5 6.5-3.5 14.3 0 20.8M27 20.6c-1.8 6.5-1.8 14.4 0 20.8' fill='none' stroke='#2B3525' stroke-width='3.8'/>"+
      "<circle cx='37' cy='29' r='7' fill='#35412B'/>"+
      "<circle cx='39' cy='27.5' r='2' fill='#fff'/>"+
      "<path d='M37 22l2-5m1 6 5-3' fill='none' stroke='#FFE6A0' stroke-width='1.5' stroke-linecap='round'/>"+
      "</svg>";
    var flowers=[
      "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 28 28'><path d='M14 14q-2 8 1 13' fill='none' stroke='#4F8540' stroke-width='2'/><g fill='#FFF5D9' stroke='#9B6A16' stroke-width='.8'><circle cx='14' cy='6' r='4.5'/><circle cx='20.5' cy='11' r='4.5'/><circle cx='18' cy='18.5' r='4.5'/><circle cx='10' cy='18.5' r='4.5'/><circle cx='7.5' cy='11' r='4.5'/></g><circle cx='14' cy='12.5' r='4' fill='#EFAE20'/></svg>",
      "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 28 28'><path d='M14 3l10 6v11l-10 6-10-6V9z' fill='#F4B72E' fill-opacity='.8' stroke='#FFF4D4' stroke-width='1.8' stroke-linejoin='round'/><path d='M14 9l5 3v5l-5 3-5-3v-5z' fill='none' stroke='#8A5A0B' stroke-width='1.3'/></svg>"
    ];
    function build(){
      layer.textContent='';
      list=[];
      mode=beeMode();
      measure();
      var count=mode==='mobile'?3:mode==='tablet'?4:6;
      for(var i=0;i<count;i++){
        var el=document.createElement('div'),flip=document.createElement('div'),work=document.createElement('div');
        el.className='dtc-bee';flip.className='dtc-bee-flip';work.className='dtc-bee-work';
        flip.innerHTML=beeSvg;
        el.appendChild(flip);layer.appendChild(work);layer.appendChild(el);
        var size=mode==='mobile'?rand(26,30):mode==='tablet'?rand(31,35):rand(38,45);
        el.style.width=el.style.height=size.toFixed(1)+'px';
        flip.style.setProperty('--bee-delay',(-rand(0,.2)).toFixed(3)+'s');
        var b={el:el,flip:flip,work:work,size:size,speed:(mode==='mobile'?rand(35,52):rand(58,95)),dir:Math.random()<.5?-1:1,tilt:0,home:i%2};
        var l=limits(b);
        var side=i%2;
        b.x=l.x0+(l.x1-l.x0)*(side===0?rand(.02,.25):rand(.75,.98));
        /* Spread the initial bees vertically so they don't start together. */
        var rows=Math.ceil(count/2),row=Math.floor(i/2);
        b.y=l.y0+(l.y1-l.y0)*((row+rand(.2,.75))/rows)*.88;
        list.push(b);fly(b);draw(b);
      }
      state.list=list;
    }
    function frame(now){
      raf=0;
      if(bees!==state||document.hidden)return;
      if(reducedMotion()||!current||current.key!=='working-bee'){stopBees();return}
      var dt=last?Math.min((now-last)/1000,.05):0;
      last=now;boundsAge+=dt;
      if(boundsAge>.25){measure();boundsAge=0}
      list.forEach(function(b){
        var prev=b.x,prevY=b.y;
        b.t+=dt;
        if(b.phase==='fly'){
          var u=Math.min(1,b.t/b.dur);
          var e=u*u*(3-2*u);
          var dx=b.tx-b.sx,dy=b.ty-b.sy,d=Math.hypot(dx,dy)||1;
          var offset=b.bend*Math.sin(Math.PI*e)+b.wave*Math.sin(Math.PI*2*b.waves*e)*Math.sin(Math.PI*e);
          var p=bind(b,b.sx+dx*e-dy/d*offset,b.sy+dy*e+dx/d*offset);
          b.x=p.x;b.y=p.y;
          var mx=b.x-prev,my=b.y-prevY;
          if(Math.abs(mx)>.18)b.dir=mx>0?1:-1;
          var target=clamp(Math.atan2(my,Math.abs(mx)+.15)*180/Math.PI*.35,-16,16);
          b.tilt+=(target-b.tilt)*Math.min(1,dt*8);
          if(u>=1){
            b.phase='work';b.t=0;
            b.rest=rand(1,2.8);
            var ws=mode==='mobile'?19:27;
            b.work.innerHTML=flowers[Math.random()<.6?0:1];
            b.work.style.width=b.work.style.height=ws+'px';
            b.work.style.transform='translate3d('+clamp(b.x+b.dir*b.size*.45-ws/2,2,W-ws-2).toFixed(1)+'px,'+clamp(b.y+b.size*.42,top,bottom-ws).toFixed(1)+'px,0)';
            if(Math.random()<.8)b.work.classList.add('is-working');
            b.el.setAttribute('data-state','working');
          }else if(b.el.getAttribute('data-state')!=='flying')b.el.setAttribute('data-state','flying');
          draw(b);
        }else{
          b.tilt+=(-b.tilt)*Math.min(1,dt*6);
          draw(b,Math.sin(b.t*5)*1.8);
          if(b.t>=b.rest)fly(b);
        }
      });
      raf=requestAnimationFrame(frame);
    }
    function run(){
      if(!raf&&!document.hidden&&bees===state){last=0;raf=requestAnimationFrame(frame)}
    }
    function visibility(){
      layer.classList.toggle('is-paused',document.hidden);
      if(document.hidden){
        if(raf)cancelAnimationFrame(raf);
        raf=0;last=0;
      }else{measure();run()}
    }
    function resize(){
      if(beeMode()!==mode){build();return}
      var oldW=W,oldH=H;
      measure();
      list.forEach(function(b){
        var sx=W/(oldW||W),sy=H/(oldH||H);
        var p=bind(b,b.x*sx,b.y*sy);
        b.x=p.x;b.y=p.y;
        draw(b);
        fly(b);
      });
    }
    build();
    visibility();
    document.addEventListener('visibilitychange',visibility);
    window.addEventListener('resize',resize,{passive:true});
    state.stop=function(){
      if(raf)cancelAnimationFrame(raf);
      raf=0;
      document.removeEventListener('visibilitychange',visibility);
      window.removeEventListener('resize',resize);
      if(layer.parentNode)layer.parentNode.removeChild(layer);
      list=[];
    };
  }
  function stopBees(){
    if(!bees)return;
    var b=bees;bees=null;
    if(b.stop)b.stop();
  }
  function syncBees(){
    var want=!!(current&&current.key==='working-bee'&&document.body&&!reducedMotion()&&window.requestAnimationFrame);
    if(!want)stopBees();
    else if(!bees)startBees();
  }

  /* ---- Garland (lights / eggs / silks) hung from the ribbon, and Santa ---- */
  var SANTA_SVG="<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 372 112' fill='none'><g><path d='M14 90 Q20 82 38 82 H160 Q184 82 192 64' stroke='#E8B923' stroke-width='4.5' stroke-linecap='round'/><path d='M58 76 V82 M136 76 V82' stroke='#E8B923' stroke-width='3.4' stroke-linecap='round'/><path d='M26 56 Q20 30 44 24 Q68 30 62 56 Z' fill='#7D5A34'/><path d='M36 28 Q44 20 52 28' stroke='#E8B923' stroke-width='2.4' fill='none' stroke-linecap='round'/><rect x='38' y='14' width='13' height='11' rx='1.5' fill='#2E9A50'/><path d='M44.5 14 v11 M38 19.5 h13' stroke='#FFE08A' stroke-width='1.6'/><rect x='52' y='18' width='10' height='8' rx='1.5' fill='#4AA8F0'/><path d='M57 18 v8' stroke='#fff' stroke-width='1.4'/><path d='M22 54 H152 Q172 54 178 36 L188 30 Q192 66 160 78 H44 Q22 76 22 54 Z' fill='#C8102E'/><path d='M28 62 H166' stroke='#F0C14B' stroke-width='2.4' stroke-linecap='round'/><path d='M26 54 H152' stroke='#9E0B22' stroke-width='3'/><path d='M90 56 Q88 30 106 28 Q124 30 122 56 Z' fill='#E31B2D'/><rect x='92' y='45' width='28' height='4.5' rx='2' fill='#2b2b2b'/><rect x='103' y='44.4' width='6' height='5.6' rx='1' fill='#E8B923'/><path d='M118 40 Q146 40 176 47' stroke='#E31B2D' stroke-width='6.4' stroke-linecap='round'/><circle cx='178' cy='47.5' r='3.8' fill='#fff'/><circle cx='106' cy='20' r='9.6' fill='#F6C8A0'/><circle cx='109.5' cy='19' r='1.2' fill='#3b2a1a'/><circle cx='103' cy='19' r='1.2' fill='#3b2a1a'/><circle cx='106.5' cy='22.5' r='1.7' fill='#E58C86'/><path d='M96 22 Q106 44 117 22 Q111 29 106 27.5 Q101 29 96 22Z' fill='#fff'/><path d='M95 15.5 Q97 -1 114 1 Q118 3 118 14 Z' fill='#E31B2D'/><path d='M95 15 Q86 14 82 22' stroke='#E31B2D' stroke-width='5' stroke-linecap='round' fill='none'/><circle cx='81' cy='24' r='3.6' fill='#fff'/><rect x='93' y='12.5' width='25' height='5.4' rx='2.7' fill='#fff'/></g><path d='M180 48 Q210 44 238 54 M238 54 Q268 48 296 56' stroke='#E8B923' stroke-width='1.8' stroke-linecap='round'/><g><path d='M234 66 l-8 15 M240 68 l-10 12 M254 68 l11 10 M260 66 l11 11' stroke='#74461F' stroke-width='3.4' stroke-linecap='round' fill='none'/><path d='M228 58 q-9 -4 -10 -12' stroke='#9A6232' stroke-width='4' stroke-linecap='round' fill='none'/><ellipse cx='246' cy='60' rx='21' ry='10.5' fill='#9A6232'/><ellipse cx='250' cy='64' rx='13' ry='5' fill='#F1D9B5' opacity='.55'/><path d='M260 55 L271 41' stroke='#9A6232' stroke-width='9' stroke-linecap='round'/><ellipse cx='275' cy='38' rx='8' ry='6.6' fill='#9A6232'/><ellipse cx='282' cy='41' rx='5.4' ry='4' fill='#B9824A'/><circle cx='286' cy='40.5' r='1.9' fill='#2b1b10'/><circle cx='276' cy='35.5' r='1.4' fill='#1c1208'/><path d='M271 33 l-4 -5' stroke='#9A6232' stroke-width='3' stroke-linecap='round'/><path d='M274 32 l-2 -13 M272 24 l-7 -4 M273.5 28 l7 -6 M272.5 19 l-1 -7 M280 22 l4 -6' stroke='#5B3A1C' stroke-width='2' fill='none' stroke-linecap='round'/></g><g><path d='M288 66 l-12 13 M294 68 l-3 15 M308 68 l7 13 M314 66 l13 7' stroke='#74461F' stroke-width='3.4' stroke-linecap='round' fill='none'/><path d='M282 58 q-9 -4 -10 -12' stroke='#9A6232' stroke-width='4' stroke-linecap='round' fill='none'/><ellipse cx='300' cy='60' rx='21' ry='10.5' fill='#9A6232'/><ellipse cx='304' cy='64' rx='13' ry='5' fill='#F1D9B5' opacity='.55'/><path d='M314 55 L325 41' stroke='#9A6232' stroke-width='9' stroke-linecap='round'/><ellipse cx='329' cy='38' rx='8' ry='6.6' fill='#9A6232'/><ellipse cx='336' cy='41' rx='5.4' ry='4' fill='#B9824A'/><circle cx='340' cy='40.5' r='3' fill='#E8182B'/><circle cx='340' cy='40.5' r='6' fill='#FF4455' opacity='.28'/><circle cx='330' cy='35.5' r='1.4' fill='#1c1208'/><path d='M325 33 l-4 -5' stroke='#9A6232' stroke-width='3' stroke-linecap='round'/><path d='M328 32 l-2 -13 M326 24 l-7 -4 M327.5 28 l7 -6 M326.5 19 l-1 -7 M334 22 l4 -6' stroke='#5B3A1C' stroke-width='2' fill='none' stroke-linecap='round'/></g></svg>";
  var fx=null;
  function reducedMotion(){try{return window.matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){return false}}
  function fxNow(){
    try{
      var s=location.search;
      return /[?&](?:fx|santa)=now\b/i.test(s);
    }catch(e){return false}
  }
  function syncFx(){
    syncBees();
    var ribbon=document.getElementById('dtc-season');
    var lights=ribbon&&ribbon.querySelector('.season-lights');
    if(!current){
      if(lights)lights.parentNode.removeChild(lights);
      stopFx();return;
    }
    if(ribbon&&!lights){
      var n=Math.min(80,Math.ceil(Math.max(window.screen&&screen.width||0,window.innerWidth||0,360)/36)+2),h='',i;
      for(i=0;i<n;i++)h+='<i></i>';
      lights=document.createElement('div');
      lights.className='season-lights';
      lights.setAttribute('aria-hidden','true');
      lights.innerHTML=h;
      ribbon.appendChild(lights);
      window.addEventListener('resize',function(){
        clearTimeout(lights._t);
        lights._t=setTimeout(function(){
          var need=Math.min(120,Math.ceil((window.innerWidth||0)/36)+2),have=lights.children.length,add='';
          for(;have<need;have++)add+='<i></i>';
          if(add)lights.insertAdjacentHTML('beforeend',add);
        },200);
      });
    }
    var want='';
    if(!reducedMotion()&&document.body){
      if(current.key==='christmas'&&Element.prototype.animate)want='christmas';
      else if(current.key==='new-year')want='new-year';
    }
    if(fx&&fx.key!==want)stopFx();
    if(want&&!fx)startFx(want);
  }
  function schedule(ms){
    if(!fx)return;
    clearTimeout(fx.t);
    fx.left=ms;fx.due=Date.now()+ms;
    if(document.hidden)return;
    fx.t=setTimeout(play,ms);
  }
  function onVis(){
    if(!fx)return;
    if(document.hidden){
      clearTimeout(fx.t);
      fx.left=Math.max(0,fx.due-Date.now());
      (fx.anims||[]).forEach(function(a){if(a.playState==='running')a.pause()});
      if(fx.raf){cancelAnimationFrame(fx.raf);fx.raf=0}
      if(fx.burst&&!fx.burst.pausedAt)fx.burst.pausedAt=performance.now();
    }else{
      var running=false;
      (fx.anims||[]).forEach(function(a){
        if(a.playState==='paused'){a.play();running=true}
        else if(a.playState==='running')running=true;
      });
      if(fx.burst&&fx.burst.pausedAt){
        fx.burst.t0+=performance.now()-fx.burst.pausedAt;
        fx.burst.pausedAt=0;
        tickFireworks();
        running=true;
      }
      if(!running&&!(fx.anims&&fx.anims.length))schedule(fx.left);
    }
  }
  function startFx(key){
    if(fx||reducedMotion()||!document.body)return;
    if(key==='christmas'&&!Element.prototype.animate)return;
    fx={key:key,t:0,due:0,left:0,el:null,anims:[]};
    document.addEventListener('visibilitychange',onVis);
    schedule(fxNow()?500:5000+Math.random()*10000);
  }
  function stopFx(){
    if(!fx)return;
    clearTimeout(fx.t);
    document.removeEventListener('visibilitychange',onVis);
    (fx.anims||[]).forEach(function(a){try{a.cancel()}catch(e){}});
    if(fx.el&&fx.el.parentNode)fx.el.parentNode.removeChild(fx.el);
    var leftover=document.getElementById('dtc-santa');
    if(leftover&&leftover.parentNode)leftover.parentNode.removeChild(leftover);
    var fw=document.getElementById('dtc-fireworks');
    if(fw&&fw.parentNode)fw.parentNode.removeChild(fw);
    fx=null;
  }
  function finishPass(){
    if(!fx)return;
    (fx.anims||[]).forEach(function(a){try{a.cancel()}catch(e){}});
    if(fx.el&&fx.el.parentNode)fx.el.parentNode.removeChild(fx.el);
    fx.el=null;fx.anims=[];
    if(fx.raf){cancelAnimationFrame(fx.raf);fx.raf=0}
    schedule(fx.key==='new-year' ? 20000+Math.random()*40000 : 30000+Math.random()*60000);
  }
  function play(){
    if(!fx||document.hidden)return;
    if(fx.key==='christmas')flySanta();
    else if(fx.key==='new-year')burstFireworks();
  }
  function flySanta(){
    if(!fx||document.hidden)return;
    var W=window.innerWidth,H=window.innerHeight,small=W<700;
    var w=small?160:224,h=w*112/372;
    var hd=document.querySelector('header');
    var base=hd?hd.getBoundingClientRect().bottom:90;
    var top=Math.min(base+(small?92:124)+Math.random()*(small?18:40),Math.max(base,H-h-24));
    var el=document.createElement('div');
    el.id='dtc-santa';
    el.setAttribute('aria-hidden','true');
    el.style.width=w+'px';
    el.style.top=top+'px';
    el.innerHTML=SANTA_SVG;
    document.body.appendChild(el);
    var dist=W+w*2+40,dur=dist/(small?85:120)*1000,steps=48,kf=[],i,t,x,y,r;
    var arc=small?14:24,bob=small?3:5,cyc=dist/280;
    for(i=0;i<=steps;i++){
      t=i/steps;
      x=-w-20+t*dist;
      y=-arc*Math.sin(Math.PI*t)+bob*Math.sin(2*Math.PI*cyc*t);
      r=-3*Math.cos(Math.PI*t)+1.4*Math.cos(2*Math.PI*cyc*t);
      kf.push({transform:'translate3d('+x.toFixed(1)+'px,'+y.toFixed(1)+'px,0) rotate('+r.toFixed(2)+'deg)'});
    }
    fx.el=el;
    var anim=el.animate(kf,{duration:dur,easing:'linear',fill:'forwards'});
    fx.anims=[anim];
    anim.onfinish=finishPass;
  }

  /* ---- New Year fireworks: bright multicolour bursts over the header, ribbon and hero ---- */
  var NY_COLORS=['#FF1744','#2979FF','#00E676','#FF2D95','#D500F9','#FF9100','#FFD600'];
  function headerBand(){
    var top=0,bottom=0,el;
    el=document.querySelector('.dtc-test');
    if(el)top=Math.max(top,el.getBoundingClientRect().bottom);
    el=document.querySelector('header');
    if(el)bottom=Math.max(bottom,el.getBoundingClientRect().bottom);
    el=document.getElementById('dtc-season');
    if(el){
      bottom=Math.max(bottom,el.getBoundingClientRect().bottom);
      var lights=el.querySelector('.season-lights');
      if(lights)bottom=Math.max(bottom,lights.getBoundingClientRect().bottom);
    }
    var hero=document.querySelector('.hero h1,.phead h1');
    var heroTop=hero?hero.getBoundingClientRect().top:0;
    var extra=heroTop>bottom+40 ? Math.min(heroTop-24, bottom+280) : bottom+160;
    bottom=Math.min(window.innerHeight||extra, Math.max(bottom+120, extra));
    if(bottom-top<180)bottom=Math.min(window.innerHeight||280, top+240);
    return {top:top,bottom:bottom};
  }
  function sizeFireworks(cv){
    var dpr=Math.min(window.devicePixelRatio||1,2);
    var w=window.innerWidth||320,h=window.innerHeight||480;
    if(cv.width!==Math.round(w*dpr)||cv.height!==Math.round(h*dpr)){
      cv.style.width=w+'px';
      cv.style.height=h+'px';
      cv.width=Math.round(w*dpr);
      cv.height=Math.round(h*dpr);
    }
    var ctx=cv.getContext('2d');
    ctx.setTransform(dpr,0,0,dpr,0,0);
    return ctx;
  }
  function makeBurst(){
    var band=headerBand();
    var W=window.innerWidth||320;
    var small=W<700;
    var span=Math.max(120,band.bottom-band.top);
    var count=6+Math.floor(Math.random()*3); /* 6, 7 or 8 rockets */
    /* side lanes only, so bursts stay off the centre headline */
    var lanes=small
      ? [[0.08,0.22],[0.92,0.20],[0.10,0.38],[0.90,0.36],[0.07,0.52],[0.93,0.50],[0.12,0.64],[0.88,0.62]]
      : [[0.07,0.24],[0.93,0.22],[0.09,0.40],[0.91,0.38],[0.08,0.56],[0.92,0.54],[0.12,0.72],[0.88,0.70]];
    var rockets=[],i,j,n;
    for(i=0;i<count;i++){
      var lane=lanes[i%lanes.length];
      var x=W*lane[0] + (Math.random()-0.5)*W*0.03;
      var yBurst=band.top+span*lane[1];
      var headline=document.querySelector('.hero h1,.phead h1');
      if(headline){
        var ht=headline.getBoundingClientRect().top;
        var pad=small?36:48;
        if(yBurst>ht-pad)yBurst=Math.max(band.top+24, ht-pad);
      }
      var yStart=Math.min(band.bottom-4, yBurst+(small?48:78));
      var base=NY_COLORS[i%NY_COLORS.length];
      var mixed=(i%3===1); /* every third rocket mixes colours */
      n=small?22:32;
      var parts=[];
      for(j=0;j<n;j++){
        var ang=(Math.PI*2*j)/n + (Math.random()-0.5)*0.16;
        var reach=(small?36:78)+Math.random()*(small?16:42);
        var col=mixed ? NY_COLORS[(i+j)%NY_COLORS.length] : base;
        parts.push({ang:ang,reach:reach,color:col,ring:j%2});
      }
      /* inner ring for a fuller starburst */
      var inner=Math.round(n*0.55);
      for(j=0;j<inner;j++){
        var ang2=(Math.PI*2*j)/inner + 0.12;
        var reach2=(small?16:34)+Math.random()*(small?8:16);
        var col2=mixed ? NY_COLORS[(i+j+2)%NY_COLORS.length] : base;
        parts.push({ang:ang2,reach:reach2,color:col2,ring:1});
      }
      rockets.push({
        x0:x,
        y0:yStart,
        x1:x,
        y1:yBurst,
        launch:i*250,
        flight:650,
        life:2300,
        color:base,
        parts:parts
      });
    }
    var last=rockets[rockets.length-1];
    var dur=last.launch+last.flight+last.life;
    return {t0:performance.now(),pausedAt:0,rockets:rockets,dur:dur,count:count};
  }
  function burstFireworks(){
    if(!fx||document.hidden||reducedMotion())return;
    var cv=document.getElementById('dtc-fireworks');
    if(!cv){
      cv=document.createElement('canvas');
      cv.id='dtc-fireworks';
      cv.setAttribute('aria-hidden','true');
      document.body.appendChild(cv);
    }
    fx.el=cv;
    fx.burst=makeBurst();
    tickFireworks();
  }
  function strokeRay(ctx,x1,y1,x2,y2,color,alpha,width){
    ctx.lineCap='round';
    ctx.strokeStyle='rgba(20,12,28,.55)';
    ctx.globalAlpha=alpha*0.85;
    ctx.lineWidth=width+2.2;
    ctx.beginPath();
    ctx.moveTo(x1,y1);
    ctx.lineTo(x2,y2);
    ctx.stroke();
    ctx.shadowColor=color;
    ctx.shadowBlur=8;
    ctx.strokeStyle=color;
    ctx.globalAlpha=alpha;
    ctx.lineWidth=width;
    ctx.beginPath();
    ctx.moveTo(x1,y1);
    ctx.lineTo(x2,y2);
    ctx.stroke();
    ctx.shadowBlur=0;
  }
  function tickFireworks(){
    if(!fx||!fx.burst||!fx.el)return;
    if(document.hidden){fx.raf=0;return}
    var now=performance.now();
    var t=now-fx.burst.t0;
    var ctx=sizeFireworks(fx.el);
    var W=window.innerWidth||320,H=window.innerHeight||480;
    ctx.clearRect(0,0,W,H);
    var rockets=fx.burst.rockets,i,j,r,u,x,y,p,age,fade,dist;
    for(i=0;i<rockets.length;i++){
      r=rockets[i];
      var local=t-r.launch;
      if(local<0)continue;
      if(local<r.flight){
        u=local/r.flight;
        u=1-Math.pow(1-u,2);
        x=r.x0+(r.x1-r.x0)*u;
        y=r.y0+(r.y1-r.y0)*u;
        ctx.save();
        strokeRay(ctx, r.x0, Math.min(r.y0, y+28), x, y, r.color, 0.85, 2.2);
        ctx.fillStyle='#FFFFFF';
        ctx.globalAlpha=0.95;
        ctx.beginPath();
        ctx.arc(x,y,2.6,0,Math.PI*2);
        ctx.fill();
        ctx.restore();
      }else{
        age=local-r.flight;
        if(age>r.life)continue;
        fade=1-age/r.life;
        var grow=Math.min(1, age/520);
        grow=1-Math.pow(1-grow,2);
        ctx.save();
        for(j=0;j<r.parts.length;j++){
          p=r.parts[j];
          dist=p.reach*grow;
          var x2=r.x1+Math.cos(p.ang)*dist;
          var y2=r.y1+Math.sin(p.ang)*dist + 12*grow*grow;
          var x1=r.x1+Math.cos(p.ang)*dist*0.28;
          var y1=r.y1+Math.sin(p.ang)*dist*0.28;
          strokeRay(ctx,x1,y1,x2,y2,p.color,Math.max(0,fade*0.95),p.ring?1.7:2.3);
          ctx.fillStyle=p.color;
          ctx.globalAlpha=Math.max(0,fade);
          ctx.beginPath();
          ctx.arc(x2,y2,p.ring?1.8:2.4,0,Math.PI*2);
          ctx.fill();
        }
        ctx.restore();
      }
    }
    if(t>=fx.burst.dur){
      fx.burst=null;
      finishPass();
      return;
    }
    fx.raf=requestAnimationFrame(tickFireworks);
  }

  function readCache(){
    try{
      var o=JSON.parse(sessionStorage.getItem(CACHE)||'');
      if(!o||!normKey(o.key))return null;
      var today=melbourneToday();
      var start=o.start?new Date(o.start):null, end=o.end?new Date(o.end):null;
      if(!inRange(start,end,today))return null;
      return {key:normKey(o.key),msg:o.msg||'',start:start,end:end};
    }catch(e){return null}
  }
  function writeCache(row){
    try{
      if(!row){sessionStorage.removeItem(CACHE);return}
      sessionStorage.setItem(CACHE,JSON.stringify({
        key:row.key,msg:row.msg||'',
        start:row.start.getFullYear()+'-'+String(row.start.getMonth()+1).padStart(2,'0')+'-'+String(row.start.getDate()).padStart(2,'0'),
        end:row.end.getFullYear()+'-'+String(row.end.getMonth()+1).padStart(2,'0')+'-'+String(row.end.getDate()).padStart(2,'0')
      }));
    }catch(e){}
  }
  function messageFor(key,rows){
    var found='', i;
    for(i=0;i<rows.length;i++){
      if(rows[i].key===key && rows[i].msg){found=rows[i].msg;if(rows[i].active)break}
    }
    return found;
  }
  function pick(rows,today){
    var i,r;
    for(i=0;i<rows.length;i++){
      r=rows[i];
      if(r.active&&inRange(r.start,r.end,today))return r;
    }
    return null;
  }
  function parseRows(table){
    var cols={}, i, rows=[], r, key, start, end, msg;
    (table.cols||[]).forEach(function(c,idx){cols[String(c.label||'').trim().toLowerCase()]=idx});
    function idx(){
      var names=arguments, n, k;
      for(n=0;n<names.length;n++){k=names[n];if(cols[k]!=null)return cols[k]}
      return -1;
    }
    var iTheme=idx('theme'), iStart=idx('start date','start'), iEnd=idx('end date','end'),
        iActive=idx('active'), iMsg=idx('message','msg');
    (table.rows||[]).forEach(function(row){
      r=row.c||[];
      key=normKey(cell(iTheme>=0?r[iTheme]:null));
      if(!key)return;
      start=parseDate(iStart>=0?r[iStart]:null);
      end=parseDate(iEnd>=0?r[iEnd]:null);
      msg=cell(iMsg>=0?r[iMsg]:null);
      if(!msg&&iMsg>=0&&r[iMsg]&&r[iMsg].f)msg=String(r[iMsg].f).trim();
      rows.push({key:key,start:start,end:end,active:isYes(iActive>=0?r[iActive]:null),msg:msg});
    });
    return rows;
  }
  function applyActive(){
    if(override!==null){
      if(!override)apply('','');
      else apply(override,messageFor(override,lastRows||[])||KEYS[override].def,{force:true});
      return;
    }
    var row=pick(lastRows||[],melbourneToday());
    if(!row){apply('','');writeCache(null);return}
    apply(row.key,row.msg||KEYS[row.key].def,{start:row.start});
    writeCache(row);
  }
  function fail(){
    sheetReady=true;
    if(override!==null){applyActive();notify();return}
    apply('','');
    writeCache(null);
    notify();
  }
  function ok(table){
    lastRows=parseRows(table||{});
    applyActive();
    sheetReady=true;
    notify();
  }
  function load(){
    if(pending)return;
    pending=true;
    var T=Math.floor(Date.now()/300000);
    var cb='dtcThemes';
    var timed=setTimeout(function(){cleanup();fail()},8000);
    function cleanup(){
      clearTimeout(timed);
      pending=false;
      try{delete window[cb]}catch(e){window[cb]=undefined}
      if(s&&s.parentNode)s.parentNode.removeChild(s);
    }
    window[cb]=function(j){
      cleanup();
      try{
        if(!j||j.status==='error'||!j.table){fail();return}
        ok(j.table);
      }catch(e){fail()}
    };
    var s=document.createElement('script');
    s.src='https://docs.google.com/spreadsheets/d/'+CONTENT+'/gviz/tq?tqx=out:json;responseHandler:'+cb+'&sheet='+encodeURIComponent('Themes')+'&range=A2%3AF&headers=1&t='+T;
    s.onerror=function(){cleanup();fail()};
    (document.head||document.documentElement).appendChild(s);
  }

  var q=queryTheme();
  if(q==='auto'){
    writePreview('');
    override=null;
  }else if(q===''){
    writePreview('');
    override='';
    apply('','');
  }else if(q){
    writePreview(q);
    override=q;
    apply(q,KEYS[q].def);
  }else{
    var prev=readPreview();
    if(prev){
      override=prev;
      apply(prev,KEYS[prev].def);
    }else{
      var cached=readCache();
      if(cached)apply(cached.key,cached.msg,{start:cached.start});
    }
  }
  document.addEventListener('click',function(e){
    var t=e.target;
    if(t&&t.nodeType!==1)t=t.parentElement;
    var btn=t&&t.closest&&t.closest('.tpop button,.themes button');
    if(!btn||!btn.dataset||!('t' in btn.dataset))return;
    if(override!==null)return;
    if(season&&season.id){
      writeLS(DISMISSED,season.id);
      apply(season.key,season.msg,{start:season.start});
    }
  });
  function snapshot(){
    var d=melbourneToday();
    return {
      today:d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'),
      presented:readLS(PRESENTED),
      dismissed:readLS(DISMISSED),
      season:season&&season.key||'',
      period:season&&season.id||'',
      showing:current&&current.key||'',
      picker:pickerChoice(),
      cls:root.className,
      dataTheme:root.dataset.theme||'',
      ribbon:(document.querySelector('.season-ribbon-msg')||{}).textContent||'',
      santa:!!document.getElementById('dtc-santa'),
      lights:!!document.querySelector('.season-lights'),
      ready:sheetReady
    };
  }
  function notify(){
    try{document.dispatchEvent(new CustomEvent('dtc-theme-ready',{detail:snapshot()}))}catch(e){}
  }
  window.__dtcThemeTest={
    setToday:function(iso){try{window.__dtcToday=iso||'';}catch(e){}try{if(iso)sessionStorage.setItem('__dtcToday',iso);else sessionStorage.removeItem('__dtcToday');}catch(e){}},
    refresh:function(){applyActive();notify();},
    state:snapshot
  };
  try{
    var rmq=window.matchMedia('(prefers-reduced-motion: reduce)');
    var onRm=function(){syncFx()};
    if(rmq.addEventListener)rmq.addEventListener('change',onRm);
    else if(rmq.addListener)rmq.addListener(onRm);
  }catch(e){}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){if(current)mountRibbon();syncCopy();syncPickerPressed();load()});
  else{if(current)mountRibbon();syncCopy();syncPickerPressed();load()}
})();
