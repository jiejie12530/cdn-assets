/* ===== Vue 3 App ===== */
const { createApp, ref, reactive, computed, onMounted, onUnmounted, nextTick, watch } = Vue;

const app = createApp({
  setup() {
    // ===== Data =====
    const tokens = ref([]);
    const tokenUsage = ref({});
    const plans = ref([]);
    const plansLoaded = ref(false);
    const orders = ref([]);

    // Expire banner
    const expireBannerVisible = ref(false);
    const expireDate = ref('');
    const expireDateColor = ref('#a78bfa');
    const countdownText = ref('');
    const countdownStyle = reactive({ color: 'rgba(255,255,255,.5)', fontSize: '13px', fontWeight: '400' });
    let cdTimer = null;

    // Dialogs
    const showPwdDialog = ref(false);
    const showRegenDialog = ref(false);
    const showRenewDialog = ref(false);
    const showPayDialog = ref(false);

    // Password form
    const pwdForm = reactive({ old: '', pwd: '', confirm: '' });

    // Regen
    const regenId = ref('');
    const newToken = ref('');

    // Renew
    const renewTokenId = ref('');
    const renewPlanId = ref('');
    const renewPlans = ref([]);
    const renewRemark = ref('');
    const renewCardType = ref('');

    // Pay
    const payOrderNo = ref('');
    const payQRUrl = ref('');
    const payAmountText = ref('--');
    const payStatus = ref('waiting'); // waiting | wechat_pending | success_bound | success_guest | timeout
    const payCardKey = ref('');
    const payTimeoutText = ref('支付超时，请重新下单');
    const payUseWechat = ref(false);
    const payWechatAmount = ref(3);
    const payClaiming = ref(false);
    let paymentEnabled = false;
    let wechatQrEnabled = false;
    let payPollTimer = null;
    let payClosedWhileWaiting = false;

    // Bind card
    const bindCardKey = ref('');

    // Contact admin
    const showContactDialog = ref(false);

    // Trend
    const myView = ref('day');
    const myDimension = ref('calls');
    const multRanges = ref([]);
    const trendData = ref(null);
    const multBannerHtml = ref('');
    let myChart = null;
    const myColors = ['#e94560','#53a8ff','#53d47a','#f0c040','#40c0f0','#a855f7'];

    // ===== Helpers =====
    function formatTok(n) {
      if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
      if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
      return '' + n;
    }

    function planTypeName(ct) {
      return ({daily:'日卡',weekly:'周卡',monthly:'月卡'})[ct] || (ct || '套餐');
    }

    function orderStatusText(s) {
      return ({paid:'已支付',pending:'待支付',expired:'已过期'})[s] || s;
    }

    function esc(s) {
      if (!s) return '';
      return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    }

    function getTokenExpiry(t) {
      var exp = t.expires_at || '';
      if (!exp && t.expires_after_days) {
        if (t.first_used_at) {
          var fd = new Date(t.first_used_at.replace(/-/g,'/'));
          fd.setDate(fd.getDate() + parseInt(t.expires_after_days, 10));
          var mm = fd.getMonth() + 1, dd = fd.getDate();
          var hh = fd.getHours(), mi = fd.getMinutes(), ss = fd.getSeconds();
          exp = fd.getFullYear()+'-'+(mm<10?'0':'')+mm+'-'+(dd<10?'0':'')+dd+' '+(hh<10?'0':'')+hh+':'+(mi<10?'0':'')+mi+':'+(ss<10?'0':'')+ss;
        } else {
          exp = '首次调用后' + t.expires_after_days + '天';
        }
      }
      if (!exp) exp = '永不过期';
      return exp;
    }

    function getUsageDisplay(t) {
      var wUsed = (t.window_weighted != null) ? Math.round(t.window_weighted) : (t.call_count || 0);
      var limit = t.call_limit;
      var remaining = t.effective_remaining;
      if (limit === -1 || (limit == null && remaining === -1)) {
        return wUsed + ' / 无限制';
      } else if (limit && limit > 0) {
        return wUsed + ' / ' + limit;
      } else {
        return wUsed + ' / 未设置';
      }
    }

    function getUsageHoverTitle(t) {
      var wUsed = (t.window_weighted != null) ? Math.round(t.window_weighted) : (t.call_count || 0);
      var mult = t.current_multiplier || 1;
      return '本周期：' + (t.window_start||'?') + ' 至 ' + (t.window_end||'?') +
             '，已用 ' + wUsed + ' 次（加权）' +
             (mult > 1 ? '\n当前时段倍率 '+mult+' (高峰)' : '\n当前时段倍率 1 (非高峰)');
    }

    function getRenewPlanDetail(p) {
      var days = p.days ? (p.days + '天') : '';
      var limitText = p.call_limit ? (p.call_limit + ' 次') : '无限次';
      return days + (days && limitText ? ' / ' : '') + limitText;
    }

    function getRenewBadge(p) {
      var rankMap = {daily:1, weekly:7, monthly:30};
      var pRank = rankMap[p.card_type] || 1;
      var currentRank = rankMap[renewCardType.value] || 1;
      if (p.card_type === renewCardType.value) return 'same';
      if (pRank > currentRank) return 'upgrade';
      return 'downgrade';
    }

    function copyText(text) {
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(function() {
          ElementPlus.ElMessage.success('已复制');
        }).catch(function() { fallbackCopy(text); });
      } else {
        fallbackCopy(text);
      }
    }

    function fallbackCopy(text) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      ElementPlus.ElMessage.success('已复制');
    }

    // ===== Token loading =====
    function load() {
      fetch('/api/tokens').then(function(r) {
        if (r.status === 401) { location.href = '/login'; return null; }
        return r.json();
      }).then(function(d) {
        if (!d) return;
        tokenUsage.value = d.usage || {};
        tokens.value = d.tokens || [];
        // Export to window for Live2D
        window._userTokens = tokens.value;
        renderExpireBanner();
      });
    }

    function renderExpireBanner() {
      var list = tokens.value;
      if (!list.length) {
        expireBannerVisible.value = false;
        return;
      }
      var latestExp = null, latestStr = '';
      list.forEach(function(t) {
        if (t.expired) return;
        var exp = t.expires_at || '';
        var expDate = null;
        if (exp) {
          expDate = new Date(exp.replace(/-/g,'/'));
        } else if (t.expires_after_days && t.first_used_at) {
          expDate = new Date(t.first_used_at.replace(/-/g,'/'));
          expDate.setDate(expDate.getDate() + parseInt(t.expires_after_days, 10));
        }
        if (expDate && (!latestExp || expDate > latestExp)) {
          latestExp = expDate;
          var mm = expDate.getMonth()+1, dd = expDate.getDate();
          var hh = expDate.getHours(), mi = expDate.getMinutes(), ss = expDate.getSeconds();
          latestStr = expDate.getFullYear()+'-'+(mm<10?'0':'')+mm+'-'+(dd<10?'0':'')+dd+' '+(hh<10?'0':'')+hh+':'+(mi<10?'0':'')+mi+':'+(ss<10?'0':'')+ss;
        }
      });
      if (latestStr) {
        expireDate.value = latestStr;
        expireDateColor.value = '#a78bfa';
        expireBannerVisible.value = true;
        startCountdown(latestExp);
      } else {
        var neverExpire = list.some(function(t) { return !t.expires_at && !t.expires_after_days; });
        if (neverExpire) {
          expireDate.value = '永不过期';
          expireDateColor.value = '#53d47a';
          expireBannerVisible.value = true;
        } else {
          expireBannerVisible.value = false;
        }
        if (cdTimer) { clearInterval(cdTimer); cdTimer = null; }
        countdownText.value = '';
      }
    }

    function startCountdown(targetDate) {
      if (cdTimer) { clearInterval(cdTimer); cdTimer = null; }
      function tick() {
        var diff = targetDate.getTime() - Date.now();
        if (diff <= 0) {
          countdownText.value = '已过期';
          countdownStyle.color = '#e94560';
          countdownStyle.fontWeight = '600';
          countdownStyle.fontSize = '13px';
          countdownStyle.animation = '';
          if (cdTimer) { clearInterval(cdTimer); cdTimer = null; }
          return;
        }
        var d = Math.floor(diff / 86400000); diff %= 86400000;
        var h = Math.floor(diff / 3600000); diff %= 3600000;
        var m = Math.floor(diff / 60000); diff %= 60000;
        var s = Math.floor(diff / 1000);
        var txt = '';
        if (d > 0) txt += d + '天';
        txt += h + '时' + (m < 10 ? '0' : '') + m + '分' + (s < 10 ? '0' : '') + s + '秒';
        var urgent = d === 0 && h < 1;
        countdownText.value = '剩余 ' + txt;
        if (urgent) {
          countdownStyle.color = '#e94560';
          countdownStyle.fontWeight = '700';
          countdownStyle.fontSize = '14px';
          countdownStyle.animation = 'expireBlink 1s ease-in-out infinite';
        } else if (d === 0) {
          countdownStyle.color = '#f0c040';
          countdownStyle.fontWeight = '600';
          countdownStyle.fontSize = '13px';
          countdownStyle.animation = '';
        } else {
          countdownStyle.color = 'rgba(255,255,255,.5)';
          countdownStyle.fontWeight = '400';
          countdownStyle.fontSize = '13px';
          countdownStyle.animation = '';
        }
      }
      tick();
      cdTimer = setInterval(tick, 1000);
    }

    // ===== Actions =====
    function copyToken(tk) { copyText(tk); }

    function bindCard() {
      var key = bindCardKey.value.trim();
      if (!key) { ElementPlus.ElMessage.warning('请输入卡密'); return; }
      fetch('/api/bind-card', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({card_key:key})})
      .then(function(r) { if (r.status===401) { location.href='/login'; return null; } return r.json(); })
      .then(function(d) {
        if (!d) return;
        if (d.ok) { ElementPlus.ElMessage.success('绑定成功'); bindCardKey.value = ''; load(); loadTrend(); }
        else { ElementPlus.ElMessage.error(d.msg || '绑定失败'); }
      }).catch(function() { ElementPlus.ElMessage.error('网络错误'); });
    }

    // ===== Contact Admin =====
    function copyWechat() {
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText('jiejie12530').then(function() { ElementPlus.ElMessage.success('已复制微信号'); });
      } else {
        var ta = document.createElement('textarea'); ta.value = 'jiejie12530'; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
        ElementPlus.ElMessage.success('已复制微信号');
      }
    }

    function openPassword() {
      pwdForm.old = ''; pwdForm.pwd = ''; pwdForm.confirm = '';
      showPwdDialog.value = true;
    }

    function changePassword() {
      if (!pwdForm.old || !pwdForm.pwd) { ElementPlus.ElMessage.warning('请填写完整'); return; }
      if (pwdForm.pwd !== pwdForm.confirm) { ElementPlus.ElMessage.warning('两次密码不一致'); return; }
      fetch('/api/password', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({old_password:pwdForm.old, new_password:pwdForm.pwd})})
      .then(function(r) { return r.json(); })
      .then(function(d) {
        if (d.ok) { ElementPlus.ElMessage.success('修改成功，请重新登录'); setTimeout(function(){ location.href='/login'; }, 1000); }
        else { ElementPlus.ElMessage.error(d.msg || '修改失败'); }
      }).catch(function() { ElementPlus.ElMessage.error('网络错误'); });
    }

    // ===== Regen =====
    function openRegen(id) {
      regenId.value = id;
      newToken.value = '';
      showRegenDialog.value = true;
    }

    function closeRegenDialog() {
      showRegenDialog.value = false;
      newToken.value = '';
    }

    function confirmRegenerate() {
      fetch('/api/tokens/regenerate', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({id:regenId.value})})
      .then(function(r) { return r.json(); })
      .then(function(d) {
        if (d.ok) { newToken.value = d.new_token; load(); }
        else { ElementPlus.ElMessage.error(d.msg || '操作失败'); }
      }).catch(function() { ElementPlus.ElMessage.error('网络错误'); });
    }

    // ===== Plans =====
    function loadPlans() {
      plansLoaded.value = false;
      fetch('/api/plans').then(function(r) { return r.json(); }).then(function(d) {
        if (!d || !d.ok) { plans.value = []; plansLoaded.value = true; return; }
        plans.value = (d.plans || []).sort(function(a,b) { return (a.sort_order||0) - (b.sort_order||0); });
        paymentEnabled = !!d.payment_enabled;
        wechatQrEnabled = !!d.wechat_qr_enabled;
        plansLoaded.value = true;
      }).catch(function() { plans.value = []; plansLoaded.value = true; });
    }

    function createOrder(planId) {
      var plan = plans.value.find(function(p) { return p.id === planId; });
      fetch('/api/orders', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({plan_id:planId})})
      .then(function(r) { return r.json(); })
      .then(function(d) {
        if (!d || !d.ok) { ElementPlus.ElMessage.error((d && d.msg) ? d.msg : '创建订单失败'); return; }
        var price = plan ? (plan.price/100).toFixed(2) : '--';
        // 判断通道：只开微信 → 直接微信扫码；有迅虎 → 走原流程
        var useWechat = !paymentEnabled && wechatQrEnabled;
        if (plan && [300,1800,7000].indexOf(plan.price) >= 0) {
          payWechatAmount.value = plan.price / 100;
        }
        payUseWechat.value = useWechat;
        if (useWechat) {
          // 微信扫码：直接显示收款码
          payOrderNo.value = d.order_no;
          payAmountText.value = price ? '¥' + price : '--';
          payStatus.value = 'waiting';
          payCardKey.value = '';
          payQRUrl.value = '';
          showPayDialog.value = true;
          startPayPoll();
        } else {
          openPayModal(d.order_no, d.qr_base64 || d.url_qrcode, d.url, price);
        }
      }).catch(function() { ElementPlus.ElMessage.error('网络错误'); });
    }

    // ===== Orders =====
    function loadOrders() {
      fetch('/api/orders').then(function(r) { if (r.status===401) return null; return r.json(); })
      .then(function(d) {
        if (!d || !d.ok) { orders.value = []; return; }
        orders.value = d.orders || [];
      }).catch(function() { orders.value = []; });
    }

    // ===== Pay Modal =====
    function openPayModal(orderNo, qrUrl, url, price) {
      payOrderNo.value = orderNo;
      payAmountText.value = price ? '¥' + price : '--';
      payStatus.value = 'waiting';
      payCardKey.value = '';
      payTimeoutText.value = '支付超时，请重新下单';
      payQRUrl.value = '';
      showPayDialog.value = true;
      // Generate QR code locally from payment URL to avoid CORB blocking
      if (url && typeof QRCode !== 'undefined') {
        QRCode.toDataURL(url, {width:200, margin:2, color:{dark:'#000000',light:'#ffffff'}}, function(err, dataUrl) {
          if (!err && dataUrl) { payQRUrl.value = dataUrl; }
        });
      }
      startPayPoll();
    }

    function claimWechatPaid() {
      if (!payOrderNo.value) { ElementPlus.ElMessage.error('订单未创建'); return; }
      payClaiming.value = true;
      fetch('/api/payment/wechat-claim', {method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({order_no: payOrderNo.value, amount_fen: payWechatAmount.value * 100})})
      .then(function(r) { return r.json(); }).then(function(d) {
        if (!d.ok) { ElementPlus.ElMessage.error(d.msg || '提交失败'); payClaiming.value = false; return; }
        payStatus.value = 'wechat_pending';
      }).catch(function() { ElementPlus.ElMessage.error('网络错误'); });
      payClaiming.value = false;
    }

    function startPayPoll() {
      stopPayPoll();
      var startTime = Date.now();
      payPollTimer = setInterval(function() {
        if (Date.now() - startTime > 5*60*1000) {
          stopPayPoll();
          payStatus.value = 'timeout';
          payTimeoutText.value = '支付超时，请重新下单';
          return;
        }
        fetch('/api/payment/status/' + encodeURIComponent(payOrderNo.value)).then(function(r) { return r.json(); }).then(function(d) {
          if (!d) return;
          if (d.status === 'paid') {
            stopPayPoll();
            // 弹窗被关闭后支付成功 → 弹通知让用户重新查看
            if (payClosedWhileWaiting) {
              payClosedWhileWaiting = false;
              ElementPlus.ElNotification({
                title: '支付成功！',
                message: d.bound ? '已自动绑定到您的账号，点击查看' : '您的卡密已生成，点击查看',
                type: 'success',
                duration: 0,
                onClick: function() { showPayDialog.value = true; }
              });
            }
            if (d.bound) {
              payStatus.value = 'success_bound';
            } else {
              payStatus.value = 'success_guest';
              payCardKey.value = d.card_key || '';
            }
            load();
            loadOrders();
          } else if (d.status === 'expired') {
            stopPayPoll();
            payStatus.value = 'timeout';
            payTimeoutText.value = '订单已过期，请重新下单';
          }
        }).catch(function() {});
      }, 3000);
    }

    function stopPayPoll() {
      if (payPollTimer) { clearInterval(payPollTimer); payPollTimer = null; }
    }

    function closePayModal() {
      handlePayDialogClose(function() { showPayDialog.value = false; });
    }

    function handlePayDialogClose(done) {
      if (payStatus.value === 'waiting' || payStatus.value === 'wechat_pending') {
        ElementPlus.ElMessageBox.confirm(
          '支付可能仍在处理中，关闭后如果支付成功会在页面右上角弹出通知。确定关闭？',
          '确认关闭',
          { confirmButtonText: '确定关闭', cancelButtonText: '继续等待', type: 'warning' }
        ).then(function() {
          payClosedWhileWaiting = true;
          done();
        }).catch(function() {
          // 用户点了继续等待
        });
      } else {
        payClosedWhileWaiting = false;
        done();
      }
    }

    function copyPayCardKey() {
      if (!payCardKey.value) return;
      copyText(payCardKey.value);
    }

    // ===== Renew =====
    function openRenewDialog(tokenId, cardType, remark) {
      renewTokenId.value = tokenId;
      renewPlanId.value = '';
      renewRemark.value = remark;
      renewCardType.value = cardType;
      var rankMap = {daily:1, weekly:7, monthly:30};
      var currentRank = rankMap[cardType] || 1;
      renewPlans.value = plans.value.slice().sort(function(a,b) {
        var ra = rankMap[a.card_type] || 1, rb = rankMap[b.card_type] || 1;
        return ra !== rb ? ra - rb : a.price - b.price;
      });
      showRenewDialog.value = true;
    }

    function selectRenewPlan(id) {
      renewPlanId.value = id;
    }

    function renewWithPlan() {
      if (!renewPlanId.value || !renewTokenId.value) { ElementPlus.ElMessage.warning('请选择套餐'); return; }
      var plan = renewPlans.value.find(function(p) { return p.id === renewPlanId.value; });
      fetch('/api/orders', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({plan_id:renewPlanId.value, renew_token_id:renewTokenId.value})})
      .then(function(r) { return r.json(); })
      .then(function(d) {
        if (!d || !d.ok) { ElementPlus.ElMessage.error((d && d.msg) ? d.msg : '创建订单失败'); return; }
        var price = plan ? (plan.price/100).toFixed(2) : '--';
        showRenewDialog.value = false;
        // 判断通道
        var useWechat = !paymentEnabled && wechatQrEnabled;
        if (plan && [300,1800,7000].indexOf(plan.price) >= 0) {
          payWechatAmount.value = plan.price / 100;
        }
        payUseWechat.value = useWechat;
        if (useWechat) {
          payOrderNo.value = d.order_no;
          payAmountText.value = price ? '¥' + price : '--';
          payStatus.value = 'waiting';
          payCardKey.value = '';
          payQRUrl.value = '';
          showPayDialog.value = true;
          startPayPoll();
        } else {
          openPayModal(d.order_no, d.qr_base64 || d.url_qrcode, d.url, price);
        }
      }).catch(function() { ElementPlus.ElMessage.error('网络错误'); });
    }

    // ===== Trend =====
    function getMySlotMult(slotIndex) {
      if ((myView.value !== 'day' && myView.value !== 'today') || !multRanges.value || multRanges.value.length === 0) return 1;
      var hour = slotIndex;
      if (trendData.value && trendData.value.labels && trendData.value.labels[slotIndex]) {
        hour = parseInt(trendData.value.labels[slotIndex].substring(0,2), 10);
      }
      for (var i = 0; i < multRanges.value.length; i++) {
        var r = multRanges.value[i];
        var startH = parseInt(r.start_hour, 10);
        var endH = parseInt(r.end_hour, 10);
        var rMult = parseFloat(r.multiplier);
        if (startH <= endH) {
          if (hour >= startH && hour < endH) return rMult;
        } else {
          if (hour >= startH || hour < endH) return rMult;
        }
      }
      return 1;
    }

    function setMyView(v) {
      myView.value = v;
      loadTrend();
    }

    function setMyDimension(dim) {
      myDimension.value = dim;
      renderMyChart();
    }

    function renderMultBanner() {
      if (!multRanges.value || multRanges.value.length === 0) {
        multBannerHtml.value = '';
        return;
      }
      var now = new Date();
      var cnHour = (now.getUTCHours() + 8) % 24;
      var parts = [];
      var inRange = false;
      multRanges.value.forEach(function(r) {
        var sh = parseInt(r.start_hour, 10);
        var eh = parseInt(r.end_hour, 10);
        var m = parseFloat(r.multiplier);
        var shStr = (sh<10?'0':'')+sh+':00';
        var ehStr = (eh<10?'0':'')+eh+':00';
        parts.push(shStr+'-'+ehStr+' 调用按 <strong>'+m+' 倍</strong> 计算（调用1次 × '+m+' = '+m+'次）');
        if (sh <= eh) { if (cnHour>=sh && cnHour<eh) inRange=true; }
        else { if (cnHour>=sh || cnHour<eh) inRange=true; }
      });
      var html = '<strong>倍率规则：</strong>' + parts.join('&nbsp;&nbsp;|&nbsp;&nbsp;');
      if (inRange) html += '<br><span class="mult-banner-tag">⚡ 当前处于倍率时段</span>';
      multBannerHtml.value = html;
    }

    function loadTrend() {
      fetch('/api/trend?view=' + myView.value).then(function(r) {
        if (r.status===401) { location.href='/login'; return null; }
        return r.json();
      }).then(function(d) {
        if (!d) return;
        trendData.value = d;
        multRanges.value = d.multiplier_ranges || [];
        renderMultBanner();
        renderMyChart();
      });
    }

    function renderMyChart() {
      if (!trendData.value || !trendData.value.labels) return;
      var d = trendData.value;
      var labels = d.labels;
      var datasets = [];

      if (myDimension.value === 'tokens') {
        var promptTotal = (d.prompt_total || []).map(function(v) { return v; });
        var completionTotal = (d.completion_total || []).map(function(v) { return v; });
        datasets.push({label:'输入 Token',data:promptTotal,borderColor:'#f59e0b',backgroundColor:'rgba(245,158,11,0.1)',fill:true,tension:0.3,pointRadius:3});
        datasets.push({label:'输出 Token',data:completionTotal,borderColor:'#10b981',backgroundColor:'rgba(16,185,129,0.1)',fill:true,tension:0.3,pointRadius:3});
        var tkeys = Object.keys(d.trend);
        if (tkeys.length > 1) {
          var promptTrend = d.prompt_trend || {};
          var completionTrend = d.completion_trend || {};
          tkeys.forEach(function(tid, i) {
            var t = (d.tokens||[]).find(function(x){return x.id===tid});
            var name = t ? (t.username||t.display) : tid;
            if (promptTrend[tid]) {
              datasets.push({label:name+' Prompt',data:promptTrend[tid].map(function(v){return v}),borderColor:'#38bdf8',backgroundColor:'transparent',fill:false,tension:0.3,pointRadius:2,borderWidth:2});
            }
            if (completionTrend[tid]) {
              datasets.push({label:name+' Completion',data:completionTrend[tid].map(function(v){return v}),borderColor:'#a78bfa',backgroundColor:'transparent',fill:false,tension:0.3,pointRadius:2,borderWidth:2});
            }
          });
        }
      } else {
        var tkeys = Object.keys(d.trend);
        if (tkeys.length === 0) {
          datasets.push({label:'调用量',data:labels.map(function(){return 0}),borderColor:'#e94560',backgroundColor:'rgba(233,69,96,0.1)',fill:true,tension:0.3,pointRadius:3});
        } else if (tkeys.length === 1) {
          var raw = d.trend[tkeys[0]];
          var data = raw.map(function(v,i){return +(v*getMySlotMult(i)).toFixed(2)});
          var totalCnt = data.reduce(function(a,b){return a+b},0);
          var tk = d.tokens && d.tokens[0];
          var name = tk ? (tk.username||tk.display) : 'Token';
          if (totalCnt>0) name += ' ('+totalCnt+'次)';
          datasets.push({label:name,data:data,borderColor:'#e94560',backgroundColor:'rgba(233,69,96,0.1)',fill:true,tension:0.3,pointRadius:3});
        } else {
          tkeys.forEach(function(tid, i) {
            var raw = d.trend[tid];
            var data = raw.map(function(v,si){return +(v*getMySlotMult(si)).toFixed(2)});
            var totalCnt = data.reduce(function(a,b){return a+b},0);
            var t = (d.tokens||[]).find(function(x){return x.id===tid});
            var name = t ? (t.username||t.display) : tid;
            if (totalCnt>0) name += ' ('+totalCnt+'次)';
            datasets.push({label:name,data:data,borderColor:myColors[i%myColors.length],backgroundColor:'transparent',tension:0.3,pointRadius:2,borderWidth:2});
          });
        }
      }

      var canvas = document.getElementById('myTrendChart');
      if (!canvas) return;
      var ctx = canvas.getContext('2d');
      if (myChart) myChart.destroy();
      myChart = new Chart(ctx, {
        type:'line',
        data:{labels:labels, datasets:datasets},
        options:{
          responsive:true, maintainAspectRatio:true,
          interaction:{mode:'index',intersect:false},
          plugins:{legend:{labels:{color:'rgba(255,255,255,.5)',font:{size:11}}}},
          scales:{
            x:{ticks:{color:'rgba(255,255,255,.3)',maxRotation:45,font:{size:10}},grid:{color:'rgba(255,255,255,.04)'}},
            y:{ticks:{color:'rgba(255,255,255,.3)'},grid:{color:'rgba(255,255,255,.04)'},beginAtZero:true}
          }
        }
      });
    }

    // ===== Lifecycle =====
    onMounted(function() {
      load();
      loadPlans();
      loadOrders();
      loadTrend();
    });

    onUnmounted(function() {
      if (cdTimer) { clearInterval(cdTimer); cdTimer = null; }
      stopPayPoll();
    });

    // Export tokens to window for Live2D buildUsageSummary
    window._userTokens = tokens;

    return {
      tokens, tokenUsage, plans, plansLoaded, orders,
      expireBannerVisible, expireDate, expireDateColor, countdownText, countdownStyle,
      showPwdDialog, showRegenDialog, showRenewDialog, showPayDialog,
      pwdForm, regenId, newToken,
      renewTokenId, renewPlanId, renewPlans, renewRemark, renewCardType,
      payQRUrl, payAmountText, payStatus, payCardKey, payTimeoutText,
      payUseWechat, payWechatAmount, payClaiming,
      bindCardKey,
      showContactDialog, copyWechat,
      myView, myDimension, multRanges, multBannerHtml,
      formatTok, planTypeName, orderStatusText,
      getTokenExpiry, getUsageDisplay, getUsageHoverTitle,
      getRenewPlanDetail, getRenewBadge,
      copyToken, bindCard,
      openPassword, changePassword,
      openRegen, closeRegenDialog, confirmRegenerate,
      createOrder, claimWechatPaid, copyPayCardKey, closePayModal, handlePayDialogClose,
      openRenewDialog, selectRenewPlan, renewWithPlan,
      setMyView, setMyDimension
    };
  }
});

