#!/usr/bin/env node
// codebuddy-mas-ui.js — codebuddy-mas 本地 Web 控制台
// 由 `codebuddy-mas ui` 启动：仅监听 127.0.0.1，数据全部复用包装器的
// session 子命令（含 --json）。Node 标准库实现，无第三方依赖。
"use strict";

const http = require("http");
const os = require("os");
const { spawnSync } = require("child_process");

function argvVal(name) {
  const i = process.argv.indexOf("--" + name);
  return i >= 0 && process.argv[i + 1] != null ? process.argv[i + 1] : null;
}
const SCRIPT = argvVal("script") || "";
const SESSIONS_FILE = argvVal("sessions-file") || "";
const LANG = argvVal("lang") === "en" ? "en" : "zh";
const PORT = parseInt(argvVal("port") || "5217", 10) || 5217;
const HOST = argvVal("host") || "0.0.0.0";
const LOOPBACK_ONLY = HOST === "127.0.0.1" || HOST === "localhost" || HOST === "::1";

const zh = {
  title: "codebuddy-mas 控制台",
  subtitle: "本地会话与积分",
  sessions: "会话",
  refresh: "刷新",
  quotaAll: "查询全部积分",
  colName: "名称",
  colKind: "类型",
  colDesc: "说明",
  colActions: "操作",
  builtin: "[内置]",
  custom: "[自定义]",
  poolBadge: "[池]",
  poolMembersW: "成员",
  poolPolicyW: "策略",
  quotaBtn: "积分",
  removeBtn: "删除",
  copyBtn: "复制启动命令",
  copied: "已复制",
  addTitle: "添加自定义会话",
  fName: "名称",
  fNameHint: "字母开头，仅字母/数字/_/-",
  fDesc: "说明",
  fEnv: "路由环境",
  envExt: "external（国际版）",
  envInt: "internal（国内版）",
  fCred: "凭据 JSON（可选；留空则进入 CLI 后 /login）",
  addBtn: "添加",
  confirmRemove: "确认删除会话",
  quotaTitle: "积分用量",
  remain: "合计剩余",
  total: "可用套餐总额",
  earliest: "最近到期",
  composition: "构成（按套餐汇总，仅统计有剩余的包）",
  detailActive: "到期明细（剩余>0，按到期时间升序）",
  detailExhausted: "已耗尽",
  pkgName: "套餐",
  pkgCount: "包数",
  pkgRemainSum: "剩余合计",
  pkgTotalSum: "总额",
  pkgRemain: "剩余",
  progress: "进度",
  pkgEnd: "到期",
  pkgStatus: "状态",
  stActive: "生效中",
  stExhausted: "已耗尽",
  stOther: "状态",
  queryFail: "查询失败",
  badName: "名称需以字母开头，仅含字母、数字、下划线、连字符",
  opFail: "操作失败",
  note: "默认监听所有网卡供局域网访问（开发阶段暂无访问控制），请只在可信网络使用。凭据与 token 不会出现在本页面，请勿把端口暴露到公网。"
};
const en = {
  title: "codebuddy-mas console",
  subtitle: "local sessions & credits",
  sessions: "Sessions",
  refresh: "Refresh",
  quotaAll: "Query all credits",
  colName: "Name",
  colKind: "Kind",
  colDesc: "Description",
  colActions: "Actions",
  builtin: "[builtin]",
  custom: "[custom]",
  poolBadge: "[pool]",
  poolMembersW: "members",
  poolPolicyW: "policy",
  quotaBtn: "Credits",
  removeBtn: "Remove",
  copyBtn: "Copy launch command",
  copied: "Copied",
  addTitle: "Add custom session",
  fName: "Name",
  fNameHint: "letter first; letters/digits/_/- only",
  fDesc: "Description",
  fEnv: "Routing environment",
  envExt: "external (international)",
  envInt: "internal (China)",
  fCred: "Credential JSON (optional; leave empty to /login in the CLI)",
  addBtn: "Add",
  confirmRemove: "Remove session",
  quotaTitle: "Credit usage",
  remain: "Total remaining",
  total: "Active package total",
  earliest: "Earliest expiry",
  composition: "Composition (by package, packages with remain only)",
  detailActive: "Expiry detail (remain > 0, sorted by expiry)",
  detailExhausted: "Exhausted",
  pkgName: "Package",
  pkgCount: "Pkgs",
  pkgRemainSum: "Remain",
  pkgTotalSum: "Total",
  pkgRemain: "Remain",
  progress: "Progress",
  pkgEnd: "Expires",
  pkgStatus: "Status",
  stActive: "active",
  stExhausted: "exhausted",
  stOther: "status",
  queryFail: "Query failed",
  badName: "Name must start with a letter; letters, digits, _ and - only",
  opFail: "Operation failed",
  note: "Bound to all interfaces for LAN access by default (no access control during development) — trusted networks only. Credentials and tokens never appear here; do not expose this port to the public internet."
};
const L = LANG === "en" ? en : zh;
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

