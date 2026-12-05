const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
let toastTimer;
function toast(message) { const el = $('.toast'); el.textContent = message; el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 5000); }
function openTab() {
 const id = ['profile', 'look', 'channel'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'profile';
 $$('.tab-panel').forEach(el => { el.hidden = el.id !== id; });
 $$('[data-tab]').forEach(el => { if (el.dataset.tab === id) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current'); });
}
addEventListener('hashchange', () => { openTab(); window.scrollTo(0,0); }); openTab();
$$('[data-demo]').forEach(el => el.addEventListener('click', () => toast(el.dataset.demo || '프로필 수정 화면을 살펴보는 시안입니다.')));
$$('[data-copy]').forEach(el => el.addEventListener('click', async () => {
 try { await navigator.clipboard.writeText(el.dataset.copy); toast('내 팬꾹 링크를 복사했습니다.'); }
 catch { toast('복사할 링크: ' + el.dataset.copy); }
}));

const tagNames = ['SOOP','치지직','유튜브','알플레이','인스타그램','X','스레드','틱톡','버추얼'];
let selectedTags = ['유튜브'];
let selectedTheme = '';
let hasCoverUpload = false;
let fanmarkUrl = '';
const fileUrls = {};
tagNames.forEach(name => {
 const button = document.createElement('button'); button.type = 'button'; button.className = 'tag-option'; button.textContent = name; button.dataset.tag = name;
 const check = document.createElement('span'); check.textContent = '✓'; check.className = 'check'; check.setAttribute('aria-hidden','true'); button.append(check);
 button.setAttribute('aria-pressed', String(selectedTags.includes(name)));
 button.addEventListener('click', () => {
  if (selectedTags.includes(name)) selectedTags = selectedTags.filter(t => t !== name);
  else if (selectedTags.length + Number(Boolean($('#custom-tag').value.trim())) >= 5) { toast('태그는 직접 입력을 포함해 최대 5개까지 선택할 수 있습니다.'); return; }
  else selectedTags.push(name);
  updatePreview(); updateForm($('[data-form="tags"]'));
 }); $('#tag-options').append(button);
});
const themes = [{name:'분홍',color:'#fce2e5'},{name:'살구',color:'#ffe5cb'},{name:'노랑',color:'#fff1b6'},{name:'연두',color:'#dff3d8'},{name:'민트',color:'#d2efeb'},{name:'하늘',color:'#dce9ff'},{name:'보라',color:'#e7dfff'},{name:'연보라',color:'#f3dff0'},{name:'기본 색상',color:''}];
themes.forEach(theme => {
 const button=document.createElement('button'); button.type='button'; button.className='swatch'+(!theme.color?' swatch-none':''); button.dataset.color=theme.color; button.setAttribute('aria-label',theme.name); button.setAttribute('aria-pressed', String(!theme.color)); if(theme.color) button.style.backgroundColor=theme.color; else button.textContent=theme.name;
 button.addEventListener('click',()=>{selectedTheme=theme.color;updatePreview();updateForm($('[data-form="fandom"]'));}); $('#swatches').append(button);
});
function addOptions(select, count, suffix) { for(let i=1;i<=count;i++){ const option=document.createElement('option');option.value=String(i);option.textContent=i+suffix;select.append(option); } }
addOptions($('#birth-month'),12,'월');
function fillDays(monthSelect, daySelect, previous) {
 const count=monthSelect.value ? new Date(2024, Number(monthSelect.value),0).getDate() : 0;
 daySelect.replaceChildren(new Option(daySelect.id==='birth-day'?'일 선택':'일','')); addOptions(daySelect,count,'일'); daySelect.disabled=!count;
 if (previous && Number(previous)<=count) daySelect.value=previous;
}
$('#birth-month').addEventListener('change',()=>{fillDays($('#birth-month'),$('#birth-day'),$('#birth-day').value);updateForm($('[data-form="days"]'));});
let anniversaryId=0;
function addAnniversary(data={name:'',month:'',day:''}) {
 if ($$('.anniversary-row').length>=3) return;
 $('.empty-note')?.remove(); const id=++anniversaryId;
 const row=document.createElement('div');row.className='anniversary-row';
 row.innerHTML=`<label><span>기념일 이름</span><input name="anniversary-${id}" maxlength="12" placeholder="최대 12자" required></label><label><span>월</span><select aria-label="기념일 월" required><option value="">월</option></select></label><label><span>일</span><select aria-label="기념일 일" required disabled><option value="">일</option></select></label><button type="button" class="remove-day" aria-label="기념일 삭제">×</button>`;
 $('input',row).value=data.name;const selects=$$('select',row);addOptions(selects[0],12,'월');selects[0].value=data.month;fillDays(selects[0],selects[1],data.day);
 selects[0].addEventListener('change',()=>{fillDays(selects[0],selects[1],selects[1].value);updateForm($('[data-form="days"]'));});
 $('.remove-day',row).addEventListener('click',()=>{row.remove();updateAnniversaryEmpty();updateForm($('[data-form="days"]'));});
 $('#anniversaries').append(row);updateAnniversaryEmpty();
}
function updateAnniversaryEmpty(){if(!$$('.anniversary-row').length&&!$('.empty-note')){const p=document.createElement('p');p.className='empty-note';p.textContent='아직 등록한 기념일이 없습니다.';$('#anniversaries').append(p);}$('.add-day').disabled=$$('.anniversary-row').length>=3;}
$('.add-day').addEventListener('click',()=>{addAnniversary();updateForm($('[data-form="days"]'));$$('.anniversary-row input').at(-1)?.focus();});
function formValue(form) {
 const key=form.dataset.form;
 if(key==='profile') return {nickname:$('#nickname').value,intro:$('#intro').value};
 if(key==='days') return {month:$('#birth-month').value,day:$('#birth-day').value,anniversaries:$$('.anniversary-row').map(row=>({name:$('input',row).value,month:$$('select',row)[0].value,day:$$('select',row)[1].value}))};
 if(key==='tags') return {tags:[...selectedTags].sort(),custom:$('#custom-tag').value,searchable:$('#searchable').checked};
 if(key==='fandom') return {name:$('#fan-name').value,theme:selectedTheme};
 return {url:$('#channel-url').value};
}
const saved=new Map();
function updateForm(form){const key=form.dataset.form;const dirty=JSON.stringify(formValue(form))!==JSON.stringify(saved.get(key));const button=$('button[type=submit]',form);button.disabled=!dirty;$('.form-status',form).textContent=dirty?'아직 저장하지 않은 변경 내용이 있습니다.':key==='verify'?'채널 주소를 입력해 주세요.':'';const lazy=$('[data-lazy]',form);if(lazy)lazy.hidden=!(dirty||$$('[data-toggle]',form).some(b=>b.getAttribute('aria-expanded')==='true'));}
function restoreForm(form){const data=saved.get(form.dataset.form);switch(form.dataset.form){
 case 'profile':$('#nickname').value=data.nickname;$('#intro').value=data.intro;break;
 case 'days':$('#birth-month').value=data.month;fillDays($('#birth-month'),$('#birth-day'),data.day);$('#anniversaries').replaceChildren();data.anniversaries.forEach(addAnniversary);updateAnniversaryEmpty();break;
 case 'tags':selectedTags=[...data.tags];$('#custom-tag').value=data.custom;$('#searchable').checked=data.searchable;break;
 case 'fandom':$('#fan-name').value=data.name;selectedTheme=data.theme;$('#custom-color').value=data.theme||'#ddebf7';$('#color-code').value=(data.theme||'#ddebf7').toUpperCase();$('#color-code').removeAttribute('aria-invalid');$('#fit-color').checked=true;$('#color-result').textContent='선택한 색이 진하면 밝게 조정합니다.';break;
 }updatePreview();updateForm(form);
}
$$('form[data-form]').forEach(form=>{
 saved.set(form.dataset.form,formValue(form));form.addEventListener('input',()=>{updatePreview();updateForm(form);});form.addEventListener('change',()=>{updatePreview();updateForm(form);});
 form.addEventListener('reset',event=>{event.preventDefault();restoreForm(form);});
 form.addEventListener('submit',event=>{
 event.preventDefault();if(!form.reportValidity())return;const key=form.dataset.form;
 if(key==='tags'){const count=selectedTags.length+Number(Boolean($('#custom-tag').value.trim()));if(count<1||count>5){$('.form-status',form).textContent='태그를 1~5개 선택해 주세요.';return;}}
 if(key==='days'&&$('#birth-month').value&&!$('#birth-day').value){$('.form-status',form).textContent='생일의 일을 선택해 주세요.';$('#birth-day').focus();return;}
 if(key==='verify'){toast('시안에서 인증 요청 버튼을 확인했습니다. 실제 요청은 전송하지 않습니다.');return;}
 saved.set(key,formValue(form));updateForm(form);$('.form-status',form).textContent='시안에 저장했습니다. 실제 계정에는 반영되지 않습니다.';
 });
});
function updatePreview(){
 const name=$('#nickname').value || '닉네임';$$('.preview-name,.notice-name').forEach(el=>{el.textContent=name;});$('#nickname-count').textContent=`${Array.from($('#nickname').value).length}/12`;$('#fan-count').textContent=`${Array.from($('#fan-name').value).length}/10`;$('#intro-count').textContent=`${Array.from($('#intro').value).length}/40`;
 const intro=$('#intro').value;$('.preview-intro').textContent=intro||'한 줄 소개가 여기에 표시됩니다.';$('.preview-intro').classList.toggle('empty-intro',!intro);
 $('.fandom-badge').textContent=$('#fan-name').value||'팬덤 이름';$('.fandom-badge').style.background=selectedTheme||'#e0f2fc';$('.fandom-badge').style.color=selectedTheme?(colorLuminance(selectedTheme)<.179?'#fff':'#000'):'#1f2937';
 const allTags=[...selectedTags];if($('#custom-tag').value.trim())allTags.push($('#custom-tag').value.trim());$('.preview-tags').replaceChildren(...allTags.map(name=>{const span=document.createElement('span');span.textContent=name;return span;}));$('#tag-count').textContent=allTags.length+'/5 선택';$('#tag-chips').replaceChildren(...allTags.map(name=>{const span=document.createElement('span');span.className='chip';span.textContent=name;return span;}));
 $$('.tag-option').forEach(el=>el.setAttribute('aria-pressed',String(selectedTags.includes(el.dataset.tag))));
 $$('.swatch').forEach(el=>{const active=el.dataset.color===selectedTheme;el.setAttribute('aria-pressed',String(active));if(el.dataset.color)el.textContent=active?'✓':'';});
updateSummaries();
 if(!hasCoverUpload){$('.preview-cover').style.background=selectedTheme||'';$('.preview-cover').style.objectPosition=selectedTheme?'9999px 0':'';$('.cover-edit').style.background=selectedTheme||'';$('.cover-edit').style.objectPosition=selectedTheme?'9999px 0':'';}
}
function setClosed(id,label){const b=$('#'+id);b.dataset.closed=label;if(b.getAttribute('aria-expanded')!=='true')b.textContent=label;}
function updateSummaries(){
 const m=$('#birth-month').value,d=$('#birth-day').value;$('#birth-val').textContent=m?(d?`${m}월 ${d}일`:`${m}월 · 일 선택 필요`):'등록 안 함';
 const rows=$$('.anniversary-row');const names=rows.map(r=>$('input',r).value.trim()).filter(Boolean).join(', ');$('#anniv-val').textContent=rows.length?`${rows.length}개`+(names?' · '+names:''):'0개';setClosed('anniv-toggle',rows.length?'변경':'추가');
 $('#fanmark-val').textContent=fanmarkUrl?'등록됨':'없음';setClosed('fanmark-toggle',fanmarkUrl?'변경':'업로드');
 const t=themes.find(x=>x.color===selectedTheme);$('#theme-name').textContent=t?t.name:'직접 설정 '+selectedTheme.toUpperCase();$('#theme-dot').style.background=selectedTheme||'#fff';
}
function colorLuminance(hex){const rgb=[1,3,5].map(at=>{const v=parseInt(hex.slice(at,at+2),16)/255;return v<=0.04045?v/12.92:((v+.055)/1.055)**2.4;});return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;}
function lightenColor(hex){if(colorLuminance(hex)>=.7)return hex;const mix=share=>'#'+[1,3,5].map(at=>Math.round(parseInt(hex.slice(at,at+2),16)*(1-share)+255*share).toString(16).padStart(2,'0')).join('');let lo=0,hi=1;for(let i=0;i<24;i++){const mid=(lo+hi)/2;if(colorLuminance(mix(mid))>=.7)hi=mid;else lo=mid;}return mix(hi);}
function applyCustomColor(){const raw=$('#custom-color').value;selectedTheme=$('#fit-color').checked?lightenColor(raw):raw;$('#color-result').textContent='적용 색상 '+selectedTheme.toUpperCase();updatePreview();updateForm($('[data-form="fandom"]'));}
$('#custom-color').addEventListener('input',()=>{$('#color-code').value=$('#custom-color').value.toUpperCase();applyCustomColor();});
$('#color-code').addEventListener('input',()=>{const value=$('#color-code').value.trim();const hex=value.startsWith('#')?value:'#'+value;if(/^#[0-9a-f]{6}$/i.test(hex)){$('#custom-color').value=hex;$('#color-code').removeAttribute('aria-invalid');applyCustomColor();}});
$('#color-code').addEventListener('blur',()=>{const v=$('#color-code').value.trim();if(!/^#?[0-9a-f]{6}$/i.test(v)){$('#color-code').setAttribute('aria-invalid','true');$('#color-result').textContent='색상 코드를 6자리로 입력해 주세요. 예: #DDEBF7';}});
$('#fit-color').addEventListener('change',applyCustomColor);
$$('[data-upload]').forEach(input=>input.addEventListener('change',async()=>{
 const file=input.files[0];if(!file)return;if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024){toast('JPG, PNG, WebP 이미지로 10MB 이하 파일을 선택해 주세요.');input.value='';return;}
 const url=URL.createObjectURL(file);const testImage=new Image();testImage.src=url;try{await testImage.decode();}catch{URL.revokeObjectURL(url);toast('이미지를 열 수 없습니다. 다른 파일을 선택해 주세요.');return;}
 const kind=input.dataset.upload;if(fileUrls[kind])URL.revokeObjectURL(fileUrls[kind]);fileUrls[kind]=url;
 if(kind==='avatar'){$$('.avatar-edit,.preview-avatar,.notice-avatar').forEach(img=>img.src=url);}
 if(kind==='cover'){hasCoverUpload=true;$$('.cover-edit,.preview-cover,.notice-cover').forEach(img=>{img.src=url;img.style.objectPosition='';});}
 if(kind==='fanmark'){fanmarkUrl=url;$('#fanmark-image').src=url;$('#fanmark-image').hidden=false;updateSummaries();}
 toast('사진을 시안에 적용했습니다. 파일은 서버에 전송하지 않습니다.');
}));
$('#download-btn').addEventListener('click',async()=>{
 const sizes={square:[1080,1080],portrait:[1080,1920],landscape:[1200,675]};const [w,h]=sizes[$('#size-list [aria-selected=true]').dataset.size];const canvas=$('#notice-canvas');canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d');
 await document.fonts.ready;ctx.fillStyle='#eef5f9';ctx.fillRect(0,0,w,h);const cover=new Image();const avatar=new Image();cover.src=fileUrls.cover||noticeAssets.cover;avatar.src=fileUrls.avatar||noticeAssets.avatar;await Promise.all([cover.decode(),avatar.decode()]);
 const coverH=h*.45;if(selectedTheme&&!hasCoverUpload){ctx.fillStyle=selectedTheme;ctx.fillRect(0,0,w,coverH);}else{const scale=Math.max(w/cover.naturalWidth,coverH/cover.naturalHeight);ctx.save();ctx.beginPath();ctx.rect(0,0,w,coverH);ctx.clip();ctx.drawImage(cover,(w-cover.naturalWidth*scale)/2,(coverH-cover.naturalHeight*scale)/2,cover.naturalWidth*scale,cover.naturalHeight*scale);ctx.restore();}
 const size=Math.min(w*.16,140), x=w*.08,y=coverH-size*.5;ctx.save();ctx.beginPath();ctx.arc(x+size/2,y+size/2,size/2,0,Math.PI*2);ctx.clip();ctx.drawImage(avatar,x,y,size,size);ctx.restore();ctx.fillStyle='#1f2937';ctx.font=`700 ${Math.min(w*.055,60)}px Pretendard`;ctx.fillText($('#nickname').value||'니샤',x,coverH+size*.9);ctx.font=`500 ${Math.min(w*.032,36)}px Pretendard`;ctx.fillText('팬꾹으로 선물 보내기',x,coverH+size*.9+64);ctx.fillText('fankkuk.com/2323',x,h-80);ctx.font='500 20px Pretendard';ctx.fillStyle='#55606e';ctx.fillText('디자인 시안',w-160,h-30);$('#download-link').href=canvas.toDataURL('image/png');$('#download-dialog').showModal();
});
function setOpen(btn,open){const body=$('#'+btn.getAttribute('aria-controls'));body.hidden=!open;btn.setAttribute('aria-expanded',String(open));if(!btn.hasAttribute('data-keep'))btn.textContent=open?'닫기':btn.dataset.closed;const f=btn.closest('form');if(f)updateForm(f);}
function closePops(except){$$('[data-toggle]').forEach(b=>{const body=$('#'+b.getAttribute('aria-controls'));if(body.classList.contains('pop')&&b!==except&&!body.hidden)setOpen(b,false);});}
$$('[data-toggle]').forEach(btn=>btn.addEventListener('click',()=>{const body=$('#'+btn.getAttribute('aria-controls'));const open=btn.getAttribute('aria-expanded')!=='true';if(open&&body.classList.contains('pop'))closePops(btn);setOpen(btn,open);if(open&&body.getAttribute('role')==='listbox')$('[aria-selected=true]',body).focus();}));
document.addEventListener('click',e=>{const path=e.composedPath();$$('[data-toggle]').forEach(b=>{const body=$('#'+b.getAttribute('aria-controls'));if(body.classList.contains('pop')&&!body.hidden&&!path.includes(body)&&!path.includes(b))setOpen(b,false);});});
document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;$$('[data-toggle]').forEach(b=>{const body=$('#'+b.getAttribute('aria-controls'));if(body.classList.contains('pop')&&!body.hidden){setOpen(b,false);b.focus();}});});
function pickSize(li){$$('#size-list li').forEach(x=>x.setAttribute('aria-selected',String(x===li)));$('#size-text').textContent=$('strong',li).textContent+' · '+$('small',li).textContent;const t=$('#notice-thumb');t.className='notice-thumb '+li.dataset.size;$('#story-help').hidden=li.dataset.size!=='portrait';setOpen($('#size-btn'),false);$('#size-btn').focus();}
$$('#size-list li').forEach(li=>{li.addEventListener('click',()=>pickSize(li));li.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pickSize(li);}else if(e.key==='ArrowDown'){e.preventDefault();(li.nextElementSibling||li).focus();}else if(e.key==='ArrowUp'){e.preventDefault();(li.previousElementSibling||li).focus();}});});
$('.dialog-close').addEventListener('click',()=>$('#download-dialog').close());
updatePreview();

$$('form[data-form]').forEach(updateForm);
