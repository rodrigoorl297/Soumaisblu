(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const api = new URL('../api/calendar.php', location.href);
  const now = new Date();
  const today = new Intl.DateTimeFormat('en-CA', {timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
  const parts = today.split('-').map(Number);
  let month = new Date(parts[0],parts[1]-1,1), selected = today, user = null, owner = '', events = [], canEdit = false, csrf = '', editing = null, removing = null, loading = false, loadId = 0, categories = [], selectedFilter = 'all';
  const dateKey = date => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
  const dateObject = key => new Date(`${key}T12:00:00`);
  function message(text='', error=false) { $('message').textContent=text; $('message').classList.toggle('error',error); }
  function node(tag,cls,text) { const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n; }
  async function request(action,body=null,params={}) {
    const url=new URL(api);url.searchParams.set('action',action);for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
    const response=await fetch(url,{method:body===null?'GET':'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-Calendar-CSRF':csrf},body:body===null?null:JSON.stringify(body)});
    let result;try{result=await response.json();}catch{throw new Error('O servidor retornou uma resposta inválida. Tente novamente.');}
    if(!response.ok||!result.ok){if(response.status===401){$('loginCard').hidden=false;$('calendarApp').hidden=true;$('newEvent').hidden=true;}throw new Error(result.message||'Não foi possível concluir.');}
    return result;
  }
  function setWritable() { const writable=canEdit&&!loading; $('newEvent').hidden=!canEdit;$('newEvent').disabled=!writable;$('addDay').hidden=!canEdit;$('addDay').disabled=!writable;$('newFilter').hidden=!canEdit;$('newFilter').disabled=!writable; }
  async function load() {
    const current=++loadId;loading=true;setWritable();events=[];render();message('Carregando calendário…');
    try {
      const r=await request('events',null,{owner,month:dateKey(month).slice(0,7)});if(current!==loadId)return;
      events=r.events;categories=r.categories||[];canEdit=r.can_edit;message();renderCategories();
      $('scopeNote').textContent=canEdit?'Suas anotações podem ser visualizadas pela liderança autorizada.':'Somente leitura · as anotações pertencem a esta pessoa.';
    }catch(e){if(current!==loadId)return;canEdit=false;message(e.message,true);}
    finally{if(current===loadId){loading=false;setWritable();render();}}
  }
  function render() {
    $('monthTitle').textContent=month.toLocaleDateString('pt-BR',{month:'long',year:'numeric'});
    $('monthCount').textContent=`${filteredEvents().length} ${filteredEvents().length===1?'anotação':'anotações'}`;
    renderFilters();
    const shown=filteredEvents();
    const grid=$('monthGrid');grid.replaceChildren();const first=new Date(month);first.setDate(1-first.getDay());
    for(let i=0;i<42;i++){
      const d=new Date(first);d.setDate(first.getDate()+i);const key=dateKey(d);const dayEvents=shown.filter(e=>e.event_date===key);
      const button=node('button',`day${d.getMonth()!==month.getMonth()?' outside':''}${key===selected?' selected':''}${key===today?' is-today':''}`);button.type='button';button.dataset.date=key;
      button.setAttribute('aria-label',`${d.toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}, ${dayEvents.length} anotações`);button.setAttribute('aria-pressed',String(key===selected));if(key===today)button.setAttribute('aria-current','date');
      button.append(node('span','day-number',String(d.getDate())));
      for(const e of dayEvents.slice(0,2))button.append(node('span',`day-entry ${e.color}`,e.title));
      if(dayEvents.length>2)button.append(node('span','more',`+${dayEvents.length-2}`));
      button.addEventListener('click',()=>{selected=key;if(d.getMonth()!==month.getMonth()||d.getFullYear()!==month.getFullYear()){month=new Date(d.getFullYear(),d.getMonth(),1);load();}else render();});grid.append(button);
    }
    $('dayTitle').textContent=dateObject(selected).toLocaleDateString('pt-BR',{day:'numeric',month:'long'});
    $('daySubtitle').textContent=dateObject(selected).toLocaleDateString('pt-BR',{weekday:'long'});
    const list=$('events');list.replaceChildren();const entries=shown.filter(e=>e.event_date===selected);
    if(!entries.length){const empty=node('div','empty');empty.append(node('div','empty-symbol','◷'),node('h3','',loading?'Carregando…':selectedFilter==='all'?'Um dia com espaço livre':'Nenhuma atividade deste tipo'),node('p','',loading?'Buscando anotações deste mês.':canEdit?'Adicione uma ideia, um compromisso ou um lembrete.':'Nenhuma anotação para este dia.'));list.append(empty);}
    for(const e of entries){
      const card=node('article',`event-card ${e.color}`);const category=categories.find(c=>c.id===e.category_id);if(category)card.append(node('span',`category-badge ${category.color}`,category.name));card.append(node('span','event-time',e.event_time||'SEM HORÁRIO'),node('h3','',e.title));if(e.notes)card.append(node('p','',e.notes));
      if(canEdit&&!loading){const actions=node('div','event-actions');const edit=node('button','text-button','Editar');edit.onclick=()=>openEvent(e);const del=node('button','text-button delete','Excluir');del.onclick=()=>{removing=e;$('deleteDialog').showModal();};actions.append(edit,del);card.append(actions);}list.append(card);
    }
  }
  function filteredEvents(){return selectedFilter==='all'?events:events.filter(e=>selectedFilter==='none'?!e.category_id:e.category_id===selectedFilter);}
  function renderFilters(){
    const root=$('filterChips');root.replaceChildren();
    for(const c of [{id:'all',name:'Todas',color:'blue'},...categories,{id:'none',name:'Sem tipo',color:'blue'}]){
      const count=c.id==='all'?events.length:events.filter(e=>c.id==='none'?!e.category_id:e.category_id===c.id).length;
      const button=node('button',`filter-chip ${c.color}${selectedFilter===c.id?' active':''}`);button.type='button';button.disabled=loading;button.setAttribute('aria-pressed',String(selectedFilter===c.id));button.append(node('span','filter-dot'),node('span','',c.name),node('span','filter-count',String(count)));
      button.onclick=()=>{selectedFilter=c.id;render();};root.append(button);
    }
  }
  function renderCategories(){
    const select=$('eventCategory');const current=select.value;select.replaceChildren(node('option','','Sem tipo'));select.firstChild.value='';
    for(const c of categories){const option=node('option','',c.name);option.value=c.id;select.append(option);}select.value=current;
    if(selectedFilter!=='all'&&selectedFilter!=='none'&&!categories.some(c=>c.id===selectedFilter))selectedFilter='all';
  }
  function syncCategoryColor(){const c=categories.find(c=>c.id===$('eventCategory').value);$('eventColor').disabled=!!c;if(c)$('eventColor').value=c.color;}
  $('eventCategory').onchange=syncCategoryColor;
  $('newFilter').onclick=()=>{if(!canEdit||loading)return;$('categoryForm').reset();$('categoryError').textContent='';$('categoryDialog').showModal();$('categoryName').focus();};
  $('closeCategory').onclick=$('cancelCategory').onclick=()=>$('categoryDialog').close();
  $('categoryForm').onsubmit=async e=>{e.preventDefault();if(!canEdit||loading)return;$('saveCategory').disabled=true;$('categoryError').textContent='';try{const saved=await request('category_save',{name:$('categoryName').value,color:$('categoryColor').value});selectedFilter=saved.id;$('categoryDialog').close();await load();message('Filtro cadastrado. Selecione-o ao criar uma anotação.');}catch(error){$('categoryError').textContent=error.message;}finally{$('saveCategory').disabled=false;}};
  function openEvent(event=null){if(!canEdit||loading)return;editing=event;$('dialogTitle').textContent=event?'Editar anotação':'Nova anotação';$('eventTitle').value=event?.title||'';$('eventNotes').value=event?.notes||'';$('eventDate').value=event?.event_date||selected;$('eventTime').value=event?.event_time||'';$('eventCategory').value=event?.category_id||(selectedFilter!=='all'&&selectedFilter!=='none'?selectedFilter:'');$('eventColor').value=event?.color||'blue';syncCategoryColor();$('dialogError').textContent='';$('eventDialog').showModal();$('eventTitle').focus();}
  async function session(result){user=result.user;csrf=result.csrf;owner=user.id;canEdit=true;$('owner').replaceChildren();for(const person of result.people){const option=node('option','',`${person.name}${person.id===user.id?' (meu calendário)':''}${!person.active?' · inativo':''}`);option.value=person.id;$('owner').append(option);}$('owner').value=owner;$('owner').disabled=result.people.length<=1;$('loginCard').hidden=true;$('calendarApp').hidden=false;$('password').value='';await load();}
  $('owner').onchange=()=>{owner=$('owner').value;canEdit=false;categories=[];selectedFilter='all';$('eventDialog').close();$('deleteDialog').close();$('categoryDialog').close();load();};
  for(const [id,delta] of [['previousMonth',-1],['nextMonth',1]])$(id).onclick=()=>{month=new Date(month.getFullYear(),month.getMonth()+delta,1);selected=dateKey(month);load();};
  $('today').onclick=()=>{selected=today;month=new Date(parts[0],parts[1]-1,1);load();};
  $('newEvent').onclick=()=>openEvent();$('addDay').onclick=()=>openEvent();
  $('closeDialog').onclick=$('cancelEvent').onclick=()=>$('eventDialog').close();$('cancelDelete').onclick=()=>$('deleteDialog').close();
  $('eventForm').onsubmit=async e=>{e.preventDefault();if(!canEdit)return;const button=$('saveEvent');button.disabled=true;$('dialogError').textContent='';try{await request('save',{id:editing?.id||'',version:editing?.version||0,title:$('eventTitle').value,notes:$('eventNotes').value,event_date:$('eventDate').value,event_time:$('eventTime').value,color:$('eventColor').value,category_id:$('eventCategory').value});selectedFilter=$('eventCategory').value||'none';selected=$('eventDate').value;month=new Date(dateObject(selected).getFullYear(),dateObject(selected).getMonth(),1);$('eventDialog').close();await load();message('Anotação salva.');}catch(error){$('dialogError').textContent=error.message;}finally{button.disabled=false;}};
  $('confirmDelete').onclick=async()=>{if(!removing)return;$('confirmDelete').disabled=true;try{await request('delete',{id:removing.id,version:removing.version});$('deleteDialog').close();await load();message('Anotação excluída.');}catch(error){$('deleteDialog').close();message(error.message,true);}finally{$('confirmDelete').disabled=false;removing=null;}};
  $('loginForm').onsubmit=async e=>{e.preventDefault();const button=e.submitter;button.disabled=true;try{await session(await request('login',{identifier:$('identifier').value,password:$('password').value}));}catch(error){message(error.message,true);}finally{button.disabled=false;}};
  try{const raw=sessionStorage.getItem('soublu_session')||localStorage.getItem('soublu_session');const local=raw?JSON.parse(raw):null;if(local?.role==='vendedor'||local?.role==='backoffice'){for(const id of ['backLink','panelLink'])$(id).href='employee.html';}}catch{/* Local storage is optional; authorization is exclusively on the server. */}
  request('session').then(session).catch(error=>{message(error.message,true);$('loginCard').hidden=false;});
})();
