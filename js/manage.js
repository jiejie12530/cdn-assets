const { createApp, ref, reactive, computed, onMounted, onUnmounted, watch, nextTick } = Vue;

const app = createApp({
  setup() {
    // === Non-reactive cache/state ===
    let usersCache=[];
    let upstreamsCache=[];
    let extModelsCache=[];
    let currentTab='tokens';
    let fetchedModels=[];

    // === Embed mode support ===
    if (location.search.includes('embed=true')) {
      var params = new URLSearchParams(location.search);
      var embedTab = params.get('tab') || 'users';
      document.addEventListener('DOMContentLoaded', function() {
        // Hide header and tabs
        var hdr = document.querySelector('.header');
        if (hdr) hdr.style.display = 'none';
        var tabs = document.querySelector('.tabs');
        if (tabs) tabs.style.display = 'none';
        var wrap = document.querySelector('.wrap');
        if (wrap) { wrap.style.padding = '12px 8px'; }
        // Override switchTab to also notify parent
        var origSwitch = window.switchTab;
        // Auto-switch to the specified tab after Vue mounts
        setTimeout(function() {
          if (typeof switchTab === 'function') switchTab(embedTab);
        }, 100);
      });
    }

    // === Reactive state (was Vue Options API data) ===
    const dialogs = reactive({
      token: false, user: false, upstream: false, batchUpstream: false,
      group: false, snapshot: false, rule: false, extModel: false,
      pwd: false, renew: false, cacheDetail: false, batch: false, plan: false
    });
    const forms = reactive({
      token: { title: '新增卡号' }, user: { title: '新增用户' },
      upstream: { title: '新增渠道' }, group: { title: '新增分组' },
      rule: { title: '新增规则' }, extModel: { title: '新增对外模型' },
      plan: { title: '新增套餐' }
    });
    const tokenData = ref([]);
    const userData = ref([]);
    const upstreamData = ref([]);
    const extModelData = ref([]);
    const groupData = ref([]);
    const ruleData = ref([]);
    const cacheEntryData = ref([]);
    const rateLimitData = ref([]);
    const monitorData = ref([]);
    const planData = ref([]);
    const orderData = ref([]);
    const snapshotData = ref([]);
    const tokenSearch = ref('');
    const tokenFilterCardType = ref('');
    const tokenFilterStatus = ref('');
    const tokenPageSize = ref(10);
    const tokenCurrentPage = ref(1);
    const tokenTotal = ref(0);
    const tokenNullLimitCount = ref(0);
    const userSearch = ref('');
    const userCurrentPage = ref(1);
    const userTotal = ref(0);
    const orderStatusFilter = ref('');
    const orderCurrentPage = ref(1);
    const orderTotal = ref(0);
    const orderTotalPages = ref(1);

    // vm-compatible proxy for legacy function references (vm.xxx -> reactive refs)
    const vm = {
      get dialogs(){ return dialogs },
      get forms(){ return forms },
      get tokenData(){ return tokenData.value }, set tokenData(v){ tokenData.value = v },
      get userData(){ return userData.value }, set userData(v){ userData.value = v },
      get upstreamData(){ return upstreamData.value }, set upstreamData(v){ upstreamData.value = v },
      get extModelData(){ return extModelData.value }, set extModelData(v){ extModelData.value = v },
      get groupData(){ return groupData.value }, set groupData(v){ groupData.value = v },
      get ruleData(){ return ruleData.value }, set ruleData(v){ ruleData.value = v },
      get cacheEntryData(){ return cacheEntryData.value }, set cacheEntryData(v){ cacheEntryData.value = v },
      get rateLimitData(){ return rateLimitData.value }, set rateLimitData(v){ rateLimitData.value = v },
      get monitorData(){ return monitorData.value }, set monitorData(v){ monitorData.value = v },
      get planData(){ return planData.value }, set planData(v){ planData.value = v },
      get orderData(){ return orderData.value }, set orderData(v){ orderData.value = v },
      get snapshotData(){ return snapshotData.value }, set snapshotData(v){ snapshotData.value = v },
      get tokenSearch(){ return tokenSearch.value }, set tokenSearch(v){ tokenSearch.value = v },
      get tokenFilterCardType(){ return tokenFilterCardType.value }, set tokenFilterCardType(v){ tokenFilterCardType.value = v },
      get tokenFilterStatus(){ return tokenFilterStatus.value }, set tokenFilterStatus(v){ tokenFilterStatus.value = v },
      get tokenPageSize(){ return tokenPageSize.value }, set tokenPageSize(v){ tokenPageSize.value = v },
      get tokenCurrentPage(){ return tokenCurrentPage.value }, set tokenCurrentPage(v){ tokenCurrentPage.value = v },
      get tokenTotal(){ return tokenTotal.value }, set tokenTotal(v){ tokenTotal.value = v },
      get tokenNullLimitCount(){ return tokenNullLimitCount.value }, set tokenNullLimitCount(v){ tokenNullLimitCount.value = v },
      get userSearch(){ return userSearch.value }, set userSearch(v){ userSearch.value = v },
      get userCurrentPage(){ return userCurrentPage.value }, set userCurrentPage(v){ userCurrentPage.value = v },
      get userTotal(){ return userTotal.value }, set userTotal(v){ userTotal.value = v },
      get orderStatusFilter(){ return orderStatusFilter.value }, set orderStatusFilter(v){ orderStatusFilter.value = v },
      get orderCurrentPage(){ return orderCurrentPage.value }, set orderCurrentPage(v){ orderCurrentPage.value = v },
      get orderTotalPages(){ return orderTotalPages.value }, set orderTotalPages(v){ orderTotalPages.value = v },
      get orderTotal(){ return orderTotal.value }, set orderTotal(v){ orderTotal.value = v }
    };

function toggleTokenExpireMode(){
  var el=document.getElementById('editTokenExpireMode');
  if(!el)return;
  var mode=el.value;
  var f=document.getElementById('tokenExpireFixed');if(f)f.style.display=mode==='fixed'?'':'none';
  var d=document.getElementById('tokenExpireDays');if(d)d.style.display=mode==='first_use'?'':'none';
}

function switchTab(t){
  if(currentTab==='monitor'&&t!=='monitor')stopMonitor();
  currentTab=t;
  try{localStorage.setItem('manageTab',t)}catch(e){}
  document.querySelectorAll('.tab').forEach(function(el){el.classList.remove('active')});
  // Safe hide all panels (null check for elements not yet in DOM)
  var _panels=['tokenPanel','userPanel','upstreamPanel','groupPanel','modelPanel','rulePanel','settingsPanel','trendPanel','monitorPanel','paymentPanel'];
  _panels.forEach(function(id){var el=document.getElementById(id);if(el)el.style.display='none'});
  var _tabMap={tokens:1,users:2,upstreams:3,groups:4,models:5,rules:6,settings:7,trend:8,monitor:9,payment:10};
  var _panelMap={tokens:'tokenPanel',users:'userPanel',upstreams:'upstreamPanel',groups:'groupPanel',models:'modelPanel',rules:'rulePanel',settings:'settingsPanel',trend:'trendPanel',monitor:'monitorPanel',payment:'paymentPanel'};
  var _loadMap={tokens:function(){loadTokens()},users:function(){loadUsers()},upstreams:function(){loadUpstreams();loadConfig()},groups:function(){loadGroups();loadUpstreams()},models:function(){loadExtModels();loadUpstreams()},settings:function(){loadSettings();loadCacheEntries()},trend:function(){loadTrend()},monitor:function(){},payment:function(){loadAdminPlans()},rules:function(){loadRules();loadUpstreams();loadPeriodConfig()}};
  var tabIdx=_tabMap[t]||6;
  var panelId=_panelMap[t]||'rulePanel';
  var tabEl=document.querySelector('.tab:nth-child('+tabIdx+')');
  if(tabEl)tabEl.classList.add('active');
  var panelEl=document.getElementById(panelId);
  if(panelEl)panelEl.style.display='';
  if(_loadMap[t])_loadMap[t]();
}

// Expose to global scope for onclick handlers in HTML
window.switchTab = switchTab;

var tokenPage=1,/* tokenTotal,tokenPageSize now reactive refs */tokenTotalPages=1,tokenSortField='',tokenSortDir='asc',tokenSearchKey='',currentTokenList=[];
var _tokenSearchTimer=null;
var _mascotModels=[];
var _mascotRawToken='';
var _smartRoutingRawToken='';
var _allTokensForDatalist=[];
function tokenSearchTimer(){/* handled by Vue handleTokenSearch */}
function loadTokens(){
  var url='/api/tokens?page='+vm.tokenCurrentPage+'&page_size='+vm.tokenPageSize;
  if(vm.tokenSearch)url+='&search='+encodeURIComponent(vm.tokenSearch);
  if(vm.tokenFilterCardType)url+='&card_type='+encodeURIComponent(vm.tokenFilterCardType);
  if(vm.tokenFilterStatus)url+='&status='+encodeURIComponent(vm.tokenFilterStatus);
  if(tokenSortField)url+='&sort_by='+tokenSortField+'&sort_dir='+tokenSortDir;
  fetch(url).then(function(r){if(r.status===401){location.href='/login';return}return r.json()})
  .then(function(d){if(!d)return;vm.tokenTotal=d.total||0;renderTokens(d.tokens||[])});
}
// tokenFilterChanged/tokenPageSizeChanged handled by Vue methods
// updateTokenPager/tokenGoPage no longer needed
function sortTokenBy(field){
  if(tokenSortField===field)tokenSortDir=tokenSortDir==='asc'?'desc':'asc';else{tokenSortField=field;tokenSortDir='asc'}
  vm.tokenCurrentPage=1;loadTokens();
}
function tkSortVal(t,f){switch(f){case'token':return t.token||'';case'username':return t.username||'';case'card_type':return t.card_type||'';case'remark':return t.remark||'';case'created_at':return t.created_at||'';case'expires_at':return tkExpireSortVal(t);case'expired':return t.expired?'1':'0';case'call_count':return t.call_count||0;case'fail_count':return t.fail_count||0;default:return''}}
function tkExpireSortVal(t){if(t.expires_at)return t.expires_at;if(t.first_used_at&&t.expires_after_days){var d=new Date(t.first_used_at.replace(/-/g,'/'));d.setDate(d.getDate()+parseInt(t.expires_after_days)||0);return d.toISOString().replace('T',' ').substring(0,19)}if(t.expires_after_days)return'9998-12-31 23:59:59';return'9999-12-31 23:59:59'}
function renderTokens(list){
  currentTokenList=list;
  // Build display data for el-table
  var data = list.map(function(t){
    var exp=t.expires_at||'';
    if(!exp&&t.expires_after_days){
      if(t.first_used_at){exp='首次调用'+t.expires_after_days+'天后 ('+t.first_used_at+'起)'}
      else{exp='首次调用后'+t.expires_after_days+'天'}
    }
    if(!exp)exp='永不过期';
    var _strategyBadge='';
    if(t.strategy_override){try{var s=JSON.parse(t.strategy_override);_strategyBadge=s.strategy||''}catch(e){}}
    var histCount = t.call_count || 0;
    var winCount = (t.window_weighted != null) ? Math.round(t.window_weighted) : null;
    var limit = t.call_limit;
    var remaining = t.effective_remaining;
    var mult = t.current_multiplier || 1;
    var _ccLine1;
    if (limit === -1) _ccLine1 = histCount + ' / ∞';
    else if (limit && limit > 0) _ccLine1 = histCount + ' / ' + limit;
    else _ccLine1 = histCount + ' / -';
    var _ccLine2 = '';
    var _ccRemColor = '#888';
    if (winCount != null) {
      if (remaining != null && remaining >= 0) {
        _ccRemColor = remaining < 50 ? 'red' : (remaining < 200 ? 'orange' : 'green');
      }
      var multMark = mult > 1 ? 'x'+mult : '';
      var remText = (remaining != null && remaining >= 0) ? '，剩 '+remaining : '';
      _ccLine2 = '周期 '+winCount+(multMark?' '+multMark:'')+remText;
    }
    var _ccHover = '历史累计: '+histCount+
      '\n本周期 ['+(t.window_start||'?')+' 至 '+(t.window_end||'?')+']'+
      '\n已用(加权): '+(winCount!=null?winCount:'?')+
      '\n当前倍率: '+mult+(mult>1?' (高峰)':' (非高峰)')+
      ((remaining!=null && remaining>=0) ? '\n实际剩余(加权): '+remaining : '\n实际剩余: 无限制');
    var ct=t.card_type||'daily';
    var ctLabel={daily:'日卡',weekly:'周卡',monthly:'月卡'}[ct]||'日卡';
    if(t.pending_card_type){ctLabel+='→'+({daily:'日卡',weekly:'周卡',monthly:'月卡'}[t.pending_card_type]||t.pending_card_type)+'(待降级)';}
    var ctColor={daily:'#38bdf8',weekly:'#a78bfa',monthly:'#53d47a'}[ct]||'#38bdf8';
    return Object.assign({}, t, {
      _expDisplay: exp,
      _strategyBadge: _strategyBadge,
      _ccLine1: _ccLine1,
      _ccLine2: _ccLine2,
      _ccRemColor: _ccRemColor,
      _ccHover: _ccHover,
      _ctLabel: ctLabel,
      _ctColor: ctColor
    });
  });
  vm.tokenData = data;
  vm.tokenNullLimitCount = list.filter(function(t){return t.call_limit === null}).length;
}

function showTokenIPLogs(tokenId){
  fetch('/api/tokens/ip-logs?token_id='+encodeURIComponent(tokenId)).then(function(r){return r.json()}).then(function(d){
    var logs=d.logs||[];
    if(logs.length===0){showMsg('暂无IP调用记录');return}
    var h='<h2 style="font-size:16px;margin-bottom:12px">IP 调用记录</h2>';
    h+='<table style="width:100%;border-collapse:collapse;font-size:13px">';
    h+='<thead><tr style="border-bottom:1px solid rgba(255,255,255,.15)"><th style="text-align:left;padding:6px 8px">IP 地址</th><th style="text-align:left;padding:6px 8px">首次调用时间</th><th style="text-align:left;padding:6px 8px">日期</th></tr></thead><tbody>';
    logs.forEach(function(l){
      h+='<tr style="border-bottom:1px solid rgba(255,255,255,.06)"><td style="padding:6px 8px"><code style="background:rgba(255,255,255,.08);padding:2px 6px;border-radius:4px">'+esc(l.ip_address)+'</code></td><td style="padding:6px 8px">'+esc(l.first_seen)+'</td><td style="padding:6px 8px">'+esc(l.date_key)+'</td></tr>';
    });
    h+='</tbody></table>';
    h+='<div style="margin-top:10px;color:rgba(255,255,255,.45);font-size:12px">共 '+logs.length+' 条记录（每天同一IP仅记录首次调用）</div>';
    showInfoModal(h);
  });
}
function showTokenKeyHistory(tokenId){
  fetch('/api/tokens/key-history?token_id='+encodeURIComponent(tokenId)).then(function(r){return r.json()}).then(function(d){
    var h='<h2 style="font-size:16px;margin-bottom:12px">密钥变更历史</h2>';
    var history=d.history||[];
    if(!d.ok||history.length===0){
      h+='<div style="text-align:center;color:rgba(255,255,255,.45);padding:20px">暂无历史记录</div>';
    }else{
      h+='<table style="width:100%;border-collapse:collapse;font-size:13px">';
      h+='<thead><tr style="border-bottom:1px solid rgba(255,255,255,.15)"><th style="text-align:left;padding:6px 8px">旧密钥</th><th style="text-align:left;padding:6px 8px">新密钥</th><th style="text-align:left;padding:6px 8px">替换时间</th><th style="text-align:left;padding:6px 8px">来源</th></tr></thead><tbody>';
      history.forEach(function(r){
        var src=r.source==='regenerate'?'重新生成':'编辑';
        var oldTk=r.old_token||'';
        var newTk=r.new_token||'';
        var oldDisp=oldTk.length>20?oldTk.substring(0,20)+'...':oldTk;
        var newDisp=newTk.length>20?newTk.substring(0,20)+'...':newTk;
        h+='<tr style="border-bottom:1px solid rgba(255,255,255,.06)">';
        h+='<td style="padding:6px 8px" title="'+esc(oldTk)+'"><code style="background:rgba(255,255,255,.08);padding:2px 6px;border-radius:4px">'+esc(oldDisp)+'</code></td>';
        h+='<td style="padding:6px 8px" title="'+esc(newTk)+'"><code style="background:rgba(255,255,255,.08);padding:2px 6px;border-radius:4px">'+esc(newDisp)+'</code></td>';
        h+='<td style="padding:6px 8px">'+esc(r.replaced_at)+'</td>';
        h+='<td style="padding:6px 8px">'+esc(src)+'</td>';
        h+='</tr>';
      });
      h+='</tbody></table>';
      h+='<div style="margin-top:10px;color:rgba(255,255,255,.45);font-size:12px">共 '+history.length+' 条变更记录</div>';
    }
    showInfoModal(h);
  }).catch(function(){
    showMsg('加载密钥历史失败','error');
  });
}
function showTokenRPMStatus(tokenId){
  fetch('/api/tokens/rpm-status?token_id='+encodeURIComponent(tokenId)).then(function(r){return r.json()}).then(function(d){
    var h='<h2 style="font-size:16px;margin-bottom:12px">限速状态</h2>';
    var tr=d.token_rpm||{};
    h+='<div style="background:rgba(255,255,255,.06);padding:10px;border-radius:6px;margin-bottom:8px">';
    h+='<div style="font-weight:600;color:#38bdf8;margin-bottom:4px">Token RPM</div>';
    if(tr.threshold>0){
      h+='<div>阈值: '+tr.threshold+' RPM / '+tr.window_sec+'s</div>';
      h+='<div>当前: '+tr.current_rpm+'</div>';
      h+='<div>状态: '+(tr.throttled?'<span style="color:#e94560">已限速 '+esc(tr.throttle_tier||'')+'</span>':'<span style="color:#53d47a">正常</span>')+'</div>';
    }else{
      h+='<div style="color:#a8a8b3">未配置限速</div>';
    }
    h+='</div>';
    var ups=d.upstream_rpm||[];
    if(ups.length>0){
      h+='<div style="background:rgba(255,255,255,.06);padding:10px;border-radius:6px;margin-bottom:8px">';
      h+='<div style="font-weight:600;color:#38bdf8;margin-bottom:4px">渠道 RPM</div>';
      ups.forEach(function(u){
        h+='<div style="margin:4px 0;padding:4px 8px;background:rgba(255,255,255,.03);border-radius:4px">';
        h+='<span style="font-weight:500">'+esc(u.upstream_name||u.upstream_id)+'</span>';
        if(u.active){
          h+=' <span style="color:'+(u.limited?'#e94560':'#53d47a')+'">'+u.current_rpm+'/'+u.threshold+' ('+u.window_sec+'s)</span>';
        }else{
          h+=' <span style="color:#a8a8b3">未激活</span>';
        }
        h+='</div>';
      });
      h+='</div>';
    }
    var rules=d.active_rules||[];
    if(rules.length>0){
      h+='<div style="background:rgba(255,255,255,.06);padding:10px;border-radius:6px">';
      h+='<div style="font-weight:600;color:#38bdf8;margin-bottom:4px">生效规则</div>';
      rules.forEach(function(r){
        h+='<div style="color:#a8a8b3;font-size:12px;margin:2px 0">'+esc(r)+'</div>';
      });
      h+='</div>';
    }
    showInfoModal(h);
  });
}

var userPage=1,/* userTotal now reactive ref */userPageSize=10,userTotalPages=1,userSortField='',userSortDir='asc';
var userSearchTimerId=null;
function userSearchTimer(){/* handled by Vue handleUserSearch */}
function loadUsers(){
  var s=vm.userSearch||'';
  var url='/api/users?page='+vm.userCurrentPage+'&page_size='+userPageSize;
  if(s)url+='&search='+encodeURIComponent(s);
  fetch(url).then(function(r){return r.json()}).then(function(d){
    usersCache=d.users||[];vm.userTotal=d.total||0;renderUsers(usersCache)});
}
// updateUserPager/userGoPage no longer needed
function sortUserBy(field){
  if(userSortField===field)userSortDir=userSortDir==='asc'?'desc':'asc';else{userSortField=field;userSortDir='asc'}
  fetch('/api/users?page=1&page_size=9999').then(function(r){return r.json()}).then(function(d){
    if(!d)return;var list=d.users||[];
    list.sort(function(a,b){var va=a[field]||'',vb=b[field]||'';if(va<vb)return userSortDir==='asc'?-1:1;if(va>vb)return userSortDir==='asc'?1:-1;return 0});
    userTotalPages=Math.max(1,Math.ceil(list.length/userPageSize));
    vm.userTotal=list.length;var s=(vm.userCurrentPage-1)*userPageSize,e=Math.min(s+userPageSize,list.length);renderUsers(list.slice(s,e))});
}
function renderUsers(list){
  vm.userData = list.map(function(u){
    return Object.assign({}, u);
  });
}

function loadUpstreams(){
  fetch('/api/upstreams').then(function(r){return r.json()}).then(function(d){
    upstreamsCache=d.upstreams||[];
    // 尝试从 channels API 获取卡密数据
    loadChannelKeys();
    renderUpstreams(upstreamsCache);
    fillRPMModelSelect();
  });
}
function loadChannelKeys(){
  fetch('/api/channels').then(function(r){if(!r.ok)throw new Error('no channels api');return r.json()}).then(function(d){
    var channels=d.channels||[];
    // 将卡密数据合并到 upstreamsCache
    channels.forEach(function(ch){
      var u=upstreamsCache.find(function(x){return x.id===ch.id});
      if(u){u.keys=ch.keys||[];u.key_selection_mode=ch.key_selection_mode||'round_robin'}
    });
    renderUpstreams(upstreamsCache);
  }).catch(function(){
    // channels API 不存在时忽略，使用原始数据
  });
}
function renderUpstreams(list){
  vm.upstreamData = list.map(function(u){
    var key=esc(u.api_key||'');
    if(key.length>12)key=key.substring(0,8)+'***'+key.substring(key.length-4);
    var keysCount=u.keys?u.keys.length:0;
    var soBadge=(!u.no_stream_options)?'':'<span style="background:#f59e0b;color:#000;font-size:11px;padding:1px 6px;border-radius:3px;margin-left:4px" title="'+esc(u.no_stream_options_reason||'')+'">不转发 stream_options</span>';
    var respBadge=(!u.supports_responses_api)?'':'<span style="background:#1a4a1a;color:#4ade80;font-size:11px;padding:1px 6px;border-radius:3px;margin-left:4px">responses</span>';
    return Object.assign({}, u, {
      _keyDisplay: key,
      _keysCount: keysCount,
      _soBadge: soBadge,
      _respBadge: respBadge
    });
  });
}

// ===== 渠道卡密管理 =====
var editingChannelKeys=[];
function syncKeysFromDOM(){
  document.querySelectorAll('.key-val-input').forEach(function(el){
    var idx=parseInt(el.getAttribute('data-key-idx'));
    if(idx>=0&&idx<editingChannelKeys.length) editingChannelKeys[idx].key_value=el.value;
  });
}
function openChannelKeysEditor(upstreamId){
  var u=upstreamsCache.find(function(x){return x.id===upstreamId});
  if(!u)return;
  editingChannelKeys=(u.keys||[]).map(function(k){return Object.assign({},k)});
  renderChannelKeysEditor();
}
function renderChannelKeysEditor(){
  var box=document.getElementById('channelKeysEditor');
  var keyBatchBar=document.getElementById('keyBatchBar');
  if(!box)return;
  if(keyBatchBar)keyBatchBar.style.display='none';
  if(!editingChannelKeys.length){
    box.innerHTML='<div style="color:#666;font-size:12px;padding:8px">暂无Key，点击下方"+ 添加 Key"按钮新增</div>';
    return;
  }
  var h='<table class="key-table"><thead><tr>';
  h+='<th style="width:28px"><input type="checkbox" id="keyBatchSelectAll" onchange="toggleSelectAllKeys(this.checked)"></th>';
  h+='<th class="col-key">API Key</th>';
  h+='<th class="col-remark">备注</th>';
  h+='<th class="col-rpm">RPM</th>';
  h+='<th class="col-num">并发</th>';
  h+='<th class="col-num">权重</th>';
  h+='<th class="col-num">优先级</th>';
  h+='<th class="col-act">状态</th>';
  h+='<th class="col-num">故障</th>';
  h+='<th class="col-act"></th>';
  h+='</tr></thead><tbody>';
  editingChannelKeys.forEach(function(k,i){
    var checked=k.enabled!==false?'checked':'';
    h+='<tr>';
    h+='<td><input type="checkbox" class="key-batch-chk" data-key-idx="'+i+'"></td>';
    h+='<td class="col-key"><input class="key-val-input" value="'+escHtml(k.key_value||'')+'" placeholder="API Key" data-key-idx="'+i+'" data-field="key_value" style="font-family:monospace"></td>';
    h+='<td class="col-remark"><input class="key-remark-input" value="'+escHtml(k.remark||'')+'" placeholder="备注" data-key-idx="'+i+'" data-field="remark"></td>';
    h+='<td class="col-rpm"><div style="display:flex;gap:2px"><input class="key-rpm-input" type="number" value="'+(k.rpm_limit||0)+'" min="0" data-key-idx="'+i+'" data-field="rpm_limit"><select class="key-rpm-window" data-key-idx="'+i+'" data-field="rpm_window_sec"><option value="30"'+(k.rpm_window_sec===30?' selected':'')+'>30s</option><option value="60"'+(k.rpm_window_sec===60||!k.rpm_window_sec?' selected':'')+'>60s</option><option value="120"'+(k.rpm_window_sec===120?' selected':'')+'>120s</option></select></div></td>';
    h+='<td class="col-num"><input class="key-conc-input" type="number" value="'+(k.max_concurrency||0)+'" min="0" data-key-idx="'+i+'" data-field="max_concurrency"></td>';
    h+='<td class="col-num"><input class="key-weight-input" type="number" value="'+(k.weight||1)+'" min="1" data-key-idx="'+i+'" data-field="weight"></td>';
    h+='<td class="col-num"><input class="key-priority-input" type="number" value="'+(k.priority||0)+'" min="0" data-key-idx="'+i+'" data-field="priority"></td>';
    h+='<td class="col-act"><label class="key-toggle-switch" style="transform:scale(.85)"><input type="checkbox" '+checked+' data-key-idx="'+i+'" data-field="enabled"><span class="key-toggle-slider"></span></label></td>';
    h+='<td class="col-num" style="text-align:center">'+(k.fail_count||0)+'</td>';
    h+='<td class="col-act"><button type="button" style="background:none;border:none;color:#e94560;cursor:pointer;font-size:14px;padding:0" data-del-key-idx="'+i+'" title="删除">x</button></td>';
    h+='</tr>';
  });
  h+='</tbody></table>';
  box.innerHTML=h;
  // 绑定事件 - 文本和数字输入
  box.querySelectorAll('.key-val-input,.key-remark-input,.key-rpm-input,.key-conc-input,.key-weight-input,.key-priority-input').forEach(function(el){
    el.addEventListener('change',function(){
      var idx=parseInt(this.getAttribute('data-key-idx'));
      var field=this.getAttribute('data-field');
      if(field==='rpm_limit'||field==='max_concurrency'||field==='weight'||field==='priority'){
        editingChannelKeys[idx][field]=parseInt(this.value)||0;
        if(field==='weight'&&editingChannelKeys[idx].weight<1)editingChannelKeys[idx].weight=1;
      }else{
        editingChannelKeys[idx][field]=this.value;
      }
    });
  });
  // rpm_window_sec select change
  box.querySelectorAll('.key-rpm-window').forEach(function(el){
    el.addEventListener('change',function(){
      var idx=parseInt(this.getAttribute('data-key-idx'));
      editingChannelKeys[idx].rpm_window_sec=parseInt(this.value)||60;
    });
  });
  // enabled toggle
  box.querySelectorAll('input[data-field="enabled"]').forEach(function(el){
    el.addEventListener('change',function(){
      var idx=parseInt(this.getAttribute('data-key-idx'));
      editingChannelKeys[idx].enabled=this.checked;
    });
  });
  // delete button
  box.querySelectorAll('[data-del-key-idx]').forEach(function(el){
    el.addEventListener('click',function(){
      var idx=parseInt(this.getAttribute('data-del-key-idx'));
      deleteChannelKey(idx);
    });
  });
  // batch checkbox
  box.querySelectorAll('.key-batch-chk').forEach(function(el){
    el.addEventListener('change',updateKeyBatchBar);
  });
}
function toggleChannelKey(idx){
  if(idx<0||idx>=editingChannelKeys.length)return;
  editingChannelKeys[idx].enabled=!editingChannelKeys[idx].enabled;
  renderChannelKeysEditor();
}
function deleteChannelKey(idx){
  if(idx<0||idx>=editingChannelKeys.length)return;
  editingChannelKeys.splice(idx,1);
  renderChannelKeysEditor();
}
function updateKeyBatchBar(){
  var checks=document.querySelectorAll('.key-batch-chk');
  var n=0;
  checks.forEach(function(c){if(c.checked)n++});
  document.getElementById('keyBatchBar').style.display=n>0?'block':'none';
  document.getElementById('keyBatchCount').textContent='已选 '+n+'/'+checks.length;
  var sa=document.getElementById('keyBatchSelectAll');
  if(sa)sa.checked=n>0&&n===checks.length;
}
function toggleSelectAllKeys(v){
  document.querySelectorAll('.key-batch-chk').forEach(function(c){c.checked=v});
  updateKeyBatchBar();
}
function applyBatchKeyEdit(){
  var rpm=document.getElementById('batchRpmLimit').value;
  var conc=document.getElementById('batchMaxConc').value;
  var wt=document.getElementById('batchWeight').value;
  var pri=document.getElementById('batchPriority').value;
  var n=0;
  document.querySelectorAll('.key-batch-chk:checked').forEach(function(c){
    var idx=parseInt(c.getAttribute('data-key-idx'));
    if(rpm!=='')editingChannelKeys[idx].rpm_limit=parseInt(rpm)||0;
    if(conc!=='')editingChannelKeys[idx].max_concurrency=parseInt(conc)||0;
    if(wt!=='')editingChannelKeys[idx].weight=Math.max(1,parseInt(wt)||1);
    if(pri!=='')editingChannelKeys[idx].priority=parseInt(pri)||0;
    n++;
  });
  if(!n){alert('请先勾选要修改的Key');return;}
  ['batchRpmLimit','batchMaxConc','batchWeight','batchPriority'].forEach(function(id){document.getElementById(id).value=''});
  renderChannelKeysEditor();
}
function addChannelKey(){
  editingChannelKeys.push({key_value:'',enabled:true,remark:'',rpm_limit:0,rpm_window_sec:60,max_concurrency:0,weight:1,priority:0,total_cost:0,status_code:0,last_used_at:null,cooldown_until:''});
  renderChannelKeysEditor();
}
function saveChannelKeys(channelId){
  var currentIds=editingChannelKeys.filter(function(k){return k.id}).map(function(k){return k.id});
  return fetch('/api/channel-keys?channel_id='+channelId)
    .then(function(r){return r.json()})
    .then(function(data){
      var existingKeys=data.keys||data||[];
      var deletePromises=[];
      existingKeys.forEach(function(ek){
        if(ek.id && currentIds.indexOf(ek.id)<0){
          deletePromises.push(fetch('/api/channel-keys',{
            method:'DELETE',
            headers:{'Content-Type':'application/json'},
            body:JSON.stringify({id:ek.id})
          }));
        }
      });
      var savePromises=[];
      editingChannelKeys.forEach(function(k){
        if(k.id){
          savePromises.push(fetch('/api/channel-keys',{
            method:'POST',
            headers:{'Content-Type':'application/json'},
            body:JSON.stringify(k)
          }));
        }else{
          k.channel_id=channelId;
          savePromises.push(fetch('/api/channel-keys',{
            method:'POST',
            headers:{'Content-Type':'application/json'},
            body:JSON.stringify(k)
          }));
        }
      });
      return Promise.all(deletePromises.concat(savePromises));
    });
}

// ===== 分组管理 =====
var groupsCache=[];
var editingGroupId='';
var editingGroupItems=[];
function loadGroups(){
  fetch('/api/groups').then(function(r){return r.json()}).then(function(d){
    groupsCache=d.groups||[];
    renderGroups(groupsCache);
  }).catch(function(){
    groupsCache=[];
    renderGroups([]);
  });
}
function renderGroups(list){
  var strategyLabels={failover:'故障转移',round_robin:'轮询',random:'随机',weighted:'加权'};
  vm.groupData = list.map(function(g){
    var strategyLabel=strategyLabels[g.strategy]||g.strategy;
    var itemCount=g.items?g.items.length:0;
    return Object.assign({}, g, {
      _strategyLabel: strategyLabel,
      _itemCount: itemCount
    });
  });
}
function toggleGroup(id,setEn){
  var g=groupsCache.find(function(x){return x.id===id});
  if(!g)return;
  fetch('/api/groups',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
    id:g.id,name:g.name,strategy:g.strategy,failover_retries:g.failover_retries||3,
    failover_interval:g.failover_interval||0,max_concurrency:g.max_concurrency||10,
    vip_enabled:false,vip_ratio:0,enabled:setEn,
    items:g.items||[]
  })}).then(function(r){return r.json()}).then(function(d){if(d.ok)loadGroups();else alert(d.msg||'操作失败')});
}
function openAddGroup(){
  vm.forms.group.title='新增分组';
  editingGroupId='';
  editingGroupItems=[];
  vm.dialogs.group=true;
  nextTick(function(){
    var el;
    el=document.getElementById('editGroupId');if(el)el.value='';
    el=document.getElementById('editGroupName');if(el)el.value='';
    el=document.getElementById('editGroupStrategy');if(el)el.value='failover';
    el=document.getElementById('editGroupFailoverRetries');if(el)el.value='3';
    el=document.getElementById('editGroupFailoverInterval');if(el)el.value='0';
    el=document.getElementById('editGroupMaxConcurrency');if(el)el.value='10';
    el=document.getElementById('editGroupTemperature');if(el)el.value='';
    el=document.getElementById('editGroupTemperatureForce');if(el)el.checked=false;
    el=document.getElementById('editGroupTopP');if(el)el.value='';
    el=document.getElementById('editGroupTopPForce');if(el)el.checked=false;
    el=document.getElementById('editGroupEnabled');if(el)el.checked=true;
    fillGroupChannelSelector([]);
  });
}
function openEditGroup(id){
  var g=groupsCache.find(function(x){return x.id===id});
  if(!g)return;
  vm.forms.group.title='编辑分组';
  editingGroupId=g.id;
  editingGroupItems=(g.items||[]).map(function(it){return Object.assign({},it)});
  vm.dialogs.group=true;
  nextTick(function(){
    var el;
    el=document.getElementById('editGroupId');if(el)el.value=g.id;
    el=document.getElementById('editGroupName');if(el)el.value=g.name;
    el=document.getElementById('editGroupStrategy');if(el)el.value=g.strategy||'failover';
    el=document.getElementById('editGroupFailoverRetries');if(el)el.value=g.failover_retries||3;
    el=document.getElementById('editGroupFailoverInterval');if(el)el.value=g.failover_interval||0;
    el=document.getElementById('editGroupMaxConcurrency');if(el)el.value=g.max_concurrency||10;
    el=document.getElementById('editGroupTemperature');if(el)el.value=g.temperature!=null?g.temperature:'';
    el=document.getElementById('editGroupTemperatureForce');if(el)el.checked=!!g.temperature_force;
    el=document.getElementById('editGroupTopP');if(el)el.value=g.top_p!=null?g.top_p:'';
    el=document.getElementById('editGroupTopPForce');if(el)el.checked=!!g.top_p_force;
    el=document.getElementById('editGroupEnabled');if(el)el.checked=g.enabled!==false;
    fillGroupChannelSelector(g.items||[]);
  });
}
function closeGroupModal(){vm.dialogs.group=false}
var _groupSelectedItems=[];
function fillGroupChannelSelector(existingItems){
  var box=document.getElementById('groupChannelSelector');
  box.innerHTML='';
  if(!upstreamsCache.length){
    box.innerHTML='<div style="color:#666;font-size:12px">暂无渠道，请先在渠道管理中创建</div>';
    return;
  }
  _groupSelectedItems=[];
  existingItems.forEach(function(it){
    var ch=upstreamsCache.find(function(u){return u.id===it.channel_id});
    _groupSelectedItems.push({channel_id:it.channel_id,channel_name:ch?ch.name:'',model_name:it.model_name||'',tier:it.tier||'primary',weight:it.weight||1,vip_rpm:it.vip_rpm||0});
  });
  var channelModels={};
  upstreamsCache.forEach(function(u){
    var models=[];
    if(u.models){if(typeof u.models==='string'){u.models.split(',').forEach(function(m){var s=m.trim();if(s)models.push(s)})}else if(Array.isArray(u.models)){models=u.models.slice()}}
    if(u.model&&models.indexOf(u.model)<0)models.unshift(u.model);
    if(models.length===0&&u.model)models.push(u.model);
    channelModels[u.id]=models;
  });
  var container=document.createElement('div');
  container.style.cssText='display:flex;gap:12px;min-height:300px';
  var leftPanel=document.createElement('div');
  leftPanel.style.cssText='flex:5;min-width:0;display:flex;flex-direction:column;background:#0a0e18;border-radius:8px;border:1px solid rgba(255,255,255,.06);overflow:hidden';
  var searchBar=document.createElement('div');
  searchBar.style.cssText='padding:8px 10px;border-bottom:1px solid rgba(255,255,255,.06);display:flex;align-items:center;gap:6px';
  var searchIcon=document.createElement('span');searchIcon.textContent='🔍';searchIcon.style.cssText='font-size:13px;opacity:.5';
  var searchInput=document.createElement('input');searchInput.type='text';searchInput.placeholder='搜索模型...';
  searchInput.style.cssText='flex:1;background:transparent;border:none;color:#ddd;font-size:13px;outline:none';
  searchBar.appendChild(searchIcon);searchBar.appendChild(searchInput);leftPanel.appendChild(searchBar);
  var channelList=document.createElement('div');
  channelList.style.cssText='flex:1;overflow-y:auto;padding:4px 0';
  var itemKeyMap={};
  function itemKey(cid,mn){return cid+'|'+mn}
  function isItemSelected(cid,mn){return _groupSelectedItems.some(function(it){return it.channel_id===cid&&it.model_name===mn})}
  upstreamsCache.forEach(function(u){
    var models=channelModels[u.id]||[];
    var section=document.createElement('div');section.setAttribute('data-channel-id',u.id);
    var header=document.createElement('div');
    header.style.cssText='padding:8px 10px;cursor:pointer;display:flex;align-items:center;gap:6px;font-size:13px;font-weight:600;color:#a0d8ef;border-bottom:1px solid rgba(255,255,255,.04);user-select:none';
    var arrow=document.createElement('span');arrow.textContent='▼';arrow.style.cssText='font-size:10px;transition:transform .2s';
    var label=document.createElement('span');label.textContent=u.name+' ('+models.length+'个模型)';
    header.appendChild(arrow);header.appendChild(label);
    var modelsWrap=document.createElement('div');modelsWrap.style.cssText='padding:2px 0 2px 16px';
    var expanded=true;
    header.addEventListener('click',function(){expanded=!expanded;modelsWrap.style.display=expanded?'block':'none';arrow.style.transform=expanded?'':'rotate(-90deg)'});
    models.forEach(function(mn){
      var mRow=document.createElement('div');
      mRow.style.cssText='display:flex;align-items:center;gap:8px;padding:4px 8px;font-size:13px;border-radius:4px';
      mRow.setAttribute('data-model-row',itemKey(u.id,mn));
      var nameEl=document.createElement('span');nameEl.style.cssText='flex:1;color:#ccc;font-size:12px';nameEl.textContent=mn;
      var btn=document.createElement('button');btn.type='button';
      var added=isItemSelected(u.id,mn);
      btn.textContent=added?'✓':'+';
      btn.style.cssText=added?'width:26px;height:26px;border:none;border-radius:4px;background:rgba(83,212,122,.15);color:#53d47a;cursor:pointer;font-size:13px;font-weight:700;display:flex;align-items:center;justify-content:center;flex-shrink:0':'width:26px;height:26px;border:none;border-radius:4px;background:rgba(99,71,217,.15);color:#a78bfa;cursor:pointer;font-size:15px;font-weight:700;display:flex;align-items:center;justify-content:center;flex-shrink:0';
      itemKeyMap[itemKey(u.id,mn)]={row:mRow,btn:btn};
      btn.addEventListener('click',function(){
        var k=itemKey(u.id,mn);
        if(isItemSelected(u.id,mn)){
          _groupSelectedItems=_groupSelectedItems.filter(function(it){return!(it.channel_id===u.id&&it.model_name===mn)});
          btn.textContent='+';btn.style.background='rgba(99,71,217,.15)';btn.style.color='#a78bfa';
        }else{
          _groupSelectedItems.push({channel_id:u.id,channel_name:u.name,model_name:mn,tier:'primary',weight:1,vip_rpm:0});
          btn.textContent='✓';btn.style.background='rgba(83,212,122,.15)';btn.style.color='#53d47a';
        }
        renderRightPanel();
      });
      mRow.appendChild(nameEl);mRow.appendChild(btn);modelsWrap.appendChild(mRow);
    });
    section.appendChild(header);section.appendChild(modelsWrap);channelList.appendChild(section);
  });
  leftPanel.appendChild(channelList);
  searchInput.addEventListener('input',function(){
    var q=this.value.toLowerCase().trim();
    channelList.querySelectorAll('[data-model-row]').forEach(function(r){
      if(!q){r.style.display='flex';return}
      var key=r.getAttribute('data-model-row');var parts=key.split('|');var modelName=parts.length>1?parts.slice(1).join('|'):key;
      r.style.display=modelName.toLowerCase().indexOf(q)>=0?'flex':'none';
    });
    channelList.querySelectorAll('[data-channel-id]').forEach(function(sec){
      if(!q){sec.style.display='block';return}
      sec.style.display=sec.querySelector('[data-model-row]:not([style*="display: none"])')?'block':'none';
    });
  });
  container.appendChild(leftPanel);
  var rightPanel=document.createElement('div');rightPanel.id='_grpRightPanel';
  rightPanel.style.cssText='flex:5;min-width:0;display:flex;flex-direction:column;background:#0a0e18;border-radius:8px;border:1px solid rgba(255,255,255,.06);overflow:hidden';
  container.appendChild(rightPanel);box.appendChild(container);
  function renderRightPanel(){
    rightPanel.innerHTML='';
    var title=document.createElement('div');
    title.style.cssText='padding:8px 10px;border-bottom:1px solid rgba(255,255,255,.06);font-size:13px;font-weight:600;color:#a0d8ef';
    title.textContent='已选成员 ('+_groupSelectedItems.length+')';rightPanel.appendChild(title);
    if(_groupSelectedItems.length===0){
      var empty=document.createElement('div');empty.style.cssText='padding:20px;text-align:center;color:#555;font-size:12px';empty.textContent='点左侧 + 添加渠道模型';rightPanel.appendChild(empty);return;
    }
    var list=document.createElement('div');list.style.cssText='flex:1;overflow-y:auto;padding:4px 0';
    var strategy=document.getElementById('editGroupStrategy').value;
    _groupSelectedItems.forEach(function(it,idx){
      var row=document.createElement('div');
      row.style.cssText='display:flex;align-items:center;gap:4px;padding:5px 6px;font-size:12px;border-bottom:1px solid rgba(255,255,255,.04)';
      var idxEl=document.createElement('span');idxEl.style.cssText='width:16px;text-align:center;color:#555;font-weight:600;flex-shrink:0;font-size:11px';idxEl.textContent=(idx+1);row.appendChild(idxEl);
      var infoWrap=document.createElement('div');infoWrap.style.cssText='flex:1;min-width:60px;display:flex;flex-direction:column;line-height:1.3;overflow:hidden';
      var mnEl=document.createElement('span');mnEl.style.cssText='color:#a0d8ef;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px';mnEl.textContent=it.model_name;mnEl.title=it.model_name;infoWrap.appendChild(mnEl);
      var cnEl=document.createElement('span');cnEl.style.cssText='color:#666;font-size:10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';cnEl.textContent=it.channel_name;cnEl.title=it.channel_name;infoWrap.appendChild(cnEl);
      row.appendChild(infoWrap);
      var tierBtn=document.createElement('span');
      tierBtn.style.cssText='font-size:10px;padding:1px 4px;border-radius:3px;cursor:pointer;flex-shrink:0;user-select:none';
      function updateTierStyle(){
        if(it.tier==='backup'){tierBtn.textContent='备';tierBtn.style.background='rgba(245,158,11,.15)';tierBtn.style.color='#f59e0b'}
        else{tierBtn.textContent='主';tierBtn.style.background='rgba(56,189,248,.12)';tierBtn.style.color='#38bdf8'}
      }
      updateTierStyle();
      tierBtn.addEventListener('click',function(){it.tier=it.tier==='primary'?'backup':'primary';updateTierStyle()});
      row.appendChild(tierBtn);
      if(strategy==='weighted'){
        var wtInput=document.createElement('input');wtInput.type='number';wtInput.value=it.weight||1;wtInput.min='1';wtInput.title='权重';
        wtInput.style.cssText='width:40px;padding:2px 4px;border:1px solid rgba(255,255,255,.08);border-radius:3px;background:rgba(255,255,255,.04);color:#ddd;font-size:11px;text-align:center';
        wtInput.addEventListener('input',function(){it.weight=parseInt(this.value)||1});row.appendChild(wtInput);
      }
      var grip=document.createElement('span');grip.className='drag-handle';
      grip.style.cssText='font-size:14px;color:#555;width:16px;text-align:center;flex-shrink:0';
      grip.textContent='≡';row.appendChild(grip);
      var btnX=document.createElement('button');btnX.type='button';btnX.textContent='×';
      btnX.style.cssText='border:none;background:rgba(233,69,96,.12);color:#e94560;cursor:pointer;font-size:12px;width:18px;height:18px;border-radius:3px;display:flex;align-items:center;justify-content:center;padding:0;flex-shrink:0';
      btnX.addEventListener('click',function(){
        _groupSelectedItems.splice(idx,1);
        var k=itemKey(it.channel_id,it.model_name);
        if(itemKeyMap[k]){itemKeyMap[k].btn.textContent='+';itemKeyMap[k].btn.style.background='rgba(99,71,217,.15)';itemKeyMap[k].btn.style.color='#a78bfa'}
        renderRightPanel();
      });row.appendChild(btnX);
      list.appendChild(row);
    });
    new Sortable(list,{animation:150,handle:'.drag-handle',
      onEnd:function(evt){
        var item=_groupSelectedItems.splice(evt.oldIndex,1)[0];
        _groupSelectedItems.splice(evt.newIndex,0,item);
        renderRightPanel();
      }
    });
    rightPanel.appendChild(list);
  }
  renderRightPanel();
}
function saveGroup(){
  var id=document.getElementById('editGroupId').value;
  var name=document.getElementById('editGroupName').value.trim();
  if(!name){alert('分组名称不能为空');return}
  var items=_groupSelectedItems.map(function(it,idx){
    return{channel_id:it.channel_id,tier:it.tier||'primary',priority:idx,weight:it.weight||1,model_name:it.model_name||''};
  });
  var body={
    id:id||undefined,name:name,
    strategy:document.getElementById('editGroupStrategy').value,
    failover_retries:parseInt(document.getElementById('editGroupFailoverRetries').value)||3,
    failover_interval:parseInt(document.getElementById('editGroupFailoverInterval').value)||0,
    max_concurrency:parseInt(document.getElementById('editGroupMaxConcurrency').value)||10,
    enabled:document.getElementById('editGroupEnabled').checked,
    items:items
  };
  var _gTmpVal=document.getElementById('editGroupTemperature').value;
  var _gTopVal=document.getElementById('editGroupTopP').value;
  if(_gTmpVal!==''){body.temperature=parseFloat(_gTmpVal);body.temperature_force=document.getElementById('editGroupTemperatureForce').checked}else{body.temperature=null;body.temperature_force=false}
  if(_gTopVal!==''){body.top_p=parseFloat(_gTopVal);body.top_p_force=document.getElementById('editGroupTopPForce').checked}else{body.top_p=null;body.top_p_force=false}
  fetch('/api/groups',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  .then(function(r){return r.json()}).then(function(d){
    if(d.ok){closeGroupModal();loadGroups();showMsg('分组已保存')}
    else{alert(d.msg||'保存失败')}
  }).catch(function(){alert('网络错误')});
}
function delGroup(id){
  if(!confirm('确定删除该分组？'))return;
  fetch('/api/groups',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:id})})
  .then(function(r){return r.json()}).then(function(d){if(d.ok)loadGroups();else alert(d.msg||'删除失败')});
}
function migrateGroups(){
  if(!confirm('将旧版模型绑定数据迁移为分组？已存在的分组不受影响。'))return;
  fetch('/api/groups/migrate',{method:'POST'}).then(function(r){return r.json()}).then(function(d){
    if(d.ok){showMsg('迁移完成: '+d.migrated+'个分组');loadGroups()}
    else{alert(d.msg||'迁移失败')}
  }).catch(function(){alert('网络错误')});
}