app.use(ElementPlus);
app.mount('#app');

/* ===== Star Background Animation (outside Vue) ===== */
(function(){
  var canvas=document.getElementById('bg');
  if(!canvas)return;
  var ctx=canvas.getContext('2d');
  var w,h;
  function resize(){w=canvas.width=window.innerWidth;h=canvas.height=window.innerHeight;initStars()}
  var stars=[],shooters=[],constellations=[];
  function initStars(){
    stars=[];
    var count=Math.min(350,Math.floor(w*h/3000));
    for(var i=0;i<count;i++){
      var type=Math.random();
      var depth=Math.random();
      stars.push({
        x:Math.random()*w*1.2-w*0.1,y:Math.random()*h*1.2-h*0.1,
        r:type>.93?Math.random()*3+2:type>.7?Math.random()*1.8+.8:Math.random()*1+.3,
        baseA:type>.93?.9:type>.7?.55:Math.random()*.35+.2,
        speed:Math.random()*.008+.002,
        phase:Math.random()*Math.PI*2,
        color:type>.92?'#c4b5fd':type>.84?'#fcd34d':type>.78?'#93c5fd':type>.74?'#f9a8d4':'#e2e8f0',
        depth:depth,
        vx:(Math.random()-.5)*.15*(1+depth*0.5),
        vy:(Math.random()-.5)*.1*(1+depth*0.5)
      });
    }
    constellations=[];
    for(var c=0;c<6;c++){
      var cx=Math.random()*w,cy=Math.random()*h;
      var pts=[];
      var n=Math.floor(Math.random()*4)+3;
      for(var j=0;j<n;j++){
        pts.push({x:cx+(Math.random()-.5)*220,y:cy+(Math.random()-.5)*220});
      }
      constellations.push(pts);
    }
  }
  function spawnShooter(){
    if(shooters.length>4)return;
    var fromLeft=Math.random()>.5;
    shooters.push({
      x:fromLeft?Math.random()*w*0.5:w*0.5+Math.random()*w*0.5,
      y:Math.random()*h*0.4,
      vx:fromLeft?(Math.random()*5+4):-(Math.random()*5+4),
      vy:Math.random()*4+2,
      life:1,len:Math.random()*80+50
    });
  }
  var t=0;
  var currentParallax=0,currentParallaxY=0;
  function draw(){
    ctx.clearRect(0,0,w,h);
    t++;
    var galaxyCx=w*0.72,cy=h*0.22;
    for(var arm=0;arm<4;arm++){
      ctx.beginPath();
      ctx.strokeStyle='rgba(139,92,246,'+(0.08)+')';
      ctx.lineWidth=16;
      for(var a=0;a<Math.PI*2;a+=0.04){
        var r=20+a*35;
        var angle=a+arm*(Math.PI/2)+t*0.0008;
        var gx=galaxyCx+Math.cos(angle)*r;
        var gy=cy+Math.sin(angle)*r*0.45;
        if(a===0)ctx.moveTo(gx,gy);else ctx.lineTo(gx,gy);
      }
      ctx.stroke();
    }
    ctx.beginPath();ctx.arc(galaxyCx,cy,15,0,Math.PI*2);
    ctx.fillStyle='rgba(196,181,253,'+(0.12+Math.sin(t*0.02)*0.05)+')';ctx.fill();
    ctx.beginPath();ctx.arc(galaxyCx,cy,6,0,Math.PI*2);
    ctx.fillStyle='rgba(255,255,255,0.3)';ctx.fill();
    for(var i=0;i<constellations.length;i++){
      var c=constellations[i];
      ctx.beginPath();
      ctx.strokeStyle='rgba(148,163,184,'+(0.12+Math.sin(t*0.012+i)*0.05)+')';
      ctx.lineWidth=1;
      for(var j=0;j<c.length;j++){
        if(j===0)ctx.moveTo(c[j].x,c[j].y);else ctx.lineTo(c[j].x,c[j].y);
      }
      ctx.closePath();ctx.stroke();
      for(var j=0;j<c.length;j++){
        ctx.beginPath();ctx.arc(c[j].x,c[j].y,3,0,Math.PI*2);
        ctx.fillStyle='rgba(199,210,224,'+(0.4+Math.sin(t*0.018+j*1.5)*0.2)+')';ctx.fill();
        ctx.beginPath();ctx.arc(c[j].x,c[j].y,8,0,Math.PI*2);
        ctx.fillStyle='rgba(199,210,224,0.06)';ctx.fill();
      }
    }
    for(var i=0;i<stars.length;i++){
      var s=stars[i];
      var a=s.baseA+Math.sin(t*s.speed+s.phase)*s.baseA*.5;
      if(a<.02)continue;
      s.x+=s.vx;s.y+=s.vy;
      if(s.x<-20)s.x=w+20;if(s.x>w+20)s.x=-20;
      if(s.y<-20)s.y=h+20;if(s.y>h+20)s.y=-20;
      var px=s.x+currentParallax*s.depth*25;
      var py=s.y+currentParallaxY*s.depth*25;
      ctx.beginPath();ctx.arc(px,py,s.r*(0.6+s.depth*0.6),0,Math.PI*2);
      ctx.fillStyle=s.color;ctx.globalAlpha=a*(0.5+s.depth*0.5);ctx.fill();ctx.globalAlpha=1;
      if(s.r>2.5){
        ctx.beginPath();ctx.arc(px,py,s.r*4,0,Math.PI*2);
        ctx.fillStyle=s.color;ctx.globalAlpha=a*.18;ctx.fill();ctx.globalAlpha=1;
        ctx.beginPath();ctx.moveTo(px-s.r*7,py);ctx.lineTo(px+s.r*7,py);
        ctx.moveTo(px,py-s.r*7);ctx.lineTo(px,py+s.r*7);
        ctx.strokeStyle=s.color;ctx.globalAlpha=a*.08;ctx.lineWidth=.6;ctx.stroke();ctx.globalAlpha=1;
        ctx.beginPath();ctx.moveTo(px-s.r*5,py-s.r*5);ctx.lineTo(px+s.r*5,py+s.r*5);
        ctx.moveTo(px+s.r*5,py-s.r*5);ctx.lineTo(px-s.r*5,py+s.r*5);
        ctx.strokeStyle=s.color;ctx.globalAlpha=a*.04;ctx.lineWidth=.4;ctx.stroke();ctx.globalAlpha=1;
      }
    }
    if(Math.random()<.025)spawnShooter();
    for(var i=shooters.length-1;i>=0;i--){
      var sh=shooters[i];
      sh.x+=sh.vx;sh.y+=sh.vy;sh.life-=.012;
      if(sh.life<=0){shooters.splice(i,1);continue}
      var dist=Math.sqrt(sh.vx*sh.vx+sh.vy*sh.vy);
      var tailX=sh.x-sh.vx/dist*sh.len;
      var tailY=sh.y-sh.vy/dist*sh.len;
      var grad=ctx.createLinearGradient(sh.x,sh.y,tailX,tailY);
      grad.addColorStop(0,'rgba(255,255,255,'+sh.life+')');
      grad.addColorStop(0.2,'rgba(196,181,253,'+sh.life*0.7+')');
      grad.addColorStop(0.5,'rgba(139,92,246,'+sh.life*0.3+')');
      grad.addColorStop(1,'rgba(139,92,246,0)');
      ctx.beginPath();ctx.moveTo(sh.x,sh.y);ctx.lineTo(tailX,tailY);
      ctx.strokeStyle=grad;ctx.lineWidth=2.5;ctx.stroke();
      ctx.beginPath();ctx.arc(sh.x,sh.y,3,0,Math.PI*2);
      ctx.fillStyle='rgba(255,255,255,'+sh.life+')';ctx.fill();
      ctx.beginPath();ctx.arc(sh.x,sh.y,8,0,Math.PI*2);
      ctx.fillStyle='rgba(196,181,253,'+sh.life*0.2+')';ctx.fill();
    }
    requestAnimationFrame(draw);
  }
  window.addEventListener('resize',resize);resize();
  draw();
})();

