(() => {
'use strict';
const api=window.iqdwsDesktop;
const $=(t,v,c)=>{const n=document.createElement(t);if(v!==undefined)n.textContent=v;if(c)n.className=c;return n;};
const btn=(t,fn)=>{const b=$('button',t);b.type='button';b.onclick=fn;return b;};
const field=(p,label,type='text')=>{const l=$('label',label),i=$('input');i.type=type;l.append(i);p.append(l);return i;};
const area=(p,label)=>{const l=$('label',label),i=$('textarea');i.rows=3;l.append(i);p.append(l);return i;};
function mount(){
 const grants=window.iqdwsDesktopUser?.moduleAccess;if(Array.isArray(grants)&&!grants.includes('supplier_audits'))return;
 const nav=document.querySelector('.nav'),view=document.querySelector('#view');
 if(!nav||!view||nav.querySelector('[data-supplier-audits]'))return;
 const b=btn('تأمین‌کنندگان و ممیزی',page);b.dataset.supplierAudits='1';nav.append(b);
}
async function page(){
 const v=document.querySelector('#view');if(!v)return;v.replaceChildren($('h2','تأمین‌کنندگان و ممیزی'));
 const top=$('section',undefined,'panel form');const site=field(top,'شناسه سایت');site.value=document.querySelector('.scope input')?.value||'';
 const supplier=field(top,'شناسه تأمین‌کننده');top.append(btn('بارگذاری',()=>loadData(v,site.value,supplier.value)));v.append(top);
 const create=$('form',undefined,'panel form');create.append($('h3','ثبت ممیزی جدید'));
 const sid=field(create,'شناسه تأمین‌کننده'),siteId=field(create,'شناسه سایت'),type=field(create,'نوع ممیزی'),scope=area(create,'دامنه ممیزی'),date=field(create,'تاریخ برنامه‌ریزی','date');
 type.value='process';const submit=$('button','ایجاد ممیزی');submit.type='submit';create.append(submit);
 create.onsubmit=async e=>{e.preventDefault();const r=await api.createSupplierAudit({supplierId:sid.value.trim(),siteId:siteId.value.trim(),type:type.value,scope:scope.value,plannedAt:date.value});if(!r.ok)return alert('خطا: '+r.code);alert('ممیزی ایجاد شد');loadData(v,siteId.value,sid.value);};
 v.append(create);await loadData(v,site.value,supplier.value);
}
async function loadData(v,siteId,supplierId){
 const old=v.querySelector('.supplier-audit-list');if(old)old.remove();
 const box=$('section',undefined,'panel supplier-audit-list');box.append($('h3','فهرست ممیزی‌ها'));
 const r=await api.listSupplierAudits({siteId:siteId.trim(),supplierId:supplierId.trim()||undefined,limit:50});
 if(!r.ok){box.append($('p','دریافت ممیزی‌ها ناموفق: '+r.code,'error'));v.append(box);return;}
 for(const a of r.data.items||[]){
  const row=$('article',undefined,'row');row.append($('strong',`${a.number} · ${a.supplierId?.name||a.supplierId} · ${a.status}`),$('small',`برنامه: ${new Date(a.plannedAt).toLocaleDateString('fa-IR')} · نسخه ${a.version}`));
  row.append(btn('تاریخچه',async()=>{const h=await api.getSupplierAuditHistory(a._id,{limit:100});if(!h.ok)return alert(h.code);alert((h.data.items||[]).map(x=>`${x.eventType} | ${x.actorId?.email||''} | ${new Date(x.occurredAt).toLocaleString()}`).join('\n')||'بدون رخداد');}));
  if(a.status==='submitted')row.append(btn('تأیید ممیزی',async()=>{const x=await api.approveSupplierAudit(a._id,{expectedVersion:a.version});if(!x.ok)alert(x.code);else loadData(v,siteId,supplierId);}));
  box.append(row);
 }
 v.append(box);
}
// The shell rebuilds its navigation on login/logout. Observe DOM replacement rather
// than stopping after the first successful mount.
const observer=new MutationObserver(()=>mount());
observer.observe(document.documentElement,{childList:true,subtree:true});
mount();
})();
