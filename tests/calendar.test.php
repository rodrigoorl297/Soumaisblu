<?php
declare(strict_types=1);
require_once __DIR__.'/../api/lib/Calendar.php';
function check(bool $condition,string $label): void {if(!$condition)throw new RuntimeException($label);}
function denied(callable $fn,int $status): void {try{$fn();}catch(RuntimeException $e){check((int)$e->getCode()===$status,'Expected HTTP '.$status);return;}throw new RuntimeException('Expected rejection');}
$users=[
 ['id'=>'m','name'=>'Master','role'=>'master','active'=>1,'admin_id'=>null],
 ['id'=>'g','name'=>'Gerente','role'=>'gerente','active'=>1,'admin_id'=>'m'],
 ['id'=>'s','name'=>'Supervisor','role'=>'supervisor','active'=>1,'admin_id'=>'g'],
 ['id'=>'a','name'=>'Pessoa A','role'=>'vendedor','active'=>1,'admin_id'=>'s'],
 ['id'=>'b','name'=>'Pessoa B','role'=>'vendedor','active'=>1,'admin_id'=>'s'],
 ['id'=>'x','name'=>'Outra equipe','role'=>'supervisor','active'=>1,'admin_id'=>'m'],
 ['id'=>'y','name'=>'Outra pessoa','role'=>'vendedor','active'=>1,'admin_id'=>'x'],
 ['id'=>'d','name'=>'Desenvolvedor','role'=>'desenvolvedor','active'=>1,'admin_id'=>'m'],
 ['id'=>'c1','name'=>'Ciclo 1','role'=>'vendedor','active'=>1,'admin_id'=>'c2'],
 ['id'=>'c2','name'=>'Ciclo 2','role'=>'vendedor','active'=>1,'admin_id'=>'c1'],
];
$index=array_column($users,null,'id');
check(count(CalendarRules::scope($index['m'],$users))===count($users),'Master sees all');
$scope=CalendarRules::scope($index['g'],$users);check(isset($scope['g'],$scope['s'],$scope['a'],$scope['b'])&&!isset($scope['m'],$scope['x'],$scope['y']),'Manager sees descendants only');
$scope=CalendarRules::scope($index['s'],$users);check(isset($scope['s'],$scope['a'],$scope['b'])&&!isset($scope['g'],$scope['x']),'Supervisor sees own team');
check(array_keys(CalendarRules::scope($index['a'],$users))===['a'],'Seller sees own only');
check(array_keys(CalendarRules::scope($index['d'],$users))===['d'],'Developer is not implicitly master');
$cyclic=$users;$cyclic[1]['admin_id']='a';
$cycleScope=CalendarRules::scope($cyclic[1],$cyclic);check(!isset($cycleScope['a'])&&!isset($cycleScope['s']),'Cycle through viewer does not expand scope');
CalendarRules::date('2028-02-29');denied(fn()=>CalendarRules::date('2026-02-29'),400);denied(fn()=>CalendarRules::month('2026-13'),400);
check(CalendarRules::month('2026-12')===['2026-12-01','2027-01-01'],'Month rollover');
$data=['title'=>'Minha anotação','notes'=>'Texto <script> preservado como texto','event_date'=>'2026-12-02','event_time'=>'09:30','color'=>'orange'];
denied(fn()=>CalendarRules::event([...$data,'event_time'=>'24:00']),400);denied(fn()=>CalendarRules::event([...$data,'title'=>' ']),400);denied(fn()=>CalendarRules::event([...$data,'color'=>'evil']),400);
check(in_array('sqlite',PDO::getAvailableDrivers(),true),'Enable pdo_sqlite to run persistence tests');
$pdo=new PDO('sqlite::memory:');$pdo->setAttribute(PDO::ATTR_ERRMODE,PDO::ERRMODE_EXCEPTION);
$pdo->exec('CREATE TABLE users(id TEXT PRIMARY KEY,name TEXT,role TEXT,active INTEGER,admin_id TEXT)');
$insert=$pdo->prepare('INSERT INTO users VALUES (?,?,?,?,?)');foreach($users as $u)$insert->execute(array_values($u));
$pdo->exec('CREATE TABLE calendar_events(id TEXT PRIMARY KEY,owner_id TEXT,title TEXT,notes TEXT,event_date TEXT,event_time TEXT,color TEXT,category_id TEXT,client_status TEXT,version INTEGER DEFAULT 1,created_at TEXT DEFAULT CURRENT_TIMESTAMP,updated_at TEXT DEFAULT CURRENT_TIMESTAMP,deleted_at TEXT)');
$pdo->exec('CREATE TABLE calendar_categories(id TEXT PRIMARY KEY,owner_id TEXT,name TEXT,name_key TEXT,color TEXT,UNIQUE(owner_id,name_key))');
$store=new CalendarStore($pdo);$id=$store->save($index['a'],$data);
$events=$store->events($index['a'],'a','2026-12');check(count($events)===1&&$events[0]['notes']===$data['notes'],'Event persisted');
check(count($store->events($index['m'],'a','2026-12'))===1,'Master reads other calendar');
check(count($store->events($index['s'],'a','2026-12'))===1,'Supervisor reads own team');
denied(fn()=>$store->events($index['a'],'b','2026-12'),403);denied(fn()=>$store->events($index['x'],'a','2026-12'),403);denied(fn()=>$store->events($index['a'],'missing','2026-12'),403);
denied(fn()=>$store->authorize($index['m'],'a',true),403);
denied(fn()=>$store->save($index['m'],[...$data,'id'=>$id,'version'=>1]),409);
denied(fn()=>$store->remove($index['b'],['id'=>$id,'version'=>1]),409);
$store->save($index['a'],[...$data,'id'=>$id,'version'=>1,'title'=>'Atualizada']);
denied(fn()=>$store->save($index['a'],[...$data,'id'=>$id,'version'=>1]),409);
denied(fn()=>$store->remove($index['a'],['id'=>$id,'version'=>1]),409);
$store->remove($index['a'],['id'=>$id,'version'=>2]);check(!$store->events($index['a'],'a','2026-12'),'Deleted event hidden');
check((int)$pdo->query('SELECT COUNT(*) FROM calendar_events WHERE deleted_at IS NOT NULL')->fetchColumn()===1,'Deletion is recoverable');
$category=$store->addCategory($index['a'],['name'=>'Retorno de proposta','color'=>'purple']);
denied(fn()=>$store->addCategory($index['a'],['name'=>'Retorno de proposta','color'=>'blue']),409);
denied(fn()=>$store->addCategory($index['a'],['name'=>'Solicitação de boleto','color'=>'blue']),409);
denied(fn()=>$store->addCategory($index['a'],['name'=>' ','color'=>'blue']),400);
$otherCategory=$store->addCategory($index['b'],['name'=>'Retorno de proposta','color'=>'orange']);
check(count($store->categories($index['m'],'a'))===4,'Master reads owner categories');
denied(fn()=>$store->categories($index['x'],'a'),403);
denied(fn()=>$store->save($index['a'],[...$data,'category_id'=>$otherCategory]),400);
$typed=$store->save($index['a'],[...$data,'category_id'=>$category,'color'=>'blue']);
$typedEvents=$store->events($index['a'],'a','2026-12');check($typedEvents[0]['category_id']===$category&&$typedEvents[0]['color']==='purple','Category persisted with its color');
$store->save($index['a'],[...$data,'id'=>$typed,'version'=>1]);check($store->events($index['a'],'a','2026-12')[0]['category_id']===$category,'Older payload preserves existing category');
check(array_column(CalendarRules::STATUSES,'label')===['Aguardando documentos','Aguardando saldo chegar','Aguardando boletos','Proposta digitada','Aguardando liberação de margem','Contrato pago','Cliente desistiu'],'Seven client statuses match the requested wording');
denied(fn()=>CalendarRules::status('PAGO'),400);denied(fn()=>CalendarRules::status(['contrato_pago']),400);
check(CalendarRules::status('')===null,'Empty status allowed for old entries');
foreach(CalendarRules::STATUSES as $s){
 $statusId=$store->save($index['a'],[...$data,'client_status'=>$s['id']]);
 $read=array_values(array_filter($store->events($index['m'],'a','2026-12'),fn($e)=>$e['id']===$statusId))[0];check($read['client_status']===$s['id'],'Status persisted and readable to master');
 denied(fn()=>$store->save($index['b'],[...$data,'id'=>$statusId,'version'=>1,'client_status'=>'cliente_desistiu']),409);
 $store->save($index['a'],[...$data,'id'=>$statusId,'version'=>1]);
 $read=array_values(array_filter($store->events($index['a'],'a','2026-12'),fn($e)=>$e['id']===$statusId))[0];check($read['client_status']===$s['id'],'Old payload preserves status');
 $store->save($index['a'],[...$data,'id'=>$statusId,'version'=>2,'client_status'=>'']);
 $read=array_values(array_filter($store->events($index['a'],'a','2026-12'),fn($e)=>$e['id']===$statusId))[0];check($read['client_status']===null,'Explicit clear works');
}
echo "PASS: hierarchy, isolation, ownership, validation, persistence, stale edits and soft deletion.\n";
