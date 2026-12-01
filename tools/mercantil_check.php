<?php
declare(strict_types=1);
require_once __DIR__.'/../api/lib/MercantilClient.php';
try {
    $options=getopt('',['config:','environment:']);$file=(string)($options['config'] ?? '');
    if($file===''||!is_file($file))throw new RuntimeException('Use --config com o arquivo privado de credenciais.');
    $settings=json_decode(file_get_contents($file),true,32,JSON_THROW_ON_ERROR);
    $env=(string)($options['environment'] ?? 'hml');
    if(!isset(MercantilClient::HOSTS[$env]))throw new InvalidArgumentException('Ambiente inválido.');
    $client=new MercantilClient([...($settings[$env] ?? []),'environment'=>$env]);$client->authenticate();
    echo json_encode(['ok'=>true,'environment'=>$env,'host'=>MercantilClient::HOSTS[$env],'authenticated'=>true],JSON_UNESCAPED_SLASHES).PHP_EOL;
}catch(Throwable $e){
    echo json_encode(['ok'=>false,'reason'=>$e instanceof MercantilFailure?$e->reason:'configuration','message'=>$e instanceof MercantilFailure?$e->getMessage():(!extension_loaded('curl')?'Ative a extensao cURL do PHP.':'Verifique o arquivo privado e o ambiente.')],JSON_UNESCAPED_UNICODE).PHP_EOL;
    exit(1);
}