/* ===== Mascot AI Assistant (outside Vue) ===== */
var _mascotEndpoints=[];
var _mascotAllDown=false;
var _mascotMsgHistory=[];
var _live2dModel = null;
var _pixiApp = null;
var _currentModelUrl = 'https://fastly.jsdelivr.net/gh/fghrsh/live2d_api/model/ShizukuTalk/shizuku-48/index.json';
var _costumeMap = {
  '海王星':'https://fastly.jsdelivr.net/gh/fghrsh/live2d_api/model/HyperdimensionNeptunia/neptune_classic/index.json',
  'Kar98k':'https://raw.githubusercontent.com/hacxy/l2d-models/main/models/Kar98k-normal/model.json',
  'KP31':'https://raw.githubusercontent.com/hacxy/l2d-models/main/models/kp31/model.json',
  'HK416':'https://raw.githubusercontent.com/hacxy/l2d-models/main/models/HK416-1-normal/model.json',
  '蒂亚':'https://fastly.jsdelivr.net/gh/fghrsh/live2d_api/model/Potion-Maker/Tia/index.json',
  '皮奥':'https://fastly.jsdelivr.net/gh/fghrsh/live2d_api/model/Potion-Maker/Pio/index.json'
};
var _expressionMap={
  '开心':'happy','高兴':'happy','笑':'happy','嘻嘻':'happy','哈哈':'happy',
  '害羞':'shy','脸红':'shy','不好意思':'shy','羞':'shy',
  '惊讶':'surprise','哇':'surprise','吓':'surprise','诶':'surprise',
  '悲伤':'sad','哭':'sad','呜':'sad','难过':'sad','伤心':'sad','泪':'sad',
  '生气':'angry','哼':'angry','气':'angry',
  '喜欢':'love','爱':'love','心动':'love','♥':'love',
  '思考':'thinking','嗯':'thinking','想':'thinking',
  '兴奋':'excited','太好了':'excited','耶':'excited',
  '困':'sleepy','累':'sleepy','打瞌睡':'sleepy','睡觉':'sleepy'
};
var _fallbackReplies=[
  '主人～小月现在有点累，等下再来找我聊天吧～',
  '呜...信号不太好呢，小月先休息一下哦',
  '主人今天也辛苦了！小月虽然暂时不能说话，但一直在你身边哦～',
  '啊呀，脑子有点转不过来了...让我休息一下下',
  '小月在这里陪着你呢～虽然现在不能聊天，但可以戳戳我玩哦！'
];

