'use strict';
(() => {
  const api=window.iqdwsDesktop;
  const $=(t,v,c)=>{const n=document.createElement(t);if(v!==undefined)n.textContent=v;if(c)n.className=c;return n;};
  const field=(form,label,type='text',required=true)=>{const l=$('label',label),i=$('input');i.type=type;i.required=required;l.append(i);form.append(l);return i;};
  const button=(label,fn)=>{const b=$('button',label);b.type='button';b.onclick=fn;return b;};
  function msg(parent,text,bad=false){parent.append($('p',text,bad?'error':'notice'));}
  async function page(){
    const view=document.querySelector('#view');if(!view)return;view.replaceChildren($('h2','گارانتی و خدمات پس از فروش'));view.append(button('گزارش هزینه و خرابی تکراری',async()=>{const site=document.querySelector('.scope input')?.value?.trim();const r=await api.getWarrantyReport({siteId:site||undefined});if(!r.ok)return msg(view,'دریافت گزارش ناموفق: '+r.code,true);const d=r.data.report||{};const box=$('section',undefined,'panel');box.append($('h3','خلاصه عملکرد گارانتی'),$('p',`کل پرونده‌ها: ${d.total||0} · پذیرفته‌شده: ${d.accepted||0} · ردشده: ${d.rejected||0}`),$('p',`هزینه تعمیر: ${Number(d.totalRepairCost||0).toLocaleString('fa-IR')}`));for(const item of d.repeatFailureVins||[])box.append($('p',`خرابی تکراری: ${item.vin} · ${item.claims} پرونده`));view.append(box);}));
    const form=$('form',undefined,'panel form');const vin=field(form,'شماره شناسایی خودرو (VIN)'),product=field(form,'کد محصول', 'text',false),customer=field(form,'نام مشتری'),purchase=field(form,'تاریخ خرید','date'),start=field(form,'شروع گارانتی','date'),end=field(form,'پایان گارانتی','date'),mileage=field(form,'کارکرد هنگام مراجعه','number'),limit=field(form,'حداکثر کارکرد گارانتی','number',false),symptom=field(form,'شرح عیب');
    mileage.min='0';limit.min='0';form.append(button('ثبت درخواست گارانتی',async()=>{}));
    const submit=form.querySelector('button');submit.type='submit';form.onsubmit=async e=>{e.preventDefault();const user=window.iqdwsDesktopUser;if(!user?.organizationId)return msg(form,'سازمان کاربر مشخص نیست.',true);const site=document.querySelector('.scope input')?.value?.trim();if(!site)return msg(form,'شناسه سایت را در نوار بالای برنامه وارد کنید.',true);
      const r=await api.createWarranty({organizationId:user.organizationId,siteId:site,vin:vin.value,productCode:product.value,customerName:customer.value,purchaseDate:purchase.value,warrantyStartAt:start.value,warrantyEndAt:end.value,mileageAtClaim:Number(mileage.value),mileageLimit:limit.value===''?null:Number(limit.value),symptom:symptom.value});
      msg(form,r.ok?'درخواست ثبت شد: '+r.data.claim.claimNo:r.queued?'عملیات در صف ذخیره شد و هنوز توسط سرور تأیید نشده است.':'ثبت ناموفق: '+r.code,!r.ok&&!r.queued);if(r.ok)load();
    };
    view.append(form);await load();
    async function load(){view.querySelector('.warranty-list')?.remove();const site=document.querySelector('.scope input')?.value?.trim();const r=await api.listWarranty({siteId:site||undefined,limit:100});if(!r.ok)return msg(view,'دریافت درخواست‌ها ناموفق: '+r.code,true);
      const box=$('section',undefined,'panel warranty-list');box.append($('h3','درخواست‌های گارانتی'));
      for(const c of r.data.claims||[]){const row=$('article',undefined,'row');row.append($('strong',`${c.claimNo} · ${c.vin}`),$('span',`${c.status} · ${c.eligibility}`),$('p',c.symptom),$('small',`مشتری: ${c.customerName} · نسخه ${c.version}`));
        if(['submitted','under_review'].includes(c.status)){row.append(button('بررسی و تصمیم',async()=>{const decision=prompt('تصمیم: accepted / rejected / under_review','accepted');if(!decision)return;const note=prompt('یادداشت بررسی','')||'';const rejectionReason=decision==='rejected'?(prompt('دلیل رد درخواست')||''):'';const x=await api.triageWarranty(c._id,{expectedVersion:c.version,decision,note,rejectionReason});msg(row,x.ok?'تصمیم ثبت شد':'خطا: '+x.code,!x.ok);if(x.ok)load();}));}
        if(c.status==='accepted')row.append(button('مجوز تعمیر',async()=>{const parts=Number(prompt('هزینه قطعات','0')),labor=Number(prompt('هزینه دستمزد','0'));if(!Number.isFinite(parts)||!Number.isFinite(labor)||parts<0||labor<0)return msg(row,'هزینه واردشده معتبر نیست.',true);const x=await api.authorizeWarrantyRepair(c._id,{expectedVersion:c.version,partsCost:parts,laborCost:labor});msg(row,x.ok?'مجوز تعمیر ثبت شد':'خطا: '+x.code,!x.ok);if(x.ok)load();}));
        if(c.status==='repair_authorized')row.append(button('ثبت تکمیل تعمیر',async()=>{const description=prompt('شرح عملیات تعمیر');if(!description?.trim())return;const partsRaw=prompt('هزینه نهایی قطعات',String(c.partsCost||0)),laborRaw=prompt('هزینه نهایی دستمزد',String(c.laborCost||0));const partsCost=Number(partsRaw),laborCost=Number(laborRaw);if(!Number.isFinite(partsCost)||!Number.isFinite(laborCost)||partsCost<0||laborCost<0)return msg(row,'هزینه واردشده معتبر نیست.',true);const linkedNcrId=prompt('شناسه NCR مرتبط (در صورت وجود)')||null,linkedEcrId=prompt('شناسه ECR مرتبط (در صورت وجود)')||null,linkedDefectId=prompt('شناسه عیب مرتبط (در صورت وجود)')||null;const x=await api.completeWarrantyRepair(c._id,{expectedVersion:c.version,description,partsCost,laborCost,linkedNcrId,linkedEcrId,linkedDefectId});msg(row,x.ok?'تعمیر تکمیل و در تاریخچه ثبت شد':'خطا: '+x.code,!x.ok);if(x.ok)load();}));
        row.append(button('تاریخچه',async()=>{const h=await api.getWarrantyHistory(c._id);if(!h.ok)return msg(row,'خطا در تاریخچه: '+h.code,true);for(const ev of h.data.events||[])row.append($('p',`${new Date(ev.createdAt).toLocaleString('fa-IR')} · ${ev.action} · ${ev.actorId?.email||'کاربر'}`));}));box.append(row);
      }
      view.append(box);
    }
  }
  window.iqdwsWarrantyPage=page;
})();