function loadRules(){
  if(!upstreamsCache.length){fetch('/api/upstreams').then(function(r){return r.json()}).then(function(d){upstreamsCache=d.upstreams||[]});}
  fetch('/api/auto-rules').then(function(r){return r.json()}).then(function(d){
    document.getElementById('rulePeriodKey').textContent=d.period_key||'-';
    document.getElementById('ruleTotalReqs').textContent=d.total_requests||0;
    renderRules(d.rules||[]);
  });
}
function loadSettings(){
  fetch('/api/config').then(function(r){return r.json()}).then(function(d){
    var c=d.config||{};
    if(c.global_daily_limit)document.getElementById('cfgDailyLimit').value=c.global_daily_limit;
    else document.getElementById('cfgDailyLimit').value='';
    if(c.global_weekly_limit)document.getElementById('cfgWeeklyLimit').value=c.global_weekly_limit;
    else document.getElementById('cfgWeeklyLimit').value='';
    if(c.global_monthly_limit)document.getElementById('cfgMonthlyLimit').value=c.global_monthly_limit;
    else document.getElementById('cfgMonthlyLimit').value='';
    if(c.token_concurrency_limit)document.getElementById('cfgTokenConcurrency').value=c.token_concurrency_limit;
    else document.getElementById('cfgTokenConcurrency').value='';
    try{multRanges=JSON.parse(c.multiplier_ranges||'[]')}catch(e){multRanges=[]}
    renderMultRangeList();
    document.getElementById('cfgCacheEnabled').checked=(c.response_cache_enabled==='true');
    document.getElementById('cfgCacheTTL').value=c.response_cache_ttl_minutes||'1440';
    document.getElementById('cfgCacheMaxEntries').value=c.response_cache_max_entries||'5000';
    document.getElementById('cfgCacheMaxMem').value=c.response_cache_max_mem_percent||'80';
    document.getElementById('cfgCacheMaxDisk').value=c.response_cache_max_disk_percent||'85';
    document.getElementById('cfgCacheMaxCPU').value=c.response_cache_max_cpu_percent||'75';
    document.getElementById('cfgCachePreviewLimit').value=getCachePreviewLimit();
    document.getElementById('cfgCacheMinLookups').value=c.response_cache_min_lookups||'2';
    document.getElementById('cfgCacheSysPromptTruncate').value=c.response_cache_sysprompt_truncate||'50';
    document.getElementById('cfgStreamPeekTimeout').value=c.stream_peek_timeout||'';
    document.getElementById('cfgRedisAddr').value=c.redis_addr||'';
    var rp=document.getElementById('cfgRedisPassword');if(rp){rp.value=c.redis_password?'****':'';}
    refreshRedisStatus();
    document.getElementById('cfgMascotEnabled').checked=(c.mascot_enabled==='true');
    _mascotRawToken=c.mascot_gateway_token||'';
    document.getElementById('cfgMascotToken').value=_mascotRawToken?'****':'';
    try{_mascotModels=JSON.parse(c.mascot_models||'[]')}catch(e){
      try{var _oldEps=JSON.parse(c.mascot_endpoints||'[]');_mascotModels=[];
      _oldEps.forEach(function(ep){if(ep.model)_mascotModels.push(ep.model)})}catch(e2){_mascotModels=[]}
    }
    renderMascotModels();
    _smartRoutingRawToken=c.smart_routing_gateway_token||'';
    document.getElementById('cfgSmartRoutingGatewayToken').value=_smartRoutingRawToken?'****':'';
  });
  initRateLimitTimeSelects();
  loadExtModelsOnce(function(){fillRateLimitModelSelect()});
  loadRateLimitRules();
  loadRPMConfig();
  loadCacheStatus();
}
function fillMascotModelSelect(){
  var sel=document.getElementById('mascotModelSelect');
  if(!sel)return;
  sel.innerHTML='<option value="">选择模型...</option>';
  loadExtModelsOnce(function(){
    extModelsCache.forEach(function(m){
      if(_mascotModels.indexOf(m.name)===-1){
        var o=document.createElement('option');
        o.value=m.name;o.textContent=m.name;
        sel.appendChild(o);
      }
    });
  });
}
function renderMascotModels(){
  var list=document.getElementById('mascotModelList');
  if(!list){return}
  var h='';
  _mascotModels.forEach(function(name,i){
    h+='<span style="display:inline-flex;align-items:center;gap:4px;padding:4px 10px;background:rgba(99,71,217,.15);border:1px solid rgba(99,71,217,.3);border-radius:14px;font-size:12px;color:#a78bfa">'+esc(name)+'<button onclick="removeMascotModel('+i+')" style="background:none;border:none;color:#a78bfa;cursor:pointer;font-size:14px;padding:0 2px;line-height:1">×</button></span>';
  });
  list.innerHTML=h;
  fillMascotModelSelect();
}
function addMascotModel(){
  var sel=document.getElementById('mascotModelSelect');
  var name=sel.value;
  if(!name||_mascotModels.indexOf(name)!==-1)return;
  _mascotModels.push(name);
  renderMascotModels();
}
function removeMascotModel(i){
  _mascotModels.splice(i,1);
  renderMascotModels();
}
function saveMascotConfig(){
  var tokenEl=document.getElementById('cfgMascotToken');
  var token=tokenEl.value.trim();
  if(token==='****'){
    token=_mascotRawToken||'';
  }
  var enabled=document.getElementById('cfgMascotEnabled').checked?'true':'false';
  var srTokenEl=document.getElementById('cfgSmartRoutingGatewayToken');
  var srToken=srTokenEl.value.trim();
  if(srToken==='****'){
    srToken=_smartRoutingRawToken||'';
  }
  fetch('/api/config',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
    mascot_gateway_token:token,
    mascot_models:JSON.stringify(_mascotModels),
    mascot_enabled:enabled,
    smart_routing_gateway_token:srToken
  })})
  .then(function(r){return r.json()}).then(function(d){
    if(d.ok){showMsg('AI助手配置已保存');_mascotRawToken=token;tokenEl.value=token?'****':'';_smartRoutingRawToken=srToken;srTokenEl.value=srToken?'****':'';renderMascotModels();}
    else showMsg(d.msg||'保存失败');
  }).catch(function(){showMsg('网络错误')});
}
function renderRules(list){
  vm.ruleData = list.map(function(r){
    var acts='';
    try{var aa=JSON.parse(r.actions);aa.forEach(function(a){var un='';upstreamsCache.forEach(function(u){if(u.id===a.upstream_id)un=u.name});acts+='<span class="weight-tag '+(a.weight_delta>=0?'weight-up':'weight-down')+'">'+esc(un||a.upstream_id)+' '+(a.weight_delta>=0?'+':'')+a.weight_delta+'</span>';})}catch(e){}
    return Object.assign({}, r, {
      _actionsHtml: acts
    });
  });
}

function toggleCooldownDisabled(){
  var cb=document.getElementById('cfgCooldownEnabled');
  var inp=document.getElementById('cfgCooldown');
  inp.disabled=!cb.checked;
  inp.style.opacity=cb.checked?'1':'0.4';
}
function loadConfig(){
  fetch('/api/config').then(function(r){return r.json()}).then(function(d){
    var c=d.config||{};
    document.getElementById('cfgStrategy').value=c.upstream_strategy||'failover';
    document.getElementById('cfgCooldown').value=c.fail_cooldown||'60';
    var cooldownEnabled=(c.fail_cooldown_enabled!=='false');
    document.getElementById('cfgCooldownEnabled').checked=cooldownEnabled;
    toggleCooldownDisabled();
    document.getElementById('cfgAffinityTTL').value=c.affinity_ttl||'0';
    var am=c.available_models||'';
    var cfgAM=document.getElementById('cfgAvailableModels');if(cfgAM){if(am){try{var arr=JSON.parse(am);if(Array.isArray(arr))cfgAM.value=arr.join(',')}catch(e){cfgAM.value=am}}else{cfgAM.value=''}}
    document.getElementById('cfgRedisAddr').value=c.redis_addr||'';
    var rp=document.getElementById('cfgRedisPassword');if(rp){rp.value=c.redis_password?'****':'';}
    refreshRedisStatus();
  });
}
function loadPeriodConfig(){
  fetch('/api/config').then(function(r){return r.json()}).then(function(d){
    var c=d.config||{};
    document.getElementById('cfgPeriodHours').value=c.stats_period_hours||'24';
    var ps=c.stats_period_start||'';
    if(ps){try{document.getElementById('cfgPeriodStart').value=ps.replace(' ','T').substring(0,16)}catch(e){}}else{document.getElementById('cfgPeriodStart').value=''}
  });
}
function saveConfig(){
  var strategy=document.getElementById('cfgStrategy').value;
  var cooldown=document.getElementById('cfgCooldown').value;
  var cooldownEnabled=document.getElementById('cfgCooldownEnabled').checked?'true':'false';
  var affinityTTL=document.getElementById('cfgAffinityTTL').value;
  fetch('/api/config',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({upstream_strategy:strategy,fail_cooldown:cooldown,fail_cooldown_enabled:cooldownEnabled,affinity_ttl:affinityTTL})})
  .then(function(r){return r.json()}).then(function(d){if(d.ok)showMsg('策略已保存');else alert('保存失败')});
}
function saveAvailableModels(){
  var raw=document.getElementById('cfgAvailableModels').value.trim();
  var models=[];
  if(raw){
    models=raw.split(',').map(function(s){return s.trim()}).filter(function(s){return s});
  }
  fetch('/api/config',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({available_models:JSON.stringify(models)})})
  .then(function(r){return r.json()}).then(function(d){if(d.ok)showMsg('模型列表已保存');else alert('保存失败')});
}

function loadExtModels(){
  fetch('/api/external-models').then(function(r){return r.json()}).then(function(d){
    extModelsCache=d.models||[];
    if(!groupsCache||!groupsCache.length){
      fetch('/api/groups').then(function(r){return r.json()}).then(function(gd){groupsCache=gd.groups||[];renderExtModels(extModelsCache)}).catch(function(){renderExtModels(extModelsCache)});
    }else{
      renderExtModels(extModelsCache);
    }
    fillRPMModelSelect();
  });
}
function renderExtModels(list){
  vm.extModelData = list.map(function(m){
    var groupTags='';
    try{
      var gb=typeof m.group_bindings==='string'?JSON.parse(m.group_bindings):(m.group_bindings||[]);
      if(gb&&gb.length){
        gb.forEach(function(b){
          var gn='';
          groupsCache.forEach(function(g){if(g.id===b.group_id)gn=g.name});
          if(gn)groupTags+='<span class="weight-tag weight-up">'+esc(gn)+'</span> ';
        });
      }
    }catch(e){}
    if(!groupTags){
      if(m.group_id){
        groupsCache.forEach(function(g){if(g.id===m.group_id)groupTags+='<span class="weight-tag weight-up">'+esc(g.name)+'</span>';});
      }
    }
    if(!groupTags)groupTags='<span style="color:#888">未绑定</span>';
    return Object.assign({}, m, {
      _groupTags: groupTags
    });
  });
}
var _extModelGroupBindings=[];
function fillExtModelGroupBindings(selectedBindings){
  var box=document.getElementById('extModelGroupBindings');box.innerHTML='';
  if(!groupsCache||!groupsCache.length){box.innerHTML='<div style="color:#888;font-size:12px;padding:4px">暂无分组，请先在分组管理中创建</div>';return}
  _extModelGroupBindings=[];
  var bindMap={};
  if(selectedBindings){selectedBindings.forEach(function(b){bindMap[b.group_id]=b})}
  // Initialize from existing bindings
  if(selectedBindings){selectedBindings.forEach(function(b){
    var g=groupsCache.find(function(gr){return gr.id===b.group_id});
    if(g){
      _extModelGroupBindings.push({group_id:g.id,group_name:g.name,strategy:g.strategy||'failover',item_count:(g.items||[]).length,priority:b.priority||0,weight:b.weight||1,enabled:true});
    }
  })}
  // Build dual panel
  var container=document.createElement('div');
  container.style.cssText='display:flex;gap:12px;min-height:200px';
  // LEFT: available groups
  var leftPanel=document.createElement('div');
  leftPanel.style.cssText='flex:5;min-width:0;display:flex;flex-direction:column;background:#0a0e18;border-radius:8px;border:1px solid rgba(255,255,255,.06);overflow:hidden';
  var leftTitle=document.createElement('div');
  leftTitle.style.cssText='padding:8px 10px;border-bottom:1px solid rgba(255,255,255,.06);font-size:13px;font-weight:600;color:#a0d8ef';
  leftTitle.textContent='可选分组';leftPanel.appendChild(leftTitle);
  var leftList=document.createElement('div');
  leftList.style.cssText='flex:1;overflow-y:auto;padding:4px 0';
  var groupBtnMap={};
  function isGroupBound(gid){return _extModelGroupBindings.some(function(b){return b.group_id===gid})}
  groupsCache.forEach(function(g){
    var itemCount=(g.items||[]).length;
    var strategyLabels={failover:'故障转移',round_robin:'轮询',random:'随机',weighted:'加权',smart:'智能路由'};
    var row=document.createElement('div');
    row.style.cssText='display:flex;align-items:center;gap:8px;padding:8px 10px;font-size:13px;border-bottom:1px solid rgba(255,255,255,.04)';
    var nameEl=document.createElement('span');nameEl.style.cssText='flex:1;color:#ddd;font-weight:500';nameEl.textContent=g.name;
    var infoEl=document.createElement('span');infoEl.style.cssText='color:#888;font-size:11px';
    infoEl.textContent=(strategyLabels[g.strategy]||g.strategy)+', '+itemCount+'个渠道';
    var btn=document.createElement('button');btn.type='button';
    var bound=isGroupBound(g.id);
    btn.textContent=bound?'✓':'+';
    btn.style.cssText=bound?'width:26px;height:26px;border:none;border-radius:4px;background:rgba(83,212,122,.15);color:#53d47a;cursor:pointer;font-size:13px;font-weight:700;display:flex;align-items:center;justify-content:center;flex-shrink:0':'width:26px;height:26px;border:none;border-radius:4px;background:rgba(99,71,217,.15);color:#a78bfa;cursor:pointer;font-size:15px;font-weight:700;display:flex;align-items:center;justify-content:center;flex-shrink:0';
    groupBtnMap[g.id]=btn;
    btn.addEventListener('click',function(){
      if(isGroupBound(g.id)){
        _extModelGroupBindings=_extModelGroupBindings.filter(function(b){return b.group_id!==g.id});
        btn.textContent='+';btn.style.background='rgba(99,71,217,.15)';btn.style.color='#a78bfa';
      }else{
        _extModelGroupBindings.push({group_id:g.id,group_name:g.name,strategy:g.strategy||'failover',item_count:(g.items||[]).length,priority:0,weight:1,enabled:true});
        btn.textContent='✓';btn.style.background='rgba(83,212,122,.15)';btn.style.color='#53d47a';
      }
      renderExtRightPanel();
    });
    row.appendChild(nameEl);row.appendChild(infoEl);row.appendChild(btn);
    leftList.appendChild(row);
  });
  leftPanel.appendChild(leftList);
  container.appendChild(leftPanel);
  // RIGHT: bound groups
  var rightPanel=document.createElement('div');rightPanel.id='_extGrpRightPanel';
  rightPanel.style.cssText='flex:5;min-width:0;display:flex;flex-direction:column;background:#0a0e18;border-radius:8px;border:1px solid rgba(255,255,255,.06);overflow:hidden';
  container.appendChild(rightPanel);box.appendChild(container);
  function renderExtRightPanel(){
    rightPanel.innerHTML='';
    var title=document.createElement('div');
    title.style.cssText='padding:8px 10px;border-bottom:1px solid rgba(255,255,255,.06);font-size:13px;font-weight:600;color:#a0d8ef';
    title.textContent='已绑定分组 ('+_extModelGroupBindings.length+')';rightPanel.appendChild(title);
    if(_extModelGroupBindings.length===0){
      var empty=document.createElement('div');empty.style.cssText='padding:20px;text-align:center;color:#555;font-size:12px';empty.textContent='点左侧 + 绑定分组';rightPanel.appendChild(empty);return;
    }
    var list=document.createElement('div');list.style.cssText='flex:1;overflow-y:auto;padding:4px 0';
    _extModelGroupBindings.forEach(function(b,idx){
      var row=document.createElement('div');
      row.style.cssText='display:flex;align-items:center;gap:6px;padding:8px 10px;font-size:12px;border-bottom:1px solid rgba(255,255,255,.04);flex-wrap:wrap';
      var idxEl=document.createElement('span');idxEl.style.cssText='width:20px;text-align:center;color:#555;font-weight:600;flex-shrink:0';idxEl.textContent=(idx+1);row.appendChild(idxEl);
      var nameEl=document.createElement('span');nameEl.style.cssText='color:#a0d8ef;font-weight:500;max-width:100px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';nameEl.textContent=b.group_name;nameEl.title=b.group_name;row.appendChild(nameEl);
      // Priority input
      var priInput=document.createElement('input');priInput.type='number';priInput.value=b.priority||0;priInput.min='0';priInput.title='优先级';
      priInput.style.cssText='width:45px;padding:2px 4px;border:1px solid rgba(255,255,255,.08);border-radius:3px;background:rgba(255,255,255,.04);color:#ddd;font-size:11px;text-align:center';
      priInput.addEventListener('input',function(){b.priority=parseInt(this.value)||0});row.appendChild(priInput);
      // Weight input
      var wtInput=document.createElement('input');wtInput.type='number';wtInput.value=b.weight||1;wtInput.min='1';wtInput.title='权重';
      wtInput.style.cssText='width:45px;padding:2px 4px;border:1px solid rgba(255,255,255,.08);border-radius:3px;background:rgba(255,255,255,.04);color:#ddd;font-size:11px;text-align:center';
      wtInput.addEventListener('input',function(){b.weight=parseInt(this.value)||1});row.appendChild(wtInput);
      // Drag handle
      var grip=document.createElement('span');grip.className='drag-handle';
      grip.style.cssText='font-size:16px;color:#555;width:20px;text-align:center;flex-shrink:0';
      grip.textContent='≡';row.appendChild(grip);
      // Remove
      var btnX=document.createElement('button');btnX.type='button';btnX.textContent='×';
      btnX.style.cssText='border:none;background:rgba(233,69,96,.12);color:#e94560;cursor:pointer;font-size:14px;width:20px;height:20px;border-radius:3px;display:flex;align-items:center;justify-content:center;padding:0';
      btnX.addEventListener('click',function(){
        var gid=b.group_id;
        _extModelGroupBindings.splice(idx,1);
        if(groupBtnMap[gid]){groupBtnMap[gid].textContent='+';groupBtnMap[gid].style.background='rgba(99,71,217,.15)';groupBtnMap[gid].style.color='#a78bfa'}
        renderExtRightPanel();
      });row.appendChild(btnX);
      list.appendChild(row);
    });
    new Sortable(list,{animation:150,handle:'.drag-handle',
      onEnd:function(evt){
        var item=_extModelGroupBindings.splice(evt.oldIndex,1)[0];
        _extModelGroupBindings.splice(evt.newIndex,0,item);
        renderExtRightPanel();
      }
    });
    rightPanel.appendChild(list);
  }
  renderExtRightPanel();
}
function getExtModelGroupBindings(){
  return _extModelGroupBindings.map(function(b){
    return{group_id:b.group_id,priority:b.priority||0,weight:b.weight||1,enabled:true,models:[]};
  });
}
function openAddExtModel(){
  vm.forms.extModel.title='新增对外模型';
  loadGroups();
  vm.dialogs.extModel=true;
  nextTick(function(){
    var el;
    el=document.getElementById('editExtModelId');if(el)el.value='';
    el=document.getElementById('editExtModelName');if(el)el.value='';
    el=document.getElementById('editExtModelEnabled');if(el)el.checked=true;
    el=document.getElementById('editExtModelRawPassthrough');if(el)el.checked=false;
    el=document.getElementById('editExtModelStrategy');if(el)el.value='inherit';
    fillExtModelGroupBindings([]);
    el=document.getElementById('editExtModelMaxConcurrency');if(el)el.value='10';
    el=document.getElementById('editExtModelFailoverRetries');if(el)el.value='3';
    el=document.getElementById('editExtModelFailoverInterval');if(el)el.value='0';
    el=document.getElementById('editExtModelResponseModel');if(el)el.value='';
    el=document.getElementById('editExtModelResponseApiBase');if(el)el.value='';
    el=document.getElementById('editExtModelTemperature');if(el)el.value='';
    el=document.getElementById('editExtModelTemperatureForce');if(el)el.checked=false;
    el=document.getElementById('editExtModelTopP');if(el)el.value='';
    el=document.getElementById('editExtModelTopPForce');if(el)el.checked=false;
    resetSmartRoutingConfig();
    el=document.getElementById('smartRoutingSection');if(el)el.style.display='none';
    resetTokenGroupOverrides();
  });
}
function openEditExtModel(id){
  var m=extModelsCache.find(function(x){return x.id===id});
  if(!m)return;
  vm.forms.extModel.title='编辑对外模型';
  var parsedBindings=[];
  try{var _raw=m.group_bindings;if(_raw&&typeof _raw==='string'){parsedBindings=JSON.parse(_raw)}else if(Array.isArray(_raw)){parsedBindings=_raw}}catch(e){}
  loadGroups();
  vm.dialogs.extModel=true;
  nextTick(function(){
    var el;
    el=document.getElementById('editExtModelId');if(el)el.value=m.id;
    el=document.getElementById('editExtModelName');if(el)el.value=m.name;
    el=document.getElementById('editExtModelEnabled');if(el)el.checked=m.enabled;
    el=document.getElementById('editExtModelRawPassthrough');if(el)el.checked=m.raw_passthrough||false;
    el=document.getElementById('editExtModelStrategy');if(el)el.value=m.strategy||'inherit';
    fillExtModelGroupBindings(parsedBindings);
    el=document.getElementById('editExtModelMaxConcurrency');if(el)el.value=(m.max_concurrency||10);
    el=document.getElementById('editExtModelFailoverRetries');if(el)el.value=(m.failover_retries!==undefined?m.failover_retries:3);
    el=document.getElementById('editExtModelFailoverInterval');if(el)el.value=(m.failover_interval||0);
    el=document.getElementById('editExtModelResponseModel');if(el)el.value=(m.response_model||'');
    el=document.getElementById('editExtModelResponseApiBase');if(el)el.value=(m.response_api_base||'');
    el=document.getElementById('editExtModelTemperature');if(el)el.value=m.temperature!=null?m.temperature:'';
    el=document.getElementById('editExtModelTemperatureForce');if(el)el.checked=!!m.temperature_force;
    el=document.getElementById('editExtModelTopP');if(el)el.value=m.top_p!=null?m.top_p:'';
    el=document.getElementById('editExtModelTopPForce');if(el)el.checked=!!m.top_p_force;
    // Smart routing: toggle section and fill config
    toggleSmartRoutingSection();
    fillSmartRoutingConfig(m);
    // Token group overrides
    resetTokenGroupOverrides();
    fillTokenGroupOverrides(m);
  });
}
function closeExtModelModal(){vm.dialogs.extModel=false}