function initMascot(){
  fetch('/api/mascot-config').then(function(r){return r.json()}).then(function(d){
    if(!d.enabled){return;}
    var _hasModels=false;
    if(d.models&&d.models.length){_hasModels=true;}
    else{try{_mascotEndpoints=JSON.parse(d.endpoints||'[]');if(_mascotEndpoints.length)_hasModels=true}catch(e){}}
    if(!_hasModels){return;}
    var wrap=document.getElementById('mascotWrap');
    wrap.style.display='block';
    initLive2D();
    bindMascotDrag();
    bindMascotHover();
    /* welcome bubble */
    var bubble=document.getElementById('mascotBubble');
    var tokenStatus=checkTokenStatus();
    if(tokenStatus.expired){bubble.textContent='呜...主人的Token过期了呢...小月好难过';}
    else if(tokenStatus.expiringSoon){bubble.textContent='主人...你的Token快过期了，小月好担心...';}
    else if(tokenStatus.lowQuota){bubble.textContent='主人，Token次数不多了呢，要省着用哦～';}
    else{bubble.textContent='你好呀～我是小月，月亮代理人，有什么可以帮你的吗？';}
    setTimeout(function(){bubble.classList.add('show')},1000);
    setTimeout(function(){bubble.classList.remove('show');bubble.classList.add('hide')},4000);
  }).catch(function(){});
}