function runScript(args, input) {
  const r = spawnSync(SCRIPT, args, { input: input || "", encoding: "utf8" });
  return { code: r.status == null ? 1 : r.status, stdout: r.stdout || "", stderr: r.stderr || "" };
}

function sendJson(res, code, obj) {
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(obj));
}

function readBody(req, cb) {
  let size = 0;
  const chunks = [];
  req.on("data", (c) => {
    size += c.length;
    if (size > 1e6) { req.destroy(); return; }
    chunks.push(c);
  });
  req.on("end", () => cb(null, Buffer.concat(chunks).toString("utf8")));
  req.on("error", () => cb(new Error("read_error")));
}

// ---- 页面（单文件，无外部资源；客户端代码不使用模板字符串） ----
function page() {
  const langJson = JSON.stringify(L).replace(/</g, "\\u003c");
  const head = '<!doctype html><html><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    "<title>codebuddy-mas</title><style>" +
    "body{font-family:system-ui,-apple-system,'Segoe UI',sans-serif;margin:0;background:#f6f7f9;color:#1c2733}" +
    "header{display:flex;justify-content:space-between;align-items:center;padding:14px 20px;background:#fff;border-bottom:1px solid #e3e7ee}" +
    "h1{font-size:18px;margin:0}h1 .sub{font-weight:400;color:#66788c;font-size:13px;margin-left:8px}" +
    "main{max-width:960px;margin:18px auto;padding:0 16px}" +
    "section{background:#fff;border:1px solid #e3e7ee;border-radius:8px;padding:14px 16px;margin-bottom:16px}" +
    "h2{font-size:15px;margin:2px 0 10px}" +
    "button{font:inherit;padding:4px 12px;border:1px solid #c8d1dc;border-radius:6px;background:#fff;cursor:pointer}" +
    "button:hover{background:#eef2f7}" +
    "button.primary{background:#2563eb;border-color:#2563eb;color:#fff}" +
    "button.primary:hover{background:#1d4fd7}" +
    "button.danger{color:#b42318;border-color:#e2b4b0}" +
    "table{width:100%;border-collapse:collapse;font-size:13px}" +
    "th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #edf0f4}" +
    "th{color:#66788c;font-weight:600}" +
    ".muted{color:#66788c}" +
    ".badge{display:inline-block;padding:1px 8px;border-radius:10px;font-size:12px}" +
    ".ok{background:#e6f4ea;color:#137333}" +
    ".warn{background:#fdf0e6;color:#a15c07}" +
    ".err{background:#fdeaea;color:#b42318}" +
    "form{display:grid;grid-template-columns:130px 1fr;gap:8px 12px;align-items:center;font-size:13px}" +
    "input,textarea,select{font:inherit;padding:6px 8px;border:1px solid #c8d1dc;border-radius:6px;width:100%;box-sizing:border-box}" +
    "textarea{min-height:72px;resize:vertical}" +
    ".hint{color:#66788c;font-size:12px}" +
    ".msg{margin-top:8px;font-size:13px}" +
    ".card{border:1px solid #e3e7ee;border-radius:8px;padding:10px 12px;margin-bottom:10px}" +
    ".kv{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:13px;margin:6px 0}" +
    ".bar{position:relative;display:inline-block;width:120px;height:10px;background:#e8edf3;border-radius:5px;vertical-align:middle}" +
    ".bar-fill{display:block;height:10px;border-radius:5px;background:#2563eb}" +
    ".note{color:#66788c;font-size:12px;max-width:960px;margin:6px auto 28px;padding:0 16px}" +
    "</style></head><body>";
  const bodyStart =
    "<header><h1>codebuddy-mas<span class='sub' id='t-sub'></span></h1>" +
    "<div><button class='primary' id='btn-quota'></button> <button id='btn-refresh'></button></div></header><main>" +
    "<section id='sec-quota' style='display:none'><h2 id='t-quotatitle'></h2><div id='quota-box'></div></section>" +
    "<section><h2 id='t-sessions'></h2><div class='msg' id='list-msg'></div><table><thead><tr>" +
    "<th id='t-colname'></th><th id='t-colkind'></th><th id='t-coldesc'></th><th id='t-colact'></th>" +
    "</tr></thead><tbody id='sess-rows'></tbody></table></section>" +
    "<section><h2 id='t-add'></h2><form id='add-form'>" +
    "<label id='t-fname'></label><div><input id='f-name' autocomplete='off'><div class='hint' id='t-fnamehint'></div></div>" +
    "<label id='t-fdesc'></label><input id='f-desc' autocomplete='off'>" +
    "<label id='t-fenv'></label><select id='f-env'><option value='external'></option><option value='internal'></option></select>" +
    "<label id='t-fcred'></label><textarea id='f-cred' spellcheck='false'></textarea>" +
    "<div></div><div><button class='primary' type='submit' id='t-addbtn'></button><div class='msg' id='add-msg'></div></div>" +
    "</form></section></main>" +
    "<p class='note' id='t-note'></p>" +
    "<script>window.L=" + langJson + ";</script>";
  const client =
    "<script>" +
    "function $(id){return document.getElementById(id)}" +
    "function t(id,key){$(id).textContent=window.L[key]}" +
    "function stLabel(s){s=Number(s);if(s===0)return window.L.stActive;if(s===3)return window.L.stExhausted;return window.L.stOther+' '+s}" +
    "function stBadge(s){var cls=Number(s)===0?'ok':(Number(s)===3?'err':'warn');return cls}" +
    "function cmp(a,b){return a<b?-1:(a>b?1:0)}" +
    "function headRow(cols){var tr=document.createElement('tr');cols.forEach(function(c){tr.appendChild(el('th',null,c))});return tr}" +
    "function pkgBar(p){var w=p.size>0?Math.round(p.remain/p.size*100):0;if(w>100)w=100;if(w<0)w=0;" +
    "var wrap=el('span','bar');var f=document.createElement('span');f.className='bar-fill';f.style.width=w+'%';wrap.appendChild(f);return wrap}" +
    "function pkgRow(p){var tr=document.createElement('tr');" +
    "var td1=el('td',null,p.name||'-');if(p.reason){td1.appendChild(el('div','hint',p.reason))}tr.appendChild(td1);" +
    "tr.appendChild(el('td',null,p.remain+'/'+p.size));" +
    "var tdb=el('td');tdb.appendChild(pkgBar(p));tr.appendChild(tdb);" +
    "tr.appendChild(el('td',null,p.end||'-'));" +
    "var ts=el('td');ts.appendChild(el('span','badge '+stBadge(p.status),stLabel(p.status)));tr.appendChild(ts);" +
    "return tr}" +
    "function renderQuota(data){var box=$('quota-box');box.textContent='';$('sec-quota').style.display='block';" +
    "var list=(data&&data.results)?data.results:[data];" +
    "list.forEach(function(r){var card=el('div','card');" +
    "var head=el('div',null,r.session||r.name||'');" +
    "if(r.ok===false){head.appendChild(el('span','badge err',window.L.queryFail+': '+(r.error||'')));card.appendChild(head);box.appendChild(card);return}" +
    "card.appendChild(head);" +
    "var kv=el('div','kv');" +
    "kv.appendChild(el('span',null,window.L.remain+': '+r.remain));" +
    "kv.appendChild(el('span',null,window.L.total+': '+r.total));" +
    "kv.appendChild(el('span',null,window.L.earliest+': '+(r.earliest||'-')));" +
    "card.appendChild(kv);" +
    "var pkgs=(r.packages||[]).slice();" +
    "var act=pkgs.filter(function(p){return p.remain>0}).sort(function(a,b){return cmp(a.end,b.end)});" +
    "var dead=pkgs.filter(function(p){return !(p.remain>0)}).sort(function(a,b){return cmp(a.end,b.end)});" +
    "var comp={};act.forEach(function(p){var c=comp[p.name]||(comp[p.name]={count:0,remain:0,size:0,end:''});" +
    "c.count++;c.remain+=p.remain;c.size+=p.size;if(!c.end||cmp(p.end,c.end)<0)c.end=p.end});" +
    "card.appendChild(el('div','hint',window.L.composition));" +
    "var ct=document.createElement('table');" +
    "ct.appendChild(headRow([window.L.pkgName,window.L.pkgCount,window.L.pkgRemainSum,window.L.pkgTotalSum,window.L.earliest]));" +
    "var cb=document.createElement('tbody');" +
    "Object.keys(comp).forEach(function(n){var c=comp[n];var tr=document.createElement('tr');" +
    "tr.appendChild(el('td',null,n));tr.appendChild(el('td',null,String(c.count)));" +
    "tr.appendChild(el('td',null,String(c.remain)));tr.appendChild(el('td',null,String(c.size)));" +
    "tr.appendChild(el('td',null,c.end||'-'));cb.appendChild(tr)});" +
    "ct.appendChild(cb);card.appendChild(ct);" +
    "card.appendChild(el('div','hint',window.L.detailActive+' ('+act.length+')'));" +
    "var at=document.createElement('table');" +
    "at.appendChild(headRow([window.L.pkgName,window.L.pkgRemain,window.L.progress,window.L.pkgEnd,window.L.pkgStatus]));" +
    "var ab=document.createElement('tbody');act.forEach(function(p){ab.appendChild(pkgRow(p))});at.appendChild(ab);card.appendChild(at);" +
    "if(dead.length){var d=document.createElement('details');" +
    "d.appendChild(el('summary',null,window.L.detailExhausted+' ('+dead.length+')'));" +
    "var dt=document.createElement('table');" +
    "dt.appendChild(headRow([window.L.pkgName,window.L.pkgRemain,window.L.progress,window.L.pkgEnd,window.L.pkgStatus]));" +
    "var db=document.createElement('tbody');dead.forEach(function(p){db.appendChild(pkgRow(p))});dt.appendChild(db);" +
    "d.appendChild(dt);card.appendChild(d)}" +
    "box.appendChild(card)})}" +
    "function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}" +
    "function api(path,body,cb){fetch(path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined})" +
    ".then(function(r){return r.json()}).then(function(j){cb(j)}).catch(function(e){cb({ok:false,error:String(e)})})}" +
    "function loadState(){api('/api/state',null,function(j){var rows=$('sess-rows');rows.textContent='';" +
    "if(j.error){$('list-msg').textContent=j.error}" +
    "(j.sessions||[]).forEach(function(s){var tr=document.createElement('tr');" +
    "var td1=el('td',null,s.name);tr.appendChild(td1);" +
    "var td2=el('td');td2.appendChild(el('span','badge '+(s.custom?'warn':'ok'),s.custom?window.L.custom:window.L.builtin));tr.appendChild(td2);" +
    "tr.appendChild(el('td','muted',s.description||''));" +
    "var td4=el('td');" +
    "var bq=el('button',null,window.L.quotaBtn);bq.onclick=function(){api('/api/quota',{name:s.name},function(r){renderQuota(r.data||r)})};td4.appendChild(bq);" +
    "td4.appendChild(document.createTextNode(' '));" +
    "var bc=el('button',null,window.L.copyBtn);bc.onclick=function(){var cmd='codebuddy-mas -s '+s.name;" +
    "if(navigator.clipboard)navigator.clipboard.writeText(cmd);bc.textContent=window.L.copied;setTimeout(function(){bc.textContent=window.L.copyBtn},1200)};td4.appendChild(bc);" +
    "if(s.custom){td4.appendChild(document.createTextNode(' '));" +
    "var bd=el('button','danger',window.L.removeBtn);bd.onclick=function(){if(confirm(window.L.confirmRemove+' '+s.name+'?')){" +
    "api('/api/session/remove',{name:s.name},function(r){if(!(r&&r.ok))alert((r&&r.message)||window.L.opFail);loadState()})}};td4.appendChild(bd)}" +
    "tr.appendChild(td4);rows.appendChild(tr)});" +
    "(j.pools||[]).forEach(function(p){var tr=document.createElement('tr');" +
    "tr.appendChild(el('td',null,p.name));" +
    "var pd2=el('td');pd2.appendChild(el('span','badge warn',window.L.poolBadge));tr.appendChild(pd2);" +
    "var pd3=el('td','muted',p.description||'');" +
    "pd3.appendChild(el('div','hint',(p.members||[]).length+' '+window.L.poolMembersW+' · '+window.L.poolPolicyW+' '+(p.policy||'expiry')));tr.appendChild(pd3);" +
    "var pd4=el('td');var pbq=el('button',null,window.L.quotaBtn);pbq.onclick=function(){api('/api/quota',{name:p.name},function(r){renderQuota(r.data||r)})};pd4.appendChild(pbq);" +
    "pd4.appendChild(document.createTextNode(' '));" +
    "var pbc=el('button',null,window.L.copyBtn);pbc.onclick=function(){var cmd='codebuddy-mas -s '+p.name;if(navigator.clipboard)navigator.clipboard.writeText(cmd);pbc.textContent=window.L.copied;setTimeout(function(){pbc.textContent=window.L.copyBtn},1200)};pd4.appendChild(pbc);" +
    "tr.appendChild(pd4);rows.appendChild(tr)})})}" +
    "function loadQuota(){api('/api/quota',{},function(r){renderQuota(r.data||r)})}" +
    "$('btn-refresh').onclick=loadState;" +
    "$('btn-quota').onclick=loadQuota;" +
    "$('add-form').onsubmit=function(ev){ev.preventDefault();" +
    "var payload={name:$('f-name').value.trim(),description:$('f-desc').value.trim()," +
    "internetEnvironment:$('f-env').value,credentials:$('f-cred').value};" +
    "api('/api/session/add',payload,function(r){if(r&&r.ok){$('f-name').value='';$('f-desc').value='';$('f-cred').value='';$('add-msg').textContent='';loadState()}" +
    "else{$('add-msg').textContent=(r&&(r.message||window.L[r.error])||window.L.opFail)}})};" +
    "(function init(){['t-sub:subtitle','t-quotatitle:quotaTitle','t-sessions:sessions','t-colname:colName','t-colkind:colKind','t-coldesc:colDesc','t-colact:colActions'," +
    "'btn-quota:quotaAll','btn-refresh:refresh','t-add:addTitle','t-fname:fName','t-fnamehint:fNameHint','t-fdesc:fDesc','t-fenv:fEnv','t-fcred:fCred','t-addbtn:addBtn','t-note:note']" +
    ".forEach(function(pair){var p=pair.split(':');t(p[0],p[1])});" +
    "$('f-env').options[0].textContent=window.L.envExt;$('f-env').options[1].textContent=window.L.envInt;" +
    "loadState();loadQuota()})();" +
    "</script></body></html>";
  return head + bodyStart + client;
}

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = new URL(req.url, "http://127.0.0.1").pathname;
  } catch (e) {
    return sendJson(res, 400, { error: "bad_url" });
  }
  if (req.method === "GET" && pathname === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(page());
    return;
  }
  if (req.method === "GET" && pathname === "/api/state") {
    const r = runScript(["session", "list", "--json"]);
    let sessions = [];
    let pools = [];
    try {
      const j = JSON.parse(r.stdout);
      sessions = j.sessions || [];
      pools = j.pools || [];
    } catch (e) {}
    return sendJson(res, 200, { lang: LANG, sessions, pools, error: r.code === 0 ? null : (r.stderr || "list_failed").trim() });
  }
  if (req.method === "POST" && pathname === "/api/quota") {
    return readBody(req, (err, body) => {
      if (err) return sendJson(res, 400, { ok: false, error: "bad_request" });
      let name = null;
      try {
        const b = body ? JSON.parse(body) : {};
        name = (b.name || "").trim() || null;
      } catch (e) {
        return sendJson(res, 400, { ok: false, error: "bad_json" });
      }
      if (name) {
        // 池名 → 逐成员 detail 聚合；普通会话 → 单会话 detail
        const lst = runScript(["session", "list", "--json"]);
        let pools = [];
        try { pools = JSON.parse(lst.stdout).pools || []; } catch (e) {}
        const pool = pools.find((p) => p.name === name);
        if (pool) {
          const results = (pool.members || []).map((m) => {
            const r = runScript(["session", "quota", "--json", "-s", m]);
            try { return JSON.parse(r.stdout); } catch (e) { return { session: m, ok: false, error: "bad_response" }; }
          });
          return sendJson(res, 200, { ok: true, data: { results } });
        }
        const r = runScript(["session", "quota", "--json", "-s", name]);
        let data = null;
        try { data = JSON.parse(r.stdout); } catch (e) {}
        if (data == null) return sendJson(res, 200, { ok: false, error: (r.stderr || "exit_" + r.code).trim() });
        return sendJson(res, 200, { ok: true, data });
      }
      // 全部会话：逐个走 detail（compact 模式不含 packages，前端三层展示需要明细）
      const lst = runScript(["session", "list", "--json"]);
      let sessions = [];
      try { sessions = JSON.parse(lst.stdout).sessions || []; } catch (e) {}
      const results = sessions.map((s) => {
        const r = runScript(["session", "quota", "--json", "-s", s.name]);
        try { return JSON.parse(r.stdout); } catch (e) { return { session: s.name, ok: false, error: "bad_response" }; }
      });
      return sendJson(res, 200, { ok: true, data: { results } });
    });
  }
  if (req.method === "POST" && pathname === "/api/session/add") {
    return readBody(req, (err, body) => {
      if (err) return sendJson(res, 400, { ok: false, error: "bad_request" });
      let b = {};
      try { b = JSON.parse(body || "{}"); } catch (e) { return sendJson(res, 400, { ok: false, error: "bad_json" }); }
      const name = (b.name || "").trim();
      const desc = (b.description || "").trim();
      const envChoice = b.internetEnvironment === "internal" ? "2" : "1";
      const cred = (b.credentials || "").trim();
      if (!NAME_RE.test(name)) return sendJson(res, 400, { ok: false, error: "bad_name", message: L.badName });
      // 与交互式 session add 相同的应答顺序：说明、环境、凭据来源（1=粘贴 JSON，3=留空）
      let stdin = desc + "\n" + envChoice + "\n";
      if (cred) stdin += "1\n" + cred + "\nEND\n";
      else stdin += "3\n";
      const r = runScript(["session", "add", "-s", name], stdin);
      if (r.code === 0) return sendJson(res, 200, { ok: true });
      return sendJson(res, 200, { ok: false, message: ((r.stderr || "") + (r.stdout || "")).trim() || L.opFail });
    });
  }
  if (req.method === "POST" && pathname === "/api/session/remove") {
    return readBody(req, (err, body) => {
      if (err) return sendJson(res, 400, { ok: false, error: "bad_request" });
      let b = {};
      try { b = JSON.parse(body || "{}"); } catch (e) { return sendJson(res, 400, { ok: false, error: "bad_json" }); }
      const name = (b.name || "").trim();
      if (!NAME_RE.test(name)) return sendJson(res, 400, { ok: false, error: "bad_name", message: L.badName });
      const r = runScript(["session", "remove", "-s", name]);
      if (r.code === 0) return sendJson(res, 200, { ok: true });
      return sendJson(res, 200, { ok: false, message: ((r.stderr || "") + (r.stdout || "")).trim() || L.opFail });
    });
  }
  return sendJson(res, 404, { error: "not_found" });
});