// ========== Token Group Overrides Functions ==========
function toggleTokenGroupOverridesPanel(){
  var body=document.getElementById('tokenGroupOverridesBody');
  var toggle=document.getElementById('tokenGroupOverridesToggle');
  if(body.style.display==='none'){
    body.style.display='block';
    toggle.textContent='▼ 收起';
    loadTokensForOverride();
  }else{
    body.style.display='none';
    toggle.textContent='▶ 展开';
  }
}

function loadTokensForOverride(){
  if(_allTokensForDatalist.length>0){
    renderTokenOverrideDatalist();
    return;
  }
  fetch('/api/tokens?page=1&page_size=9999').then(function(r){if(r.status===401){location.href='/login';return}return r.json()})
  .then(function(d){
    if(!d)return;
    _allTokensForDatalist=d.tokens||[];
    renderTokenOverrideDatalist();
  });
}

function renderTokenOverrideDatalist(){
  var dl=document.getElementById('tokenOverrideList');
  if(!dl){
    dl=document.createElement('datalist');
    dl.id='tokenOverrideList';
    document.body.appendChild(dl);
  }
  var html='';
  for(var i=0;i<_allTokensForDatalist.length;i++){
    var t=_allTokensForDatalist[i];
    var display=t.token;
    var label=display;
    if(t.remark)label=display+' ('+t.remark+')';
    html+='<option value="'+esc(label)+'" data-token-id="'+esc(t.id)+'">';
  }
  dl.innerHTML=html;
}

function addTokenGroupOverride(tokenId,tokenDisplay,groupId){
  var list=document.getElementById('tokenGroupOverridesList');
  var row=document.createElement('div');
  row.style.cssText='display:flex;gap:8px;align-items:center;margin-bottom:6px';

  // Token search input
  var tokenInput=document.createElement('input');
  tokenInput.type='text';
  tokenInput.placeholder='搜索 Token (备注/卡号)...';
  tokenInput.style.cssText='flex:3;padding:6px 8px;border-radius:4px;border:1px solid #233554;background:#0f3460;color:#ddd;font-size:13px;min-width:200px';
  tokenInput.setAttribute('list','tokenOverrideList');
  if(tokenId){
    tokenInput.value=tokenDisplay||tokenId;
    tokenInput.dataset.tokenId=tokenId;
  }

  // Group select
  var groupSel=document.createElement('select');
  groupSel.style.cssText='flex:1;padding:6px 8px;border-radius:4px;border:1px solid #233554;background:#0f3460;color:#ddd;font-size:13px;max-width:160px';
  var optDefault=document.createElement('option');
  optDefault.value='';
  optDefault.textContent='选择分组';
  groupSel.appendChild(optDefault);
  if(typeof groupsCache!=='undefined'&&groupsCache){
    for(var i=0;i<groupsCache.length;i++){
      var opt=document.createElement('option');
      opt.value=groupsCache[i].id;
      opt.textContent=groupsCache[i].name;
      groupSel.appendChild(opt);
    }
  }
  if(groupId)groupSel.value=groupId;

  // Delete button
  var delBtn=document.createElement('button');
  delBtn.style.cssText='background:#e74c3c;color:#fff;padding:4px 10px;border:none;border-radius:4px;cursor:pointer;font-size:14px';
  delBtn.textContent='×';
  delBtn.onclick=function(){row.remove()};

  // Token selection callback
  tokenInput.addEventListener('change',function(){
    var val=this.value;
    this.dataset.tokenId='';
    var dl=document.getElementById('tokenOverrideList');
    if(dl){
      var options=dl.querySelectorAll('option');
      for(var i=0;i<options.length;i++){
        // Compare both value and textContent to handle HTML entity encoding
        if(options[i].value===val||options[i].textContent===val||options[i].value===val.replace(/&quot;/g,'"').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>')){
          this.dataset.tokenId=options[i].dataset.tokenId||'';
          break;
        }
      }
    }
  });

  row.appendChild(tokenInput);
  row.appendChild(groupSel);
  row.appendChild(delBtn);
  list.appendChild(row);
}

function resetTokenGroupOverrides(){
  document.getElementById('tokenGroupOverridesList').innerHTML='';
  document.getElementById('tokenGroupOverridesBody').style.display='none';
  document.getElementById('tokenGroupOverridesToggle').textContent='▶ 展开';
}

function fillTokenGroupOverrides(extModel){
  document.getElementById('tokenGroupOverridesList').innerHTML='';
  if(!extModel.token_group_overrides)return;
  try{
    var overrides=typeof extModel.token_group_overrides==='string'?JSON.parse(extModel.token_group_overrides):extModel.token_group_overrides;
    if(!Array.isArray(overrides))return;
    // Ensure tokens are loaded first, then render
    var renderOverrides=function(){
      for(var i=0;i<overrides.length;i++){
        var ovr=overrides[i];
        var display=ovr.token_id;
        for(var j=0;j<_allTokensForDatalist.length;j++){
          if(_allTokensForDatalist[j].id===ovr.token_id){
            display=_allTokensForDatalist[j].token;
            break;
          }
        }
        addTokenGroupOverride(ovr.token_id,display,ovr.group_id);
      }
    };
    if(_allTokensForDatalist.length>0){
      renderOverrides();
    }else{
      fetch('/api/tokens?page=1&page_size=9999').then(function(r){if(r.status===401){location.href='/login';return}return r.json()})
      .then(function(d){
        if(!d)return;
        _allTokensForDatalist=d.tokens||[];
        renderTokenOverrideDatalist();
        renderOverrides();
      });
    }
  }catch(e){}
}

function collectTokenGroupOverrides(){
  var overrides=[];
  var rows=document.getElementById('tokenGroupOverridesList').children;
  for(var i=0;i<rows.length;i++){
    var tokenInput=rows[i].querySelector('input');
    var groupSel=rows[i].querySelector('select');
    var tokenId=tokenInput?(tokenInput.dataset.tokenId||''):'';
    var groupId=groupSel?groupSel.value:'';
    if(tokenId&&groupId){
      overrides.push({token_id:tokenId,group_id:groupId});
    }
  }
  return JSON.stringify(overrides);
}
// ========== End Token Group Overrides Functions ==========

// ========== Smart Routing Functions ==========
function toggleSmartRoutingSection(){
  var strategy=document.getElementById('editExtModelStrategy').value;
  var section=document.getElementById('smartRoutingSection');
  if(strategy==='smart'){
    section.style.display='block';
    fillSmartDropdowns();
  }else{
    section.style.display='none';
  }
}

function fillSmartDropdowns(){
  // Fill analysis model select from external models list
  var modelSel=document.getElementById('editSmartModel');
  var curModelVal=modelSel.value;
  modelSel.innerHTML='<option value="">请选择分析模型</option>';
  loadExtModelsOnce(function(){
  var curEditId=document.getElementById('editExtModelId').value;
  extModelsCache.forEach(function(m){
    if(m.id!==curEditId){
      var o=document.createElement('option');
      o.value=m.name;o.textContent=m.name;
      modelSel.appendChild(o);
    }
  });
  modelSel.value=curModelVal;

  // Fill group selects from groups cache
  var groupIds=['smartMapEasy','smartMapMedium','smartMapHard'];
  var curVals={};
  groupIds.forEach(function(gid){
    curVals[gid]=document.getElementById(gid).value;
    var sel=document.getElementById(gid);
    sel.innerHTML='<option value="">不指定（使用默认路由）</option>';
    groupsCache.forEach(function(g){
      var o=document.createElement('option');
      o.value=g.id;o.textContent=g.name;
      sel.appendChild(o);
    });
  });
  groupIds.forEach(function(gid){
    document.getElementById(gid).value=curVals[gid]||'';
  });
  });
}

function fillSmartRoutingConfig(extModel){
  var cfg=extModel.smart_routing_config;
  if(typeof cfg==='string'&&cfg){
    try{cfg=JSON.parse(cfg)}catch(e){cfg={}}
  }
  if(!cfg||typeof cfg!=='object')cfg={};

  document.getElementById('editSmartEnabled').checked=!!cfg.enabled;
  document.getElementById('editSmartModel').value=cfg.analysis_model||'';
  document.getElementById('editSmartDirectAnswer').checked=!!cfg.direct_answer;
  document.getElementById('editSmartBackup').value=cfg.backup_strategy||'failover';
  document.getElementById('editSmartTimeout').value=cfg.timeout||3;
  document.getElementById('editSmartPrompt').value=cfg.prompt_template||'';

  fillSmartDropdowns();

  var mapping=cfg.difficulty_mapping||{};
  document.getElementById('smartMapEasy').value=mapping.easy||'';
  document.getElementById('smartMapMedium').value=mapping.medium||'';
  document.getElementById('smartMapHard').value=mapping.hard||'';
}

function resetSmartRoutingConfig(){
  document.getElementById('editSmartEnabled').checked=false;
  document.getElementById('editSmartModel').value='';
  document.getElementById('editSmartDirectAnswer').checked=false;
  document.getElementById('editSmartBackup').value='failover';
  document.getElementById('editSmartTimeout').value='3';
  document.getElementById('editSmartPrompt').value='';
  document.getElementById('smartMapEasy').value='';
  document.getElementById('smartMapMedium').value='';
  document.getElementById('smartMapHard').value='';
}

function collectSmartRoutingConfig(){
  var strategy=document.getElementById('editExtModelStrategy').value;
  if(strategy!=='smart')return '';
  var config={
    enabled:document.getElementById('editSmartEnabled').checked,
    analysis_model:document.getElementById('editSmartModel').value,
    difficulty_mapping:{
      easy:document.getElementById('smartMapEasy').value,
      medium:document.getElementById('smartMapMedium').value,
      hard:document.getElementById('smartMapHard').value
    },
    backup_strategy:document.getElementById('editSmartBackup').value,
    direct_answer:document.getElementById('editSmartDirectAnswer').checked,
    timeout:parseInt(document.getElementById('editSmartTimeout').value)||3,
    prompt_template:document.getElementById('editSmartPrompt').value
  };
  return JSON.stringify(config);
}
// ========== End Smart Routing Functions ==========
function saveExtModel(){
  var id=document.getElementById('editExtModelId').value;
  var name=document.getElementById('editExtModelName').value.trim();
  var enabled=document.getElementById('editExtModelEnabled').checked;
  var rawPassthrough=document.getElementById('editExtModelRawPassthrough').checked;
  var strategy=document.getElementById('editExtModelStrategy').value;
  var groupBindings=getExtModelGroupBindings();
  if(groupBindings.length===0){alert('请至少选择一个分组');return}
  var maxConcurrency=parseInt(document.getElementById('editExtModelMaxConcurrency').value)||10;
  var failoverRetries=parseInt(document.getElementById('editExtModelFailoverRetries').value);
  if(isNaN(failoverRetries)||failoverRetries<0)failoverRetries=3;
  var failoverInterval=parseInt(document.getElementById('editExtModelFailoverInterval').value)||0;
  var responseModel=document.getElementById('editExtModelResponseModel').value.trim();
  var responseApiBase=document.getElementById('editExtModelResponseApiBase').value.trim();
  if(!name){alert('模型名称不能为空');return}
  var _cm=extModelsCache.find(function(x){return x.id===id});
  var isPublic=_cm?_cm.is_public:true;
  var _emTmpVal=document.getElementById('editExtModelTemperature').value;
  var _emTopVal=document.getElementById('editExtModelTopP').value;
  var _emObj={id:id,name:name,enabled:enabled,strategy:strategy,group_bindings:JSON.stringify(groupBindings),is_public:isPublic,max_concurrency:maxConcurrency,failover_retries:failoverRetries,failover_interval:failoverInterval,response_model:responseModel,response_api_base:responseApiBase,raw_passthrough:rawPassthrough,smart_routing_config:collectSmartRoutingConfig(),token_group_overrides:collectTokenGroupOverrides()};
  if(_emTmpVal!==''){_emObj.temperature=parseFloat(_emTmpVal);_emObj.temperature_force=document.getElementById('editExtModelTemperatureForce').checked}else{_emObj.temperature=null;_emObj.temperature_force=false}
  if(_emTopVal!==''){_emObj.top_p=parseFloat(_emTopVal);_emObj.top_p_force=document.getElementById('editExtModelTopPForce').checked}else{_emObj.top_p=null;_emObj.top_p_force=false}
  fetch('/api/external-models',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(_emObj)})
  .then(function(r){return r.json()}).then(function(d){if(d.ok){closeExtModelModal();loadExtModels()}else{alert(d.msg||'保存失败')}})
  .catch(function(){alert('网络错误')});
}
function delExtModel(id){
  if(!confirm('确定删除该对外模型？'))return;
  fetch('/api/external-models',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:id})})
  .then(function(r){return r.json()}).then(function(d){if(d.ok)loadExtModels();else alert(d.msg||'删除失败')});
}
function copyExtModel(id){
  var m=extModelsCache.find(function(x){return x.id===id});
  if(!m)return;
  if(!confirm('确定复制模型 "'+m.name+'" ？'))return;
  var newName=m.name+'-复制';
  var obj={name:newName,enabled:false,is_public:m.is_public,strategy:m.strategy||'inherit',group_bindings:m.group_bindings||'[]',max_concurrency:m.max_concurrency||10,failover_retries:m.failover_retries||0,failover_interval:m.failover_interval||0,response_model:m.response_model||'',response_api_base:m.response_api_base||'',raw_passthrough:m.raw_passthrough||false,smart_routing_config:m.smart_routing_config||'',token_group_overrides:m.token_group_overrides||'',cache_preferred_upstream:m.cache_preferred_upstream||''};
  if(m.temperature!=null)obj.temperature=m.temperature;
  if(m.temperature_force)obj.temperature_force=true;
  if(m.top_p!=null)obj.top_p=m.top_p;
  if(m.top_p_force)obj.top_p_force=true;
  fetch('/api/external-models',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(obj)})
  .then(function(r){return r.json()}).then(function(d){if(d.ok){showMsg('已复制: '+newName);loadExtModels()}else{alert(d.msg||'复制失败')}})
  .catch(function(){alert('网络错误')});
}

function fillModelChecks(containerId, selectedModelIds){
  var box=document.getElementById(containerId);box.innerHTML='';
  if(!extModelsCache.length){
    box.innerHTML='<div style="color:#666;font-size:12px;padding:4px">暂无对外模型，请先在"对外模型"标签页中创建</div>';
    return;
  }
  var selSet=new Set(selectedModelIds||[]);
  extModelsCache.forEach(function(m){
    var row=document.createElement('div');
    row.style.cssText='display:flex;align-items:center;gap:6px;padding:3px 0;color:#ddd;font-size:13px';
    var cb=document.createElement('input');cb.type='checkbox';cb.value=m.id;cb.style.width='auto';cb.className='mc-cb';
    if(selSet.has(m.id))cb.checked=true;
    var nameSpan=document.createElement('span');nameSpan.textContent=m.name;
    if(!m.enabled){nameSpan.style.color='#666';nameSpan.textContent+=' (已禁用)'}
    row.appendChild(cb);row.appendChild(nameSpan);
    box.appendChild(row);
  });
}
function getModelChecks(containerId){
  var ids=[];
  document.querySelectorAll('#'+containerId+' .mc-cb:checked').forEach(function(cb){ids.push(cb.value)});
  return ids.length?ids:null;
}
function savePeriodConfig(){
  var periodHours=document.getElementById('cfgPeriodHours').value;
  var raw=document.getElementById('cfgPeriodStart').value;
  var periodStart=raw?raw.replace('T',' ')+':00':'';
  fetch('/api/config',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({stats_period_hours:periodHours,stats_period_start:periodStart})})
  .then(function(r){return r.json()}).then(function(d){if(d.ok){showMsg('周期已保存');loadRules()}else alert('保存失败')});
}

function showMsg(msg){
  var el=document.createElement('div');
  el.textContent=msg;
  el.style.cssText='position:fixed;top:20px;left:50%;transform:translateX(-50%);background:linear-gradient(135deg,#6347d9,#e94560);color:#fff;padding:10px 24px;border-radius:8px;font-size:14px;z-index:200;box-shadow:0 4px 16px rgba(99,71,217,.3)';
  document.body.appendChild(el);
  setTimeout(function(){el.remove()},2000);
}

function esc(s){if(!s)return '';return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
function escAttr(s){if(s==null)return '';return String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}

var _extModelsLoading=false;
var _extModelsCallbacks=[];
function loadExtModelsOnce(cb){
  if(extModelsCache.length){if(cb)cb();return;}
  if(cb)_extModelsCallbacks.push(cb);
  if(_extModelsLoading)return;
  _extModelsLoading=true;
  fetch('/api/external-models').then(function(r){return r.json()}).then(function(d){
    extModelsCache=d.models||[];
    _extModelsLoading=false;
    _extModelsCallbacks.forEach(function(fn){try{fn()}catch(e){}});
    _extModelsCallbacks=[];
  }).catch(function(){_extModelsLoading=false;_extModelsCallbacks=[]});
}

var _tokenUserList=[];
var _tokenUserSearchTimer=null;
function fillUserSelect(selectedUid){
  var hidden=document.getElementById('editTokenUser');
  var input=document.getElementById('editTokenUserInput');
  hidden.value=selectedUid||'';
  // 如果有选中的用户，从 API 查询该用户名显示
  if(selectedUid){
    input.value='加载中...';
    fetch('/api/users?page=1&page_size=1&search_id='+encodeURIComponent(selectedUid)).then(function(r){return r.json()}).then(function(d){
      var found=(d.users||[]).find(function(u){return u.id===selectedUid});
      if(found)input.value=found.username+(found.role==='admin'?' (管理员)':'');
      else{
        // fallback: 从缓存查找
        var cached=usersCache.find(function(u){return u.id===selectedUid});
        input.value=cached?(cached.username+(cached.role==='admin'?' (管理员)':'')):'';
      }
    }).catch(function(){input.value='';});
  }else{
    // 没有选中用户，默认管理员
    var admin=usersCache.find(function(u){return u.role==='admin'});
    if(admin){hidden.value=admin.id;input.value=admin.username+' (管理员)';}
    else{input.value='';}
  }
}
function showTokenUserDrop(){
  searchTokenUser(document.getElementById('editTokenUserInput').value);
}
function filterTokenUserDrop(){
  if(_tokenUserSearchTimer)clearTimeout(_tokenUserSearchTimer);
  _tokenUserSearchTimer=setTimeout(function(){
    searchTokenUser(document.getElementById('editTokenUserInput').value);
  },200);
}
function searchTokenUser(q){
  var drop=document.getElementById('editTokenUserDrop');
  var keyword=(q||'').replace(/\s*\(管理员\)\s*/,'').trim();
  drop.innerHTML='<div style="padding:12px;color:#a78bfa;text-align:center;font-size:13px">⏳ 搜索中...</div>';
  drop.style.display='block';
  var url='/api/users?page=1&page_size=50&cache='+Date.now();
  if(keyword)url+='&search='+encodeURIComponent(keyword);
  fetch(url,{credentials:'same-origin'}).then(function(r){
    return r.text().then(function(txt){
      drop.innerHTML='<div style="padding:8px 12px;color:#a78bfa;font-size:11px;word-break:break-all">status:'+r.status+' | '+txt.substring(0,300)+'</div>';
      drop.style.display='block';
      if(!r.ok)return null;
      try{return JSON.parse(txt);}catch(e){return null;}
    });
  }).then(function(d){
    if(!d)return;
    var list=d.users||[];
    _tokenUserList=list;
    var h='';
    list.forEach(function(u){
      var label=u.username+(u.role==='admin'?' (管理员)':'');
      h+='<div style="padding:8px 12px;cursor:pointer;color:#e2e8f0;font-size:13px;border-bottom:1px solid rgba(255,255,255,.04)" data-uid="'+u.id+'" data-label="'+label.replace(/"/g,'&quot;')+'" onmouseenter="this.style.background=\'rgba(99,71,217,.2)\'" onmouseleave="this.style.background=\'\'" onclick="selectTokenUser(this.dataset.uid,this.dataset.label)">'+label+'</div>';
    });
    if(!h)h='<div style="padding:12px;color:#666;text-align:center;font-size:13px">无匹配用户</div>';
    drop.innerHTML=h;
    drop.style.display='block';
  }).catch(function(e){
    drop.innerHTML='<div style="padding:12px;color:#e94560;text-align:center;font-size:13px">查询失败: '+e.message+'</div>';
    drop.style.display='block';
  });
}
function selectTokenUser(uid,label){
  document.getElementById('editTokenUser').value=uid;
  document.getElementById('editTokenUserInput').value=label;
  document.getElementById('editTokenUserDrop').style.display='none';
}
// click-outside close dropdown
document.addEventListener('click',function(e){
  var drop=document.getElementById('editTokenUserDrop');
  var input=document.getElementById('editTokenUserInput');
  if(drop&&input&&!drop.contains(e.target)&&e.target!==input){drop.style.display='none';}
});

function fillTokenUpstreamChecks(selectedItems){
  var box=document.getElementById('tokenUpstreamChecks');box.innerHTML='';
  if(!upstreamsCache.length){loadUpstreams();}
  upstreamsCache.forEach(function(u){
    var pri=0;
    if(selectedItems){for(var i=0;i<selectedItems.length;i++){var it=selectedItems[i];if((typeof it==='object'?it.id:it)===u.id){pri=typeof it==='object'?(it.priority||0):0;break;}}}
    var row=document.createElement('div');
    row.style.cssText='display:flex;align-items:center;gap:6px;padding:4px 0;color:#ddd;font-size:13px';
    var cb=document.createElement('input');
    cb.type='checkbox';cb.value=u.id;cb.style.width='auto';cb.className='tuc-cb';
    if(selectedItems){for(var j=0;j<selectedItems.length;j++){if((typeof selectedItems[j]==='object'?selectedItems[j].id:selectedItems[j])===u.id){cb.checked=true;break;}}}
    var nameSpan=document.createElement('span');nameSpan.style.flex='1';nameSpan.textContent=u.name+(u.model?' ('+u.model+')':'');
    var priLabel=document.createElement('label');priLabel.style.cssText='display:flex;align-items:center;gap:3px;color:#a8a8b3;font-size:11px;margin:0';
    var priInput=document.createElement('input');priInput.type='number';priInput.value=pri;priInput.style.cssText='width:50px;padding:3px 6px;border:1px solid #0f3460;border-radius:4px;background:#0f3460;color:#fff;font-size:12px;text-align:center';priInput.className='tuc-pri';
    priLabel.appendChild(document.createTextNode('优先级(越小越高):'));priLabel.appendChild(priInput);
    row.appendChild(cb);row.appendChild(nameSpan);row.appendChild(priLabel);
    box.appendChild(row);
  });
}

function toggleTokenUpstreamIds(){
  var v=document.getElementById('editTokenStrategy').value;
  document.getElementById('tokenUpstreamIdsWrap').style.display=v?'':'none';
}

function buildTokenAutoRuleHTML(rule){
  if(!upstreamsCache.length){loadUpstreams();}
  var opts='';
  upstreamsCache.forEach(function(u){opts+='<option value="'+u.id+'">'+esc(u.name)+'</option>'});
  var actsHTML='';
  var actions=rule.actions||[];
  actions.forEach(function(a){
    var actOpts='';
    upstreamsCache.forEach(function(u){actOpts+='<option value="'+u.id+'"'+(u.id===a.upstream_id?' selected':'')+'>'+esc(u.name)+'</option>'});
    actsHTML+='<div class="action-row"><select class="tar-act-upstream">'+actOpts+'</select><input type="number" class="tar-act-delta" value="'+(a.weight_delta||1)+'" style="width:80px" placeholder="权重"><button onclick="this.parentElement.remove()">删</button></div>';
  });
  return '<div class="tar-rule" style="background:#0f3460;padding:10px;border-radius:6px;margin-bottom:8px"><div style="display:flex;gap:8px;margin-bottom:6px"><input class="tar-name" value="'+esc(rule.name||'')+'" placeholder="规则名称" style="flex:1"><input type="number" class="tar-threshold" value="'+(rule.threshold||100)+'" style="width:80px" placeholder="阈值"><label style="display:flex;align-items:center;gap:4px;color:#a8a8b3;font-size:12px;cursor:pointer"><input type="checkbox" class="tar-enabled" '+(rule.enabled!==false?'checked':'')+' style="width:auto">启用</label><button onclick="this.closest(\'.tar-rule\').remove()" style="background:#3a1a1a;color:#e94560;border:none;padding:4px 10px;border-radius:4px;cursor:pointer;font-size:11px">删除规则</button></div><div class="tar-actions">'+actsHTML+'</div><button type="button" class="add-action-btn" onclick="addTokenAutoRuleAction(this)" style="font-size:11px">+动作</button></div>';
}
function addTokenAutoRule(){
  var box=document.getElementById('tokenAutoRules');
  var div=document.createElement('div');div.innerHTML=buildTokenAutoRuleHTML({});
  box.appendChild(div.firstElementChild);
}
function addTokenAutoRuleAction(btn){
  var rule=btn.closest('.tar-rule');
  var acts=rule.querySelector('.tar-actions');
  var opts='';
  upstreamsCache.forEach(function(u){opts+='<option value="'+u.id+'">'+esc(u.name)+'</option>'});
  var div=document.createElement('div');div.className='action-row';
  div.innerHTML='<select class="tar-act-upstream">'+opts+'</select><input type="number" class="tar-act-delta" value="1" style="width:80px" placeholder="权重"><button onclick="this.parentElement.remove()">删</button>';
  acts.appendChild(div);
}
function getTokenAutoRules(){
  var rules=[];
  document.querySelectorAll('.tar-rule').forEach(function(el){
    var name=el.querySelector('.tar-name').value.trim();
    var threshold=parseInt(el.querySelector('.tar-threshold').value)||0;
    var enabled=el.querySelector('.tar-enabled').checked;
    var actions=[];
    el.querySelectorAll('.action-row').forEach(function(ar){
      var uid=ar.querySelector('.tar-act-upstream').value;
      var delta=parseInt(ar.querySelector('.tar-act-delta').value)||0;
      if(uid&&delta!==0)actions.push({upstream_id:uid,weight_delta:delta});
    });
    if(name&&threshold>0)rules.push({name:name,threshold:threshold,enabled:enabled,actions:actions});
  });
  return rules;
}

var tokenRateLimitRules=[];
function toggleTokenRateLimit(){
  var dis=document.getElementById('editTokenDisableRateLimit').checked;
  document.getElementById('tokenRateLimitWrap').style.display=dis?'none':'';
}
function renderTokenRateLimitRules(){
  var h='';
  tokenRateLimitRules.forEach(function(r,i){
    var trStr=r.time_ranges&&r.time_ranges.length>0?r.time_ranges.map(function(t){return t.start+'-'+t.end}).join('; '):'全天';
    var rpmStr=r.rpm?r.rpm:'默认';
    h+='<tr><td>'+esc(r.model)+'</td><td>'+r.tokens_per_sec+'</td><td>'+rpmStr+'</td><td>'+trStr+'</td><td class="actions"><button class="btn-del" onclick="delTokenRateLimitRule('+i+')">删除</button></td></tr>';
  });
  document.getElementById('tokenRateLimitRules').innerHTML=h;
}
function addTokenRateLimitRule(){
  var model=document.getElementById('trlModel').value;
  var tps=parseInt(document.getElementById('trlTokens').value)||5;
  if(!model){alert('请选择模型');return}
  var rule={model:model,tokens_per_sec:tps,time_ranges:[]};
  var rpm=parseInt(document.getElementById('trlRPM').value);
  if(rpm>0)rule.rpm=rpm;
  var ts=document.getElementById('trlTimeStart').value;
  var te=document.getElementById('trlTimeEnd').value;
  if(ts&&te){rule.time_ranges=[{start:ts,end:te,days:[]}]}
  tokenRateLimitRules.push(rule);
  renderTokenRateLimitRules();
  document.getElementById('trlModel').value='';
  document.getElementById('trlRPM').value='';
  document.getElementById('trlTimeStart').value='';
  document.getElementById('trlTimeEnd').value='';
  document.getElementById('trlTimeEnd').disabled=true;
}
function delTokenRateLimitRule(idx){
  tokenRateLimitRules.splice(idx,1);
  renderTokenRateLimitRules();
}
function initTokenRLTimeSelects(){
  var selS=document.getElementById('trlTimeStart');
  var selE=document.getElementById('trlTimeEnd');
  if(!selS||selS.options.length>1)return;
  for(var h=0;h<24;h++){
    var v=(h<10?'0':'')+h+':00';
    var opt1=document.createElement('option');opt1.value=v;opt1.textContent=v;selS.appendChild(opt1);
    var opt2=document.createElement('option');opt2.value=v;opt2.textContent=v;selE.appendChild(opt2);
  }
  selS.addEventListener('change',function(){selE.disabled=!selS.value;if(!selS.value)selE.value='';});
}
function fillTokenRLModelSelect(){
  var sel=document.getElementById('trlModel');
  if(!sel)return;
  var cur=sel.value;
  sel.innerHTML='<option value="">选择模型</option>';
  extModelsCache.forEach(function(m){
    if(!m.enabled)return;
    var opt=document.createElement('option');
    opt.value=m.name;
    opt.textContent=m.name;
    sel.appendChild(opt);
  });
  sel.value=cur;
}
function openAddToken(){
  vm.forms.token.title='新增卡号';
  tokenRateLimitRules=[];
  vm.dialogs.token=true;
  nextTick(function(){
    var el;
    el=document.getElementById('editTokenId');if(el)el.value='';
    el=document.getElementById('editTokenVal');if(el)el.value='';
    el=document.getElementById('editTokenRemark');if(el)el.value='';
    el=document.getElementById('editTokenCallLimit');if(el){el.value='';el.disabled=false;}
    el=document.getElementById('editTokenCallLimitUnlimited');if(el)el.checked=false;
    el=document.getElementById('editTokenCardType');if(el)el.value='daily';
    el=document.getElementById('editTokenExpireMode');if(el)el.value='first_use';
    el=document.getElementById('editTokenExpires');if(el)el.value='';
    el=document.getElementById('editTokenExpiresAfterDays');if(el)el.value='1';
    toggleTokenExpireMode();
    el=document.getElementById('editTokenStrategy');if(el)el.value='';
    el=document.getElementById('tokenUpstreamIdsWrap');if(el)el.style.display='none';
    el=document.getElementById('tokenAutoRules');if(el)el.innerHTML='';
    el=document.getElementById('editTokenDisableGlobalRules');if(el)el.checked=false;
    el=document.getElementById('editTokenDisableRateLimit');if(el)el.checked=false;
    el=document.getElementById('editTokenExcludeStats');if(el)el.checked=false;
    el=document.getElementById('tokenRateLimitWrap');if(el)el.style.display='';
    renderTokenRateLimitRules();
    initTokenRLTimeSelects();
    fillTokenRLModelSelect();
    fillUserSelect();fillTokenUpstreamChecks();
    loadExtModelsOnce(function(){fillModelChecks('tokenModelChecks',null)});
  });
}
function onCardTypeChange(){
  var ct=document.getElementById('editTokenCardType').value;
  var days={daily:1,weekly:7,monthly:30}[ct]||1;
  document.getElementById('editTokenExpireMode').value='first_use';
  toggleTokenExpireMode();
  document.getElementById('editTokenExpiresAfterDays').value=days;
}
function openEditToken(id){
  var t=currentTokenList.find(function(x){return x.id===id});
  if(t){openEditTokenWithData(t);return}
  fetch('/api/tokens?page=1&page_size=9999').then(function(r){return r.json()}).then(function(d){
    t=d.tokens.find(function(x){return x.id===id});
    if(!t)return;
    openEditTokenWithData(t);
  });
}
function openEditTokenWithData(t){
    vm.forms.token.title='编辑Token';
    vm.dialogs.token=true;
    nextTick(function(){
    var el;
    el=document.getElementById('editTokenId');if(el)el.value=t.id;
    el=document.getElementById('editTokenVal');if(el)el.value=t.token;
    el=document.getElementById('editTokenRemark');if(el)el.value=t.remark||'';
    var clUnlimited = document.getElementById('editTokenCallLimitUnlimited');
    var clInput = document.getElementById('editTokenCallLimit');
    if (t.call_limit === -1) {
      if(clUnlimited)clUnlimited.checked = true;
      if(clInput){clInput.disabled = true;clInput.value = '';}
    } else if (t.call_limit === null || t.call_limit === undefined) {
      if(clUnlimited)clUnlimited.checked = false;
      if(clInput){clInput.disabled = false;clInput.value = '';}
    } else {
      if(clUnlimited)clUnlimited.checked = false;
      if(clInput){clInput.disabled = false;clInput.value = t.call_limit;}
    }
    el=document.getElementById('editTokenCardType');if(el)el.value=t.card_type||'daily';
    el=document.getElementById('editTokenEnabled');if(el)el.checked=t.enabled!==false;
    el=document.getElementById('editTokenExcludeStats');if(el)el.checked=!!(t.exclude_from_stats);
    var expMode='never';
    if(t.expires_at){expMode='fixed'}
    else if(t.expires_after_days){expMode='first_use'}
    el=document.getElementById('editTokenExpireMode');if(el)el.value=expMode;
    el=document.getElementById('editTokenExpires');
    if(el){if(t.expires_at){el.value=t.expires_at.replace(' ','T').substring(0,16)}else{el.value=''}}
    el=document.getElementById('editTokenExpiresAfterDays');if(el)el.value=t.expires_after_days||'30';
    toggleTokenExpireMode();
    fillUserSelect(t.user_id);
    var so=null,uids=[];
    if(t.strategy_override){try{so=JSON.parse(t.strategy_override);uids=so.upstream_ids||[]}catch(e){}}
    el=document.getElementById('editTokenStrategy');if(el)el.value=so?so.strategy:'';
    el=document.getElementById('tokenUpstreamIdsWrap');if(el)el.style.display=so&&so.strategy?'':'none';
    fillTokenUpstreamChecks(uids.length?uids:[]);
    var autoRules=(so&&so.auto_rules)||[];
    el=document.getElementById('editTokenDisableGlobalRules');if(el)el.checked=so&&so.disable_global_rules?true:false;
    el=document.getElementById('tokenAutoRules');if(el)el.innerHTML='';
    if(autoRules.length){if(!upstreamsCache.length){loadUpstreams();}var tarEl=document.getElementById('tokenAutoRules');autoRules.forEach(function(r){var div=document.createElement('div');div.innerHTML=buildTokenAutoRuleHTML(r);if(tarEl)tarEl.appendChild(div.firstElementChild)});}
    var tModelIds=null;
    if(t.model_ids){try{tModelIds=typeof t.model_ids==='string'?JSON.parse(t.model_ids):t.model_ids}catch(e){}}
    loadExtModelsOnce(function(){fillModelChecks('tokenModelChecks',tModelIds)});
    el=document.getElementById('editTokenDisableRateLimit');if(el)el.checked=so&&so.disable_rate_limit?true:false;
    tokenRateLimitRules=(so&&so.rate_limit_rules)||[];
    el=document.getElementById('editTokenRPM');if(el)el.value=(so&&so.token_rpm)?so.token_rpm:'';
    renderTokenRateLimitRules();
    initTokenRLTimeSelects();
    fillTokenRLModelSelect();
    toggleTokenRateLimit();
    });
}
function closeTokenModal(){vm.dialogs.token=false}
function saveToken(){
  var id=document.getElementById('editTokenId').value;
  var tk=document.getElementById('editTokenVal').value.trim();
  var uid=document.getElementById('editTokenUser').value;
  var rm=document.getElementById('editTokenRemark').value.trim();
  var cl;
  if (document.getElementById('editTokenCallLimitUnlimited').checked) {
    cl = -1;
  } else {
    var inputVal = document.getElementById('editTokenCallLimit').value;
    if (inputVal && inputVal.trim() !== '') {
      cl = parseInt(inputVal);
      if (cl <= 0) {
        alert('调用限制必须大于 0');
        return;
      }
    } else {
      cl = null;
    }
  }
  var expMode=document.getElementById('editTokenExpireMode').value;
  var exp=null;
  var ead=null;
  if(expMode==='fixed'){
    var ex=document.getElementById('editTokenExpires').value;
    if(ex){exp=ex.replace('T',' ')+':00'}
  }else if(expMode==='first_use'){
    ead=parseInt(document.getElementById('editTokenExpiresAfterDays').value)||null;
  }
  var strategy=document.getElementById('editTokenStrategy').value;
  var strategyOverride=null;
  if(strategy){
    strategyOverride={strategy:strategy};
    var boxes=document.querySelectorAll('#tokenUpstreamChecks .tuc-cb:checked');
    var uids=[];boxes.forEach(function(cb){
      var row=cb.closest('div');
      var priInput=row.querySelector('.tuc-pri');
      var pri=parseInt(priInput.value)||0;
      uids.push({id:cb.value,priority:pri});
    });
    if(uids.length)strategyOverride.upstream_ids=uids;
  }
  var tarRules=getTokenAutoRules();
  var disableGlobal=document.getElementById('editTokenDisableGlobalRules').checked;
  var tokenEnabled=document.getElementById('editTokenEnabled').checked;
  var modelIds=getModelChecks('tokenModelChecks');
  var cardType=document.getElementById('editTokenCardType').value;
  var tokenRPM=parseInt(document.getElementById('editTokenRPM').value)||0;
	  if(tarRules.length||disableGlobal||tokenRateLimitRules.length||document.getElementById('editTokenDisableRateLimit').checked||tokenRPM>0){
    if(!strategyOverride)strategyOverride={};
    if(disableGlobal)strategyOverride.disable_global_rules=true;
    if(tarRules.length)strategyOverride.auto_rules=tarRules;
    if(document.getElementById('editTokenDisableRateLimit').checked)strategyOverride.disable_rate_limit=true;
    if(tokenRateLimitRules.length)strategyOverride.rate_limit_rules=tokenRateLimitRules;
	    if(tokenRPM>0)strategyOverride.token_rpm=tokenRPM;
  }
  fetch('/api/tokens',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:id,token:tk,user_id:uid,remark:rm,expires_at:exp,strategy_override:strategyOverride,expires_after_days:ead,call_limit:cl,enabled:tokenEnabled,model_ids:modelIds,card_type:cardType,exclude_from_stats:document.getElementById('editTokenExcludeStats').checked})})
  .then(function(r){return r.json()}).then(function(d){if(d.ok){closeTokenModal();loadTokens()}else{alert(d.msg||'保存失败')}})
  .catch(function(){alert('网络错误')});
}
function delToken(id){
  if(!confirm('确定删除该Token？'))return;
  fetch('/api/tokens',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:id})})
  .then(function(r){return r.json()}).then(function(d){if(d.ok)loadTokens();else alert(d.msg||'删除失败')});
}
function openRenewToken(id){
  vm.dialogs.renew=true;
  Vue.nextTick(function(){
    document.getElementById('renewTokenId').value=id;
    document.getElementById('renewDays').value='30';
    document.getElementById('renewCalls').value='';
  });
}
function closeRenewModal(){vm.dialogs.renew=false}
function saveRenewToken(){
  var id=document.getElementById('renewTokenId').value;
  var days=parseInt(document.getElementById('renewDays').value)||0;
  var calls=document.getElementById('renewCalls').value;
  var body={id:id,renew_days:days};
  if(calls!=='')body.renew_calls=parseInt(calls)||0;
  fetch('/api/tokens/renew',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  .then(function(r){return r.json()}).then(function(d){if(d.ok){closeRenewModal();showMsg('续期成功');loadTokens()}else{alert(d.msg||'续期失败')}})
  .catch(function(){alert('网络错误')});
}

function openAddUser(){
  vm.forms.user.title='新增用户';
  vm.dialogs.user=true;
  nextTick(function(){
    var el;
    el=document.getElementById('editUserId');if(el)el.value='';
    el=document.getElementById('editUserName');if(el)el.value='';
    el=document.getElementById('editUserPwd');if(el){el.value='';el.placeholder='密码';}
    el=document.getElementById('editUserRole');if(el)el.value='user';
    el=document.getElementById('pwdHint');if(el)el.style.display='none';
    el=document.getElementById('pwdLabel');if(el)el.textContent='密码';
    loadExtModelsOnce(function(){fillModelChecks('userModelChecks',null)});
  });
}
function openEditUser(id){
  var u=usersCache.find(function(x){return x.id===id});
  if(!u)return;
  vm.forms.user.title='编辑用户';
  var uModelIds=null;
  if(u.model_ids){try{uModelIds=typeof u.model_ids==='string'?JSON.parse(u.model_ids):u.model_ids}catch(e){}}
  vm.dialogs.user=true;
  nextTick(function(){
    var el;
    el=document.getElementById('editUserId');if(el)el.value=u.id;
    el=document.getElementById('editUserName');if(el)el.value=u.username;
    el=document.getElementById('editUserPwd');if(el){el.value='';el.placeholder='留空则不修改';}
    el=document.getElementById('editUserRole');if(el)el.value=u.role;
    el=document.getElementById('pwdHint');if(el)el.style.display='';
    el=document.getElementById('pwdLabel');if(el)el.textContent='新密码';
    loadExtModelsOnce(function(){fillModelChecks('userModelChecks',uModelIds)});
  });
}
function closeUserModal(){vm.dialogs.user=false}
function saveUser(){
  var id=document.getElementById('editUserId').value;
  var name=document.getElementById('editUserName').value.trim();
  var pwd=document.getElementById('editUserPwd').value;
  var role=document.getElementById('editUserRole').value;
  if(!name){alert('用户名不能为空');return}
  if(!id&&!pwd){alert('密码不能为空');return}
  var modelIds=getModelChecks('userModelChecks');
  fetch('/api/users',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:id,username:name,password:pwd,role:role,model_ids:modelIds})})
  .then(function(r){return r.json()}).then(function(d){if(d.ok){closeUserModal();loadUsers()}else{alert(d.msg||'保存失败')}})
  .catch(function(){alert('网络错误')});
}
function delUser(id){
  if(!confirm('确定删除该用户？关联的Token也会被删除。'))return;
  fetch('/api/users',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:id})})
  .then(function(r){return r.json()}).then(function(d){if(d.ok)loadUsers();else alert(d.msg||'删除失败')});
}