function initLive2D(){
  var container = document.getElementById('live2dContainer');
  if(!container || typeof PIXI === 'undefined') return;

  _pixiApp = new PIXI.Application({
    view: document.createElement('canvas'),
    backgroundAlpha: 0,
    autoStart: true,
    width: 280,
    height: 600,
    resolution: window.devicePixelRatio || 1,
    autoDensity: true
  });
  container.appendChild(_pixiApp.view);

  var modelUrl = _currentModelUrl;

  PIXI.live2d.Live2DModel.from(modelUrl).then(function(model){
    _live2dModel = model;
    _pixiApp.stage.addChild(model);

    model.anchor.set(0.5, 0.5);
    model.x = 140;
    model.y = 300;
    /* Scale using internal model original dimensions */
    var mw = model.width, mh = model.height;
    try{mw=model.internalModel.originalWidth;mh=model.internalModel.originalHeight}catch(e){}
    var sc = Math.min(280/mw, 600/mh)*0.9;
    model.scale.set(sc);

    /* Click/hit interaction */
    var _clickReactions = [
      {expr:'[害羞]',part:'脸'},{expr:'[开心]',part:'头'},{expr:'[惊讶]',part:'肩膀'},
      {expr:'[害羞]',part:'手'},{expr:'[思考]',part:'头'},{expr:'[兴奋]',part:'头'}
    ];
    model.on('hit', function(hitAreas){
      if(!hitAreas || !hitAreas.length) return;
      if(document.getElementById('mascotChat').style.display !== 'none') return;

      var reaction = _clickReactions[Math.floor(Math.random() * _clickReactions.length)];
      triggerExpression(reaction.expr);

      if(_mascotEndpoints.length > 0 && !_mascotAllDown){
        _mascotMsgHistory.push({role:'user',content:'[互动]主人戳了小月的'+reaction.part});
        if(_mascotMsgHistory.length > 20) _mascotMsgHistory = _mascotMsgHistory.slice(-20);
        var messages = _mascotMsgHistory.slice(-4);
        fetch('/api/mascot-chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:messages,type:'touch',touch_part:reaction.part})}).then(function(r){
          if(!r.ok){return r.json().then(function(d){})};
          return r.text();
        }).then(function(txt){
          if(!txt)return;
          txt.split('\n').forEach(function(line){
            if(line.indexOf('data:')===0&&line.indexOf('[DONE]')===-1){
              try{var d=JSON.parse(line.substring(5));if(d.choices&&d.choices[0]&&d.choices[0].delta){var c=d.choices[0].delta.content||'';if(c)_mascotMsgHistory.push({role:'assistant',content:c});triggerMascotExpression(c)}}catch(e){}
            }
          });
        }).catch(function(){});return;
      }
    });
  }).catch(function(err){
    console.warn('Live2D model load failed:', err);
  });
}

