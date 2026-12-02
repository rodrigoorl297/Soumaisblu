<?php
declare(strict_types=1);
require_once __DIR__.'/bootstrap.php';
require_once __DIR__.'/lib/Calendar.php';
header('Content-Type: application/json; charset=utf-8');header('Cache-Control: no-store');header('X-Content-Type-Options: nosniff');
function calendar_reply(array $body,int $status=200): never {http_response_code($status);echo json_encode($body,JSON_UNESCAPED_UNICODE|JSON_INVALID_UTF8_SUBSTITUTE);exit;}
try {
    $method=$_SERVER['REQUEST_METHOD'] ?? 'GET';$action=(string)($_GET['action'] ?? 'session');
    if(!in_array($method,['GET','POST'],true))throw new RuntimeException('Método não permitido.',405);
    if($method==='POST') {
        if((int)($_SERVER['CONTENT_LENGTH'] ?? 0)>20000)throw new RuntimeException('Anotação muito grande.',413);
        $origin=$_SERVER['HTTP_ORIGIN'] ?? '';
        if($origin!==''&&strcasecmp((string)parse_url($origin,PHP_URL_HOST).(($p=parse_url($origin,PHP_URL_PORT))?':'.$p:''),(string)($_SERVER['HTTP_HOST'] ?? ''))!==0)throw new RuntimeException('Origem inválida.',403);
        $raw=file_get_contents('php://input',false,null,0,20001);if(strlen($raw)>20000)throw new RuntimeException('Anotação muito grande.',413);
        $body=json_decode($raw,true);if(!is_array($body))throw new RuntimeException('Dados inválidos.',400);
    }else $body=[];
    // Reuse only an existing authenticated server session, never browser-supplied IDs or roles.
    $daily=null;
    if(isset($_COOKIE['soublu_daily'])) {
        session_name('soublu_daily');session_start();
        if(time()<(int)($_SESSION['daily_until'] ?? 0))$daily=$_SESSION['daily_user'] ?? null;
        session_write_close();$_SESSION=[];session_id('');
    }
    ini_set('session.use_strict_mode','1');session_name('soublu_calendar');
    $calendarCookie=(string)($_COOKIE['soublu_calendar'] ?? '');
    session_id(preg_match('/^[a-zA-Z0-9,-]{16,128}$/D',$calendarCookie)?$calendarCookie:'');
    session_set_cookie_params(['httponly'=>true,'secure'=>!empty($_SERVER['HTTPS'])&&$_SERVER['HTTPS']!=='off','samesite'=>'Strict','path'=>'/']);session_start();
    $pdo=soublu_pdo();$store=new CalendarStore($pdo);
    if(is_string($daily)&&$daily!==''&& (($_SESSION['calendar_user'] ?? null)!==$daily||time()>=(int)($_SESSION['calendar_until'] ?? 0))){
        $u=$store->user($daily);if($u&&(int)$u['active']){session_regenerate_id(true);$_SESSION['calendar_user']=$daily;$_SESSION['calendar_until']=time()+28800;$_SESSION['calendar_csrf']=bin2hex(random_bytes(32));}
    }
    if($action==='login'&&$method==='POST') {
        if(time()<(int)($_SESSION['calendar_retry'] ?? 0))throw new RuntimeException('Aguarde cinco minutos antes de tentar novamente.',429);
        $identifier=trim((string)($body['identifier'] ?? ''));$password=(string)($body['password'] ?? '');
        if(strlen($identifier)>255||strlen($password)>256)throw new RuntimeException('Credenciais inválidas.',400);
        $q=$pdo->prepare('SELECT id,password,active FROM users WHERE id=? OR LOWER(email)=LOWER(?) OR matricula=? LIMIT 2');$q->execute([$identifier,$identifier,$identifier]);$rows=$q->fetchAll(PDO::FETCH_ASSOC);$u=count($rows)===1?$rows[0]:null;$saved=(string)($u['password'] ?? '');
        $valid=$password!==''&&$saved!==''&&(password_get_info($saved)['algo']!==null?password_verify($password,$saved):hash_equals($saved,$password));
        if(!$u||!$valid||!(int)$u['active']){$_SESSION['calendar_failures']=(int)($_SESSION['calendar_failures'] ?? 0)+1;if($_SESSION['calendar_failures']>=6)$_SESSION['calendar_retry']=time()+300;throw new RuntimeException('Usuário ou senha inválidos.',401);}
        session_regenerate_id(true);$_SESSION['calendar_user']=$u['id'];$_SESSION['calendar_until']=time()+28800;$_SESSION['calendar_csrf']=bin2hex(random_bytes(32));$_SESSION['calendar_failures']=0;$_SESSION['calendar_retry']=0;
    }
    if(empty($_SESSION['calendar_user'])||time()>=(int)($_SESSION['calendar_until'] ?? 0))throw new RuntimeException('Entre no Sou+Blu para abrir seu calendário.',401);
    $viewer=$store->user((string)$_SESSION['calendar_user']);if(!$viewer||!(int)$viewer['active'])throw new RuntimeException('Conta inativa ou indisponível.',403);
    if($method==='POST'&&$action!=='login'&&!hash_equals((string)($_SESSION['calendar_csrf'] ?? ''),(string)($_SERVER['HTTP_X_CALENDAR_CSRF'] ?? '')))throw new RuntimeException('Atualize sua sessão antes de salvar.',403);
    if($action==='logout'&&$method==='POST'){$_SESSION=[];session_destroy();calendar_reply(['ok'=>true]);}
    if(in_array($action,['session','login'],true))calendar_reply(['ok'=>true,'csrf'=>$_SESSION['calendar_csrf'],'user'=>['id'=>(string)$viewer['id'],'name'=>$viewer['name'],'role'=>$viewer['role']],'people'=>$store->people($viewer)]);
    if($action==='events'&&$method==='GET'){
        $owner=(string)($_GET['owner'] ?? $viewer['id']);$events=$store->events($viewer,$owner,(string)($_GET['month'] ?? date('Y-m')));calendar_reply(['ok'=>true,'events'=>$events,'statuses'=>CalendarRules::STATUSES,'categories'=>$store->categories($viewer,$owner),'can_edit'=>$owner===(string)$viewer['id']]);
    }
    if($action==='category_save'&&$method==='POST')calendar_reply(['ok'=>true,'id'=>$store->addCategory($viewer,$body)]);
    if($action==='save'&&$method==='POST')calendar_reply(['ok'=>true,'id'=>$store->save($viewer,$body)]);
    if($action==='delete'&&$method==='POST'){$store->remove($viewer,$body);calendar_reply(['ok'=>true]);}
    throw new RuntimeException('Operação não encontrada.',404);
}catch(Throwable $e){
    $code=(int)$e->getCode();$known=$e instanceof RuntimeException&&$code>=400&&$code<=499;
    if(!$known)error_log('[calendar] '.get_class($e));
    calendar_reply(['ok'=>false,'message'=>$known?$e->getMessage():'Não foi possível carregar o calendário. Verifique a configuração do módulo.'],$known?$code:503);
}