function openAddUpstream(){
  vm.forms.upstream.title='新增渠道';
  vm.dialogs.upstream=true;
  nextTick(function(){
    document.getElementById('editUpstreamId').value='';
    document.getElementById('editUpstreamName').value='';
    document.getElementById('editUpstreamUrl').value='';
    document.getElementById('editUpstreamWeight').value='1';
    document.getElementById('editUpstreamPriority').value='0';
    document.getElementById('editUpstreamEnabled').checked=true;
    document.getElementById('editUpstreamFormat').value='auto';
    loadApiFormatToCheckboxes('auto');
    document.getElementById('editUpstreamUrlOpenai').value='';
    document.getElementById('editUpstreamRetryCount').value='0';
    document.getElementById('editUpstreamRetryInterval').value='0';
    document.getElementById('editUpstreamMaxConcurrency').value=10;
    document.getElementById('editUpstreamStreamOptions').checked=true;
    document.getElementById('editUpstreamResponsesApi').checked=false;
    document.getElementById('editSupportsImage').checked=false;
    document.getElementById('editUpstreamTemperature').value='';
    document.getElementById('editUpstreamTemperatureForce').checked=false;
    document.getElementById('editUpstreamTopP').value='';
    document.getElementById('editUpstreamTopPForce').checked=false;
    document.getElementById('testResultBox').style.display='none';
    fetchedModels=[];
    editUpstreamCustomHeaders=[];
    renderCustomHeaders();
    selectedModels=[];
    fetchedModelsList=[];
    renderSelectedModels();
    document.getElementById('fetchedModelsList').style.display='none';
    editingChannelKeys=[];
    renderChannelKeysEditor();
    var keySelMode=document.getElementById('editKeySelectionMode');
    if(keySelMode)keySelMode.value='round_robin';
  });
}
function openEditUpstream(id){
  var u=upstreamsCache.find(function(x){return x.id===id});
  if(!u)return;
  vm.forms.upstream.title='编辑渠道';
  vm.dialogs.upstream=true;
  nextTick(function(){
    document.getElementById('editUpstreamId').value=u.id;
    document.getElementById('editUpstreamName').value=u.name;
    document.getElementById('editUpstreamUrl').value=u.base_url;
    document.getElementById('editUpstreamWeight').value=u.weight;
    document.getElementById('editUpstreamPriority').value=u.priority;
    document.getElementById('editUpstreamEnabled').checked=u.enabled;
    document.getElementById('editUpstreamFormat').value=u.api_format||'auto';
    loadApiFormatToCheckboxes(u.api_format||'auto');
    document.getElementById('editUpstreamUrlOpenai').value=u.base_url_openai||'';
    document.getElementById('editUpstreamRetryCount').value=u.retry_count||0;
    document.getElementById('editUpstreamRetryInterval').value=u.retry_interval||0;
    document.getElementById('editUpstreamRetryOn429').value=u.retry_on_429||0;
    document.getElementById('editUpstreamRetryOn429Base').value=u.retry_on_429_base||0;
    document.getElementById('editUpstreamMaxConcurrency').value=u.max_concurrency||10;
    document.getElementById('editUpstreamStreamOptions').checked=!u.no_stream_options;
    document.getElementById('editUpstreamResponsesApi').checked=!!u.supports_responses_api;
    document.getElementById('editSupportsImage').checked=!!u.supports_image;
    document.getElementById('editUpstreamTemperature').value=u.temperature!=null?u.temperature:'';
    document.getElementById('editUpstreamTemperatureForce').checked=!!u.temperature_force;
    document.getElementById('editUpstreamTopP').value=u.top_p!=null?u.top_p:'';
    document.getElementById('editUpstreamTopPForce').checked=!!u.top_p_force;
    editUpstreamCustomHeaders=[];
    if(u.custom_headers){try{var ch=JSON.parse(u.custom_headers);for(var k in ch)editUpstreamCustomHeaders.push({key:k,value:ch[k]})}catch(e){}}
    renderCustomHeaders();
    document.getElementById('testResultBox').style.display='none';
    fetchedModels=[];
    fetchedModelsList=[];
    document.getElementById('fetchedModelsList').style.display='none';
    if(u.models){
      selectedModels=u.models.split(',').filter(function(m){return m});
    }else if(u.model){
      selectedModels=[u.model];
    }else{
      selectedModels=[];
    }
    renderSelectedModels();
    editingChannelKeys=[];
    var keySelMode=document.getElementById('editKeySelectionMode');
    if(keySelMode)keySelMode.value=u.key_selection_mode||'round_robin';
    openChannelKeysEditor(u.id);
  });
}
function closeUpstreamModal(){vm.dialogs.upstream=false}

// ===== 多模型选择 =====
var selectedModels=[];
var fetchedModelsList=[];

function fetchModels(){
  syncKeysFromDOM();
  var url=document.getElementById('editUpstreamUrl').value.trim();
  var key='';
  for(var i=0;i<editingChannelKeys.length;i++){
    if(editingChannelKeys[i].enabled!==false&&editingChannelKeys[i].key_value){key=editingChannelKeys[i].key_value;break}
  }
  if(!url||!key){alert('请先填写地址和至少一个启用的 Key');return}
  var btn=document.getElementById('btnFetchModels');
  btn.textContent='获取中...';btn.disabled=true;
  fetch('/api/upstreams/fetch-models',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({base_url:url,api_key:key})})
  .then(function(r){return r.json()}).then(function(d){
    btn.textContent='获取模型';btn.disabled=false;
    if(d.ok&&d.models&&d.models.length>0){
      fetchedModelsList=d.models;
      renderFetchedModels();
    }else{
      alert(d.ok?'该渠道不支持模型列表API，请手动输入':'获取失败：'+(d.msg||''));
    }
  }).catch(function(){btn.textContent='获取模型';btn.disabled=false;alert('网络错误')});
}

function renderFetchedModels(){
  var box=document.getElementById('fetchedModelsList');
  box.style.display='';
  var h='';
  fetchedModelsList.forEach(function(m){
    var isSelected=selectedModels.indexOf(m)>=0;
    h+='<label style="display:inline-flex;align-items:center;gap:3px;margin:2px 4px;cursor:pointer;font-size:12px">';
    h+='<input type="checkbox" '+(isSelected?'checked':'')+' data-fetch-model="'+escHtml(m)+'">';
    h+=escHtml(m)+'</label>';
  });
  box.innerHTML=h;
  box.querySelectorAll('[data-fetch-model]').forEach(function(cb){
    cb.addEventListener('change',function(){
      var model=this.getAttribute('data-fetch-model');
      if(this.checked){
        if(selectedModels.indexOf(model)<0)selectedModels.push(model);
      }else{
        selectedModels=selectedModels.filter(function(m){return m!==model});
      }
      renderSelectedModels();
    });
  });
}

function addCustomModel(){
  var inp=document.getElementById('customModelInput');
  var val=inp.value.trim();
  if(!val)return;
  if(selectedModels.indexOf(val)<0){
    selectedModels.push(val);
    renderSelectedModels();
  }
  inp.value='';
}

function removeModel(model){
  selectedModels=selectedModels.filter(function(m){return m!==model});
  renderSelectedModels();
  renderFetchedModels();
}

function renderSelectedModels(){
  var box=document.getElementById('selectedModelsWrap');
  if(!box)return;
  if(!selectedModels.length){
    box.innerHTML='<span style="color:#666;font-size:12px">无</span>';
    return;
  }
  var h='';
  selectedModels.forEach(function(m){
    h+='<span class="model-badge" style="display:inline-flex;align-items:center;gap:3px;background:#0f3460;color:#38bdf8;padding:2px 8px;border-radius:3px;font-size:12px">';
    h+=escHtml(m);
    h+='<button type="button" style="background:none;border:none;color:#e94560;cursor:pointer;font-size:12px;padding:0 2px" data-remove-model="'+escHtml(m)+'">x</button>';
    h+='</span>';
  });
  box.innerHTML=h;
  box.querySelectorAll('[data-remove-model]').forEach(function(btn){
    btn.addEventListener('click',function(){
      removeModel(this.getAttribute('data-remove-model'));
    });
  });
}

// 事件绑定（避免 onclick 内联）— 元素可能还没渲染，加 null 检查
function _bindEl(id,ev,fn){var el=document.getElementById(id);if(el)el.addEventListener(ev,fn)}
_bindEl('btnFetchModels','click',function(){fetchModels()});
_bindEl('btnAddCustomModel','click',function(){addCustomModel()});
_bindEl('customModelInput','keydown',function(e){if(e.key==='Enter'){e.preventDefault();addCustomModel()}});
_bindEl('btnAddChannelKey','click',function(){addChannelKey()});

function testUpstream(){
  syncKeysFromDOM();
  var url=document.getElementById('editUpstreamUrl').value.trim();
  var key='';
  for(var i=0;i<editingChannelKeys.length;i++){
    if(editingChannelKeys[i].enabled!==false&&editingChannelKeys[i].key_value){key=editingChannelKeys[i].key_value;break}
  }
  var model=selectedModels.length>0?selectedModels[0]:'';
  var apiFormat=document.getElementById('editUpstreamFormat').value;
  if(!url||!key){alert('请先填写地址和至少一个启用的 Key');return}
  var box=document.getElementById('testResultBox');
  box.style.display='block';box.className='test-result';box.textContent='测试中...';
  fetch('/api/upstreams/test',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({base_url:url,api_key:key,model:model,api_format:apiFormat,base_url_openai:document.getElementById('editUpstreamUrlOpenai').value.trim(),custom_headers:buildCustomHeadersJSON()})})
  .then(function(r){return r.json()}).then(function(d){
    if(d.ok){
      var r=d.result;
      var respText=typeof r.response==='object'?JSON.stringify(r.response):r.response;
      if(r.success){
        box.className='test-result test-ok';
        box.textContent='测试成功 | 状态码: '+r.status_code+' | 耗时: '+r.elapsed+'s | '+respText;
      }else{
        box.className='test-result test-fail';
        box.textContent='测试失败 | 状态码: '+(r.status_code||'N/A')+' | 耗时: '+r.elapsed+'s | '+respText;
      }
    }else{box.className='test-result test-fail';box.textContent='测试失败: '+d.msg;}
  }).catch(function(){box.className='test-result test-fail';box.textContent='网络错误'});
}
function syncApiFormatFromCheckboxes(){
  var mode=document.getElementById('editRoutingMode');
  var oai=document.getElementById('editSupportOpenAI');
  var ant=document.getElementById('editSupportAnthropic');
  var fmt='auto';
  if(mode&&mode.value==='complete')fmt='complete';
  else if(mode&&mode.value==='passthrough')fmt='passthrough';
  else if(oai&&oai.checked&&ant&&ant.checked)fmt='anthropic';
  else if(oai&&oai.checked)fmt='chat';
  else if(ant&&ant.checked)fmt='messages';
  document.getElementById('editUpstreamFormat').value=fmt;
}
function loadApiFormatToCheckboxes(fmt){
  var oai=document.getElementById('editSupportOpenAI');
  var ant=document.getElementById('editSupportAnthropic');
  var mode=document.getElementById('editRoutingMode');
  if(oai)oai.checked=false;
  if(ant)ant.checked=false;
  if(mode)mode.value='standard';
  if(fmt==='chat'){if(oai)oai.checked=true}
  else if(fmt==='messages'){if(ant)ant.checked=true}
  else if(fmt==='anthropic'||fmt==='auto'){if(oai)oai.checked=true;if(ant)ant.checked=true}
  else if(fmt==='complete'){if(oai)oai.checked=true;if(ant)ant.checked=true;if(mode)mode.value='complete'}
  else if(fmt==='passthrough'){if(oai)oai.checked=true;if(ant)ant.checked=true;if(mode)mode.value='passthrough'}
  var fmtEl=document.getElementById('editUpstreamFormat');
  if(fmtEl)fmtEl.value=fmt;
}
function updateTestUrlPreview(){
  var base=document.getElementById('editUpstreamUrl').value.trim().replace(/\/+$/,'');
  var format=document.getElementById('editUpstreamFormat').value;
  var preview='';
  switch(format){
    case 'messages':preview=base+'/v1/messages';break;
    case 'chat':preview=base+'/v1/chat/completions';break;
    case 'anthropic':preview=base+'/v1/messages (Anthropic) 或 '+base+'/v1/chat/completions (OpenAI)';break;
    case 'complete':preview=base+'（直接请求，不做路径拼接）';break;
    default:preview=base+'/v1/chat/completions';
  }
  document.getElementById('testUrlPreview').textContent='测试调用: '+preview;
}


var editUpstreamCustomHeaders=[];
function renderCustomHeaders(){
  var box=document.getElementById('customHeadersWrap');
  if(!box)return;
  if(!editUpstreamCustomHeaders.length){box.innerHTML='<div style="color:#888;font-size:12px">暂无自定义请求头</div>';return}
  var h='<table style="width:100%;border-collapse:collapse"><tr style="font-size:12px;color:#888"><th style="text-align:left;padding:2px 6px">Header 名</th><th style="text-align:left;padding:2px 6px">值</th><th style="width:40px"></th></tr>';
  for(var i=0;i<editUpstreamCustomHeaders.length;i++){
    h+='<tr><td style="padding:3px 4px"><input style="width:100%;padding:4px 6px" value="'+escHtml(editUpstreamCustomHeaders[i].key)+'" onchange="editUpstreamCustomHeaders['+i+'].key=this.value"></td>';
    h+='<td style="padding:3px 4px"><input style="width:100%;padding:4px 6px" value="'+escHtml(editUpstreamCustomHeaders[i].value)+'" onchange="editUpstreamCustomHeaders['+i+'].value=this.value"></td>';
    h+='<td style="padding:3px 4px"><button type="button" class="btn-del-sm" onclick="delCustomHeader('+i+')">×</button></td></tr>';
  }
  h+='</table>';box.innerHTML=h;
}
function addCustomHeader(){editUpstreamCustomHeaders.push({key:'',value:''});renderCustomHeaders()}
function delCustomHeader(i){editUpstreamCustomHeaders.splice(i,1);renderCustomHeaders()}
function buildCustomHeadersJSON(){var o={};for(var i=0;i<editUpstreamCustomHeaders.length;i++){var k=editUpstreamCustomHeaders[i].key.trim();if(k)o[k]=editUpstreamCustomHeaders[i].value}return JSON.stringify(o)}
function escHtml(s){return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}

function saveUpstream(){
  syncKeysFromDOM();
  var id=document.getElementById('editUpstreamId').value;
  var name=document.getElementById('editUpstreamName').value.trim();
  var url=document.getElementById('editUpstreamUrl').value.trim();
  var apiKey='';
  for(var i=0;i<editingChannelKeys.length;i++){
    if(editingChannelKeys[i].key_value){apiKey=editingChannelKeys[i].key_value;break}
  }
  var model=selectedModels.length>0?selectedModels[0]:'';
  var models=selectedModels.join(',');
  var apiFormat=document.getElementById('editUpstreamFormat').value;
  var weight=parseInt(document.getElementById('editUpstreamWeight').value)||1;
  var priority=parseInt(document.getElementById('editUpstreamPriority').value)||0;
  var enabled=document.getElementById('editUpstreamEnabled').checked;
  if(!name||!url){alert('名称和地址不能为空');return}
  var _tmpVal=document.getElementById('editUpstreamTemperature').value;
  var _topVal=document.getElementById('editUpstreamTopP').value;
  var _upObj={id:id,name:name,base_url:url,api_key:apiKey,model:model,models:models,api_format:apiFormat,weight:weight,priority:priority,enabled:enabled,base_url_openai:document.getElementById('editUpstreamUrlOpenai').value.trim(),max_concurrency:parseInt(document.getElementById('editUpstreamMaxConcurrency').value)||10,no_stream_options:document.getElementById('editUpstreamStreamOptions').checked?0:1,supports_responses_api:document.getElementById('editUpstreamResponsesApi').checked,retry_count:parseInt(document.getElementById('editUpstreamRetryCount').value)||0,retry_interval:parseInt(document.getElementById('editUpstreamRetryInterval').value)||0,retry_on_429:parseInt(document.getElementById('editUpstreamRetryOn429').value)||0,retry_on_429_base:parseInt(document.getElementById('editUpstreamRetryOn429Base').value)||0,custom_headers:buildCustomHeadersJSON(),key_selection_mode:document.getElementById('editKeySelectionMode').value};
  if(_tmpVal!==''){_upObj.temperature=parseFloat(_tmpVal);_upObj.temperature_force=document.getElementById('editUpstreamTemperatureForce').checked}else{_upObj.temperature=null;_upObj.temperature_force=false}
  if(_topVal!==''){_upObj.top_p=parseFloat(_topVal);_upObj.top_p_force=document.getElementById('editUpstreamTopPForce').checked}else{_upObj.top_p=null;_upObj.top_p_force=false}
  fetch('/api/upstreams',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(_upObj)})
  .then(function(r){return r.json()}).then(function(d){if(d.ok){var savedId=d.id||'';saveChannelKeys(savedId).then(function(){closeUpstreamModal();loadUpstreams()})}else{alert(d.msg||'保存失败')}})
  .catch(function(){alert('网络错误')});
}
function delUpstream(id){
  if(!confirm('确定删除该渠道配置？'))return;
  fetch('/api/upstreams',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:id})})
  .then(function(r){return r.json()}).then(function(d){if(d.ok)loadUpstreams();else alert(d.msg||'删除失败')});
}
function resetUpstream(id){
  if(!confirm('确定重置该渠道的失败计数？'))return;
  fetch('/api/upstreams/reset',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:id})})
  .then(function(r){return r.json()}).then(function(d){if(d.ok)loadUpstreams()});
}
function copyUpstream(id){
  var u=upstreamsCache.find(function(x){return x.id===id});
  if(!u)return;
  if(!confirm('确定复制渠道 "'+u.name+'" ？'))return;
  var newName=u.name+'-复制';
  fetch('/api/upstreams',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:newName,base_url:u.base_url,api_key:u.api_key,model:u.model,api_format:u.api_format||'auto',weight:u.weight,priority:u.priority,enabled:false,base_url_openai:u.base_url_openai||'',max_concurrency:u.max_concurrency||10,retry_count:u.retry_count||0,retry_interval:u.retry_interval||0,retry_on_429:u.retry_on_429||0,retry_on_429_base:u.retry_on_429_base||0,custom_headers:u.custom_headers||'',key_selection_mode:u.key_selection_mode||'round_robin',models:u.models||''})})
  .then(function(r){return r.json()}).then(function(d){
    if(!d.ok){alert(d.msg||'复制失败');return}
    var newId=d.id;
    var srcKeys=u.keys||[];
    if(srcKeys.length===0){showMsg('已复制: '+newName);loadUpstreams();return}
    var copied=0,failed=0;
    srcKeys.forEach(function(k){
      fetch('/api/channel-keys',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({channel_id:newId,key_value:k.key_value,enabled:k.enabled,remark:k.remark||'',rpm_limit:k.rpm_limit||0,rpm_window_sec:k.rpm_window_sec||60,max_concurrency:k.max_concurrency||0,weight:k.weight||1,priority:k.priority||0})})
      .then(function(r2){return r2.json()}).then(function(d2){
        if(d2.ok)copied++;else failed++;
        if(copied+failed===srcKeys.length){
          showMsg('已复制: '+newName+' (含'+copied+'个卡密'+(failed>0?'，'+failed+'个失败':'')+')');
          loadUpstreams();
        }
      }).catch(function(){failed++;if(copied+failed===srcKeys.length){showMsg('已复制: '+newName+' (含'+copied+'个卡密，'+failed+'个失败)');loadUpstreams()}});
    });
  })
  .catch(function(){alert('网络错误')});
}

