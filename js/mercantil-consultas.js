(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const api = new URL('../api/mercantil.php',location.href);
  let csrf='',jobId='',busy=false,callbackReady=false;
  function message(text,error=false){$('message').textContent=text;$('message').classList.toggle('error',error);}
  async function request(action,body=null,params={}){
    const url=new URL(api);url.searchParams.set('action',action);Object.entries(params).forEach(([k,v])=>url.searchParams.set(k,v));
    const response=await fetch(url,{method:body===null?'GET':'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Mercantil-CSRF':csrf},body:body===null?undefined:JSON.stringify(body),cache:'no-store'});
    const result=await response.json();if(!response.ok||!result.ok)throw new Error(result.message||'Não foi possível concluir a consulta.');return result;
  }
  async function load(){
    try{const r=await request('status');csrf=r.csrf;callbackReady=r.callback_registered;$('workspace').hidden=false;$('loginCard').hidden=true;$('environment').textContent=r.environment==='prd'?'Produção':'Homologação';$('callbackInfo').textContent=r.callback_registered?'Callback cadastrado.':'A consulta por CPF aguarda o cadastro do callback no banco.';$('cpfSubmit').disabled=!callbackReady;message(`Acesso autorizado para ${r.user}.`);}
    catch(e){$('workspace').hidden=true;$('loginCard').hidden=false;message(e.message,true);}
  }
  async function run(fn){if(busy)return;busy=true;const buttons=[...document.querySelectorAll('button')].filter(b=>!b.disabled);buttons.forEach(b=>b.disabled=true);try{await fn();}catch(e){message(e.message,true);}finally{busy=false;buttons.forEach(b=>b.disabled=false);$('cpfSubmit').disabled=!callbackReady;}}
  const labels={CpfCliente:'CPF do cliente',PropostaProspectId:'Identificador da consulta',PreSimulacaoResultado:'Pré-simulação',SimulacoesCreditoPessoal:'Simulações de crédito pessoal',SimulacoesCombinados:'Simulações combinadas',ValorLiberado:'Valor liberado',QuantidadeParcelas:'Quantidade de parcelas',ValorParcela:'Valor da parcela',NomeProduto:'Produto',Concluido:'Processamento concluído'};
  function renderResult(value,parent,depth=0){
    if(value===null||value===undefined){parent.textContent='Não informado';return;}
    if(typeof value!=='object'){parent.textContent=typeof value==='boolean'?(value?'Sim':'Não'):String(value);return;}
    if(depth>7){parent.textContent='Detalhamento excede o limite de exibição.';return;}
    const entries=Object.entries(value);if(!entries.length){parent.textContent='Nenhum item informado.';return;}
    const list=document.createElement('dl');parent.append(list);
    for(const [key,item] of entries.slice(0,200)){
      const label=document.createElement('dt');label.textContent=Array.isArray(value)?`Item ${Number(key)+1}`:(labels[key]||key.replace(/([a-z])([A-Z])/g,'$1 $2'));
      const content=document.createElement('dd');list.append(label,content);renderResult(item,content,depth+1);
    }
    if(entries.length>200){const note=document.createElement('p');note.textContent='Exibindo os primeiros 200 itens deste grupo.';parent.append(note);}
  }
  function showResult(data,status){$('resultCard').hidden=false;$('resultStatus').textContent=status;$('result').replaceChildren();if(data)renderResult(data,$('result'));}
  $('loginForm').addEventListener('submit',e=>{e.preventDefault();run(async()=>{try{await request('login',{identifier:$('identifier').value.trim(),password:$('password').value});}finally{$('password').value='';}await load();});});
  $('testConnection').addEventListener('click',()=>run(async()=>{message('Testando autenticação…');await request('test',{});message('Autenticação com o Mercantil confirmada.');}));
  $('logout').addEventListener('click',()=>run(async()=>{await request('logout',{});csrf='';jobId='';$('result').textContent='';$('resultCard').hidden=true;await load();}));
  $('cpfForm').addEventListener('submit',e=>{e.preventDefault();run(async()=>{message('Enviando consulta por CPF…');const r=await request('pre_simulacao',{cpf:$('cpf').value,benefit:$('benefit').value.trim()});jobId=r.job_id;$('refreshResult').hidden=false;showResult(null,'Solicitação enviada. Aguardando retorno do banco.');message('Consulta enviada. Use “Verificar retorno” para acompanhar.');});});
  $('refreshResult').addEventListener('click',()=>run(async()=>{if(!jobId)return;const r=await request('result',null,{job_id:jobId});showResult(r.data,r.status==='recebido'?'Retorno recebido do Mercantil.':'Aguardando retorno do Mercantil.');message(r.status==='recebido'?'Consulta concluída.':'O banco ainda está processando a consulta.');}));
  $('queryType').addEventListener('change',()=>{$('externalIdLabel').textContent=$('queryType').value==='related'?'ID do relacionamento no Mercantil':'ID da proposta no Mercantil';});
  $('proposalForm').addEventListener('submit',e=>{e.preventDefault();run(async()=>{message('Consultando proposta…');const r=await request($('queryType').value,null,{id:$('externalId').value.trim()});showResult(r.data,'Consulta realizada no Mercantil.');$('refreshResult').hidden=true;message('Consulta concluída.');});});
  load();
})();
