<?php
declare(strict_types=1);
require_once __DIR__.'/bootstrap.php';
require_once __DIR__.'/lib/MercantilClient.php';
require_once __DIR__.'/lib/MercantilStore.php';
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
function mercantil_reply(array $value,int $code=200): never {http_response_code($code);echo json_encode($value,JSON_UNESCAPED_UNICODE|JSON_INVALID_UTF8_SUBSTITUTE);exit;}
function mercantil_permitted(array $user): bool {
    $permissions=$user['permissions'] ?? [];if(is_string($permissions))$permissions=json_decode($permissions,true)?:[];
    return in_array(strtolower((string)($user['role'] ?? '')),['master','fundador','desenvolvedor','gerente','financeiro','financial'],true) || ($permissions['canMercantilConsultas'] ?? false)===true;
}
try {
    $method=$_SERVER['REQUEST_METHOD'] ?? 'GET';$action=(string)($_GET['action'] ?? 'status');
    if(!in_array($method,['GET','POST'],true))throw new RuntimeException('Método não permitido.',405);
    if((int)($_SERVER['CONTENT_LENGTH'] ?? 0)>262144)throw new RuntimeException('Requisição muito grande.',413);
    $body=$method==='POST'?json_decode(file_get_contents('php://input',false,null,0,262145)?:'{}',true):[];
    if(!is_array($body))throw new InvalidArgumentException('JSON inválido.');
    $root=soublu_config_root();
    $file=getenv('MERCANTIL_CONFIG_FILE') ?: dirname($root).'/soublu-private/mercantil/credentials.json';
    $real=realpath($file);$web=realpath($root);
    if(!$real||!$web)throw new RuntimeException('A integração Mercantil ainda não foi configurada no servidor.',503);
    if(str_starts_with(strtolower(str_replace('\\','/',$real)),rtrim(strtolower(str_replace('\\','/',$web)),'/').'/'))throw new RuntimeException('A configuração Mercantil precisa ficar fora da pasta pública.',503);
    $settings=json_decode(file_get_contents($real)?:'',true);
    if(!is_array($settings))throw new RuntimeException('Configuração Mercantil inválida.',503);
    $env=(string)($settings['environment'] ?? 'hml');
    if(!isset(MercantilClient::HOSTS[$env]))throw new RuntimeException('Ambiente Mercantil inválido.',503);
    $store=new MercantilStore(($settings['data_dir'] ?? dirname($real).'/data').'/'.$env,$root);
    if($action==='callback' && $method==='POST') {
        $expected=(string)($settings['callback_token'] ?? '');$provided=(string)($_SERVER['HTTP_X_MERCANTIL_CALLBACK_TOKEN'] ?? $_GET['key'] ?? '');
        if(strlen($expected)<32||!hash_equals($expected,$provided))throw new RuntimeException('Não autorizado.',401);
        $id=MercantilClient::guid((string)($body['PropostaProspectId'] ?? $body['propostaProspectId'] ?? ''));
        if(!isset($body['CpfCliente'])&&!isset($body['cpfCliente']))throw new InvalidArgumentException('Retorno sem CPF.');
        $store->save('callback',$id,array_replace($store->get('callback',$id) ?? [],$body));mercantil_reply(['ok'=>true],202);
    }
    if($method==='POST' && isset($_SERVER['HTTP_ORIGIN'])) {
        $origin=parse_url($_SERVER['HTTP_ORIGIN']);$host=(string)($origin['host'] ?? '').(isset($origin['port'])?':'.$origin['port']:'');
        if(strcasecmp($host,(string)($_SERVER['HTTP_HOST'] ?? ''))!==0)throw new RuntimeException('Origem inválida.',403);
    }
    ini_set('session.use_strict_mode','1');session_name('soublu_mercantil');session_set_cookie_params(['httponly'=>true,'secure'=>!empty($_SERVER['HTTPS'])&&$_SERVER['HTTPS']!=='off','samesite'=>'Strict','path'=>'/']);session_start();
    if($action==='login' && $method==='POST') {
        $identifier=trim((string)($body['identifier'] ?? ''));
        if($identifier===''||strlen($identifier)>180)throw new InvalidArgumentException('Informe seu e-mail ou matrícula.');
        $store->throttle('login-ip:'.($_SERVER['REMOTE_ADDR'] ?? ''),2);
        $store->throttle('login:'.strtolower($identifier),15);
        $st=soublu_pdo()->prepare('SELECT id,password,active,role,permissions,name FROM users WHERE id=? OR LOWER(email)=LOWER(?) OR matricula=? LIMIT 2');$st->execute([$identifier,$identifier,$identifier]);$users=$st->fetchAll();
        $user=count($users)===1?$users[0]:null;$password=(string)($body['password'] ?? '');$saved=(string)($user['password'] ?? '');
        $valid=$password!==''&&$saved!==''&&(password_get_info($saved)['algo']!==null?password_verify($password,$saved):hash_equals($saved,$password));
        if(!$user||!$valid||!(int)$user['active']||!mercantil_permitted($user))throw new RuntimeException('Login inválido ou sem permissão para consultas Mercantil.',403);
        session_regenerate_id(true);$_SESSION['user']=$user['id'];$_SESSION['until']=time()+28800;$_SESSION['csrf']=bin2hex(random_bytes(32));
        mercantil_reply(['ok'=>true]);
    }
    if(empty($_SESSION['user'])||time()>(int)($_SESSION['until'] ?? 0))throw new RuntimeException('Entre para acessar as consultas Mercantil.',401);
    $st=soublu_pdo()->prepare('SELECT id,name,role,permissions,active FROM users WHERE id=?');$st->execute([$_SESSION['user']]);$user=$st->fetch();
    if(!$user||!(int)$user['active']||!mercantil_permitted($user))throw new RuntimeException('Sem permissão para consultas Mercantil.',403);
    if($method==='POST' && !hash_equals((string)($_SESSION['csrf'] ?? ''),(string)($_SERVER['HTTP_X_MERCANTIL_CSRF'] ?? '')))throw new RuntimeException('Atualize a página e tente novamente.',403);
    if($action==='logout' && $method==='POST'){$_SESSION=[];session_destroy();mercantil_reply(['ok'=>true]);}
    if($action==='status' && $method==='GET')mercantil_reply(['ok'=>true,'environment'=>$env,'csrf'=>$_SESSION['csrf'],'user'=>$user['name'],'callback_registered'=>($settings['callback_registered'] ?? false)===true&&strlen((string)($settings['callback_token'] ?? ''))>=32]);
    if($action==='result' && $method==='GET')mercantil_reply(['ok'=>true,...$store->result((string)($_GET['job_id'] ?? ''),(string)$user['id'])]);
    $config=$settings[$env] ?? [];$client=new MercantilClient([...$config,'environment'=>$env]);
    if($action==='test' && $method==='POST'){$store->throttle('test:'.$user['id']);session_write_close();$client->authenticate();mercantil_reply(['ok'=>true,'authenticated'=>true,'environment'=>$env]);}
    if($action==='pre_simulacao' && $method==='POST') {
        if(($settings['callback_registered'] ?? false)!==true||strlen((string)($settings['callback_token'] ?? ''))<32)throw new RuntimeException('Cadastre o callback no Mercantil antes de iniciar consultas por CPF.',409);
        $cpf=MercantilClient::cpf((string)($body['cpf'] ?? ''));
        $store->throttle('cpf:'.$cpf,30);session_write_close();
        $result=$client->preSimulate($cpf,trim((string)($body['benefit'] ?? '')));
        $remote=MercantilClient::guid((string)($result['Id'] ?? $result['id'] ?? ''));
        $jobId=bin2hex(random_bytes(16));$jobId=substr($jobId,0,8).'-'.substr($jobId,8,4).'-'.substr($jobId,12,4).'-'.substr($jobId,16,4).'-'.substr($jobId,20);
        $store->save('job',$jobId,['owner'=>(string)$user['id'],'remote_id'=>$remote,'cpf'=>$cpf,'created_at'=>gmdate(DATE_ATOM)]);
        mercantil_reply(['ok'=>true,'job_id'=>$jobId,'status'=>'aguardando_retorno'],202);
    }
    if(in_array($action,['details','workflow','related'],true)&&$method==='GET') {
        $id=MercantilClient::guid((string)($_GET['id'] ?? ''));$store->throttle('query:'.$user['id'],3);session_write_close();
        $data=match($action){'details'=>$client->details($id),'workflow'=>$client->workflow($id),'related'=>$client->related($id)};
        mercantil_reply(['ok'=>true,'data'=>$data]);
    }
    throw new InvalidArgumentException('Consulta inválida.');
} catch(Throwable $e) {
    $code=$e instanceof InvalidArgumentException?400:(in_array($e->getCode(),[401,403,404,405,409,413,429,502,503],true)?$e->getCode():503);
    error_log('[Mercantil] '.($e instanceof MercantilFailure?$e->reason:(string)$code));
    mercantil_reply(['ok'=>false,'message'=>$code===503?'A integração Mercantil está indisponível ou não configurada.':$e->getMessage()],$code);
}