// --- Batch edit & snapshots ---
var _lastUpstreamChkIdx=-1;
function upstreamChkClick(e,el){
  var boxes=document.querySelectorAll('.upstream-chk');
  var idx=-1;for(var i=0;i<boxes.length;i++){if(boxes[i]===el){idx=i;break}}
  if(e.shiftKey&&_lastUpstreamChkIdx>=0&&_lastUpstreamChkIdx!==idx){
    var from=Math.min(_lastUpstreamChkIdx,idx),to=Math.max(_lastUpstreamChkIdx,idx);
    for(var i=from;i<=to;i++)boxes[i].checked=true;
  }
  _lastUpstreamChkIdx=idx;
}
function toggleSelectAllUpstreams(checked){
  var boxes=document.querySelectorAll('.upstream-chk');
  for(var i=0;i<boxes.length;i++)boxes[i].checked=checked;
  _lastUpstreamChkIdx=-1;
}
function getSelectedUpstreamIds(){
  var boxes=document.querySelectorAll('.upstream-chk:checked');
  var ids=[];for(var i=0;i<boxes.length;i++)ids.push(boxes[i].value);
  return ids;
}
function openBatchEdit(){
  var ids=getSelectedUpstreamIds();
  if(ids.length===0){alert('请先勾选要批量修改的渠道');return}
  var fields=['enabled','weight','priority','max_concurrency','api_format','base_url','model','retry_count','retry_interval','retry_on_429','retry_on_429_base'];
  for(var i=0;i<fields.length;i++){
    var chk=document.getElementById('batch_chk_'+fields[i]);
    var inp=document.getElementById('batch_'+fields[i]);
    if(chk){chk.checked=false;chk.disabled=false}
    if(inp){
      if(inp.tagName==='SELECT')inp.selectedIndex=0;
      else if(inp.type==='checkbox')inp.checked=true;
      else inp.value='';
      inp.disabled=true;
    }
  }
  // Pre-fill common values for api_format and base_url
  var selected=[];
  ids.forEach(function(id){upstreamsCache.forEach(function(u){if(u.id===id)selected.push(u)})});
  // api_format
  var fmtSet={};selected.forEach(function(u){fmtSet[u.api_format||'auto']=true});
  var fmtEl=document.getElementById('batch_api_format');
  var fmtHint=document.getElementById('batch_api_format_hint');
  var fmtChk=document.getElementById('batch_chk_api_format');
  if(Object.keys(fmtSet).length===1){
    var commonFmt=Object.keys(fmtSet)[0];
    for(var j=0;j<fmtEl.options.length;j++){if(fmtEl.options[j].value===commonFmt){fmtEl.selectedIndex=j;break}}
    if(fmtHint)fmtHint.textContent='';
    fmtChk.disabled=false;
  }else{
    fmtEl.selectedIndex=0;
    fmtChk.checked=false;fmtChk.disabled=true;
    if(fmtHint)fmtHint.textContent='（选中项格式不一致，不可编辑）';
    else{fmtHint=document.createElement('span');fmtHint.id='batch_api_format_hint';fmtHint.style.cssText='position:absolute;bottom:-14px;left:120px;font-size:11px;color:#e94560';fmtHint.textContent='（选中项格式不一致，不可编辑）';fmtEl.parentNode.appendChild(fmtHint)}
  }
  // base_url
  var urlSet={};selected.forEach(function(u){urlSet[u.base_url||'']=true});
  var urlEl=document.getElementById('batch_base_url');
  if(!urlEl){
    var refRow=document.getElementById('batch_chk_api_format').parentNode;
    var newRow=document.createElement('div');newRow.className='batch-field-row';newRow.style.cssText='position:relative;margin-bottom:24px';
    newRow.innerHTML='<input type="checkbox" id="batch_chk_base_url" onchange="onBatchFieldToggle(\'base_url\')"><label style="margin:0">API地址</label><input id="batch_base_url" disabled><span id="batch_base_url_hint" style="position:absolute;bottom:-14px;left:120px;font-size:11px;color:#e94560"></span>';
    refRow.parentNode.insertBefore(newRow,refRow.nextSibling);
    urlEl=document.getElementById('batch_base_url');
  }
  var urlHint=document.getElementById('batch_base_url_hint');
  var urlChk=document.getElementById('batch_chk_base_url');
  if(Object.keys(urlSet).length===1){
    urlEl.value=Object.keys(urlSet)[0];
    if(urlHint)urlHint.textContent='';
    urlChk.disabled=false;
  }else{
    urlEl.value='';
    urlChk.checked=false;urlChk.disabled=true;
    if(urlHint)urlHint.textContent='（选中项地址不一致，不可编辑）';
  }
  // model
  var modelSet={};selected.forEach(function(u){modelSet[u.model||'']=true});
  var modelEl=document.getElementById('batch_model');
  if(!modelEl){
    var urlRow=document.getElementById('batch_chk_base_url').parentNode;
    var mRow=document.createElement('div');mRow.className='batch-field-row';mRow.style.cssText='position:relative;margin-bottom:24px';
    mRow.innerHTML='<input type="checkbox" id="batch_chk_model" onchange="onBatchFieldToggle(\'model\')"><label style="margin:0">模型</label><input id="batch_model" disabled><span id="batch_model_hint" style="position:absolute;bottom:-14px;left:120px;font-size:11px;color:#e94560"></span>';
    urlRow.parentNode.insertBefore(mRow,urlRow.nextSibling);
    modelEl=document.getElementById('batch_model');
  }
  var modelHint=document.getElementById('batch_model_hint');
  var modelChk=document.getElementById('batch_chk_model');
  if(Object.keys(modelSet).length===1){
    modelEl.value=Object.keys(modelSet)[0];
    if(modelHint)modelHint.textContent='';
    modelChk.disabled=false;
  }else{
    modelEl.value='';
    modelChk.checked=false;modelChk.disabled=true;
    if(modelHint)modelHint.textContent='（选中项模型不一致，不可编辑）';
  }
  document.getElementById('batchUpstreamCount').textContent='已选择 '+ids.length+' 个渠道';
  document.getElementById('batchPreviewBox').style.display='none';
  vm.dialogs.batchUpstream=true;
}
function onBatchFieldToggle(fieldName){
  var chk=document.getElementById('batch_chk_'+fieldName);
  var inp=document.getElementById('batch_'+fieldName);
  if(inp)inp.disabled=!chk.checked;
}
function previewBatchChanges(){
  var ids=getSelectedUpstreamIds();
  if(ids.length===0){alert('请先勾选渠道');return}
  var changes={};
  var fieldLabels={'enabled':'启用','weight':'权重','priority':'优先级','max_concurrency':'最大并发','api_format':'接口格式','base_url':'API地址','model':'模型','retry_count':'重试次数','retry_interval':'重试间隔','retry_on_429':'429重试次数','retry_on_429_base':'429退避基数'};
  var lines=[];
  for(var field in fieldLabels){
    var chk=document.getElementById('batch_chk_'+field);
    if(!chk||!chk.checked)continue;
    var inp=document.getElementById('batch_'+field);
    var val;
    if(inp.type==='checkbox'){val=inp.checked}
    else if(inp.tagName==='SELECT'){val=inp.value}
    else if(field==='base_url'){val=inp.value.trim()}
    else if(field==='model'){val=inp.value.trim()}
    else{val=parseInt(inp.value)||0}
    changes[field]=val;
    var oldVals=[];
    for(var i=0;i<ids.length;i++){
      var u=upstreamsCache.find(function(x){return x.id===ids[i]});
      if(u){
        var old=u[field];
        if(field==='enabled')old=u.enabled;
        if(field==='api_format')old=u.api_format||'auto';
        if(field==='base_url')old=u.base_url||'-';
        if(field==='model')old=u.model||'-';
        if(typeof old==='undefined')old='-';
        oldVals.push(old);
      }
    }
    lines.push('  '+fieldLabels[field]+': → '+val+'（原值: '+oldVals.join(', ')+'）');
  }
  if(lines.length===0){alert('请至少勾选一个要修改的属性');return}
  var names=[];
  for(var i=0;i<ids.length;i++){var u=upstreamsCache.find(function(x){return x.id===ids[i]});if(u)names.push(u.name)}
  var box=document.getElementById('batchPreviewBox');
  box.style.display='block';
  box.innerHTML='<div style="color:#e0e0e0;font-size:13px;line-height:1.8">'+"即将修改 "+ids.length+' 个渠道（'+names.join('、')+'）：<br>'+lines.join('<br>')+'<br><br><button class="btn-save" onclick="confirmBatchSave()">确认保存</button> <button class="btn-cancel" onclick="document.getElementById(\'batchPreviewBox\').style.display=\'none\'">取消</button></div>';
  window._batchChanges=changes;
  window._batchIds=ids;
}
function confirmBatchSave(){
  if(!window._batchChanges||!window._batchIds)return;
  fetch('/api/upstreams/batch-update',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids:window._batchIds,changes:window._batchChanges})})
  .then(function(r){return r.json()}).then(function(d){
    if(d.ok){
      showMsg('批量修改成功，影响 '+d.updated+' 个渠道');
      vm.dialogs.batchUpstream=false;
      document.getElementById('selectAllUpstreams').checked=false;
      loadUpstreams();
    }else{alert(d.msg||'批量修改失败')}
  }).catch(function(){alert('网络错误')});
}
function loadSnapshots(){
  fetch('/api/upstreams/snapshots').then(function(r){return r.json()}).then(function(d){
    if(!d.ok){alert(d.msg);return}
    var list=d.snapshots||[];
    vm.snapshotData = list.map(function(s){
      return Object.assign({}, s);
    });
    vm.dialogs.snapshot=true;
  });
}
function rollbackSnapshot(id,createdAt){
  if(!confirm('确定要回滚到 '+createdAt+' 的修改吗？\n这将恢复当时被修改的所有渠道属性。'))return;
  fetch('/api/upstreams/snapshots/rollback',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({snapshot_id:id})})
  .then(function(r){return r.json()}).then(function(d){
    if(d.ok){
      showMsg('已回滚，恢复了 '+d.restored+' 个渠道');
      vm.dialogs.snapshot=false;
      loadUpstreams();
    }else{alert(d.msg||'回滚失败')}
  }).catch(function(){alert('网络错误')});
}

function buildActionRowHTML(uid,delta){
  var opts='';
  upstreamsCache.forEach(function(u){opts+='<option value="'+u.id+'"'+(u.id===uid?' selected':'')+'>'+esc(u.name)+'</option>'});
  return '<div class="action-row"><select class="act-upstream">'+opts+'</select><input type="number" class="act-delta" value="'+(delta||1)+'" placeholder="权重变化" style="width:100px"><span style="color:#666;font-size:11px">正数增加,负数减少</span><button onclick="this.parentElement.remove()">删除</button></div>';
}
function addRuleAction(uid,delta){
  var box=document.getElementById('ruleActions');
  var div=document.createElement('div');div.innerHTML=buildActionRowHTML(uid||'',delta||1);
  box.appendChild(div.firstElementChild);
}
function openAddRule(){
  vm.forms.rule.title='新增规则';
  vm.dialogs.rule=true;
  nextTick(function(){
    var el;
    el=document.getElementById('editRuleId');if(el)el.value='';
    el=document.getElementById('editRuleName');if(el)el.value='';
    el=document.getElementById('editRuleEnabled');if(el)el.checked=true;
    el=document.getElementById('editRuleThreshold');if(el)el.value='100';
    el=document.getElementById('editRuleTimeWindow');if(el)el.value='';
    el=document.getElementById('ruleActions');if(el)el.innerHTML='';
    addRuleAction();
  });
}
function openEditRule(id){
  loadRules.__cache=loadRules.__cache||{};
  fetch('/api/auto-rules').then(function(r){return r.json()}).then(function(d){
    var r=(d.rules||[]).find(function(x){return x.id===id});
    if(!r)return;
    vm.forms.rule.title='编辑规则';
    vm.dialogs.rule=true;
    nextTick(function(){
      var el;
      el=document.getElementById('editRuleId');if(el)el.value=r.id;
      el=document.getElementById('editRuleName');if(el)el.value=r.name;
      el=document.getElementById('editRuleEnabled');if(el)el.checked=r.enabled;
      el=document.getElementById('editRuleThreshold');if(el)el.value=r.threshold;
      el=document.getElementById('ruleActions');if(el)el.innerHTML='';
      try{var acts=JSON.parse(r.actions);acts.forEach(function(a){addRuleAction(a.upstream_id,a.weight_delta)})}catch(e){addRuleAction()}
    });
  });
}
function closeRuleModal(){vm.dialogs.rule=false}
function saveRule(){
  var id=document.getElementById('editRuleId').value;
  var name=document.getElementById('editRuleName').value.trim();
  var enabled=document.getElementById('editRuleEnabled').checked;
  var threshold=parseInt(document.getElementById('editRuleThreshold').value)||0;
  var timeWindow=document.getElementById('editRuleTimeWindow').value;
  if(!name||threshold<=0){alert('名称和阈值不能为空');return}
  var actions=[];
  document.querySelectorAll('.action-row').forEach(function(row){
    var uid=row.querySelector('.act-upstream').value;
    var delta=parseInt(row.querySelector('.act-delta').value)||0;
    if(uid&&delta!==0)actions.push({upstream_id:uid,weight_delta:delta});
  });
  fetch('/api/auto-rules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:id,name:name,enabled:enabled,threshold:threshold,time_window:timeWindow,actions:actions})})
  .then(function(r){return r.json()}).then(function(d){if(d.ok){closeRuleModal();loadRules()}else{alert(d.msg||'保存失败')}})
  .catch(function(){alert('网络错误')});
}
function delRule(id){
  if(!confirm('确定删除该规则？'))return;
  fetch('/api/auto-rules',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:id})})
  .then(function(r){return r.json()}).then(function(d){if(d.ok)loadRules()});
}
function resetAutoRules(){
  if(!confirm('确定重置所有权重调整？'))return;
  fetch('/api/auto-rules/reset',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({})})
  .then(function(r){return r.json()}).then(function(d){if(d.ok){showMsg('已重置');loadRules()}});
}
function saveGlobalLimits(){
  var dl=document.getElementById('cfgDailyLimit').value;
  var wl=document.getElementById('cfgWeeklyLimit').value;
  var ml=document.getElementById('cfgMonthlyLimit').value;
  var tc=document.getElementById('cfgTokenConcurrency').value;
  var mipt=document.getElementById('cfgMultiIPThreshold').value;
  var spt=document.getElementById('cfgStreamPeekTimeout').value;
  fetch('/api/config',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({global_daily_limit:dl,global_weekly_limit:wl,global_monthly_limit:ml,token_concurrency_limit:tc,multi_ip_alert_threshold:mipt,stream_peek_timeout:spt})}).then(function(r){return r.json()}).then(function(d){if(d.ok){showMsg('已保存');loadMultiIPThreshold()}});
}

// ===== RPM Throttle Config =====
var rpmModelOverrides={};
var rpmThrottleTiers=[];
var reqRateLimits=[];
function sortReqRateLimits(){
  reqRateLimits.sort(function(a,b){
    var wa=a.window_sec||60, wb=b.window_sec||60;
    if(wa!==wb)return wa-wb;
    if(a.threshold!==b.threshold)return a.threshold-b.threshold;
    return (a.wait_sec||0)-(b.wait_sec||0);
  });
}
function renderReqRateLimits(){
  sortReqRateLimits();
  var wrap=document.getElementById('reqRateLimitList');
  if(!wrap)return;
  if(!reqRateLimits||reqRateLimits.length===0){wrap.innerHTML='<div style="color:#666;font-size:12px;padding:4px 0">未配置限流规则</div>';return;}
  var h='';
  h+='<div style="display:flex;gap:4px;align-items:center;margin-bottom:4px;padding:0 0 2px;border-bottom:1px solid rgba(255,255,255,.06)">';
  h+='<span style="width:56px;font-size:11px;color:#a8a8b3;text-align:center">阈值</span>';
  h+='<span style="width:10px"></span>';
  h+='<span style="width:56px;font-size:11px;color:#a8a8b3;text-align:center">周期(秒)</span>';
  h+='<span style="width:10px"></span>';
  h+='<span style="width:80px;font-size:11px;color:#a8a8b3;text-align:center">动作</span>';
  h+='<span style="width:56px;font-size:11px;color:#a8a8b3;text-align:center">延迟(秒)</span>';
  h+='<span style="flex:1"></span>';
  h+='<span style="width:36px"></span>';
  h+='</div>';
  reqRateLimits.forEach(function(r,i){
    var ws=r.window_sec||60;
    var isWait=r.action==='wait';
    h+='<div style="display:flex;gap:4px;align-items:center;margin-bottom:4px">';
    h+='<input type="number" min="0" value="'+r.threshold+'" data-field="threshold" data-idx="'+i+'" style="width:56px;padding:4px 6px;font-size:12px;border:1px solid rgba(255,255,255,.08);border-radius:4px;background:rgba(255,255,255,.04);color:#fff">';
    h+='<span style="font-size:11px;color:#a8a8b3">次/</span>';
    h+='<input type="number" min="1" value="'+ws+'" data-field="window_sec" data-idx="'+i+'" style="width:56px;padding:4px 6px;font-size:12px;border:1px solid rgba(255,255,255,.08);border-radius:4px;background:rgba(255,255,255,.04);color:#38bdf8">';
    h+='<span style="font-size:11px;color:#a8a8b3">秒</span>';
    h+='<select data-field="action" data-idx="'+i+'" class="rrl-action-sel" style="width:80px;padding:4px 6px;font-size:12px;border:1px solid rgba(255,255,255,.08);border-radius:4px;background:rgba(255,255,255,.04);color:#fff">';
    h+='<option value="allow"'+(r.action==='allow'?' selected':'')+'>放行</option>';
    h+='<option value="wait"'+(isWait?' selected':'')+'>延迟后放行</option>';
    h+='<option value="429"'+(r.action==='429'?' selected':'')+'>返回429</option>';
    h+='<option value="reject"'+(r.action==='reject'?' selected':'')+'>拒绝</option>';
    h+='</select>';
    var waitDisplay=isWait?'':'display:none;';
    h+='<input type="number" min="1" value="'+(r.wait_sec||30)+'" data-field="wait_sec" data-idx="'+i+'" class="rrl-wait-input" style="width:56px;padding:4px 6px;font-size:12px;border:1px solid rgba(255,255,255,.08);border-radius:4px;background:rgba(255,255,255,.04);color:#f0c040;'+waitDisplay+'">';
    h+='<span class="rrl-wait-label" style="font-size:11px;color:#a8a8b3;'+waitDisplay+'">秒</span>';
    h+='<span style="flex:1"></span>';
    h+='<button class="btn-sm" style="padding:2px 8px;font-size:11px" onclick="deleteReqRateLimit('+i+')">删</button>';
    h+='</div>';
  });
  wrap.innerHTML=h;
  wrap.querySelectorAll('input').forEach(function(inp){
    inp.addEventListener('change',function(){
      var idx=parseInt(this.dataset.idx);
      var field=this.dataset.field;
      var val=parseInt(this.value)||0;
      if(field==='threshold')reqRateLimits[idx].threshold=val;
      else if(field==='window_sec'){if(val<1)val=60;reqRateLimits[idx].window_sec=val}
      else if(field==='wait_sec'){if(val<1)val=30;reqRateLimits[idx].wait_sec=val}
    });
  });
  wrap.querySelectorAll('.rrl-action-sel').forEach(function(sel){
    sel.addEventListener('change',function(){
      var idx=parseInt(this.dataset.idx);
      reqRateLimits[idx].action=this.value;
      if(this.value==='wait'&&!reqRateLimits[idx].wait_sec)reqRateLimits[idx].wait_sec=30;
      renderReqRateLimits();
    });
  });
}
function addReqRateLimit(){
  var th=parseInt(document.getElementById('rrlThreshold').value)||10;
  var ws=parseInt(document.getElementById('rrlWindowSec').value)||60;
  var action=document.getElementById('rrlAction').value;
  var rule={threshold:th,window_sec:ws,action:action};
  if(action==='wait'){
    var wait=parseInt(document.getElementById('rrlWaitSec').value)||30;
    rule.wait_sec=wait;
  }
  reqRateLimits.push(rule);
  renderReqRateLimits();
  showMsg('已添加');
}
function deleteReqRateLimit(i){reqRateLimits.splice(i,1);renderReqRateLimits()}
function saveReqRateLimits(){
  fetch('/api/config',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({request_rate_limits:JSON.stringify(reqRateLimits)})}).then(function(r){return r.json()}).then(function(d){if(d.ok)showMsg('限流规则已保存');else showMsg('保存失败')});
}
function loadRPMConfig(){
  fetch('/api/config').then(function(r){return r.json()}).then(function(d){
    var c=d.config||d;
    document.getElementById('cfgRPMRecoverySec').value=c.rpm_throttle_recovery_sec||'';
    rpmModelOverrides={};
    if(c.rpm_model_overrides){try{rpmModelOverrides=JSON.parse(c.rpm_model_overrides)}catch(e){}}
    rpmThrottleTiers=[];
    if(c.rpm_throttle_tiers){try{rpmThrottleTiers=JSON.parse(c.rpm_throttle_tiers)}catch(e){}}
    try{reqRateLimits=JSON.parse(c.request_rate_limits||'[]')}catch(e){reqRateLimits=[]}
    renderReqRateLimits();
    if(!c.rpm_throttle_tiers && !rpmThrottleTiers.length)rpmThrottleTiers=[{threshold:0,tokens_per_sec:0},{threshold:5,tokens_per_sec:20},{threshold:10,tokens_per_sec:5},{threshold:20,tokens_per_sec:1}];
    renderRPMModelOverrides();
    renderThrottleTiers();
    initTierTimeSelects();
    fillRPMModelSelect();
  });
}
function renderRPMModelOverrides(){
  var h='';
  for(var m in rpmModelOverrides){
    h+='<div style="display:flex;gap:6px;align-items:center;margin-bottom:4px"><span style="flex:1;font-size:12px">'+m+'</span><span style="width:40px;text-align:center;font-size:12px">'+rpmModelOverrides[m]+'</span><button class="btn-sm" style="padding:2px 8px" onclick="deleteRPMModelOverride(\''+m+'\')">删</button></div>';
  }
  document.getElementById('rpmModelOverrideList').innerHTML=h;
}
function fillRPMModelSelect(){
  var sel=document.getElementById('rpmOverrideModel');
  if(!sel)return;
  function render(){
    var cur=sel.value;
    sel.innerHTML='<option value="">选择模型</option>';
    var names=[];
    upstreamsCache.forEach(function(u){if(u.model&&names.indexOf(u.model)===-1)names.push(u.model)});
    extModelsCache.forEach(function(m){if(names.indexOf(m.name)===-1)names.push(m.name)});
    names.sort().forEach(function(n){
      var o=document.createElement('option');o.value=n;o.textContent=n;
      if(n===cur)o.selected=true;
      sel.appendChild(o);
    });
  }
  var pending=0;
  if(!upstreamsCache.length){pending++;fetch('/api/upstreams').then(function(r){return r.json()}).then(function(d){upstreamsCache=d.upstreams||[];if(--pending===0)render()})}
  if(!extModelsCache.length){pending++;loadExtModelsOnce(function(){if(--pending===0)render()})}
  if(pending===0)render();
}
function addRPMModelOverride(){
  var m=document.getElementById('rpmOverrideModel').value;
  var v=parseInt(document.getElementById('rpmOverrideValue').value)||5;
  if(!m){showMsg('请选择模型');return}
  rpmModelOverrides[m]=v;
  document.getElementById('rpmOverrideModel').selectedIndex=0;
  renderRPMModelOverrides();
}
function deleteRPMModelOverride(m){delete rpmModelOverrides[m];renderRPMModelOverrides()}
function renderThrottleTiers(){
  var h='';
  rpmThrottleTiers.sort(function(a,b){return a.threshold-b.threshold});
  for(var i=0;i<rpmThrottleTiers.length;i++){
    var t=rpmThrottleTiers[i];
    var trStr='';
    if(t.time_ranges&&t.time_ranges.length>0){trStr=t.time_ranges.map(function(tr){return tr.start+'-'+tr.end}).join('; ')}else{trStr='全天'}
    var recVal=t.recovery_sec||'';
    h+='<div style="display:flex;gap:4px;align-items:center;margin-bottom:4px">'
      +'<input type="number" min="0" value="'+t.threshold+'" data-field="threshold" data-idx="'+i+'" style="width:56px;padding:4px 6px;font-size:12px;border:1px solid rgba(255,255,255,.08);border-radius:4px;background:rgba(255,255,255,.04);color:#fff">'
      +'<span style="font-size:11px;color:#a8a8b3">RPM</span>'
      +'<input type="number" min="1" value="'+(t.window_sec||60)+'" data-field="window_sec" data-idx="'+i+'" style="width:56px;padding:4px 6px;font-size:12px;border:1px solid rgba(255,255,255,.08);border-radius:4px;background:rgba(255,255,255,.04);color:#38bdf8">'
      +'<span style="font-size:11px;color:#a8a8b3">秒内</span>'
      +'<input type="number" min="0" value="'+t.tokens_per_sec+'" data-field="tokens_per_sec" data-idx="'+i+'" style="width:50px;padding:4px 6px;font-size:12px;border:1px solid rgba(255,255,255,.08);border-radius:4px;background:rgba(255,255,255,.04);color:#fff">'
      +'<span style="font-size:11px;color:#a8a8b3">t/s</span>'
      +'<input type="number" min="0" value="'+recVal+'" placeholder="默认" data-field="recovery_sec" data-idx="'+i+'" style="width:56px;padding:4px 6px;font-size:12px;border:1px solid rgba(255,255,255,.08);border-radius:4px;background:rgba(255,255,255,.04);color:#f0c040">'
      +'<span style="font-size:11px;color:#a8a8b3">秒</span>'
      +'<span style="flex:1;font-size:11px;color:#a8a8b3;padding-left:4px">'+trStr+'</span>'
      +'<button class="btn-sm" style="padding:2px 8px;font-size:11px" onclick="deleteThrottleTier('+i+')">删</button>'
      +'</div>';
  }
  document.getElementById('rpmThrottleTiersList').innerHTML=h;
  document.querySelectorAll('#rpmThrottleTiersList input').forEach(function(inp){
    inp.addEventListener('change',function(){
      var idx=parseInt(this.dataset.idx);
      var field=this.dataset.field;
      var val=parseInt(this.value)||0;
      if(field==='threshold')rpmThrottleTiers[idx].threshold=val;
      else if(field==='window_sec'){var v=parseInt(this.value)||60;if(v<1)v=60;rpmThrottleTiers[idx].window_sec=v}
      else if(field==='tokens_per_sec')rpmThrottleTiers[idx].tokens_per_sec=val;
      else if(field==='recovery_sec'){if(val>0)rpmThrottleTiers[idx].recovery_sec=val;else delete rpmThrottleTiers[idx].recovery_sec}
    });
  });
}
function initTierTimeSelects(){
  var selS=document.getElementById('tierTimeStart');
  var selE=document.getElementById('tierTimeEnd');
  for(var h=0;h<24;h++){var v=(h<10?'0':'')+h+':00';var o=document.createElement('option');o.value=v;o.textContent=v;selS.appendChild(o)}
  selS.onchange=function(){selE.disabled=!selS.value;selE.innerHTML='<option value="-">-</option>';if(selS.value){for(var h=0;h<24;h++){var v=(h<10?'0':'')+h+':00';if(v>selS.value){var o=document.createElement('option');o.value=v;o.textContent=v;selE.appendChild(o)}}}};
}
function addThrottleTier(){
  var th=parseInt(document.getElementById('tierThreshold').value)||5;
  var tps=parseInt(document.getElementById('tierTPS').value)||20;
  var tier={threshold:th,tokens_per_sec:tps};
  var ws=parseInt(document.getElementById('tierWindowSec').value)||60;
  if(ws>0)tier.window_sec=ws;
  var rec=parseInt(document.getElementById('tierRecovery').value);
  if(rec>0)tier.recovery_sec=rec;
  var ts=document.getElementById('tierTimeStart').value;
  var te=document.getElementById('tierTimeEnd').value;
  if(ts&&te){tier.time_ranges=[{start:ts,end:te,days:[]}]}
  rpmThrottleTiers.push(tier);
  renderThrottleTiers();
  document.getElementById('tierRecovery').value='';
  document.getElementById('tierTimeStart').value='';
  document.getElementById('tierTimeEnd').value='';
  document.getElementById('tierTimeEnd').disabled=true;
}
function deleteThrottleTier(i){rpmThrottleTiers.splice(i,1);renderThrottleTiers()}
function saveRPMConfig(){
  var recovery=document.getElementById('cfgRPMRecoverySec').value||'30';
  fetch('/api/config',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
    rpm_throttle_recovery_sec:recovery,
    rpm_model_overrides:JSON.stringify(rpmModelOverrides),
    rpm_throttle_tiers:JSON.stringify(rpmThrottleTiers)
  })}).then(function(r){return r.json()}).then(function(d){if(d.ok)showMsg('RPM限速配置已保存')});
}

// ===== Upstream RPM Rules =====
var upstreamRPMRules=[];
function loadUpstreamRPMRules(){
  fetch('/api/config').then(function(r){return r.json()}).then(function(d){
    var val=d.upstream_rpm_rules||'';
    if(val){try{upstreamRPMRules=JSON.parse(val)}catch(e){upstreamRPMRules=[]}}
    renderUpstreamRPMRules();
  });
}
function renderUpstreamRPMRules(){
  var h='';
  upstreamRPMRules.forEach(function(rule,i){
    var trStr='';
    if(rule.time_ranges&&rule.time_ranges.length>0){
      trStr=rule.time_ranges.map(function(tr){
        return (tr.start||'?')+'-'+(tr.end||'?')+(tr.days?' 周'+tr.days.join(','):'');
      }).join('; ');
    }else{trStr='全天'}
    h+='<div style="display:flex;gap:6px;align-items:center;margin:4px 0;padding:6px;background:rgba(255,255,255,.04);border-radius:6px">';
    h+='<select id="usrpm_upstream_'+i+'" style="width:150px"></select>';
    h+='<input id="usrpm_rpm_'+i+'" type="number" value="'+(rule.max_rpm||0)+'" placeholder="RPM阈值" style="width:80px" min="0">';
    h+='<input id="usrpm_window_'+i+'" type="number" value="'+(rule.window_sec||60)+'" placeholder="周期(秒)" style="width:80px" min="1">';
    h+='<span style="color:#a8a8b3;font-size:12px;max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'+esc(trStr)+'">'+esc(trStr)+'</span>';
    h+='<button class="btn-sm" onclick="editUpstreamRPMTimeRanges('+i+')">时段</button>';
    h+='<button class="btn-sm" style="color:#e94560" onclick="removeUpstreamRPMRule('+i+')">删除</button>';
    h+='</div>';
  });
  document.getElementById('upstreamRPMRulesList').innerHTML=h;
  fillUpstreamRPMSelectors();
}
function fillUpstreamRPMSelectors(){
  fetch('/api/upstreams').then(function(r){return r.json()}).then(function(d){
    var ups=(d.upstreams||[]).map(function(u){return '<option value="'+u.id+'">'+esc(u.name)+'</option>'}).join('');
    upstreamRPMRules.forEach(function(rule,i){
      var sel=document.getElementById('usrpm_upstream_'+i);
      if(sel){
        sel.innerHTML='<option value="">选择渠道</option>'+ups;
        sel.value=rule.upstream_id||'';
      }
    });
  });
}
function addUpstreamRPMRule(){
  upstreamRPMRules.push({upstream_id:'',max_rpm:10,window_sec:60,time_ranges:[]});
  renderUpstreamRPMRules();
}
function removeUpstreamRPMRule(i){
  upstreamRPMRules.splice(i,1);
  renderUpstreamRPMRules();
}
function editUpstreamRPMTimeRanges(i){
  var ranges=upstreamRPMRules[i].time_ranges||[];
  var h='<h2 style="font-size:16px;margin-bottom:12px">编辑生效时段</h2>';
  h+='<div id="usrpm_tr_list">';
  ranges.forEach(function(tr,ri){
    h+='<div style="margin:6px 0;display:flex;gap:6px;align-items:center">';
    h+='<input id="usrpm_tr_start_'+i+'_'+ri+'" value="'+(tr.start||'00:00')+'" placeholder="开始" style="width:70px">';
    h+='<input id="usrpm_tr_end_'+i+'_'+ri+'" value="'+(tr.end||'23:59')+'" placeholder="结束" style="width:70px">';
    h+='<input id="usrpm_tr_days_'+i+'_'+ri+'" value="'+((tr.days||[]).join(','))+'" placeholder="星期(1-7)" style="width:100px">';
    h+='<button class="btn-sm" style="color:#e94560" onclick="removeUpstreamRPMTR('+i+','+ri+')">x</button>';
    h+='</div>';
  });
  h+='</div>';
  h+='<button class="btn-sm" onclick="addUpstreamRPMTR('+i+')" style="margin-top:6px">+ 添加时段</button>';
  h+='<div style="margin-top:12px;text-align:right"><button class="btn-sm" onclick="saveUpstreamRPMTR('+i+')">确定</button></div>';
  showInfoModal(h);
}
window.removeUpstreamRPMTR=function(ruleIdx,trIdx){
  upstreamRPMRules[ruleIdx].time_ranges.splice(trIdx,1);
  editUpstreamRPMTimeRanges(ruleIdx);
};
window.addUpstreamRPMTR=function(ruleIdx){
  if(!upstreamRPMRules[ruleIdx].time_ranges)upstreamRPMRules[ruleIdx].time_ranges=[];
  upstreamRPMRules[ruleIdx].time_ranges.push({start:'00:00',end:'23:59',days:[]});
  editUpstreamRPMTimeRanges(ruleIdx);
};
window.saveUpstreamRPMTR=function(ruleIdx){
  var ranges=upstreamRPMRules[ruleIdx].time_ranges||[];
  ranges.forEach(function(tr,ri){
    var startEl=document.getElementById('usrpm_tr_start_'+ruleIdx+'_'+ri);
    var endEl=document.getElementById('usrpm_tr_end_'+ruleIdx+'_'+ri);
    var daysEl=document.getElementById('usrpm_tr_days_'+ruleIdx+'_'+ri);
    if(startEl)tr.start=startEl.value;
    if(endEl)tr.end=endEl.value;
    if(daysEl){
      var days=daysEl.value.split(',').map(function(d){return parseInt(d)}).filter(function(d){return d>=1&&d<=7});
      tr.days=days;
    }
  });
  upstreamRPMRules[ruleIdx].time_ranges=ranges;
  renderUpstreamRPMRules();
  var modal=document.getElementById('infoModal');
  if(modal)modal.remove();
};
function saveUpstreamRPMRules(){
  var rules=[];
  upstreamRPMRules.forEach(function(rule,i){
    var sel=document.getElementById('usrpm_upstream_'+i);
    var rpmEl=document.getElementById('usrpm_rpm_'+i);
    var winEl=document.getElementById('usrpm_window_'+i);
    rules.push({
      upstream_id:sel?sel.value:rule.upstream_id,
      max_rpm:rpmEl?parseInt(rpmEl.value)||0:rule.max_rpm,
      window_sec:winEl?parseInt(winEl.value)||60:rule.window_sec,
      time_ranges:rule.time_ranges||[]
    });
  });
  fetch('/api/config',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({upstream_rpm_rules:JSON.stringify(rules)})}).then(function(r){return r.json()}).then(function(d){
    if(d.ok)showMsg('渠道RPM规则已保存');
    else showMsg('保存失败');
  });
}