/* Hover bubble on entire mascot wrap */
var _bubbleHideTimer = null;
function bindMascotHover(){
  var wrap = document.getElementById('mascotWrap');
  var bubble = document.getElementById('mascotBubble');
  var hoverTips = ['有什么可以帮你的吗？','主人～戳戳我呀','想和我聊天吗？','主人今天辛苦了～','小月在这里哦～'];
  wrap.addEventListener('mouseenter', function(){
    if(document.getElementById('mascotChat').style.display !== 'none') return;
    if(_bubbleHideTimer){clearTimeout(_bubbleHideTimer);_bubbleHideTimer=null;}
    bubble.textContent = hoverTips[Math.floor(Math.random()*hoverTips.length)];
    bubble.classList.remove('hide');
    bubble.classList.add('show');
  });
  wrap.addEventListener('mouseleave', function(){
    bubble.classList.remove('show');
    bubble.classList.add('hide');
    _bubbleHideTimer = setTimeout(function(){bubble.classList.remove('hide');},1500);
  });
}

/* Costume switching */
function switchCostume(costumeName){
  var modelUrl = _costumeMap[costumeName];
  if(!modelUrl || modelUrl === _currentModelUrl) return;
  _currentModelUrl = modelUrl;
  if(!_pixiApp) return;
  if(_live2dModel){_pixiApp.stage.removeChild(_live2dModel);_live2dModel.destroy();_live2dModel=null;}
  PIXI.live2d.Live2DModel.from(modelUrl).then(function(model){
    _live2dModel = model;
    _pixiApp.stage.addChild(model);
    model.anchor.set(0.5, 0.5);
    model.x = 140;
    model.y = 300;
    var mw = model.width, mh = model.height;
    try{mw=model.internalModel.originalWidth;mh=model.internalModel.originalHeight}catch(e){}
    var sc = Math.min(280/mw, 600/mh)*0.9;
    model.scale.set(sc);
    model.on('hit', function(hitAreas){
      if(!hitAreas || !hitAreas.length) return;
      if(document.getElementById('mascotChat').style.display !== 'none') return;
      var reactions = [{expr:'[害羞]',part:'脸'},{expr:'[开心]',part:'头'},{expr:'[惊讶]',part:'肩膀'}];
      var r = reactions[Math.floor(Math.random()*reactions.length)];
      triggerExpression(r.expr);
    });
  }).catch(function(){});
}

