<?php
declare(strict_types=1);
require_once __DIR__.'/../api/lib/MercantilClient.php';
require_once __DIR__.'/../api/lib/MercantilStore.php';
function expect(bool $value,string $message): void {if(!$value)throw new RuntimeException($message);}
function rejects(callable $fn,string $class): void {try{$fn();}catch(Throwable $e){expect($e instanceof $class,'Wrong exception '.get_class($e));return;}throw new RuntimeException('Expected rejection');}
$config=['environment'=>'hml','client_id'=>'test-client','client_secret'=>'test-secret','scope'=>'all'];
$calls=[];$queue=[];
$transport=function($method,$url,$headers,$body)use(&$calls,&$queue){$calls[]=compact('method','url','headers','body');if(!$queue)throw new RuntimeException('Unexpected HTTP request');return array_shift($queue);};
$token=['status'=>200,'json'=>['access_token'=>'test-token','expires_in'=>3600]];
$success=['status'=>200,'json'=>['Id'=>'11111111-2222-4333-8444-555555555555']];
$client=new MercantilClient($config,$transport);$queue=[$token,$success,$success];
$id='11111111-2222-4333-8444-555555555555';
$client->details($id);$client->workflow($id);
expect(count($calls)===3,'Token should be reused inside the client');
expect($calls[0]['url']==='https://apigwhml.mercantil.com.br/auth/oauth/v2/token','New HML host');
expect(!str_contains($calls[0]['url'],'test-secret'),'Credentials must not be in the URL');
parse_str($calls[0]['body'],$form);expect($form['grant_type']==='client_credentials'&&$form['scope']==='all','OAuth form');
expect(str_ends_with($calls[1]['url'],'/api/Propostas/'.$id.'/Detalhes'),'Documented details route');
expect(str_ends_with($calls[2]['url'],'/api/Propostas/'.$id.'/FluxoEsteira'),'Documented workflow route');
$queue=[$success];$client->related($id);expect(str_contains(end($calls)['url'],'RelacionamentoId='.$id),'Relationship parameter');
$queue=[$success];$client->preSimulate('529.982.247-25','1234567890');$last=end($calls);$body=json_decode($last['body'],true);
expect($last['method']==='POST'&&str_ends_with($last['url'],'/api/Simulacoes/IniciarPreSimulacao'),'Pre-simulation route');
expect($body['Cpf']===52998224725&&$body['NumeroBeneficio']===1234567890,'Numeric fields follow manual');
$before=count($calls);rejects(fn()=>$client->details('../bad'),InvalidArgumentException::class);rejects(fn()=>$client->preSimulate('11111111111'),InvalidArgumentException::class);expect(count($calls)===$before,'Invalid input must not call the bank');
$queue=[['status'=>401,'json'=>[]],$token,$success];$client->details($id);expect(!$queue,'Read query refreshes OAuth once');
$queue=[['status'=>401,'json'=>[]]];rejects(fn()=>$client->preSimulate('52998224725'),MercantilFailure::class);expect(!$queue,'POST was not retried');
$bad=new MercantilClient($config,$transport);$queue=[['status'=>401,'json'=>['error'=>'invalid_client','error_description'=>'test-secret']]];
try{$bad->authenticate();throw new RuntimeException('Missing authentication failure');}catch(MercantilFailure $e){expect($e->reason==='invalid_client','Reason');expect(!str_contains($e->getMessage(),'test-secret'),'No secret in error');}
$prd=new MercantilClient([...$config,'environment'=>'prd'],$transport);$queue=[$token];$prd->authenticate();expect(str_starts_with(end($calls)['url'],'https://apigw.mercantil.com.br/'),'Production host');
// All operations must use the migrated gateway; stale host settings cannot restore port 8443.
foreach (MercantilClient::HOSTS as $environment=>$host) {
 $start=count($calls);$migrated=new MercantilClient([...$config,'environment'=>$environment,'host'=>'https://legacy.example:8443'],$transport);
 $queue=[$token,$success,$success,$success,$success];
 $migrated->details($id);$migrated->workflow($id);$migrated->related($id);$migrated->preSimulate('52998224725');
 foreach(array_slice($calls,$start) as $call) {
  expect(parse_url($call['url'],PHP_URL_SCHEME)==='https','HTTPS required');
  expect(parse_url($call['url'],PHP_URL_HOST)===parse_url($host,PHP_URL_HOST),'Every operation uses the new environment host');
  expect(parse_url($call['url'],PHP_URL_PORT)===null,'No legacy port');
 }
 expect(!$queue,'All migrated routes exercised');
}
rejects(fn()=>new MercantilClient([...$config,'environment'=>'https://evil.example'],$transport),InvalidArgumentException::class);
$tmp=sys_get_temp_dir().'/soublu-mercantil-test-'.bin2hex(random_bytes(6));mkdir($tmp,0700);mkdir($tmp.'/public',0700);
try{
 $store=new MercantilStore($tmp.'/private',$tmp.'/public');
 rejects(fn()=>new MercantilStore($tmp.'/public/data',$tmp.'/public'),RuntimeException::class);
 $store->save('job',$id,['owner'=>'user1','remote_id'=>$id,'cpf'=>'01234567890']);
 expect($store->result($id,'user1')['status']==='aguardando_retorno','Waiting status');
 rejects(fn()=>$store->result($id,'user2'),RuntimeException::class);
 $store->save('callback',$id,['PropostaProspectId'=>$id,'CpfCliente'=>1234567890,'Concluido'=>true]);
 expect($store->result($id,'user1')['status']==='recebido','Leading zero is restored for CPF correlation');
 $store->save('callback',$id,['CpfCliente'=>1234567890,'Concluido'=>false]);expect($store->result($id,'user1')['status']==='processando','Incomplete result must not show completed');
 $store->save('callback',$id,['CpfCliente'=>99999999999]);rejects(fn()=>$store->result($id,'user1'),RuntimeException::class);
 $store->throttle('user1');rejects(fn()=>$store->throttle('user1'),RuntimeException::class);
 rejects(fn()=>$store->get('job','../../data'),InvalidArgumentException::class);
}finally{
 foreach(glob($tmp.'/private/*')?:[] as $file)unlink($file);
 if(is_dir($tmp.'/public/data'))rmdir($tmp.'/public/data');rmdir($tmp.'/public');rmdir($tmp.'/private');rmdir($tmp);
}
echo "PASS: OAuth, new hosts, query routes, token refresh, no POST retry, input validation, private storage, ownership and CPF correlation.\n";