function openPassword(){
  document.getElementById('oldPwd').value='';
  document.getElementById('newPwd').value='';
  document.getElementById('newPwd2').value='';
  vm.dialogs.pwd=true;
}
function closePwdModal(){vm.dialogs.pwd=false}
function changePassword(){
  var old=document.getElementById('oldPwd').value;
  var pwd=document.getElementById('newPwd').value;
  var pwd2=document.getElementById('newPwd2').value;
  if(!old||!pwd){alert('请填写完整');return}
  if(pwd!==pwd2){alert('两次密码不一致');return}
  fetch('/api/password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({old_password:old,new_password:pwd})})
  .then(function(r){return r.json()})
  .then(function(d){if(d.ok){alert('修改成功，请重新登录');location.href='/login'}else{alert(d.msg||'修改失败')}})
  .catch(function(){alert('网络错误')});
}

function openBatchGenerate(){
  vm.dialogs.batch=true;
  nextTick(function(){
    document.getElementById('batchCount').value='10';
    document.getElementById('batchCardType').value='daily';
    updateBatchCallLimit();
    document.getElementById('batchResult').style.display='none';
    document.getElementById('batchGenBtn').style.display='';
  });
}
function closeBatchModal(){vm.dialogs.batch=false}
function updateBatchCallLimit(){
  var ct=document.getElementById('batchCardType').value;
  var defaults={daily:1000,weekly:5000,monthly:20000};
  document.getElementById('batchCallLimit').value=defaults[ct]||1000;
}
function doBatchGenerate(){
  var count=parseInt(document.getElementById('batchCount').value)||0;
  var ct=document.getElementById('batchCardType').value;
  var cl=parseInt(document.getElementById('batchCallLimit').value);
  if(count<1||count>999){alert('数量范围1-999');return}
  var btn=document.getElementById('batchGenBtn');
  btn.textContent='生成中...';btn.disabled=true;
  fetch('/api/tokens/batch-generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({count:count,card_type:ct,call_limit:cl})})
  .then(function(r){return r.json()}).then(function(d){
    btn.textContent='生成并复制';btn.disabled=false;
    if(d.ok){
      var text=(d.tokens||[]).join('\n');
      document.getElementById('batchResultText').value=text;
      document.getElementById('batchResult').style.display='';
      btn.style.display='none';
      if(navigator.clipboard){navigator.clipboard.writeText(text).catch(function(){})}
      loadTokens();
    }else{alert(d.msg||'生成失败')}
  }).catch(function(){btn.textContent='生成并复制';btn.disabled=false;alert('网络错误')});
}

// loadTokens();loadUsers() moved to onMounted
// token toggle handled by Vue @click on toggle buttons

var trendData=null,trendChart=null,rankingChart=null,trendMode='multiplier',showRanking=false,trendView='day';
var trendDimension='calls';
var trendSelUser='',trendSelToken='';
var trendColors=['#e94560','#53a8ff','#53d47a','#f0c040','#40c0f0','#a855f7','#f472b6','#34d399','#fbbf24','#60a5fa','#c084fc','#fb923c','#4ade80','#f87171','#38bdf8'];
var multRanges=[];
var trendTopN=5,trendRankingMode='current',rankViewMode='all';
var trendEndTime='';
var urTopN=5,urChart=null,urMode='success',urData=null,urModel='',urModels=[],urModelDropHandler=null,urUpstream='',urUpstreams=[],urUpstreamDropHandler=null;
function setTrendView(v){
  trendView=v;
  document.getElementById('btnView24H').className='btn-sm btn-mode'+(v==='day'?' active':'');
  document.getElementById('btnViewToday').className='btn-sm btn-mode'+(v==='today'?' active':'');
  document.getElementById('btnViewWeek').className='btn-sm btn-mode'+(v==='week'?' active':'');
  document.getElementById('btnViewMonth').className='btn-sm btn-mode'+(v==='month'?' active':'');
  var tw=document.getElementById('trendTimeWrap');
  if(tw)tw.style.display=v==='day'?'inline-flex':'none';
  loadTrend();
}
function onTrendTimeChange(){
  var d=document.getElementById('trendDate').value;
  var h=document.getElementById('trendHour').value;
  if(d && h!==''){
    trendEndTime=d+' '+h;
  } else if(d){
    trendEndTime=d+' '+new Date().getHours();
  } else {
    trendEndTime='';
  }
  loadTrend();
}
function setTrendMode(mode){
  trendMode=mode;
  document.getElementById('btnModeActual').className='btn-sm btn-mode'+(mode==='actual'?' active':'');
  document.getElementById('btnModeMultiplier').className='btn-sm btn-mode'+(mode==='multiplier'?' active':'');
  var wrap=document.querySelector('.trend-chart-wrap');
  if(wrap){wrap.style.boxShadow='0 0 20px rgba(99,71,217,.4)';setTimeout(function(){wrap.style.boxShadow=''},400);}
  renderTrendChart();if(showRanking)renderRankingChart();if(urData)renderUpstreamRanking(urData);
}
var trendSearchCloseHandler=null;
var trendSearchHighlightIdx=-1;
var trendSearchItems=[];
function getCardTypeLabel(ct){
  if(!ct)return '';
  var map={daily:'日卡',weekly:'周卡',monthly:'月卡',permanent:'永久',custom:'自定义'};
  return map[ct]||ct;
}
function getCardTypeColor(ct){
  if(!ct)return '';
  var map={daily:'#f0c040',weekly:'#53d47a',monthly:'#53a8ff',permanent:'#a855f7',custom:'#f472b6'};
  return map[ct]||'#aaa';
}
function highlightMatch(text,kw){
  if(!kw)return esc(text);
  var lower=text.toLowerCase();
  var idx=lower.indexOf(kw);
  if(idx<0)return esc(text);
  return esc(text.substring(0,idx))+'<mark style="background:#f0c040;color:#000;padding:0 1px;border-radius:2px">'+esc(text.substring(idx,idx+kw.length))+'</mark>'+esc(text.substring(idx+kw.length));
}
function buildTrendSearchItems(){
  var items=[];
  if(trendData&&trendData.users){
    var userCount={};
    if(trendData.tokens)(trendData.tokens).forEach(function(t){if(t.user_id)userCount[t.user_id]=(userCount[t.user_id]||0)+1});
    (trendData.users).forEach(function(u){
      items.push({type:'user',id:u.id,name:u.username||'',extra:'Token: '+(userCount[u.id]||0)});
    });
  }
  if(trendData&&trendData.tokens){
    (trendData.tokens).forEach(function(t){
      var tk=t.token||'';
      var short=tk.length>16?(tk.substring(0,8)+'...'+tk.substring(tk.length-4)):tk;
      items.push({type:'token',id:t.id,name:short,remark:t.remark||'',cardType:t.card_type||'',fullToken:tk});
    });
  }
  return items;
}
function renderTrendSearchDrop(kw){
  var d=document.getElementById('trendSearchDrop');
  trendSearchItems=buildTrendSearchItems();
  var users=[],tokens=[];
  trendSearchItems.forEach(function(it){
    if(it.type==='user')users.push(it);
    else tokens.push(it);
  });
  if(kw){
    users=users.filter(function(u){
      return u.name.toLowerCase().indexOf(kw)>=0||u.id===trendSelUser;
    });
    tokens=tokens.filter(function(t){
      var searchKey=(t.fullToken+' '+t.remark+' '+t.name).toLowerCase();
      return searchKey.indexOf(kw)>=0||t.id===trendSelToken;
    });
  }
  var html='';
  if(users.length>0){
    html+='<div style="text-align:center;color:#667;font-size:11px;padding:6px 0;user-select:none">── 用户 ──</div>';
    users.forEach(function(u){
      var sel=(u.type==='user'&&u.id===trendSelUser);
      html+=buildSearchItem(u,kw,sel,'trendUserItem');
    });
  }
  if(tokens.length>0){
    html+='<div style="text-align:center;color:#667;font-size:11px;padding:6px 0;user-select:none">── Token ──</div>';
    tokens.forEach(function(t){
      var sel=(t.type==='token'&&t.id===trendSelToken);
      html+=buildSearchItem(t,kw,sel,'trendTokenItem');
    });
  }
  if(users.length===0&&tokens.length===0){
    html+='<div style="padding:12px;text-align:center;color:#667;font-size:13px">无匹配结果</div>';
  }
  d.innerHTML=html;
  trendSearchHighlightIdx=-1;
  bindSearchItemEvents();
}
function buildSearchItem(item,kw,selected,cls){
  var bg=selected?'background:#1a4a8a':'';
  var leftBar=selected?'border-left:3px solid #53a8ff;padding-left:9px':'border-left:3px solid transparent;padding-left:9px';
  var nameHtml=highlightMatch(item.name,kw);
  var extraHtml='';
  if(item.type==='user'){
    extraHtml='<span style="color:#888;font-size:11px;margin-left:6px">'+item.extra+'</span>';
  }else if(item.type==='token'){
    var parts=[];
    if(item.remark)parts.push('<span style="color:#aaa;font-size:11px">'+esc(item.remark)+'</span>');
    if(item.cardType)parts.push('<span style="display:inline-block;font-size:10px;padding:1px 5px;border-radius:3px;background:'+getCardTypeColor(item.cardType)+';color:#000">'+getCardTypeLabel(item.cardType)+'</span>');
    if(parts.length)extraHtml='<span style="margin-left:6px">'+parts.join(' ')+'</span>';
  }
  var icon=item.type==='user'?'👤':'🔑';
  return '<div class="'+cls+'" data-type="'+item.type+'" data-id="'+item.id+'" data-name="'+escAttr(item.name)+'" style="'+bg+';'+leftBar+';padding:6px 12px;color:#ddd;cursor:pointer;font-size:13px;display:flex;align-items:center;gap:4px" onmouseenter="this.style.background=\'#1a4a8a\'" onmouseleave="this.style.background=\''+(selected?'#1a4a8a':'transparent')+'\'">'+icon+' '+nameHtml+extraHtml+'</div>';
}
function bindSearchItemEvents(){
  var items=document.querySelectorAll('.trendUserItem,.trendTokenItem');
  items.forEach(function(el){
    el.addEventListener('click',function(e){
      e.stopPropagation();
      var type=this.getAttribute('data-type');
      var id=this.getAttribute('data-id');
      var name=this.getAttribute('data-name');
      selectTrendSearchItem(type,id,name);
    });
  });
}
function selectTrendSearchItem(type,id,name){
  if(type==='user'){
    trendSelUser=id;
    trendSelToken='';
  }else{
    trendSelToken=id;
    trendSelUser='';
  }
  var inp=document.getElementById('trendSearchInput');
  if(id){
    var icon=type==='user'?'👤':'🔑';
    inp.value=icon+' '+name;
  }else{
    inp.value='';
  }
  updateTrendSearchClear();
  document.getElementById('trendSearchDrop').style.display='none';
  loadTrend();
}
function showTrendSearchDrop(){
  var d=document.getElementById('trendSearchDrop');
  d.style.display='';
  var kw=(document.getElementById('trendSearchInput').value||'').toLowerCase();
  renderTrendSearchDrop(kw);
  if(trendSearchCloseHandler)document.removeEventListener('mousedown',trendSearchCloseHandler);
  trendSearchCloseHandler=function(e){
    var d=document.getElementById('trendSearchDrop');
    var inp=document.getElementById('trendSearchInput');
    var clr=document.getElementById('trendSearchClear');
    if(d&&e.target!==inp&&e.target!==clr&&!d.contains(e.target)){d.style.display='none';document.removeEventListener('mousedown',trendSearchCloseHandler);trendSearchCloseHandler=null;}
  };
  setTimeout(function(){document.addEventListener('mousedown',trendSearchCloseHandler)},10);
}
function filterTrendSearchDrop(){
  var kw=(document.getElementById('trendSearchInput').value||'').toLowerCase();
  renderTrendSearchDrop(kw);
}
function clearTrendSearch(){
  trendSelUser='';
  trendSelToken='';
  document.getElementById('trendSearchInput').value='';
  updateTrendSearchClear();
  document.getElementById('trendSearchDrop').style.display='none';
  loadTrend();
}
function updateTrendSearchClear(){
  var clr=document.getElementById('trendSearchClear');
  if(clr)clr.style.display=(trendSelUser||trendSelToken)?'':'none';
}
function trendSearchKeydown(e){
  var d=document.getElementById('trendSearchDrop');
  if(d.style.display==='none')return;
  var items=d.querySelectorAll('.trendUserItem,.trendTokenItem');
  if(!items.length)return;
  if(e.key==='ArrowDown'){
    e.preventDefault();
    trendSearchHighlightIdx=Math.min(trendSearchHighlightIdx+1,items.length-1);
    highlightSearchItem(items);
  }else if(e.key==='ArrowUp'){
    e.preventDefault();
    trendSearchHighlightIdx=Math.max(trendSearchHighlightIdx-1,0);
    highlightSearchItem(items);
  }else if(e.key==='Enter'){
    e.preventDefault();
    if(trendSearchHighlightIdx>=0&&trendSearchHighlightIdx<items.length){
      var el=items[trendSearchHighlightIdx];
      selectTrendSearchItem(el.getAttribute('data-type'),el.getAttribute('data-id'),el.getAttribute('data-name'));
    }
  }else if(e.key==='Escape'){
    e.preventDefault();
    d.style.display='none';
  }
}
function highlightSearchItem(items){
  items.forEach(function(el,i){
    if(i===trendSearchHighlightIdx){
      el.style.background='#1a4a8a';
      el.style.borderLeftColor='#3b82f6';
      el.scrollIntoView({block:'nearest'});
    }else{
      var type=el.getAttribute('data-type');
      var id=el.getAttribute('data-id');
      var isSelected=(type==='user'&&id===trendSelUser)||(type==='token'&&id===trendSelToken);
      el.style.background=isSelected?'#1a4a8a':'transparent';
      el.style.borderLeftColor=isSelected?'#53a8ff':'transparent';
    }
  });
}
function updateRankingVisibility(){
  var shouldShow=trendData&&trendData.ranking&&trendData.ranking.length>0;
  showRanking=shouldShow;
  document.getElementById('rankingSection').style.display=shouldShow?'':'none';
  document.getElementById('rankingHourWrap').style.display=(shouldShow&&trendView==='day')?'':'none';
  if(shouldShow)renderRankingChart();
}
function setTopN(n){
  trendTopN=n;
  document.getElementById('btnTop5').className='btn-sm btn-mode'+(n===5?' active':'');
  document.getElementById('btnTop10').className='btn-sm btn-mode'+(n===10?' active':'');
  document.getElementById('btnTop15').className='btn-sm btn-mode'+(n===15?' active':'');
  loadTrend();
}
function setRankingMode(mode){
  trendRankingMode=mode;
  document.getElementById('btnRankTotal').className='btn-sm btn-mode'+(mode==='total'?' active':'');
  document.getElementById('btnRankCurrent').className='btn-sm btn-mode'+(mode==='current'?' active':'');
  loadTrend();
}
function setRankViewMode(mode){
  rankViewMode=mode;
  document.getElementById('btnRankAll').className='btn-sm btn-mode'+(mode==='all'?' active':'');
  document.getElementById('btnRankSuccess').className='btn-sm btn-mode'+(mode==='success'?' active':'');
  document.getElementById('btnRankFail').className='btn-sm btn-mode'+(mode==='fail'?' active':'');
  renderTrendChart();if(showRanking)renderRankingChart();
}
function setTrendDimension(dim){
  trendDimension=dim;
  document.getElementById('btnDimCalls').className='btn-sm btn-mode'+(dim==='calls'?' active':'');
  document.getElementById('btnDimTokens').className='btn-sm btn-mode'+(dim==='tokens'?' active':'');
  loadTrend();
}
function formatTokenCount(n){
  if(n>=1000000)return (n/1000000).toFixed(1)+'M';
  if(n>=1000)return (n/1000).toFixed(1)+'K';
  return n;
}
function loadTrend(){
  var url='/api/trend?view='+trendView+'&top_n='+trendTopN;
  if(trendDimension==='tokens') url+='&dimension=tokens';
  if(trendView==='day'&&trendEndTime){
    url+='&end_time='+encodeURIComponent(trendEndTime);
  }
  if(trendSelUser)url+='&user_id='+trendSelUser;
  if(trendSelToken)url+='&token_id='+trendSelToken;
  if(trendView==='day'&&trendRankingMode==='current'&&!trendEndTime){
    var now=new Date();
    url+='&ranking_hour='+now.getHours();
  }
  fetch(url).then(function(r){if(r.status===401){location.href='/login';return}return r.json()})
  .then(function(d){if(!d)return;trendData=d;multRanges=d.multiplier_ranges||[];renderTrendChart();updateRankingVisibility();loadUpstreamRanking()});
}
function applyMultiplier(v,slotIndex){
  if(trendMode!=='multiplier')return v;
  var m=getSlotMultiplier(slotIndex);
  if(m===1)return v;
  var result=v*m;
  // Ensure integer result: multiplier * count must always be integer
  return Math.round(result);
}
function getSlotMultiplier(slotIndex){
  if(trendMode!=='multiplier')return 1;
  if((trendView!=='day'&&trendView!=='today')||!multRanges||multRanges.length===0)return 1;
  var hour=slotIndex;
  if(trendData&&trendData.labels&&trendData.labels[slotIndex]){
    hour=parseInt(trendData.labels[slotIndex].substring(0,2),10);
  }
  for(var i=0;i<multRanges.length;i++){
    var r=multRanges[i];
    var startH=parseInt(r.start_hour,10);
    var endH=parseInt(r.end_hour,10);
    var rMult=parseFloat(r.multiplier)||1;
    if(startH<=endH){
      if(hour>=startH&&hour<endH)return rMult;
    }else{
      if(hour>=startH||hour<endH)return rMult;
    }
  }
  return 1;
}
function renderMultRangeList(){
  var wrap=document.getElementById('settingsMultRangeList');
  if(!multRanges||multRanges.length===0){wrap.innerHTML='<div style="color:#666;font-size:12px;padding:4px 0">未配置时段倍率区间</div>';return;}
  var html='<table style="width:100%;border-collapse:collapse;background:#0a1a30;border-radius:6px;overflow:hidden"><thead><tr><th style="padding:6px 10px;text-align:left;color:#a8a8b3;font-size:11px;font-weight:500">起始</th><th style="padding:6px 10px;text-align:left;color:#a8a8b3;font-size:11px;font-weight:500">结束</th><th style="padding:6px 10px;text-align:left;color:#a8a8b3;font-size:11px;font-weight:500">倍率</th><th style="padding:6px 10px;width:50px"></th></tr></thead><tbody>';
  multRanges.forEach(function(r,i){
    html+='<tr style="border-top:1px solid rgba(255,255,255,.04)">'
      +'<td style="padding:8px 10px;color:#ddd;font-size:13px">'+String(r.start_hour).padStart(2,'0')+':00</td>'
      +'<td style="padding:8px 10px;color:#ddd;font-size:13px">'+String(r.end_hour).padStart(2,'0')+':00</td>'
      +'<td style="padding:8px 10px;color:#e94560;font-size:13px;font-weight:600">×'+r.multiplier+'</td>'
      +'<td style="padding:8px 10px"><button class="btn-sm btn-del" style="padding:3px 10px;font-size:11px" onclick="removeMultRange('+i+')">删</button></td>'
      +'</tr>';
  });
  html+='</tbody></table>';
  wrap.innerHTML=html;
}
function addMultRange(){
  var startH=parseInt(document.getElementById('multStartH').value,10);
  var endH=parseInt(document.getElementById('multEndH').value,10);
  var mult=parseFloat(document.getElementById('multMult').value);
  if(isNaN(startH)||isNaN(endH)||isNaN(mult)||startH<0||startH>23||endH<0||endH>23||mult<=0){showMsg('参数无效');return;}
  multRanges.push({start_hour:startH,end_hour:endH,multiplier:mult});
  renderMultRangeList();
  showMsg('已添加，点击保存生效');
}
function addSettingsMultRange(){addMultRange();}
function removeMultRange(idx){
  multRanges.splice(idx,1);
  renderMultRangeList();
}
function saveMultRanges(){
  fetch('/api/config',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({multiplier_ranges:JSON.stringify(multRanges)})}).then(function(r){if(!r.ok)return r.json()}).then(function(d){if(d&&!d.ok){showMsg(d.msg||'保存失败');return}showMsg('已保存')});
}
function saveSettingsMultRanges(){saveMultRanges();}
function saveRedisConfig(){
  var addr=document.getElementById('cfgRedisAddr').value.trim();
  var pwd=document.getElementById('cfgRedisPassword').value;
  var payload={redis_addr:addr};
  if(pwd&&pwd!=='****')payload.redis_password=pwd;
  fetch('/api/config',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}).then(function(r){return r.json()}).then(function(d){
    if(!d.ok){showMsg('保存失败');return}
    var reconnPwd=(pwd&&pwd!=='****')?pwd:'';
    fetch('/api/redis/reconnect',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({addr:addr,password:reconnPwd})}).then(function(r){return r.json()}).then(function(r){
      if(r.ok)showMsg(r.message||'Redis已连接');else showMsg('连接失败: '+(r.error||'未知错误'));
      refreshRedisStatus();
    });
  });
}
function testRedisConn(){
  var addr=document.getElementById('cfgRedisAddr').value.trim();
  var pwd=document.getElementById('cfgRedisPassword').value;
  if(!addr){showMsg('请先填写Redis地址');return}
  var st=document.getElementById('redisStatus');if(st)st.textContent='测试中...';
  fetch('/api/redis/test',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({addr:addr,password:pwd})}).then(function(r){return r.json()}).then(function(d){
    if(d.ok)showMsg('连接测试成功');else showMsg('连接失败: '+(d.error||'未知错误'));
    refreshRedisStatus();
  });
}
function disconnectRedis(){
  fetch('/api/redis/reconnect',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({addr:'',password:''})}).then(function(r){return r.json()}).then(function(d){
    if(d.ok){showMsg('已断开Redis，回退到内存模式');document.getElementById('cfgRedisAddr').value='';document.getElementById('cfgRedisPassword').value='';fetch('/api/config',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({redis_addr:'',redis_password:''})})}
    refreshRedisStatus();
  });
}
function refreshRedisStatus(){
  fetch('/api/redis/status').then(function(r){return r.json()}).then(function(d){
    var st=document.getElementById('redisStatus');if(!st)return;
    if(d.enabled&&d.healthy){
      st.style.color='#53d47a';
      var info=['● 已连接'];
      if(d.addr)info.push(d.addr);
      if(d.version)info.push('v'+d.version);
      if(d.memory)info.push(d.memory);
      if(d.db_size!==undefined)info.push(d.db_size+' keys');
      if(d.clients)info.push(d.clients+' clients');
      st.textContent=info.join(' | ');
    }else if(d.enabled){st.style.color='#e94560';st.textContent='● 连接异常'+(d.addr?' ('+d.addr+')':'')}
    else{st.style.color='#a8a8b3';st.textContent='● 未连接'}
  });
}
function getCachePreviewLimit(){return parseInt(localStorage.getItem('cache_preview_limit'))||50}
function setCachePreviewLimit(v){var n=parseInt(v);if(n&&n>=10)localStorage.setItem('cache_preview_limit',n)}
function saveCacheConfig(){
  var enabled=document.getElementById('cfgCacheEnabled').checked;
  var ttl=parseInt(document.getElementById('cfgCacheTTL').value)||1440;
  var maxEntries=parseInt(document.getElementById('cfgCacheMaxEntries').value)||5000;
  var maxMem=parseInt(document.getElementById('cfgCacheMaxMem').value)||80;
  var maxDisk=parseInt(document.getElementById('cfgCacheMaxDisk').value)||85;
  var maxCPU=parseInt(document.getElementById('cfgCacheMaxCPU').value)||75;
  setCachePreviewLimit(document.getElementById('cfgCachePreviewLimit').value);
  var minLookups=parseInt(document.getElementById('cfgCacheMinLookups').value)||2;
  var sysPromptTruncate=parseInt(document.getElementById('cfgCacheSysPromptTruncate').value)||50;
  fetch('/api/config',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({response_cache_enabled:enabled?'true':'false',response_cache_ttl_minutes:ttl,response_cache_max_entries:maxEntries,response_cache_max_mem_percent:maxMem,response_cache_max_disk_percent:maxDisk,response_cache_max_cpu_percent:maxCPU,response_cache_min_lookups:minLookups,response_cache_sysprompt_truncate:sysPromptTruncate})}).then(function(r){return r.json()}).then(function(d){if(d.ok){showMsg('缓存配置已保存');loadCacheStatus();}else showMsg('保存失败')});
}

var cacheCurrentTab='pending';
var cacheCurrentPage=1;
var cachePageSize=20;
var cacheTotalPages=1;
var cacheTotalCount=0;
var cacheStatusInterval=null;

function loadCacheStatus(){
  fetch('/api/cache/stats',{credentials:'include'}).then(function(r){return r.json()}).then(function(d){
    var bar=document.getElementById('cacheStatusBar');
    if(!bar)return;
    var st=d.state||'normal';
    var total=d.total_entries||0;
    var active=d.active_entries||0;
    var pending=d.pending_entries||0;
    var maxE=d.max_entries||5000;
    var memPct=d.sys_mem_percent||0;
    var stateColor=st==='normal'?'#53d47a':st==='degraded'?'#f0c040':'#e94560';
    var stateLabel=st==='normal'?'normal':st==='degraded'?'degraded':'paused';
    bar.innerHTML='<span style="color:'+stateColor+'">状态：'+esc(stateLabel)+'</span> | 总条数：<strong style="color:#fff">'+total+'</strong>（已审核：'+active+' / 待审核：'+pending+'） / 上限：'+maxE+' | 内存：'+memPct+'%';
  }).catch(function(){});
}
function startCacheStatusRefresh(){
  if(cacheStatusInterval)clearInterval(cacheStatusInterval);
  cacheStatusInterval=setInterval(loadCacheStatus,30000);
}
function switchCacheTab(tab){
  cacheCurrentTab=tab;
  cacheCurrentPage=1;
  var tabs=['Pending','Approved','All','Blacklist'];
  tabs.forEach(function(t){
    var btn=document.getElementById('cacheTab'+t);
    if(btn)btn.className='btn-sm btn-mode'+(t.toLowerCase()===tab?' active':'');
  });
  var batchBar=document.getElementById('cacheBatchBar');
  var tableWrap=document.getElementById('cacheTableWrap');
  if(tab==='blacklist'){
    if(batchBar)batchBar.style.display='none';
    loadBlacklist();
  }else{
    if(batchBar)batchBar.style.display='flex';
    loadCacheEntries();
  }
}
function loadCacheEntries(){
  var statusParam=cacheCurrentTab;
  if(statusParam==='approved')statusParam='active';
  fetch('/api/cache/entries?status='+statusParam+'&page='+cacheCurrentPage+'&size='+cachePageSize,{credentials:'include'}).then(function(r){return r.json()}).then(function(d){
    var entries=d.entries||[];
    cacheTotalCount=d.total||0;
    cacheTotalPages=Math.max(1,Math.ceil(cacheTotalCount/cachePageSize));
    renderCacheEntries(entries);
    updateCachePager();
  }).catch(function(){});
}
function renderCacheEntries(entries){
  if(!entries.length){
    vm.cacheEntryData = [];
    return;
  }
  var groups={};
  var groupOrder=[];
  entries.forEach(function(e){
    var gid=e.content_hash||e.key;
    if(!groups[gid]){groups[gid]=[];groupOrder.push(gid);}
    groups[gid].push(e);
  });
  var rows=[];
  groupOrder.forEach(function(gid){
    var group=groups[gid];
    var first=group[0];
    var question=first.last_user_msg||'(无用户消息)';
    var questionShort=question.length>200?question.substring(0,200)+'...':question;
    var allKeys=group.map(function(e){return e.key}).join(',');
    var hasPending=group.some(function(e){return e.status==='pending'});
    // Group header row
    rows.push({
      _isGroup: true,
      _gid: gid,
      _question: questionShort,
      _count: group.length,
      _expanded: false,
      _hasPending: hasPending,
      _allKeys: allKeys
    });
    // Response rows
    group.forEach(function(e){
      var preview = (e.response_text||'').substring(0, getCachePreviewLimit()||200);
      if(!preview) preview = '(无预览)';
      rows.push(Object.assign({}, e, {
        _isGroup: false,
        _gid: gid,
        _preview: preview
      }));
    });
  });
  vm.cacheEntryData = rows;
}
function bindCacheEntryButtons(){
  var btns=document.querySelectorAll('#cacheEntryList button[data-action]');
  btns.forEach(function(btn){
    btn.addEventListener('click',function(){
      var action=this.getAttribute('data-action');
      var key=this.getAttribute('data-key');
      if(action==='approve')approveCacheEntry(key);
      else if(action==='delete')deleteCacheEntry(key);
      else if(action==='detail')showCacheDetail(key);
    });
  });
}
function bindCacheGroupButtons(){
  var groupHeaders=document.querySelectorAll('.cache-group-header');
  groupHeaders.forEach(function(tr){
    tr.addEventListener('click',function(ev){
      if(ev.target.closest('.actions'))return;
      var gid=this.getAttribute('data-gid');
      toggleCacheGroup(gid);
    });
  });
  var toggleSpans=document.querySelectorAll('.cache-group-toggle');
  toggleSpans.forEach(function(span){
    span.addEventListener('click',function(ev){
      ev.stopPropagation();
      var gid=this.getAttribute('data-gid');
      toggleCacheGroup(gid);
    });
  });
  var groupApproveBtns=document.querySelectorAll('button[data-action="group-approve"]');
  groupApproveBtns.forEach(function(btn){
    btn.addEventListener('click',function(ev){
      ev.stopPropagation();
      var keys=this.getAttribute('data-group-keys').split(',');
      batchApproveKeys(keys);
    });
  });
  var groupDeleteBtns=document.querySelectorAll('button[data-action="group-delete"]');
  groupDeleteBtns.forEach(function(btn){
    btn.addEventListener('click',function(ev){
      ev.stopPropagation();
      var keys=this.getAttribute('data-group-keys').split(',');
      batchDeleteKeys(keys);
    });
  });
}
function toggleCacheGroup(gid){
  var rows=document.querySelectorAll('.cache-response-row[data-gid="'+gid+'"]');
  var arrow=document.querySelector('.cache-group-arrow[data-gid="'+gid+'"]');
  var showing=false;
  rows.forEach(function(r){
    if(r.style.display==='none'){r.style.display='';showing=true;}
    else{r.style.display='none';}
  });
  if(arrow)arrow.innerHTML=showing?'&#9660;':'&#9654;';
  // Load response previews for expanded rows
  if(showing){
    rows.forEach(function(r){
      var preview=r.querySelector('.cache-response-preview');
      if(preview&&preview.textContent==='加载中...'){
        var key=preview.getAttribute('data-key');
        loadResponsePreview(key,preview);
      }
    });
  }
}
function loadResponsePreview(key,el){
  fetch('/api/cache/entry?key='+encodeURIComponent(key),{credentials:'include'}).then(function(r){return r.json()}).then(function(d){
    var p=d.preview||{};
    var text=p.response_text||p.body_preview||'(无文本内容)';
    var limit=getCachePreviewLimit();
    if(text.length>limit)text=text.substring(0,limit)+'...';
    el.textContent=text;
    el.addEventListener('click',function(){
      showCacheDetail(key);
    });
  }).catch(function(){el.textContent='加载失败';});
}
function batchApproveKeys(keys){
  fetch('/api/cache/batch-approve',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({keys:keys})}).then(function(r){return r.json()}).then(function(d){
    if(d.ok){showMsg('批量审核通过 '+keys.length+' 条');loadCacheEntries();loadCacheStatus();}else showMsg(d.msg||'操作失败');
  });
}
function batchDeleteKeys(keys){
  if(!confirm('确定删除该组 '+keys.length+' 条缓存？'))return;
  fetch('/api/cache/batch-delete',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({keys:keys})}).then(function(r){return r.json()}).then(function(d){
    if(d.ok){showMsg('已删除 '+keys.length+' 条');loadCacheEntries();loadCacheStatus();}else showMsg(d.msg||'删除失败');
  });
}
function batchApproveCacheKeys(allKeys){batchApproveKeys(allKeys.split(','))}
function batchDeleteCacheKeys(allKeys){batchDeleteKeys(allKeys.split(','))}
function approveCacheEntry(key){
  fetch('/api/cache/approve',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:key})}).then(function(r){return r.json()}).then(function(d){
    if(d.ok){showMsg('已审核通过');loadCacheEntries();loadCacheStatus();}else showMsg(d.msg||'操作失败');
  });
}
function deleteCacheEntry(key){
  if(!confirm('确定删除该缓存条目？'))return;
  fetch('/api/cache/entry',{method:'DELETE',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:key})}).then(function(r){return r.json()}).then(function(d){
    if(d.ok){showMsg('已删除');loadCacheEntries();loadCacheStatus();}else showMsg(d.msg||'删除失败');
  });
}
function toggleCacheSelectAll(checked){
  var cbs=document.querySelectorAll('.cache-cb');
  cbs.forEach(function(cb){cb.checked=checked;});
  updateCacheSelectedCount();
}
function updateCacheSelectedCount(){
  var cbs=document.querySelectorAll('.cache-cb:checked');
  var span=document.getElementById('cacheSelectedCount');
  if(span)span.textContent=cbs.length?'已选择 '+cbs.length+' 条':'';
}
function getCheckedCacheKeys(){
  var cbs=document.querySelectorAll('.cache-cb:checked');
  var keys=[];
  cbs.forEach(function(cb){keys.push(cb.value);});
  return keys;
}
function batchApproveCache(){
  var keys=getCheckedCacheKeys();
  if(!keys.length){showMsg('请先选择条目');return;}
  fetch('/api/cache/batch-approve',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({keys:keys})}).then(function(r){return r.json()}).then(function(d){
    if(d.ok){showMsg('批量审核通过 '+keys.length+' 条');loadCacheEntries();loadCacheStatus();}else showMsg(d.msg||'操作失败');
  });
}
function batchDeleteCache(){
  var keys=getCheckedCacheKeys();
  if(!keys.length){showMsg('请先选择条目');return;}
  if(!confirm('确定删除选中的 '+keys.length+' 条缓存？'))return;
  fetch('/api/cache/batch-delete',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({keys:keys})}).then(function(r){return r.json()}).then(function(d){
    if(d.ok){showMsg('已删除 '+keys.length+' 条');loadCacheEntries();loadCacheStatus();}else showMsg(d.msg||'删除失败');
  });
}
function updateCachePager(){
  var pager=document.getElementById('cachePager');
  var info=document.getElementById('cachePageInfo');
  if(!pager)return;
  if(cacheTotalPages<=1){pager.style.display='none';return;}
  pager.style.display='block';
  if(info)info.textContent='第 '+cacheCurrentPage+' / '+cacheTotalPages+' 页 (共 '+cacheTotalCount+' 条)';
}
function cacheGoPage(p){
  if(p<1)p=1;
  if(p>cacheTotalPages)p=cacheTotalPages;
  cacheCurrentPage=p;
  loadCacheEntries();
}
function loadBlacklist(){
  fetch('/api/cache/blacklist',{credentials:'include'}).then(function(r){return r.json()}).then(function(d){
    var entries=d.entries||[];
    vm.cacheEntryData = entries.map(function(e){
      var msg=e.user_message||e.last_user_msg||'';
      if(msg.length>80)msg=msg.substring(0,80)+'...';
      return {
        _isGroup: true,
        _gid: e.content_hash||'',
        _question: msg,
        _count: 0,
        _expanded: false,
        _hasPending: false,
        _allKeys: '',
        _isBlacklist: true,
        content_hash: e.content_hash
      };
    });
  }).catch(function(){});
}
function removeFromBlacklist(hash){
  fetch('/api/cache/blacklist',{method:'DELETE',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({hash:hash})}).then(function(r){return r.json()}).then(function(d){
    if(d.ok){showMsg('已从黑名单移除');loadBlacklist();}else showMsg(d.msg||'操作失败');
  });
}
function showCacheDetail(key){
  fetch('/api/cache/entry?key='+encodeURIComponent(key),{credentials:'include'}).then(function(r){return r.json()}).then(function(d){
    if(!d.entry){showMsg('获取详情失败');return;}
    var e=d.entry;
    var p=d.preview||{};
    document.getElementById('cacheDetailModel').textContent=e.upstream_name||p.upstream_name||'-';
    document.getElementById('cacheDetailUpstream').textContent=e.model||p.model||'-';
    document.getElementById('cacheDetailTime').textContent=(e.cached_at||p.cached_at)?new Date(e.cached_at||p.cached_at).toLocaleString():'-';
    document.getElementById('cacheDetailHits').textContent=e.hits||0;
    document.getElementById('cacheDetailUserMsg').textContent=e.last_user_msg||p.last_user_msg||'(无)';
    var limit=getCachePreviewLimit();
    var resp=p.response_text||p.body_preview||'(无文本内容)';
    if(resp.length>limit)resp=resp.substring(0,limit)+'...';
    document.getElementById('cacheDetailResponse').textContent=resp;
    document.getElementById('cacheDetailKey').value=key;
    vm.dialogs.cacheDetail=true;
  }).catch(function(){showMsg('获取详情失败');});
}
function closeCacheDetailModal(){
  vm.dialogs.cacheDetail=false;
}
function deleteCacheEntryFromDetail(){
  var key=document.getElementById('cacheDetailKey').value;
  if(!key)return;
  if(!confirm('确定删除该缓存条目？'))return;
  fetch('/api/cache/entry',{method:'DELETE',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:key})}).then(function(r){return r.json()}).then(function(d){
    if(d.ok){closeCacheDetailModal();showMsg('已删除');loadCacheEntries();loadCacheStatus();}else showMsg(d.msg||'删除失败');
  });
}
startCacheStatusRefresh();