function parseCostumeTag(text){
  var m = text.match(/\[变装[:：](.+?)\]/);
  return m ? m[1] : null;
}

function toggleMascotChat(){
  var chat=document.getElementById('mascotChat');
  var bubble=document.getElementById('mascotBubble');
  if(chat.style.display==='none'){
    chat.style.display='flex';
    bubble.classList.remove('show');
    bubble.classList.add('hide');
    document.getElementById('mascotInput').focus();
  }else{
    chat.style.display='none';
  }
  if(!chat._stopPropAdded){
    chat.addEventListener('mousedown',function(e){e.stopPropagation()},false);
    chat.addEventListener('click',function(e){e.stopPropagation()},false);
    chat._stopPropAdded=true;
  }
}

function minimizeMascot(){
  document.getElementById('mascotWrap').style.transform='translateX(9999px)';
  document.getElementById('mascotWrap').style.pointerEvents='none';
  document.getElementById('mascotMinBtn').style.display='flex';
}

function restoreMascot(){
  document.getElementById('mascotWrap').style.transform='';
  document.getElementById('mascotWrap').style.pointerEvents='';
  document.getElementById('mascotMinBtn').style.display='none';
}

function sendMascotMsg(){
  var input=document.getElementById('mascotInput');
  var msg=input.value.trim();
  if(!msg)return;
  input.value='';
  addMascotMsg('user',msg);
  callMascotAPI(msg);
}

function addMascotMsg(type,text){
  var msgs=document.getElementById('mascotMsgs');
  var div=document.createElement('div');
  div.className='mascot-msg '+type;
  div.textContent=text;
  msgs.appendChild(div);
  msgs.scrollTop=msgs.scrollHeight;
  return div;
}

function triggerExpression(text){
  var found=null;
  var keys=Object.keys(_expressionMap).sort(function(a,b){return b.length-a.length});
  for(var i=0;i<keys.length;i++){
    if(text.indexOf('['+keys[i]+']')!==-1){found=_expressionMap[keys[i]];break;}
  }
  if(!found)return;

  /* 1) CSS animation on model container */
  var animMap={happy:'bounce',shy:'wiggle',surprise:'jump',sad:'tilt',angry:'shake',love:'bounce',thinking:'tilt',excited:'jump',sleepy:'tilt'};
  var emojiMap={happy:'😊',shy:'😳',surprise:'😮',sad:'😢',angry:'😤',love:'❤️',thinking:'🤔',excited:'🎉',sleepy:'😴'};
  var container=document.getElementById('live2dContainer');
  if(container){
    var anim=animMap[found]||'bounce';
    container.classList.remove('bounce','wiggle','jump','tilt','shake');
    void container.offsetWidth;
    container.classList.add(anim);
    setTimeout(function(){container.classList.remove(anim);},600);
  }

  /* 2) Floating emoji */
  if(container){
    var emoji=document.createElement('div');
    emoji.className='mascot-float-emoji';
    emoji.textContent=emojiMap[found]||'✨';
    emoji.style.left=(60+Math.random()*120)+'px';
    emoji.style.top=(20+Math.random()*80)+'px';
    container.appendChild(emoji);
    setTimeout(function(){emoji.remove();},1300);
  }

  /* 3) Live2D motion (subtle, as backup) */
  if(_live2dModel){
    var motionMap={happy:['tap_body','flick_head'],shy:['tap_body','shake'],surprise:['pinch_in','tap_body'],sad:['shake','idle'],angry:['shake','tap_body'],love:['tap_body','flick_head'],thinking:['flick_head','idle'],excited:['tap_body','flick_head'],sleepy:['idle','shake']};
    var motions=motionMap[found]||['tap_body','idle'];
    for(var mi=0;mi<motions.length;mi++){try{_live2dModel.motion(motions[mi]);break;}catch(e){}}
    try{_live2dModel.expression();}catch(e){}
  }
}

function stripExpressionTags(text){
  return text.replace(/\[[^\]]{1,20}\]/g,'').trim();
}

function callMascotAPI(msg){
  if(_mascotAllDown){
    var reply=_fallbackReplies[Math.floor(Math.random()*_fallbackReplies.length)];
    var aiDiv=addMascotMsg('ai','');
    typeMascotReply(aiDiv,reply);
    return;
  }
  _mascotMsgHistory.push({role:'user',content:msg});
  if(_mascotMsgHistory.length>20)_mascotMsgHistory=_mascotMsgHistory.slice(-20);

  // 系统提示词由后端构建，前端只发用户消息
  var messages=_mascotMsgHistory.slice(-10);

  tryEndpoint(0,messages);
}