server.listen(PORT, HOST, () => {
  const lines = [];
  if (LANG === "en") {
    lines.push(LOOPBACK_ONLY
      ? "[codebuddy-mas] Web console ready: http://127.0.0.1:" + PORT + "  (Ctrl+C to quit)"
      : "[codebuddy-mas] Web console ready in LAN mode (no access control while in development; Ctrl+C to quit):");
  } else {
    lines.push(LOOPBACK_ONLY
      ? "[codebuddy-mas] Web 控制台已启动: http://127.0.0.1:" + PORT + "  (Ctrl+C 退出)"
      : "[codebuddy-mas] Web 控制台已启动（局域网模式，开发阶段暂无访问控制；Ctrl+C 退出）：");
  }
  if (!LOOPBACK_ONLY) {
    const ifs = os.networkInterfaces();
    for (const name of Object.keys(ifs)) {
      for (const a of ifs[name] || []) {
        if (String(a.family) === "IPv4" && !a.internal) {
          lines.push("  http://" + a.address + ":" + PORT + "/");
        }
      }
    }
    lines.push(LANG === "en"
      ? "  LAN mode: development stage, no access control yet — use only on trusted networks."
      : "  局域网模式：开发阶段暂无访问控制，请只在可信网络使用。");
  }
  console.log(lines.join("\n"));
});