var rateLimitRules=[];
function loadRateLimitRules(){
  fetch('/api/config').then(function(r){return r.json()}).then(function(d){
    var c=d.config||{};
    var val=c.rate_limit_rules||'[]';
    try{rateLimitRules=JSON.parse(val)}catch(e){rateLimitRules=[]}
    renderRateLimitRules();
  });
  fillRateLimitModelSelect();
}
function fillRateLimitModelSelect(){
  var sel=document.getElementById('rlModel');
  if(!sel)return;
  var cur=sel.value;
  sel.innerHTML='<option value="">选择模型</option>';
  extModelsCache.forEach(function(m){
    if(!m.enabled)return;
    var opt=document.createElement('option');
    opt.value=m.name;
    opt.textContent=m.name;
    sel.appendChild(opt);
  });
  sel.value=cur;
}
function renderRateLimitRules(){
  vm.rateLimitData = rateLimitRules.map(function(r,i){
    var trStr=r.time_ranges&&r.time_ranges.length>0?r.time_ranges.map(function(t){return t.start+'-'+t.end}).join('; '):'全天';
    return Object.assign({}, r, {
      _idx: i,
      _timeRangeDisplay: trStr
    });
  });
}
function addRateLimitRule(){
  var model=document.getElementById('rlModel').value;
  var tps=parseInt(document.getElementById('rlTokens').value)||5;
  if(!model){alert('请选择模型');return}
  var rule={model:model,tokens_per_sec:tps,time_ranges:[]};
  var ts=document.getElementById('rlTimeStart').value;
  var te=document.getElementById('rlTimeEnd').value;
  if(ts&&te){
    rule.time_ranges=[{start:ts,end:te,days:[]}];
  }
  rateLimitRules.push(rule);
  saveRateLimitRules();
  document.getElementById('rlModel').value='';
  document.getElementById('rlTimeStart').value='';
  document.getElementById('rlTimeEnd').value='';
  document.getElementById('rlTimeEnd').disabled=true;
}
function initRateLimitTimeSelects(){
  var selS=document.getElementById('rlTimeStart');
  var selE=document.getElementById('rlTimeEnd');
  for(var h=0;h<24;h++){
    var v=(h<10?'0':'')+h+':00';
    var opt1=document.createElement('option');opt1.value=v;opt1.textContent=v;selS.appendChild(opt1);
    var opt2=document.createElement('option');opt2.value=v;opt2.textContent=v;selE.appendChild(opt2);
  }
  selS.addEventListener('change',function(){
    if(selS.value){
      selE.disabled=false;
    }else{
      selE.value='';selE.disabled=true;
    }
  });
}
function delRateLimitRule(idx){
  rateLimitRules.splice(idx,1);
  saveRateLimitRules();
}
function saveRateLimitRules(){
  fetch('/api/config',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rate_limit_rules:JSON.stringify(rateLimitRules)})}).then(function(r){return r.json()}).then(function(d){if(d.ok){showMsg('限速规则已保存');renderRateLimitRules()}else showMsg('保存失败')});
}

function renderTrendChart(){
  if(!trendData||!trendData.labels)return;
  var labels=trendData.labels;
  var datasets=[];
  if(trendDimension==='tokens'){
    var promptTotal=(trendData.prompt_total||[]).map(function(v,i){return v});
    var completionTotal=(trendData.completion_total||[]).map(function(v,i){return v});
    datasets.push({label:'输入 Token',data:promptTotal,borderColor:'#f59e0b',backgroundColor:'rgba(245,158,11,0.1)',fill:true,tension:0.3,pointRadius:3});
    datasets.push({label:'输出 Token',data:completionTotal,borderColor:'#10b981',backgroundColor:'rgba(16,185,129,0.1)',fill:true,tension:0.3,pointRadius:3});
    if(trendSelToken){
      var promptTrend=trendData.prompt_trend||{};
      var completionTrend=trendData.completion_trend||{};
      if(promptTrend[trendSelToken]){
        var pData=promptTrend[trendSelToken].map(function(v,i){return v});
        datasets.push({label:getTrendTokenName(trendSelToken)+' 输入',data:pData,borderColor:'#38bdf8',backgroundColor:'transparent',fill:false,tension:0.3,pointRadius:3});
      }
      if(completionTrend[trendSelToken]){
        var cData=completionTrend[trendSelToken].map(function(v,i){return v});
        datasets.push({label:getTrendTokenName(trendSelToken)+' 输出',data:cData,borderColor:'#a78bfa',backgroundColor:'transparent',fill:false,tension:0.3,pointRadius:3});
      }
    }
  }else{
    var totalSrc=rankViewMode==='success'?trendData.success_total:rankViewMode==='fail'?trendData.fail_total:trendData.total;
    var totalLabel=rankViewMode==='success'?'成功调用':rankViewMode==='fail'?'失败调用':'总调用量';
    var totalData=(totalSrc||trendData.total).map(function(v,i){return applyMultiplier(v,i)});
    datasets.push({label:totalLabel,data:totalData,borderColor:'#e94560',backgroundColor:'rgba(233,69,96,0.1)',fill:true,tension:0.3,pointRadius:3});
    if(trendSelToken){
      var trendSrc=rankViewMode==='success'?(trendData.success_trend||trendData.trend):rankViewMode==='fail'?(trendData.fail_trend||trendData.trend):trendData.trend;
      if(trendSrc[trendSelToken]){
        var data=trendSrc[trendSelToken].map(function(v,i){return applyMultiplier(v,i)});
        datasets.push({label:getTrendTokenName(trendSelToken),data:data,borderColor:'#38bdf8',backgroundColor:'rgba(56,189,248,0.1)',fill:false,tension:0.3,pointRadius:3});
      }
    }
  }
  var ctx=document.getElementById('trendChart').getContext('2d');
  if(trendChart)trendChart.destroy();
  trendChart=new Chart(ctx,{type:'line',data:{labels:labels,datasets:datasets},options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{legend:{labels:{color:'rgba(255,255,255,.5)',font:{size:11}}}},scales:{x:{ticks:{color:'rgba(255,255,255,.3)',maxRotation:45,font:{size:10}},grid:{color:'rgba(255,255,255,.04)'}},y:{ticks:{color:'rgba(255,255,255,.3)'},grid:{color:'rgba(255,255,255,.04)'},beginAtZero:true}}}});
}
function renderRankingChart(){
  if(!trendData||!trendData.ranking)return;
  var labels=trendData.labels;
  var datasets=[];
  trendData.ranking.forEach(function(r,i){
    if(trendDimension==='tokens'){
      var srcData=rankViewMode==='success'?r.success_data:rankViewMode==='fail'?r.fail_data:r.data;
      var data=(srcData||r.data).map(function(v,si){return applyMultiplier(v,si)});
      var promptT=r.prompt_total||0;
      var completionT=r.completion_total||0;
      datasets.push({label:(i+1)+'. '+r.display+' (输入:'+formatTokenCount(promptT)+' 输出:'+formatTokenCount(completionT)+')',data:data,borderColor:trendColors[i%trendColors.length],backgroundColor:'transparent',tension:0.3,pointRadius:2,borderWidth:2,token_id:r.token_id});
    }else{
      var srcData,srcTotal,label;
      if(rankViewMode==='success'){
        srcData=r.success_data;srcTotal=r.success_total;label='成功';
      } else if(rankViewMode==='fail'){
        srcData=r.fail_data;srcTotal=r.fail_total;label='失败';
      } else {
        srcData=r.data;srcTotal=r.total;label='总';
      }
      var data=(srcData||r.data).map(function(v,si){return applyMultiplier(v,si)});
      var displayTotal=data.reduce(function(a,b){return a+b},0);
      datasets.push({label:(i+1)+'. '+r.display+' ('+label+displayTotal+')',data:data,borderColor:trendColors[i%trendColors.length],backgroundColor:'transparent',tension:0.3,pointRadius:2,borderWidth:2,token_id:r.token_id});
    }
  });
  var ctx=document.getElementById('rankingChart').getContext('2d');
  if(rankingChart)rankingChart.destroy();
  rankingChart=new Chart(ctx,{type:'line',data:{labels:labels,datasets:datasets},options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'nearest',intersect:true},onClick:function(evt,elements){if(elements.length>0){var dsIdx=elements[0].datasetIndex;var ds=rankingChart.data.datasets[dsIdx];var tid=ds.token_id;if(tid){var token=trendData.tokens.find(function(x){return x.id===tid});if(token){showTokenCardModal(token)}}}},plugins:{tooltip:{mode:'nearest',intersect:true,callbacks:{afterBody:function(ctx){var ds=ctx[0];var tid=ds.dataset.token_id;if(tid){var token=trendData.tokens.find(function(x){return x.id===tid});if(token)return'卡号: '+token.token.substring(0,20)+'...'}return''}}},legend:{labels:{color:'rgba(255,255,255,.5)',font:{size:11}}}},scales:{x:{ticks:{color:'rgba(255,255,255,.3)',maxRotation:45,font:{size:10}},grid:{color:'rgba(255,255,255,.04)'}},y:{ticks:{color:'rgba(255,255,255,.3)'},grid:{color:'rgba(255,255,255,.04)'},beginAtZero:true}}}});
}
function setURTopN(n){
  urTopN=n;
  ['btnURT5','btnURT10','btnURT15'].forEach(function(id){
    var el=document.getElementById(id);
    if(el) el.classList.toggle('active',id==='btnURT'+n);
  });
  loadUpstreamRanking();
}
function setURMode(mode){
  urMode=mode;
  document.getElementById('btnURSuccess').className='btn-sm btn-mode'+(mode==='success'?' active':'');
  document.getElementById('btnURFail').className='btn-sm btn-mode'+(mode==='fail'?' active':'');
  if(urData) renderUpstreamRanking(urData);
}
function loadUpstreamRanking(){
  var url='/api/upstream-trend?view='+trendView+'&top_n='+urTopN;
  if(trendDimension==='tokens') url+='&dimension=tokens';
  if(trendView==='day'&&trendEndTime) url+='&end_time='+encodeURIComponent(trendEndTime);
  if(urModel) url+='&model='+encodeURIComponent(urModel);
  if(urUpstream) url+='&upstream_id='+encodeURIComponent(urUpstream);
  fetch(url,{credentials:'include'}).then(function(r){if(!r.ok)return null;return r.json()})
  .then(function(d){if(!d||!d.ranking)return;urData=d;if(d.models)urModels=d.models;if(d.upstreams)urUpstreams=d.upstreams;fillURModelDrop();fillURUpstreamDrop();renderUpstreamRanking(d);var urSec=document.getElementById('upstreamRankingSection');if(urSec&&d.ranking.length>0)urSec.style.display='block'}).catch(function(){});
}
function renderUpstreamRanking(d){
  var ctx=document.getElementById('upstreamRankingChart');
  if(!ctx) return;
  ctx=ctx.getContext('2d');
  if(urChart){urChart.destroy();urChart=null;}
  var datasets=[];
  if(!d||!d.ranking) return;
  if(trendDimension==='tokens'){
    d.ranking.forEach(function(entry,i){
      var promptData=(entry.prompt_data||[]).map(function(v,si){return applyMultiplier(v,si)});
      var completionData=(entry.completion_data||[]).map(function(v,si){return applyMultiplier(v,si)});
      var promptTotal=entry.prompt_total||0;
      var completionTotal=entry.completion_total||0;
      var label=(i+1)+'. '+entry.display+' (输入:'+formatTokenCount(promptTotal)+' 输出:'+formatTokenCount(completionTotal)+')';
      datasets.push({
        label:label+' 输入',
        data:promptData,
        backgroundColor:'rgba(245,158,11,0.6)',
        borderColor:'#f59e0b',
        borderWidth:1
      });
      datasets.push({
        label:label+' 输出',
        data:completionData,
        backgroundColor:'rgba(16,185,129,0.6)',
        borderColor:'#10b981',
        borderWidth:1
      });
    });
    urChart=new Chart(ctx,{
      type:'bar',
      data:{labels:d.labels,datasets:datasets},
      options:{
        responsive:true,
        maintainAspectRatio:false,
        interaction:{mode:'index',intersect:false},
        plugins:{
          tooltip:{mode:'index',intersect:false},
          legend:{labels:{color:'rgba(255,255,255,.5)',font:{size:11}}}
        },
        scales:{
          x:{stacked:true,ticks:{color:'rgba(255,255,255,.3)',maxRotation:45,font:{size:10}},grid:{color:'rgba(255,255,255,.04)'}},
          y:{stacked:true,beginAtZero:true,ticks:{color:'rgba(255,255,255,.3)'},grid:{color:'rgba(255,255,255,.04)'}}
        }
      }
    });
  }else{
    var isFail=urMode==='fail';
    d.ranking.forEach(function(entry,i){
      var c=trendColors[i%trendColors.length];
      var total=isFail?entry.fail_total:entry.success_total;
      var data=(isFail?entry.fail_data:entry.success_data).map(function(v,si){return applyMultiplier(v,si)});
      var displayTotal=data.reduce(function(a,b){return a+b},0);
      datasets.push({
        label:(i+1)+'. '+entry.display+' ('+displayTotal+')',
        data:data,
        borderColor:c,
        backgroundColor:'transparent',
        borderWidth:2,
        pointRadius:2,
        tension:0.3
      });
    });
    urChart=new Chart(ctx,{
      type:'line',
      data:{labels:d.labels,datasets:datasets},
      options:{
        responsive:true,
        maintainAspectRatio:false,
        interaction:{mode:'nearest',intersect:true},
        plugins:{
          tooltip:{mode:'nearest',intersect:true},
          legend:{labels:{color:'rgba(255,255,255,.5)',font:{size:11}}}
        },
        scales:{
          x:{ticks:{color:'rgba(255,255,255,.3)',maxRotation:45,font:{size:10}},grid:{color:'rgba(255,255,255,.04)'}},
          y:{beginAtZero:true,ticks:{color:'rgba(255,255,255,.3)'},grid:{color:'rgba(255,255,255,.04)'}}
        }
      }
    });
  }
}
function onURModelChange(m){
  urModel=m;
  document.getElementById('urModelSearch').value=m||'全部模型';
  document.getElementById('urModelDrop').style.display='none';
  loadUpstreamRanking();
}
function showURModelDrop(){
  var drop=document.getElementById('urModelDrop');
  var h='<div style="padding:4px 8px;cursor:pointer;color:#eee;font-size:13px" onmousedown="onURModelChange(\'\')">全部模型</div>';
  var search=(document.getElementById('urModelSearch').value||'').toLowerCase();
  if(search==='全部模型')search='';
  urModels.forEach(function(m){
    if(search&&m.toLowerCase().indexOf(search)===-1)return;
    h+='<div style="padding:4px 8px;cursor:pointer;color:#ccc;font-size:13px" onmousedown="onURModelChange(\''+m.replace(/'/g,"\\'")+'\')">'+m+'</div>';
  });
  drop.innerHTML=h;
  drop.style.display='block';
  if(urModelDropHandler)document.removeEventListener('mousedown',urModelDropHandler);
  urModelDropHandler=function(e){
    var inp=document.getElementById('urModelSearch');
    if(drop&&inp&&e.target!==inp&&!drop.contains(e.target)){drop.style.display='none';document.removeEventListener('mousedown',urModelDropHandler);urModelDropHandler=null;}
  };
  setTimeout(function(){document.addEventListener('mousedown',urModelDropHandler)},10);
}
function filterURModelList(){
  showURModelDrop();
}
function fillURModelDrop(){
  var s=document.getElementById('urModelSearch');
  if(!s)return;
  if(!urModel)s.value='全部模型';
}
function fillURUpstreamDrop(){
  if(!urUpstreams||urUpstreams.length===0)return;
  var d=document.getElementById('urUpstreamDrop');
  if(!d)return;
  if(d.getAttribute('data-filled')==='1')return;
  d.setAttribute('data-filled','1');
}
function filterURUpstreamList(){
  var kw=(document.getElementById('urUpstreamSearch').value||'').toLowerCase();
  var d=document.getElementById('urUpstreamDrop');
  var html='<div style="padding:6px 12px;color:#ddd;cursor:pointer;font-size:13px" onmouseenter="this.style.background=\'#1a4a8a\'" onmouseleave="this.style.background=\'transparent\'" onmousedown="selectURUpstream(\'\')">全部渠道</div>';
  urUpstreams.forEach(function(u){
    if(kw&&u.name.toLowerCase().indexOf(kw)<0)return;
    var sel=u.id===urUpstream?' style="background:#1a4a8a"':'';
    html+='<div'+sel+' style="padding:6px 12px;color:#ddd;cursor:pointer;font-size:13px" onmouseenter="this.style.background=\'#1a4a8a\'" onmouseleave="this.style.background=\''+(sel?'#1a4a8a':'transparent')+'\'" onmousedown="selectURUpstream(\''+u.id+'\')">'+esc(u.name)+'</div>';
  });
  d.innerHTML=html;
  d.style.display='block';
  if(urUpstreamDropHandler)document.removeEventListener('mousedown',urUpstreamDropHandler);
  urUpstreamDropHandler=function(e){
    var inp=document.getElementById('urUpstreamSearch');
    if(d&&inp&&e.target!==inp&&!d.contains(e.target)){d.style.display='none';document.removeEventListener('mousedown',urUpstreamDropHandler);urUpstreamDropHandler=null;}
  };
  setTimeout(function(){document.addEventListener('mousedown',urUpstreamDropHandler)},10);
}
function showURUpstreamDrop(){
  filterURUpstreamList();
}
function selectURUpstream(id){
  urUpstream=id;
  var name='全部渠道';
  if(id){var u=urUpstreams.find(function(x){return x.id===id});if(u)name=u.name}
  document.getElementById('urUpstreamSearch').value=id?name:'';
  document.getElementById('urUpstreamDrop').style.display='none';
  loadUpstreamRanking();
}
function showTokenCardModal(token){
  var h='<h2 style="font-size:16px;margin-bottom:12px">Token详情</h2>';
  h+='<div style="background:#0f3460;padding:12px;border-radius:8px;margin-bottom:8px">';
  h+='<div style="color:#a8a8b3;font-size:12px;margin-bottom:4px">备注</div>';
  h+='<div style="color:#fff;font-size:14px">'+esc(token.remark||'无')+'</div>';
  h+='</div>';
  h+='<div style="background:#0f3460;padding:12px;border-radius:8px;margin-bottom:8px">';
  h+='<div style="color:#a8a8b3;font-size:12px;margin-bottom:4px">卡号 (点击复制)</div>';
  h+='<div style="color:#a78bfa;font-family:monospace;font-size:13px;word-break:break-all;cursor:pointer" onclick="copyToClipboard(this.textContent)" title="点击复制">'+esc(token.token)+'</div>';
  h+='</div>';
  h+='<div style="background:#0f3460;padding:12px;border-radius:8px">';
  h+='<div style="color:#a8a8b3;font-size:12px;margin-bottom:4px">Token ID</div>';
  h+='<div style="color:#53d47a;font-family:monospace;font-size:12px">'+esc(token.id)+'</div>';
  h+='</div>';
  showInfoModal(h);
}
function copyToClipboard(text){
  if(navigator.clipboard){navigator.clipboard.writeText(text).then(function(){showMsg('已复制到剪贴板')}).catch(function(){fallbackCopy(text)})}
  else{fallbackCopy(text)}
}
function toggleTokenEnabled(id,setEn){
  var t=currentTokenList.find(function(x){return x.id===id});
  if(!t){var allTokens=[];
    fetch('/api/tokens?page=1&page_size=9999').then(function(r){return r.json()}).then(function(d){
      allTokens=d.tokens||[];var ft=allTokens.find(function(x){return x.id===id});
      if(ft)doToggleTokenEnabled(ft,setEn);
    });
    return;
  }
  doToggleTokenEnabled(t,setEn);
}
function doToggleTokenEnabled(t,setEn){
  fetch('/api/tokens',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:t.id,token:t.token,user_id:t.user_id,remark:t.remark,expires_at:t.expires_at,strategy_override:t.strategy_override,expires_after_days:t.expires_after_days,call_limit:t.call_limit,enabled:setEn,model_ids:t.model_ids,card_type:t.card_type})})
  .then(function(r){return r.json()}).then(function(d){if(d.ok)loadTokens();else alert(d.msg||'操作失败')});
}
function fallbackCopy(text){
  var ta=document.createElement('textarea');ta.value=text;ta.style.position='fixed';ta.style.left='-9999px';document.body.appendChild(ta);ta.select();try{document.execCommand('copy');showMsg('已复制到剪贴板')}catch(e){showMsg('复制失败，请手动复制')}document.body.removeChild(ta);
}

function getTrendTokenName(tid){
  if(!trendData||!trendData.tokens)return tid;
  var t=trendData.tokens.find(function(x){return x.id===tid});
  var tk=t?t.token:'';
  var label=tk.length>16?(tk.substring(0,8)+'...'+tk.substring(tk.length-4)):tk;
  if(t&&t.remark)label+='('+t.remark+')';
  return t?label:tid;
}

// Populate trend hour options
(function(){
  var sel=document.getElementById('trendHour');
  if(!sel)return;
  for(var h=0;h<24;h++){
    var o=document.createElement('option');
    o.value=h;
    o.textContent=(h<10?'0':'')+h+':00';
    sel.appendChild(o);
  }
})();

function toggleUpstream(id,setEn){var u=upstreamsCache.find(function(x){return x.id===id});if(!u)return;fetch('/api/upstreams',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:id,name:u.name,base_url:u.base_url,api_key:u.api_key,model:u.model,weight:u.weight,priority:u.priority,enabled:setEn,api_format:u.api_format||'auto',base_url_openai:u.base_url_openai||'',max_concurrency:u.max_concurrency||10,retry_count:u.retry_count||0,retry_interval:u.retry_interval||0,retry_on_429:u.retry_on_429||0,retry_on_429_base:u.retry_on_429_base||0,custom_headers:u.custom_headers||''})}).then(function(r){return r.json()}).then(function(d){if(d.ok)loadUpstreams();else alert(d.msg||'操作失败')})}
function safeParse(v){if(typeof v==='string'){try{return JSON.parse(v)}catch(e){return v}}return v}
function toggleRule(id,setEn){fetch('/api/auto-rules').then(function(r){return r.json()}).then(function(d){var rule=(d.rules||[]).find(function(x){return x.id===id});if(!rule)return;fetch('/api/auto-rules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:id,name:rule.name,enabled:setEn,threshold:rule.threshold,actions:safeParse(rule.actions)})}).then(function(r2){return r2.json()}).then(function(d2){if(d2.ok)loadRules();else alert(d2.msg||'操作失败')})})}
function toggleExtModel(id,setEn){fetch('/api/external-models').then(function(r){return r.json()}).then(function(d){var m=(d.models||[]).find(function(x){return x.id===id});if(!m)return;fetch('/api/external-models',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:id,name:m.name,enabled:setEn,strategy:m.strategy||'inherit',upstream_bindings:safeParse(m.upstream_bindings),group_bindings:m.group_bindings||'[]',is_public:m.is_public!==false,max_concurrency:m.max_concurrency||10})}).then(function(r2){return r2.json()}).then(function(d2){if(d2.ok)loadExtModels();else alert(d2.msg||'操作失败')})})}
function toggleExtModelPublic(id,setPub){fetch('/api/external-models').then(function(r){return r.json()}).then(function(d){var m=(d.models||[]).find(function(x){return x.id===id});if(!m)return;fetch('/api/external-models',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:id,name:m.name,enabled:m.enabled,strategy:m.strategy||'inherit',upstream_bindings:safeParse(m.upstream_bindings),group_bindings:m.group_bindings||'[]',is_public:setPub,max_concurrency:m.max_concurrency||10})}).then(function(r2){return r2.json()}).then(function(d2){if(d2.ok)loadExtModels();else alert(d2.msg||'操作失败')})})}


var ipAlertSSE=null;
var ipAlertReconnectTimer=null;
function startMultiIPAlerts(){
  if(ipAlertSSE)return;
  ipAlertSSE=new EventSource('/api/ip-alerts/stream');
  ipAlertSSE.addEventListener('alert',function(e){
    var badge=document.getElementById('ipAlertBadge');
    if(!badge)return;
    var count=(parseInt(badge.textContent)||0)+1;
    badge.textContent=count;
    badge.style.display='';
    badge.title='检测到'+count+'个Token多IP调用告警，点击查看';
  });
  ipAlertSSE.onerror=function(){
    ipAlertSSE.close();
    ipAlertSSE=null;
    if(ipAlertReconnectTimer)clearTimeout(ipAlertReconnectTimer);
    ipAlertReconnectTimer=setTimeout(startMultiIPAlerts,5000);
  };
}
function stopMultiIPAlerts(){
  if(ipAlertSSE){ipAlertSSE.close();ipAlertSSE=null}
  if(ipAlertReconnectTimer){clearTimeout(ipAlertReconnectTimer);ipAlertReconnectTimer=null}
  var badge=document.getElementById('ipAlertBadge');
  if(badge)badge.style.display='none';
}
function loadMultiIPThreshold(){
  fetch('/api/ip-alerts/config').then(function(r){return r.json()}).then(function(d){
    var threshold=d.threshold||0;
    document.getElementById('cfgMultiIPThreshold').value=threshold||'';
    if(threshold>0){
      fetch('/api/ip-alerts').then(function(r2){return r2.json()}).then(function(d2){
        var alerts=d2.alerts||[];
        var badge=document.getElementById('ipAlertBadge');
        if(badge&&alerts.length>0){
          badge.textContent=alerts.length;
          badge.style.display='';
          badge.title='检测到'+alerts.length+'个Token多IP调用告警，点击查看';
        }
      });
      startMultiIPAlerts();
    }else{
      stopMultiIPAlerts();
    }
  });
}
function showIPAlertModal(){
  fetch('/api/ip-alerts').then(function(r){return r.json()}).then(function(d){
    var alerts=d.alerts||[];
    if(alerts.length===0){showMsg('暂无异常IP告警');return}
    var h='<h2 style="font-size:16px;margin-bottom:12px">多IP调用告警</h2>';
    h+='<div style="max-height:400px;overflow-y:auto">';
    alerts.forEach(function(a){
      h+='<div style="background:#0f3460;padding:10px;border-radius:6px;margin-bottom:8px">';
      h+='<div style="color:#e94560;font-weight:600">Token: '+esc(a.token||a.token_id)+'</div>';
      if(a.remark)h+='<div style="color:#a8a8b3;font-size:12px">备注: '+esc(a.remark)+'</div>';
      h+='<div style="color:#f0c040;font-size:12px">IP数量: '+a.ip_count+' | 时段: '+esc(a.minute)+'</div>';
      h+='<div style="color:#53d47a;font-size:11px;font-family:monospace;word-break:break-all">IP列表: '+(a.ips?a.ips.join(', '):'')+'</div>';
      h+='</div>';
    });
    h+='</div>';
    h+='<div style="margin-top:12px;text-align:right"><button class="btn-sm" onclick="clearIPAlerts()" style="background:rgba(233,69,96,.15);color:#e94560">清除告警</button></div>';
    showInfoModal(h);
  });
}
function clearIPAlerts(){
  fetch('/api/ip-alerts/clear',{method:'POST'}).then(function(r){return r.json()}).then(function(d){
    if(d.ok){
      showMsg('已清除');
      var badge=document.getElementById('ipAlertBadge');
      if(badge){badge.style.display='none';badge.textContent='0'}
    }
  });
}
function showInfoModal(htmlContent){
  var existing=document.getElementById('infoModal');
  if(existing)existing.remove();
  var bg=document.createElement('div');
  bg.id='infoModal';
  bg.className='modal-bg show';
  bg.innerHTML='<div class="modal">'+htmlContent+'<div class="modal-btns"><button class="btn-cancel" id="infoModalCloseBtn">关 闭</button></div></div>';
  document.body.appendChild(bg);
  document.getElementById('infoModalCloseBtn').addEventListener('click',function(){bg.remove()});
  bg.addEventListener('click',function(e){if(e.target===bg)bg.remove()});
}

var urAlertTimer=null;
function startUpstreamAlertPolling(){
  if(urAlertTimer)return;
  pollUpstreamAlerts();
  urAlertTimer=setInterval(pollUpstreamAlerts,60000);
}
function pollUpstreamAlerts(){
  fetch('/api/upstream-alerts',{credentials:'include'}).then(function(r){if(!r.ok)return null;return r.json()}).then(function(d){
    if(!d)return;
    var badge=document.getElementById('upstreamAlertBadge');
    if(!badge)return;
    if(d.alerts&&d.alerts.length>0){
      badge.style.display='inline-block';
      badge.textContent=d.alerts.length;
    }else{
      badge.style.display='none';
    }
  }).catch(function(){});
}
function showUpstreamAlertModal(){
  fetch('/api/upstream-alerts',{credentials:'include'}).then(function(r){return r.json()}).then(function(d){
    if(!d||!d.alerts||d.alerts.length===0){showMsg('当前无渠道故障告警');return;}
    var h='<h2 style="color:#f87171;margin:0 0 16px">渠道故障告警</h2>';
    h+='<p style="color:#a0aec0;margin:0 0 12px">以下渠道节点处于故障状态，系统每10分钟自动检测恢复</p>';
    d.alerts.forEach(function(a){
      h+='<div style="background:#1e293b;border-radius:8px;padding:12px;margin-bottom:12px">';
      h+='<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">';
      h+='<div><span style="color:#e2e8f0;font-weight:600">'+a.upstream_name+'</span>';
      h+='<span style="color:#94a3b8;margin-left:12px">失败 '+a.fail_count+' 次</span>';
      h+='<span style="color:#64748b;margin-left:12px">最后失败: '+(a.last_fail_at||'未知')+'</span></div>';
      h+='<button class="btn-sm" style="background:#3b82f6;color:#fff;border:none;border-radius:4px;padding:4px 12px;cursor:pointer" onclick="resetUpstreamFromAlert(\''+a.upstream_id+'\')">重置</button>';
      h+='</div>';
      // Failure stats
      if(a.failure_stats){
        var fs=a.failure_stats;
        // Status code breakdown
        if(fs.by_status_code&&Object.keys(fs.by_status_code).length>0){
          h+='<div style="margin-bottom:8px">';
          h+='<span style="color:#94a3b8;font-size:12px;font-weight:600">失败原因: </span>';
          var codes={};
          Object.keys(fs.by_status_code).forEach(function(code){
            var label=code==='429'?'限流':code==='403'?'权限':code==='401'?'认证':code==='500'?'服务器错误':code==='-1'?'连接失败':code+'错误';
            codes[code]=label;
          });
          Object.keys(fs.by_status_code).forEach(function(code){
            h+='<span style="background:rgba(239,68,68,.15);color:#fca5a5;padding:2px 8px;border-radius:4px;font-size:11px;margin-right:6px">'+codes[code]+'('+fs.by_status_code[code]+'次)</span>';
          });
          h+='</div>';
        }
        // Affected tokens
        if(fs.affected_tokens&&fs.affected_tokens.length>0){
          h+='<div style="margin-bottom:8px">';
          h+='<span style="color:#94a3b8;font-size:12px;font-weight:600">受影响卡密: </span>';
          fs.affected_tokens.forEach(function(t){
            var displayToken=t.token||t.token_id;var shortId=displayToken.length>20?displayToken.substring(0,16)+'...'+displayToken.substring(displayToken.length-4):displayToken;
            h+='<div style="display:flex;align-items:center;gap:6px;padding:3px 0;margin:2px 0">';
            h+='<span style="color:#a78bfa;font-size:11px;font-family:monospace">'+shortId+'</span>';
            h+='<span style="color:#64748b;font-size:11px">失败'+t.fail_count+'次 '+(t.last_fail_at||'')+'</span>';
            h+='<button style="background:rgba(239,68,68,.2);color:#fca5a5;border:none;border-radius:3px;padding:1px 8px;font-size:10px;cursor:pointer" onclick="blockTokenUpstream(\''+t.token_id+'\',\''+a.upstream_id+'\')">屏蔽</button>';
            h+='</div>';
          });
          h+='</div>';
        }
        // Recent failures (collapsible)
        if(fs.recent_fails&&fs.recent_fails.length>0){
          h+='<details style="margin-top:4px"><summary style="color:#64748b;font-size:11px;cursor:pointer">最近失败记录 ('+fs.recent_fails.length+'条)</summary>';
          h+='<table style="width:100%;font-size:11px;margin-top:4px;color:#94a3b8">';
          h+='<tr style="color:#64748b"><th style="text-align:left">时间</th><th>卡密</th><th>状态码</th><th>模型</th></tr>';
          fs.recent_fails.forEach(function(f){
            var dispT=f.token||f.token_id;var shortT=dispT.length>20?dispT.substring(0,16)+'...'+dispT.substring(dispT.length-4):dispT;
            h+='<tr><td>'+f.timestamp+'</td><td>'+shortT+'</td><td style="color:#fca5a5">'+f.status_code+'</td><td>'+(f.model||'')+'</td></tr>';
          });
          h+='</table></details>';
        }
      }
      h+='</div>';
    });
    h+='<div style="text-align:right;margin-top:12px"><button class="btn-sm" style="background:#475569;color:#fff;border:none;border-radius:4px;padding:6px 16px;cursor:pointer" onclick="clearUpstreamAlerts()">清除所有告警</button></div>';
    showInfoModal(h);
  });
}