function tryEndpoint(startIdx,messages){
  /* Call backend proxy - it handles failover and real API keys */
  var aiDiv=addMascotMsg('ai','');
  aiDiv.classList.add('typing');
  var fullText='';

  fetch('/api/mascot-chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:messages,type:'chat'})}).then(function(r){
    if(!r.ok){
      /* non-stream error response */
      return r.json().then(function(d){
        aiDiv.classList.remove('typing');
        var fallback=_fallbackReplies[Math.floor(Math.random()*_fallbackReplies.length)];
        aiDiv.textContent=fallback;
      }).catch(function(){
        aiDiv.classList.remove('typing');
        aiDiv.textContent='呜...连接不上了...';
      });
    }
    /* stream SSE */
    var reader=r.body.getReader();
    var decoder=new TextDecoder();
    function pump(){
      reader.read().then(function(result){
        if(result.done){
          aiDiv.classList.remove('typing');
          if(fullText){
            triggerExpression(fullText);
            var costume=parseCostumeTag(fullText);
            if(costume)switchCostume(costume);
            aiDiv.textContent=stripExpressionTags(fullText);
            _mascotMsgHistory.push({role:'assistant',content:fullText});
          }
          return;
        }
        var chunk=decoder.decode(result.value,{stream:true});
        var lines=chunk.split('\n');
        lines.forEach(function(line){
          if(line.indexOf('data:')===0){
            var data=line.slice(5).trim();
            if(data==='[DONE]')return;
            try{
              var j=JSON.parse(data);
              var delta=j.choices&&j.choices[0]&&j.choices[0].delta;
              if(delta&&delta.content){
                fullText+=delta.content;
                aiDiv.textContent=stripExpressionTags(fullText);
              }
            }catch(e){}
          }
        });
        pump();
      });
    }
    pump();
  }).catch(function(){
    aiDiv.classList.remove('typing');
    var fallback=_fallbackReplies[Math.floor(Math.random()*_fallbackReplies.length)];
    aiDiv.textContent=fallback;
  });
}

function typeMascotReply(el,text){
  var i=0;
  el.textContent='';
  function step(){
    if(i<text.length){el.textContent+=text[i];i++;setTimeout(step,40);}
  }
  step();
}

function buildUsageSummary(){
  /* Read from Vue reactive ref via window._userTokens */
  var _tokens = window._userTokens;
  var list = _tokens && _tokens.__v_raw ? _tokens.__v_raw : (_tokens || []);
  if(!list.length)return '';
  var parts=[];
  var totalUsed=0,totalLimit=0,validCount=0,expiredCount=0;
  var cardTypeMap={'daily':'日卡','weekly':'周卡','monthly':'月卡'};
  list.forEach(function(t){
    var cc = Math.round(t.window_weighted || t.call_count || 0);
    var cl=t.call_limit;
    totalUsed+=cc;
    if(cl && cl > 0)totalLimit+=cl;
    if(t.expired){expiredCount++}else{validCount++}
    var remark=t.remark||t.token||'';
    if(remark.length>20)remark=remark.substring(0,20)+'...';
    var ct=cardTypeMap[t.card_type]||t.card_type||'未知';
    if(t.pending_card_type){ct+='→ '+(cardTypeMap[t.pending_card_type]||t.pending_card_type)+'(到期后生效)';}
    var status=t.expired?'已过期':'有效';
    var info=remark+'('+ct+') 状态:'+status+' 已用:'+cc+'次';
    if(cl === -1){
      info+='/无限制';
    }else if(cl && cl > 0){
      info+='/'+cl+'次';
    }else if(cl === null){
      info+='/未设置';
    }
    var exp=t.expires_at||'';
    if(!exp&&t.expires_after_days){
      if(t.first_used_at){
        var fd=new Date(t.first_used_at.replace(/-/g,'/'));
        fd.setDate(fd.getDate()+parseInt(t.expires_after_days,10));
        var fmm=fd.getMonth()+1;var fdd=fd.getDate();
        exp=fd.getFullYear()+'-'+(fmm<10?'0':'')+fmm+'-'+(fdd<10?'0':'')+fdd;
      }else{exp='首次调用后'+t.expires_after_days+'天'}
    }
    if(!exp)exp='永不过期';
    info+=' 过期:'+exp;
    parts.push(info);
  });
  var summary='共'+list.length+'个Token，'+validCount+'个有效，'+expiredCount+'个已过期。';
  if(totalLimit)summary+='累计已用'+totalUsed+'/'+totalLimit+'次。';
  else summary+='累计已用'+totalUsed+'次。';
  summary+='详情：'+parts.join('；');
  return summary;
}
function checkTokenStatus(){
  var result={expired:false,expiringSoon:false,lowQuota:false};
  var cd=document.getElementById('expireCountdown');
  if(cd){
    var txt=cd.textContent||'';
    if(txt.indexOf('已过期')!==-1)result.expired=true;
    else if(txt.indexOf('剩余')!==-1){
      if(txt.indexOf('天')===-1||txt.indexOf('0天')!==-1)result.expiringSoon=true;
    }
  }
  return result;
}

var _mascotWasDragging=false;
var _clickOnModel=false;
/* Drag */
function bindMascotDrag(){
  var wrap=document.getElementById('mascotWrap');
  var dragging=false,startX,startY,startLeft,startTop,moved;
  wrap.addEventListener('mousedown',function(e){
    if(e.target.closest('.mascot-chat')||e.target.closest('.mascot-hide')||e.target.closest('.mascot-chat-btn')||e.target.tagName==='INPUT')return;
    dragging=true;moved=false;_mascotWasDragging=false;
    _clickOnModel=(e.target.tagName==='CANVAS');
    startX=e.clientX;startY=e.clientY;
    var rect=wrap.getBoundingClientRect();
    startLeft=rect.left;startTop=rect.top;
    wrap.classList.add('dragging');
    e.preventDefault();
  });
  document.addEventListener('mousemove',function(e){
    if(!dragging)return;
    var dx=e.clientX-startX,dy=e.clientY-startY;
    if(Math.abs(dx)+Math.abs(dy)>5){moved=true;_mascotWasDragging=true;}
    wrap.style.left=(startLeft+dx)+'px';
    wrap.style.top=(startTop+dy)+'px';
    wrap.style.right='auto';wrap.style.bottom='auto';
  });
  document.addEventListener('mouseup',function(){
    if(!dragging)return;
    dragging=false;
    wrap.classList.remove('dragging');
    if(!moved&&!_clickOnModel)toggleMascotChat();
    setTimeout(function(){_mascotWasDragging=false;},100);
  });
  /* Touch support */
  wrap.addEventListener('touchstart',function(e){
    if(e.target.closest('.mascot-chat')||e.target.closest('.mascot-hide')||e.target.closest('.mascot-chat-btn')||e.target.tagName==='INPUT')return;
    dragging=true;moved=false;_mascotWasDragging=false;
    _clickOnModel=(e.target.tagName==='CANVAS');
    var t=e.touches[0];startX=t.clientX;startY=t.clientY;
    var rect=wrap.getBoundingClientRect();
    startLeft=rect.left;startTop=rect.top;
    wrap.classList.add('dragging');
  },{passive:true});
  document.addEventListener('touchmove',function(e){
    if(!dragging)return;
    var t=e.touches[0];
    var dx=t.clientX-startX,dy=t.clientY-startY;
    if(Math.abs(dx)+Math.abs(dy)>5){moved=true;_mascotWasDragging=true;}
    wrap.style.left=(startLeft+dx)+'px';
    wrap.style.top=(startTop+dy)+'px';
    wrap.style.right='auto';wrap.style.bottom='auto';
  },{passive:true});
  document.addEventListener('touchend',function(){
    if(!dragging)return;
    dragging=false;
    wrap.classList.remove('dragging');
    if(!moved&&!_clickOnModel)toggleMascotChat();
    setTimeout(function(){_mascotWasDragging=false;},100);
  });
}

/* Click interaction - handled by Live2D model hit events */
var _mascotLastClickEvent=null;

/* Init mascot after page load */
initMascot();
