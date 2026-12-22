'use strict';
(() => {
  const api=window.iqdwsDesktop;
  const $=(t,v,c)=>{const n=document.createElement(t);if(v!==undefined)n.textContent=v;if(c)n.className=c;return n;};
  const field=(form,label,type='text',required=true)=>{const l=$('label',label),i=$('input');i.type=type;i.required=required;l.append(i);form.append(l);return i;};
  const button=(label,fn)=>{const b=$('button',label);b.type='button';b.onclick=fn;return b;};
  function msg(parent,text,bad=false){parent.append($('p',text,bad?'error':'notice'));}
  async function page(){
    const view=document.querySelector('#view');if(!view)return;view.replaceChildren($('h2','گارانتی و خدمات پس از فروش'));
    const form=$('form',undefined,'panel form');const vin=field(form,'شماره شناسایی خودرو (VIN)'),product=field(form,'کد محصول', 'text',false),customer=field(form,'نام مشتری'),purchase=field(form,'تاریخ خرید','date'),start=field(form,'شروع گارانتی','date'),end=field(form,'پایان گارانتی','date'),mileage=field(form,'کارکرد هنگام مراجعه','number'),limit=field(form,'حداکثر کارکرد گارانتی','number',false),symptom=field(form,'شرح عیب');
    mileage.min='0';limit.min='0';form.append(button('ثبت درخواست گارانتی',async()=>{}));
    const submit=form.querySelector('button');submit.type='submit';form.onsubmit=async e=>{e.preventDefault();const user=window.iqdwsDesktopUser;if(!user?.organizationId)return msg(form,'سازمان کاربر مشخص نیست.',true);const site=document.querySelector('.scope input')?.value?.trim();if(!site)return msg(form,'شناسه سایت را در نوار بالای برنامه وارد کنید.',true);
      const r=await api.createWarranty({organizationId:user.organizationId,siteId:site,vin:vin.value,productCode:product.value,customerName:customer.value,purchaseDate:purchase.value,warrantyStartAt:start.value,warrantyEndAt:end.value,mileageAtClaim:Number(mileage.value),mileageLimit:limit.value===''?null:Number(limit.value),symptom:symptom.value});
      msg(form,r.ok?'درخواست ثبت شد: '+r.data.claim.claimNo:'ثبت ناموفق: '+r.code,!r.ok);if(r.ok)load();
    };
    view.append(form);await load();
    async function load(){const site=document.querySelector('.scope input')?.value?.trim();const r=await api.listWarranty({siteId:site||undefined,limit:100});if(!r.ok)return msg(view,'دریافت درخواست‌ها ناموفق: '+r.code,true);
      const box=$('section',undefined,'panel');box.append($('h3','درخواست‌های گارانتی'));
      for(const c of r.data.claims||[]){const row=$('article',undefined,'row');row.append($('strong',`${c.claimNo} · ${c.vin}`),$('span',`${c.status} · ${c.eligibility}`),$('p',c.symptom),$('small',`مشتری: ${c.customerName} · نسخه ${c.version}`));
        if(['submitted','under_review'].includes(c.status)){row.append(button('بررسی و تصمیم',async()=>{const decision=prompt('تصمیم: accepted / rejected / under_review','accepted');if(!decision)return;const note=prompt('یادداشت بررسی','')||'';const rejectionReason=decision==='rejected'?(prompt('دلیل رد درخواست')||''):'';const x=await api.triageWarranty(c._id,{expectedVersion:c.version,decision,note,rejectionReason});msg(row,x.ok?'تصمیم ثبت شد':'خطا: '+x.code,!x.ok);if(x.ok)load();}));}
        if(c.status==='accepted')row.append(button('مجوز تعمیر',async()=>{const parts=Number(prompt('هزینه قطعات','0')),labor=Number(prompt('هزینه دستمزد','0'));const x=await api.authorizeWarrantyRepair(c._id,{expectedVersion:c.version,partsCost:parts,laborCost:labor});msg(row,x.ok?'مجوز تعمیر ثبت شد':'خطا: '+x.code,!x.ok);if(x.ok)load();}));
        row.append(button('تاریخچه',async()=>{const h=await api.getWarrantyHistory(c._id);if(!h.ok)return msg(row,'خطا در تاریخچه: '+h.code,true);for(const ev of h.data.events||[])row.append($('p',`${new Date(ev.createdAt).toLocaleString('fa-IR')} · ${ev.action} · ${ev.actorId?.email||'کاربر'}`));}));box.append(row);
      }
      view.append(box);
    }
  }
  window.iqdwsWarrantyPage=page;
})();