function blockTokenUpstream(tokenID,upstreamID){
  var durations=[{label:'10分钟',min:10},{label:'1小时',min:60},{label:'6小时',min:360},{label:'24小时',min:1440},{label:'永久',min:0}];
  var h='<h3 style="color:#e2e8f0;margin:0 0 12px">屏蔽卡密对该渠道的使用</h3>';
  h+='<p style="color:#94a3b8;font-size:12px;margin:0 0 12px">屏蔽后，该卡密的请求将跳过此渠道</p>';
  h+='<div style="display:flex;flex-wrap:wrap;gap:8px">';
  durations.forEach(function(d){
    h+='<button class="btn-sm" style="background:#475569;color:#fff;border:none;border-radius:4px;padding:6px 16px;cursor:pointer" onclick="doBlockToken(\''+tokenID+'\',\''+upstreamID+'\','+d.min+')">'+d.label+'</button>';
  });
  h+='</div>';
  showInfoModal(h);
}

function doBlockToken(tokenID,upstreamID,durationMin){
  fetch('/api/token-upstream-block',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({token_id:tokenID,upstream_id:upstreamID,duration_min:durationMin,reason:'故障告警屏蔽'})}).then(function(r){return r.json()}).then(function(d){
    if(d.ok){showMsg('已屏蔽');showUpstreamAlertModal()}else{showMsg('屏蔽失败')}
  });
}
function resetUpstreamFromAlert(id){
  fetch('/api/upstreams/reset',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:id})}).then(function(r){return r.json()}).then(function(d){
    if(d.ok){showMsg('已重置');pollUpstreamAlerts();}
  });
}
function clearUpstreamAlerts(){
  fetch('/api/upstream-alerts/clear',{method:'POST',credentials:'include'}).then(function(r){return r.json()}).then(function(d){
    pollUpstreamAlerts();
    var m=document.getElementById('infoModal');if(m)m.remove();
  });
}

loadMultiIPThreshold();
loadUpstreamRPMRules();
startUpstreamAlertPolling();

// Initialize: restore last tab after DOM is ready
var initTab=localStorage.getItem('manageTab')||'tokens';
nextTick(function(){switchTab(initTab)});

var monitorEventSource=null;
var monitorPaused=false;
function startMonitor(){
  if(monitorEventSource)return;
  fetch('/api/request-monitor/snapshot').then(function(r){
    if(!r.ok)return;
    return r.json();
  }).then(function(d){if(d)renderMonitorEntries(d.entries||[])});
  monitorEventSource=new EventSource('/api/request-monitor');
  monitorEventSource.onerror=function(){
    if(monitorEventSource){monitorEventSource.close();monitorEventSource=null}
    setTimeout(function(){if(document.getElementById('monitorPanel').style.display!=='none')startMonitor()},5000);
  };
  monitorEventSource.onmessage=function(e){
    if(monitorPaused)return;
    var d=JSON.parse(e.data);
    renderMonitorEntries(d.entries||[]);
    var ac=0;
    for(var i=0;i<d.entries.length;i++){if(d.entries[i].status==='active')ac++}
    var el=document.getElementById('monitorActiveCount');
    if(el)el.textContent=ac+' 进行中';
  };
}
function stopMonitor(){
  if(monitorEventSource){monitorEventSource.close();monitorEventSource=null}
  if(_monitorTimer){clearInterval(_monitorTimer);_monitorTimer=null}
  _monitorEntries=[];
  monitorPaused=false;
  var sb=document.getElementById('monitorStartBtn');if(sb)sb.style.display='';
  var pb=document.getElementById('monitorPauseBtn');if(pb){pb.style.display='none';pb.textContent='暂停'}
  vm.monitorData=[];
  var ac=document.getElementById('monitorActiveCount');if(ac)ac.textContent='0 进行中';
}
function toggleMonitorPause(){
  monitorPaused=!monitorPaused;
  var btn=document.getElementById('monitorPauseBtn');
  if(btn)btn.textContent=monitorPaused?'继续':'暂停';
}
var _monitorEntries=[];
var _monitorTimer=null;
var _monitorDatalistBuilt=false;
function renderMonitorEntries(entries){
  _monitorEntries=entries;
  if(_monitorTimer){clearInterval(_monitorTimer);_monitorTimer=null}
  var hasActive=false;
  for(var i=0;i<entries.length;i++){if(entries[i].status==='active'){hasActive=true;break}}
  if(hasActive){_monitorTimer=setInterval(function(){renderMonitorTable()},3000)}
  _monitorDatalistBuilt=false;
  renderMonitorTable();
}
function renderMonitorTable(){
  var entries=_monitorEntries;
  // Update channel filter datalist (only once per entries batch)
  var chInput=document.getElementById('monitorChannelFilter');
  var dl=document.getElementById('monitorChannelList');
  if(dl&&!_monitorDatalistBuilt){
    _monitorDatalistBuilt=true;
    var names={};
    for(var i=0;i<_monitorEntries.length;i++){var n=_monitorEntries[i].upstream_name;if(n)names[n]=1}
    var opts='';
    var sorted=Object.keys(names).sort();
    for(var i=0;i<sorted.length;i++){opts+='<option value="'+esc(sorted[i])+'">'}
    dl.innerHTML=opts;
  }
  // Apply filters
  var _cf=chInput?chInput.value.trim().toLowerCase():'';
  if(_cf){entries=entries.filter(function(e){return(e.upstream_name||'').toLowerCase().indexOf(_cf)!==-1})}
  var _mf=(document.getElementById('monitorFilter')?document.getElementById('monitorFilter').value:'').trim().toLowerCase();
  if(_mf){entries=entries.filter(function(e){return(e.token||'').toLowerCase().indexOf(_mf)!==-1||(e.token_remark||'').toLowerCase().indexOf(_mf)!==-1})}
  var nowMs=Date.now();
  vm.monitorData = entries.map(function(e){
    var _statusColor,_statusLabel;
    if(e.status==='active'){_statusColor='#f0c040';_statusLabel='进行中'}
    else if(e.status==='success'){_statusColor='#53d47a';_statusLabel='成功'}
    else{_statusColor='#e94560';_statusLabel='失败'}
    var _elapsed;
    if(e.status==='active'){
      var startMs=new Date(e.start_time).getTime();
      _elapsed=Math.max(0,Math.round((nowMs-startMs)/1000))+'s';
    }else if(e.end_time){
      _elapsed=Math.max(0,Math.round((new Date(e.end_time).getTime()-new Date(e.start_time).getTime())/1000))+'s';
    }else{_elapsed='-'}
    var t=e.start_time?new Date(e.start_time):null;
    var _timeStr=t?(t.getHours()+'').padStart(2,'0')+':'+(t.getMinutes()+'').padStart(2,'0')+':'+(t.getSeconds()+'').padStart(2,'0'):'-';
    var _diffColor=e.smart_difficulty==='easy'?'#53d47a':e.smart_difficulty==='hard'?'#e94560':'#f0c040';
    var fmtStyle=function(v,anthColor,normColor){var isA=(v||'').indexOf('Anthropic')>=0;return 'font-size:11px;padding:2px 6px;border-radius:4px;background:'+(isA?anthColor:normColor)};
    return Object.assign({}, e, {
      _statusColor: _statusColor,
      _statusLabel: _statusLabel,
      _elapsed: _elapsed,
      _timeStr: _timeStr,
      _diffColor: _diffColor,
      _clientFmtStyle: fmtStyle(e.client_format,'rgba(167,139,250,.15);color:#a78bfa','rgba(56,189,248,.15);color:#38bdf8'),
      _upstreamFmtStyle: fmtStyle(e.upstream_format,'rgba(167,139,250,.15);color:#a78bfa','rgba(52,211,153,.15);color:#34d399')
    });
  });
}

// ========== 支付管理 ==========
var _paySubTab='plans';
function switchPaySub(sub){
  _paySubTab=sub;
  var plans=document.getElementById('payPlansPanel');
  var orders=document.getElementById('payOrdersPanel');
  var config=document.getElementById('payConfigPanel');
  plans.style.display='none';
  orders.style.display='none';
  config.style.display='none';
  var btnPlan=document.getElementById('paySubPlan');
  var btnOrder=document.getElementById('paySubOrder');
  var btnConfig=document.getElementById('paySubConfig');
  btnPlan.style.background='rgba(255,255,255,.08)';btnPlan.style.color='#a8a8b3';
  btnOrder.style.background='rgba(255,255,255,.08)';btnOrder.style.color='#a8a8b3';
  btnConfig.style.background='rgba(255,255,255,.08)';btnConfig.style.color='#a8a8b3';
  if(sub==='plans'){
    plans.style.display='';btnPlan.style.background='#6347d9';btnPlan.style.color='#fff';
    loadAdminPlans();
  }else if(sub==='orders'){
    orders.style.display='';btnOrder.style.background='#6347d9';btnOrder.style.color='#fff';
    loadAdminOrders();
  }else{
    config.style.display='';btnConfig.style.background='#6347d9';btnConfig.style.color='#fff';
    loadPaymentConfig();
  }
}

// --- 套餐管理 ---
var _adminPlans=[];
function loadAdminPlans(){
  fetch('/api/admin/plans').then(function(r){return r.json()}).then(function(d){
    if(!d.ok){showMsg(d.msg||'加载套餐失败');return}
    _adminPlans=d.plans||[];
    renderPlanList();
  }).catch(function(e){showMsg('加载套餐失败: '+e.message)});
}
function renderPlanList(){
  var cardTypeMap={daily:'日卡',weekly:'周卡',monthly:'月卡'};
  vm.planData = _adminPlans.map(function(p){
    return Object.assign({}, p, {
      _ctLabel: cardTypeMap[p.card_type]||p.card_type,
      _priceDisplay: (p.price/100).toFixed(2),
      _limitDisplay: p.call_limit>0?p.call_limit:'无限制'
    });
  });
}
function openAddPlan(){
  vm.forms.plan.title='新增套餐';
  vm.dialogs.plan=true;
  nextTick(function(){
    var el;
    el=document.getElementById('editPlanId');if(el)el.value='';
    el=document.getElementById('editPlanName');if(el)el.value='';
    el=document.getElementById('editPlanDesc');if(el)el.value='';
    el=document.getElementById('editPlanCardType');if(el)el.value='daily';
    el=document.getElementById('editPlanPrice');if(el)el.value='';
    el=document.getElementById('editPlanCallLimit');if(el)el.value='';
    el=document.getElementById('editPlanSort');if(el)el.value='0';
    el=document.getElementById('editPlanEnabled');if(el)el.checked=true;
  });
}
function openEditPlan(id){
  var p=null;
  for(var i=0;i<_adminPlans.length;i++){if(_adminPlans[i].id===id){p=_adminPlans[i];break}}
  if(!p)return;
  vm.forms.plan.title='编辑套餐';
  vm.dialogs.plan=true;
  nextTick(function(){
    var el;
    el=document.getElementById('editPlanId');if(el)el.value=p.id;
    el=document.getElementById('editPlanName');if(el)el.value=p.name||'';
    el=document.getElementById('editPlanDesc');if(el)el.value=p.description||'';
    el=document.getElementById('editPlanCardType');if(el)el.value=p.card_type||'daily';
    el=document.getElementById('editPlanPrice');if(el)el.value=(p.price/100).toFixed(2);
    el=document.getElementById('editPlanCallLimit');if(el)el.value=p.call_limit>0?p.call_limit:'';
    el=document.getElementById('editPlanSort');if(el)el.value=p.sort_order||0;
    el=document.getElementById('editPlanEnabled');if(el)el.checked=p.enabled;
  });
}
function closePlanModal(){vm.dialogs.plan=false}
function savePlan(){
  var name=(document.getElementById('editPlanName').value||'').trim();
  if(!name){showMsg('请输入套餐名称');return}
  var desc=(document.getElementById('editPlanDesc').value||'').trim();
  var cardType=document.getElementById('editPlanCardType').value;
  var priceVal=parseFloat(document.getElementById('editPlanPrice').value)||0;
  var priceCents=Math.round(priceVal*100);
  var callLimit=parseInt(document.getElementById('editPlanCallLimit').value)||0;
  var sortOrder=parseInt(document.getElementById('editPlanSort').value)||0;
  var enabled=document.getElementById('editPlanEnabled').checked;
  var id=document.getElementById('editPlanId').value;
  var body={name:name,description:desc,card_type:cardType,price:priceCents,call_limit:callLimit,sort_order:sortOrder,enabled:enabled};
  var method=id?'PUT':'POST';
  var url=id?'/api/admin/plans/'+id:'/api/admin/plans';
  fetch(url,{method:method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}).then(function(r){return r.json()}).then(function(d){
    if(!d.ok){showMsg(d.msg||'保存失败');return}
    showMsg(id?'套餐已更新':'套餐已创建');
    closePlanModal();
    loadAdminPlans();
  }).catch(function(e){showMsg('保存失败: '+e.message)});
}
function deletePlan(id){
  if(!confirm('确定要删除该套餐吗？'))return;
  fetch('/api/admin/plans/'+id,{method:'DELETE'}).then(function(r){return r.json()}).then(function(d){
    if(!d.ok){showMsg(d.msg||'删除失败');return}
    showMsg('套餐已删除');
    loadAdminPlans();
  }).catch(function(e){showMsg('删除失败: '+e.message)});
}

// --- 订单管理 ---
var orderPage=1;/* orderTotalPages now reactive ref */
function loadAdminOrders(){
  var status=vm.orderStatusFilter||'';
  var url='/api/admin/orders?page='+orderPage+'&page_size=20';
  if(status)url+='&status='+encodeURIComponent(status);
  fetch(url).then(function(r){return r.json()}).then(function(d){
    if(!d.ok){showMsg(d.msg||'加载订单失败');return}
    var orders=d.orders||[];
    var total=d.total||0;
    vm.orderTotalPages=Math.max(1,Math.ceil(total/20));
    if(orderPage>vm.orderTotalPages){orderPage=vm.orderTotalPages;loadAdminOrders();return}
    renderOrderList(orders);
    vm.orderCurrentPage=orderPage;
    vm.orderTotal=total;
    }).catch(function(e){showMsg('加载订单失败: '+e.message)});
}
function renderOrderList(orders){
  var statusStyle={pending:'background:rgba(240,192,64,.15);color:#f0c040',pending_review:'background:rgba(56,189,248,.15);color:#38bdf8',paid:'background:rgba(52,211,153,.15);color:#34d399',expired:'background:rgba(168,168,179,.15);color:#a8a8b3',refunded:'background:rgba(233,69,96,.15);color:#e94560'};
  var statusLabel={pending:'待支付',pending_review:'待确认',paid:'已支付',expired:'已过期',refunded:'已退款'};
  vm.orderData = orders.map(function(o){
    return Object.assign({}, o, {
      _statusStyle: statusStyle[o.status]||'',
      _statusLabel: statusLabel[o.status]||o.status,
      _amountDisplay: (o.amount/100).toFixed(2),
      _paidTime: o.paid_at?formatOrderTime(o.paid_at):'-',
      _createTime: o.created_at?formatOrderTime(o.created_at):'-'
    });
  });
}
function formatOrderTime(ts){
  if(!ts)return '-';
  var d=new Date(ts);
  if(isNaN(d.getTime()))return ts;
  var y=d.getFullYear();
  var m=(''+(d.getMonth()+1)).padStart(2,'0');
  var day=(''+d.getDate()).padStart(2,'0');
  var h=(''+d.getHours()).padStart(2,'0');
  var min=(''+d.getMinutes()).padStart(2,'0');
  return y+'-'+m+'-'+day+' '+h+':'+min;
}
function refundOrder(orderNo){
  if(!confirm('确定要退款订单 '+orderNo+' 吗？退款后不可撤销。'))return;
  fetch('/api/admin/orders/refund',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({order_no:orderNo})}).then(function(r){return r.json()}).then(function(d){
    if(d.ok){showMsg('退款成功');loadAdminOrders();}else{showMsg(d.msg||'退款失败');}
  }).catch(function(){showMsg('请求失败');});
}
function confirmWechatOrder(orderNo){
  if(!confirm('确认收到订单 '+orderNo+' 的微信付款？确认后将立即发卡。'))return;
  fetch('/api/admin/orders/wechat-confirm',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({order_no:orderNo})}).then(function(r){return r.json()}).then(function(d){
    if(d.ok){showMsg('已确认收款');loadAdminOrders();}else{showMsg(d.msg||'确认失败');}
  }).catch(function(){showMsg('请求失败');});
}
function rejectWechatOrder(orderNo){
  if(!confirm('确认订单 '+orderNo+' 未收到款？订单将被关闭。'))return;
  fetch('/api/admin/orders/wechat-reject',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({order_no:orderNo})}).then(function(r){return r.json()}).then(function(d){
    if(d.ok){showMsg('已拒绝订单');loadAdminOrders();}else{showMsg(d.msg||'操作失败');}
  }).catch(function(){showMsg('请求失败');});
}

// --- 支付配置 ---
function loadPaymentConfig(){
  fetch('/api/admin/payment-config').then(function(r){return r.json()}).then(function(d){
    if(!d.ok)return;
    var c=d.config||{};
    document.getElementById('cfgPayAppID').value=c.xunhu_appid||'';
    document.getElementById('cfgPaySecret').value=c.xunhu_secret||'';
    document.getElementById('cfgPayNotifyUrlTest').value=c.payment_notify_url_test||'';
    document.getElementById('cfgPayNotifyUrlProd').value=c.payment_notify_url_prod||'';
    document.getElementById('cfgPayEnabled').checked=c.payment_enabled==='true'||c.payment_enabled===true;
    document.getElementById('cfgWechatQrEnabled').checked=c.wechat_qr_enabled==='true'||c.wechat_qr_enabled===true;
    document.getElementById('cfgWxpayBridgeEnabled').checked=c.wxpay_bridge_enabled==='true'||c.wxpay_bridge_enabled===true;
    document.getElementById('cfgWxpayBridgeSecret').value=c.wxpay_bridge_secret||'';
    document.getElementById('cfgPushmeUrl').value=c.pushme_url||'';
    document.getElementById('cfgAutoConfirmEnabled').checked=c.auto_confirm_enabled==='true'||c.auto_confirm_enabled===true;
    document.getElementById('cfgAutoConfirmTimeout').value=c.auto_confirm_timeout_minutes||'30';
  }).catch(function(e){});
}
function savePaymentConfig(){
  var body={
    xunhu_appid:(document.getElementById('cfgPayAppID').value||'').trim(),
    xunhu_secret:(document.getElementById('cfgPaySecret').value||'').trim(),
    payment_notify_url_test:(document.getElementById('cfgPayNotifyUrlTest').value||'').trim(),
    payment_notify_url_prod:(document.getElementById('cfgPayNotifyUrlProd').value||'').trim(),
    payment_enabled:document.getElementById('cfgPayEnabled').checked?'true':'false',
    wechat_qr_enabled:document.getElementById('cfgWechatQrEnabled').checked?'true':'false',
    wxpay_bridge_enabled:document.getElementById('cfgWxpayBridgeEnabled').checked?'true':'false',
    wxpay_bridge_secret:(document.getElementById('cfgWxpayBridgeSecret').value||'').trim(),
    pushme_url:(document.getElementById('cfgPushmeUrl').value||'').trim(),
    auto_confirm_enabled:document.getElementById('cfgAutoConfirmEnabled').checked?'true':'false',
    auto_confirm_timeout_minutes:(document.getElementById('cfgAutoConfirmTimeout').value||'30').trim()
  };
  fetch('/api/admin/payment-config',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}).then(function(r){return r.json()}).then(function(d){
    if(!d.ok){showMsg(d.msg||'保存失败');return}
    showMsg('支付配置已保存');
  }).catch(function(e){showMsg('保存失败: '+e.message)});
}

    // === Helper: esc already defined above at line ~3084 ===

    // === Token handler methods ===
    let _tokenST = null;
    function handleTokenSearch(){ clearTimeout(_tokenST); _tokenST = setTimeout(function(){ tokenCurrentPage.value = 1; loadTokens() }, 300) }
    function handleTokenFilterChange(){ tokenCurrentPage.value = 1; loadTokens() }
    function handleTokenPageSizeChange(){ tokenCurrentPage.value = 1; loadTokens() }
    function handleTokenPageChange(p){ tokenCurrentPage.value = p; loadTokens() }
    function handleTokenSort(prop){ if(tokenSortField===prop)tokenSortDir=tokenSortDir==='asc'?'desc':'asc'; else{tokenSortField=prop;tokenSortDir='asc'} tokenCurrentPage.value=1; loadTokens() }
    // === User handler methods ===
    let _userST = null;
    function handleUserSearch(){ clearTimeout(_userST); _userST = setTimeout(function(){ userCurrentPage.value = 1; loadUsers() }, 300) }
    function handleUserPageChange(p){ userCurrentPage.value = p; loadUsers() }
    // === Order handler methods ===
    function handleOrderFilterChange(){ orderPage=1; loadAdminOrders() }
    function handleOrderPrev(){ if(orderPage>1){orderPage--;loadAdminOrders()} }
    function handleOrderNext(){ if(orderPage<vm.orderTotalPages){orderPage++;loadAdminOrders()} }
    // === Rate limit delete ===
    function delRateLimit(idx){ delRateLimitRule(idx) }

    // === onMounted: initial data loads ===
    onMounted(function(){
      loadTokens();
      loadUsers();
      // Populate trend hour options
      var sel=document.getElementById('trendHour');
      if(sel){for(var h=0;h<24;h++){var o=document.createElement('option');o.value=h;o.textContent=(h<10?'0':'')+h+':00';sel.appendChild(o)}}
    });

    // === Expose ALL onclick-referenced functions to window ===
    // This is needed because HTML onclick="fnName()" looks in global scope,
    // but all our functions are inside setup() closure.
    // Using eval() to reference them from this scope (setup() is not strict mode)
    var _onclickFns = 'switchTab,toggleTokenExpireMode,loadTokens,tokenFilterChanged,tokenPageSizeChanged,tokenGoPage,sortTokenBy,renderTokens,showTokenIPLogs,showTokenKeyHistory,showTokenRPMStatus,loadUsers,userGoPage,sortUserBy,renderUsers,loadUpstreams,loadChannelKeys,renderUpstreams,syncKeysFromDOM,openChannelKeysEditor,renderChannelKeysEditor,toggleChannelKey,deleteChannelKey,updateKeyBatchBar,toggleSelectAllKeys,applyBatchKeyEdit,addChannelKey,saveChannelKeys,loadGroups,renderGroups,toggleGroup,openAddGroup,openEditGroup,closeGroupModal,fillGroupChannelSelector,saveGroup,delGroup,migrateGroups,loadRules,loadSettings,fillMascotModelSelect,renderMascotModels,addMascotModel,removeMascotModel,saveMascotConfig,renderRules,toggleCooldownDisabled,loadConfig,loadPeriodConfig,saveConfig,saveAvailableModels,loadExtModels,renderExtModels,fillExtModelGroupBindings,getExtModelGroupBindings,openAddExtModel,openEditExtModel,closeExtModelModal,toggleTokenGroupOverridesPanel,loadTokensForOverride,renderTokenOverrideDatalist,addTokenGroupOverride,resetTokenGroupOverrides,fillTokenGroupOverrides,collectTokenGroupOverrides,toggleSmartRoutingSection,fillSmartDropdowns,fillSmartRoutingConfig,resetSmartRoutingConfig,collectSmartRoutingConfig,saveExtModel,delExtModel,copyExtModel,fillModelChecks,getModelChecks,savePeriodConfig,showMsg,esc,escAttr,loadExtModelsOnce,fillUserSelect,showTokenUserDrop,filterTokenUserDrop,searchTokenUser,selectTokenUser,fillTokenUpstreamChecks,toggleTokenUpstreamIds,buildTokenAutoRuleHTML,addTokenAutoRule,addTokenAutoRuleAction,getTokenAutoRules,toggleTokenRateLimit,renderTokenRateLimitRules,addTokenRateLimitRule,delTokenRateLimitRule,initTokenRLTimeSelects,fillTokenRLModelSelect,openAddToken,onCardTypeChange,openEditToken,openEditTokenWithData,closeTokenModal,saveToken,delToken,openRenewToken,closeRenewModal,saveRenewToken,openAddUser,openEditUser,closeUserModal,saveUser,delUser,openAddUpstream,openEditUpstream,closeUpstreamModal,fetchModels,renderFetchedModels,addCustomModel,removeModel,renderSelectedModels,testUpstream,syncApiFormatFromCheckboxes,loadApiFormatToCheckboxes,updateTestUrlPreview,renderCustomHeaders,addCustomHeader,delCustomHeader,buildCustomHeadersJSON,escHtml,saveUpstream,delUpstream,resetUpstream,copyUpstream,upstreamChkClick,toggleSelectAllUpstreams,getSelectedUpstreamIds,openBatchEdit,onBatchFieldToggle,previewBatchChanges,confirmBatchSave,loadSnapshots,rollbackSnapshot,buildActionRowHTML,addRuleAction,openAddRule,openEditRule,closeRuleModal,saveRule,delRule,resetAutoRules,saveGlobalLimits,sortReqRateLimits,renderReqRateLimits,addReqRateLimit,deleteReqRateLimit,saveReqRateLimits,loadRPMConfig,renderRPMModelOverrides,fillRPMModelSelect,addRPMModelOverride,deleteRPMModelOverride,renderThrottleTiers,initTierTimeSelects,addThrottleTier,deleteThrottleTier,saveRPMConfig,loadUpstreamRPMRules,renderUpstreamRPMRules,fillUpstreamRPMSelectors,addUpstreamRPMRule,removeUpstreamRPMRule,editUpstreamRPMTimeRanges,saveUpstreamRPMRules,openPassword,closePwdModal,changePassword,openBatchGenerate,closeBatchModal,updateBatchCallLimit,doBatchGenerate,setTrendView,onTrendTimeChange,setTrendMode,showTrendSearchDrop,filterTrendSearchDrop,clearTrendSearch,selectTrendSearchItem,trendSearchKeydown,updateTrendSearchClear,updateRankingVisibility,setTopN,setRankingMode,setRankViewMode,setTrendDimension,formatTokenCount,loadTrend,applyMultiplier,getSlotMultiplier,renderMultRangeList,addMultRange,addSettingsMultRange,removeMultRange,saveMultRanges,saveSettingsMultRanges,saveRedisConfig,testRedisConn,disconnectRedis,refreshRedisStatus,getCachePreviewLimit,setCachePreviewLimit,saveCacheConfig,loadCacheStatus,startCacheStatusRefresh,switchCacheTab,loadCacheEntries,renderCacheEntries,bindCacheEntryButtons,bindCacheGroupButtons,toggleCacheGroup,loadResponsePreview,batchApproveKeys,batchDeleteKeys,approveCacheEntry,deleteCacheEntry,toggleCacheSelectAll,updateCacheSelectedCount,getCheckedCacheKeys,batchApproveCache,batchDeleteCache,updateCachePager,cacheGoPage,loadBlacklist,removeFromBlacklist,showCacheDetail,closeCacheDetailModal,deleteCacheEntryFromDetail,loadRateLimitRules,fillRateLimitModelSelect,renderRateLimitRules,addRateLimitRule,initRateLimitTimeSelects,delRateLimitRule,saveRateLimitRules,renderTrendChart,renderRankingChart,setURTopN,setURMode,loadUpstreamRanking,renderUpstreamRanking,onURModelChange,showURModelDrop,filterURModelList,fillURModelDrop,fillURUpstreamDrop,filterURUpstreamList,showURUpstreamDrop,selectURUpstream,showTokenCardModal,copyToClipboard,toggleTokenEnabled,doToggleTokenEnabled,fallbackCopy,getTrendTokenName,toggleUpstream,safeParse,toggleRule,toggleExtModel,toggleExtModelPublic,startMultiIPAlerts,stopMultiIPAlerts,loadMultiIPThreshold,showIPAlertModal,clearIPAlerts,showInfoModal,startUpstreamAlertPolling,pollUpstreamAlerts,showUpstreamAlertModal,blockTokenUpstream,doBlockToken,resetUpstreamFromAlert,clearUpstreamAlerts,startMonitor,stopMonitor,toggleMonitorPause,renderMonitorEntries,renderMonitorTable,switchPaySub,loadAdminPlans,renderPlanList,openAddPlan,openEditPlan,closePlanModal,savePlan,deletePlan,loadAdminOrders,renderOrderList,formatOrderTime,refundOrder,confirmWechatOrder,loadPaymentConfig,savePaymentConfig,handleTokenSearch,handleTokenFilterChange,handleTokenPageSizeChange,handleTokenPageChange,handleTokenSort,handleUserSearch,handleUserPageChange,handleOrderFilterChange,handleOrderPrev,handleOrderNext,delRateLimit,addUpstreamRPMTR,removeUpstreamRPMTR,saveUpstreamRPMTR'.split(',');
    _onclickFns.forEach(function(n) {
      try { var fn = eval(n); if (typeof fn === 'function') window[n] = fn; } catch(e) {}
    });

    return {
      // Dialogs and forms
      dialogs, forms,
      // Table data
      tokenData, userData, upstreamData, extModelData, groupData, ruleData,
      cacheEntryData, rateLimitData, monitorData, planData, orderData, snapshotData,
      // Token state
      tokenSearch, tokenFilterCardType, tokenFilterStatus, tokenPageSize,
      tokenCurrentPage, tokenTotal, tokenNullLimitCount,
      // User state
      userSearch, userCurrentPage, userTotal,
      // Order state
      orderStatusFilter, orderCurrentPage, orderTotal, orderTotalPages,
      // Handler methods
      handleTokenSearch, handleTokenFilterChange, handleTokenPageSizeChange,
      handleTokenPageChange, handleTokenSort,
      handleUserSearch, handleUserPageChange,
      handleOrderFilterChange, handleOrderPrev, handleOrderNext,
      delRateLimit,
      // Utility
      esc,
      // Standalone functions used in templates
      toggleTokenEnabled, toggleUpstream, toggleExtModel, toggleExtModelPublic,
      toggleGroup, toggleRule, toggleCacheGroup,
      delToken, delUser, delUpstream, delGroup, delExtModel, delRule, deletePlan, deleteCacheEntry,
      openAddToken, openAddUser, openAddUpstream, openAddExtModel, openAddRule,
      openEditToken, openEditUser, openEditUpstream, openEditExtModel, openEditGroup, openEditRule, openEditPlan,
      openRenewToken, openBatchEdit, openBatchGenerate,
      copyExtModel, copyUpstream, resetUpstream,
      showTokenIPLogs, showTokenKeyHistory, showTokenRPMStatus, showCacheDetail,
      approveCacheEntry, batchApproveCacheKeys, batchDeleteCacheKeys,
      loadSnapshots, loadTokens, refundOrder, confirmWechatOrder, rejectWechatOrder, rollbackSnapshot, fallbackCopy
    };
  }
});

app.use(ElementPlus);
const _vm = app.mount('#app');

// Expose all setup functions/refs to window for onclick handlers
// Phase 1: from return object (limited set)
Object.keys(_vm.$data || {}).concat(Object.keys(_vm)).forEach(function(k) {
  if (typeof _vm[k] === 'function') window[k] = _vm[k];
});
// Phase 2: from internal setupState (the real source of truth for all refs/functions returned by setup)
var _ss = _vm.$ && _vm.$.setupState;
if (_ss) Object.keys(_ss).forEach(function(k) {
  if (typeof _ss[k] === 'function') window[k] = _ss[k];
});
// Phase 3: re-bind all onclick attributes to use the exposed window functions
// This ensures onclick="fnName()" works even for functions not in return
document.querySelectorAll('[onclick]').forEach(function(el){
  var raw = el.getAttribute('onclick');
  if (!raw) return;
  el.removeAttribute('onclick');
  el.addEventListener('click', function(e){
    try { (new Function('event', raw)).call(el, e); }
    catch(ex) { console.error('onclick:', raw, ex); }
  });
});
// Phase 4: also handle dynamically created onclick (e.g. via innerHTML)
// Use MutationObserver to catch new elements with onclick
var _observer = new MutationObserver(function(mutations){
  mutations.forEach(function(m){
    m.addedNodes.forEach(function(node){
      if (!node.querySelectorAll) return;
      node.querySelectorAll('[onclick]').forEach(function(el){
        var raw = el.getAttribute('onclick');
        if (!raw) return;
        el.removeAttribute('onclick');
        el.addEventListener('click', function(e){
          try { (new Function('event', raw)).call(el, e); }
          catch(ex) { console.error('onclick:', raw, ex); }
        });
      });
    });
  });
});
_observer.observe(document.getElementById('app'), { childList: true, subtree: true });
