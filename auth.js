/* auth.js — 波波智囊 · 登录闸门 + 使用统计（2026-12-03 移植版）
 * 独立文件：不改 app.js / engine.js / style.css / data/*。
 * 功能：
 *   1. 登录闸门：只填工号；花名册（roster.json，哈希映射）命中自动返写支行；
 *      未命中必须填支行（记入本机 localStorage，下次同工号免填）。
 *   2. 使用统计：登录/切Tab/试算/推荐/看详情 事件上报 visit_log（cloud-config.json 配置后生效，
 *      未配置静默跳过，不影响使用）。
 * 口径与单文件版一致：person_key = sha256[0:16](工号)，花名册外 = raw: 前缀。
 */
(function(){
'use strict';
var SESSION_KEY='bobo_session_v1', MEM_KEY='bobo_manual_branch';
var session={empId:'',key:'',branch:'',matched:false};

/* ---------- sha256 ---------- */
function sha256Hex(s){
  return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(function(buf){
    return Array.prototype.map.call(new Uint8Array(buf), function(b){ return ('0'+b.toString(16)).slice(-2); }).join('');
  });
}

/* ---------- 花名册 ---------- */
var rosterPromise=null;
function fetchRoster(){
  if(rosterPromise) return rosterPromise;
  rosterPromise=fetch('roster.json?_t='+Date.now())
    .then(function(r){ return r.ok ? r.json() : null; })
    .catch(function(){ return null; });
  return rosterPromise;
}

/* ---------- 云端上报（与单文件版同构；未配置 cloud-config.json 时静默跳过） ---------- */
var cloudCfgPromise=null;
function fetchCloudConfig(){
  if(cloudCfgPromise) return cloudCfgPromise;
  cloudCfgPromise=fetch('cloud-config.json?_t='+Date.now())
    .then(function(r){ return r.ok ? r.json() : null; })
    .catch(function(){ return null; });
  return cloudCfgPromise;
}
var cloudClientPromise=null;
function getCloudClient(cfg){
  if(cloudClientPromise) return cloudClientPromise;
  cloudClientPromise=new Promise(function(resolve,reject){
    var urls=[
      'https://registry.npmmirror.com/@tencent-ai/workbuddy-cloud-sdk/dev/files/lib/index.global.js',
      'https://cdn.jsdelivr.net/npm/@tencent-ai/workbuddy-cloud-sdk@dev/lib/index.global.js'
    ];
    var i=0;
    var s=document.createElement('script');
    s.onload=function(){
      try{ resolve(WorkBuddyCloud.createWorkBuddyCloud({endpoint:cfg.endpoint, publishableKey:cfg.publishableKey})); }
      catch(e){ reject(e); }
    };
    s.onerror=function(){ i++; if(i<urls.length){ s.src=urls[i]; } else { cloudClientPromise=null; reject(new Error('sdk load failed')); } };
    s.src=urls[0];
    document.head.appendChild(s);
  });
  return cloudClientPromise;
}
function reportVisit(entry){
  fetchCloudConfig().then(function(cfg){
    if(!cfg||!cfg.endpoint||!cfg.publishableKey) return;
    return getCloudClient(cfg).then(function(cloud){
      return cloud.database.from(cfg.table||'visit_log').insert({
        type:entry.type||'login',
        person_name:entry.empId||'',
        person_key:entry.key||'',
        branch:entry.branch||'',
        feature:entry.feature||'',
        matched_roster:!!entry.matched,
        product_count:entry.productCount||0,
        ua:navigator.userAgent
      }).select();
    }).catch(function(){ /* 上报失败不影响使用 */ });
  }).catch(function(){ /* 网络异常不影响使用 */ });
}
function reportFeature(feature){
  if(!session.empId||!feature) return;
  reportVisit({type:'feature', feature:feature, empId:session.empId, key:session.key,
    branch:session.branch, matched:session.matched, productCount:0});
}

/* ---------- 登录界面（样式内联注入，不动 style.css） ---------- */
function buildOverlay(){
  var st=document.createElement('style');
  st.textContent=[
    '#bobo-gate{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;',
    'background:linear-gradient(160deg,#eef2f7 0%,#e3ebf3 100%);font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;}',
    '#bobo-gate .card{background:#fff;border-radius:16px;box-shadow:0 8px 40px rgba(30,60,100,.14);',
    'padding:34px 30px 26px;width:min(88vw,360px);box-sizing:border-box;}',
    '#bobo-gate h1{margin:0 0 4px;font-size:20px;color:#17324f;}',
    '#bobo-gate .sub{margin:0 0 20px;font-size:12.5px;color:#7d8fa3;}',
    '#bobo-gate label{display:block;font-size:13px;color:#3c536d;margin:12px 0 6px;}',
    '#bobo-gate input{width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #c6d3e0;',
    'border-radius:8px;font-size:15px;outline:none;}',
    '#bobo-gate input:focus{border-color:#2f6fb2;box-shadow:0 0 0 2px rgba(47,111,178,.15);}',
    '#bobo-gate #bobo-branch-group{display:none;}',
    '#bobo-gate .err{min-height:18px;margin:10px 0 0;font-size:12.5px;color:#c0392b;}',
    '#bobo-gate button{width:100%;margin-top:14px;padding:11px 0;border:none;border-radius:8px;',
    'background:#1f5e9e;color:#fff;font-size:15px;cursor:pointer;}',
    '#bobo-gate button:hover{background:#2570b8;}',
    '#bobo-gate .fine{margin:14px 0 0;font-size:11.5px;color:#93a4b5;line-height:1.6;}'
  ].join('');
  document.head.appendChild(st);
  var gate=document.createElement('div');
  gate.id='bobo-gate';
  gate.innerHTML=
    '<div class="card">'+
      '<h1>波波智囊</h1><p class="sub">宁波银行 · 财富营销助手</p>'+
      '<label>工号</label>'+
      '<input id="bobo-emp" type="text" inputmode="numeric" autocomplete="off" placeholder="请输入工号">'+
      '<div id="bobo-branch-group"><label>所属支行（花名册未收录，必填）</label>'+
        '<input id="bobo-branch" type="text" list="bobo-branch-list" autocomplete="off" placeholder="选择或输入支行名称">'+
        '<datalist id="bobo-branch-list"></datalist></div>'+
      '<p class="err" id="bobo-err"></p>'+
      '<button id="bobo-go" type="button">进入系统</button>'+
      '<p class="fine">花名册内工号自动识别支行，直接进入；未收录工号需填写所属支行（本机记住，下次免填）。</p>'+
    '</div>';
  document.body.appendChild(gate);
  return gate;
}

function fillBranchList(roster){
  var dl=document.getElementById('bobo-branch-list');
  if(dl&&dl.options.length===0&&roster&&roster.branches){
    dl.innerHTML=roster.branches.map(function(b){ return '<option value="'+b+'"></option>'; }).join('');
  }
}

function unlock(){
  var gate=document.getElementById('bobo-gate');
  if(gate) gate.remove();
  try{ sessionStorage.setItem(SESSION_KEY, JSON.stringify(session)); }catch(e){}
}

async function doLogin(gate){
  var errEl=document.getElementById('bobo-err');
  errEl.textContent='';
  var val=document.getElementById('bobo-emp').value.trim();
  if(!val){ errEl.textContent='请输入工号'; return; }
  var roster=await fetchRoster();
  var pid=null, info=null;
  if(roster&&roster.idMap){
    var hk=await sha256Hex(val), hk2=await sha256Hex(val.replace(/^0+/,''));
    pid=roster.idMap[hk.slice(0,16)]||roster.idMap[hk2.slice(0,16)]||null;
    if(pid) info={branch:roster.pidBranch[pid]||'', matched:true, key:pid};
  }
  if(!info){
    // 花名册未收录：支行必填；本机记忆过则自动带出
    var mem={};
    try{ mem=JSON.parse(localStorage.getItem(MEM_KEY))||{}; }catch(e){ mem={}; }
    var group=document.getElementById('bobo-branch-group');
    var bEl=document.getElementById('bobo-branch');
    fillBranchList(roster);
    var bv=(mem[val]||'').trim()||bEl.value.trim();
    if(!bv){
      group.style.display='block';
      if(mem[val]) bEl.value=mem[val];
      errEl.textContent='工号「'+val+'」不在花名册中，请填写所属支行后再进入';
      bEl.focus();
      return;
    }
    if(!mem[val]){ mem[val]=bv; try{ localStorage.setItem(MEM_KEY, JSON.stringify(mem)); }catch(e){} }
    var rawKey='raw:'+(await sha256Hex(val+'|'+bv)).slice(0,16);
    info={branch:bv, matched:false, key:rawKey};
  }
  session={empId:val, key:info.key, branch:info.branch, matched:info.matched};
  unlock();
  reportVisit({type:'login', empId:val, key:info.key, branch:info.branch, matched:info.matched, productCount:0});
}

/* ---------- 功能事件钩子（纯外部监听，app.js 零改动） ---------- */
var TAB_NAMES={browse:'产品库', benefits:'权益库', calculate:'收益试算', match:'智能推荐'};
function installHooks(){
  document.addEventListener('click', function(e){
    if(!session.empId) return;
    var t=e.target.closest&&e.target.closest('[data-tab]');
    if(t){ reportFeature('切换-'+(TAB_NAMES[t.dataset.tab]||t.dataset.tab)); return; }
    if(e.target.closest&&e.target.closest('[data-detail]')){ reportFeature('查看产品详情'); return; }
    if(e.target.closest&&e.target.closest('[data-benefit]')){ reportFeature('查看权益详情'); return; }
  }, true);
  document.addEventListener('submit', function(e){
    if(!session.empId) return;
    if(e.target.id==='calc-form') reportFeature('收益试算');
    if(e.target.id==='match-form') reportFeature('智能推荐');
  }, true);
}

/* ---------- 启动 ---------- */
function boot(){
  installHooks();
  var saved=null;
  try{ saved=JSON.parse(sessionStorage.getItem(SESSION_KEY)); }catch(e){ saved=null; }
  if(saved&&saved.empId){
    session=saved; unlock(); return;
  }
  var gate=buildOverlay();
  document.getElementById('bobo-go').addEventListener('click', function(){ doLogin(gate); });
  document.getElementById('bobo-emp').addEventListener('keydown', function(e){
    if(e.key==='Enter') doLogin(gate);
  });
  document.getElementById('bobo-branch').addEventListener('keydown', function(e){
    if(e.key==='Enter') doLogin(gate);
  });
}
boot();
})();
