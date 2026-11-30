<?php
declare(strict_types=1);
require_once __DIR__.'/MercantilClient.php';

/** Results and credentials must never be stored below public_html. */
final class MercantilStore {
    public function __construct(private string $dir,string $publicRoot) {
        if(!is_dir($dir)&&!mkdir($dir,0700,true)&&!is_dir($dir))throw new RuntimeException('Armazenamento Mercantil indisponível.',503);
        $resolved=realpath($dir);$root=realpath($publicRoot);
        if(!$resolved || !$root)throw new RuntimeException('Caminho privado inválido.',503);
        $a=strtolower(str_replace('\\','/',$resolved)).'/';$b=strtolower(str_replace('\\','/',$root)).'/';
        if(str_starts_with($a,$b))throw new RuntimeException('O armazenamento Mercantil deve ficar fora da pasta pública.',503);
        $this->dir=$resolved;
    }
    private function path(string $kind,string $id): string {
        if(!in_array($kind,['job','callback','limit'],true))throw new InvalidArgumentException('Registro inválido.');
        if(!preg_match('/^[a-f0-9-]{32,64}$/',$id))throw new InvalidArgumentException('Registro inválido.');
        return $this->dir.'/'.$kind.'-'.$id.'.json';
    }
    public function save(string $kind,string $id,array $value): void {
        $path=$this->path($kind,$id);$tmp=tempnam($this->dir,'write-');
        try { chmod($tmp,0600);if(file_put_contents($tmp,json_encode($value,JSON_THROW_ON_ERROR),LOCK_EX)===false||!rename($tmp,$path))throw new RuntimeException('Falha ao salvar retorno Mercantil.',503); }
        finally { if(is_file($tmp))unlink($tmp); }
    }
    public function get(string $kind,string $id): ?array {
        $file=$this->path($kind,$id);if(!is_file($file))return null;
        $raw=file_get_contents($file);$data=json_decode($raw?:'',true);
        if(!is_array($data))throw new RuntimeException('Registro Mercantil indisponível.',503);
        return $data;
    }
    public function throttle(string $owner,int $seconds=15): void {
        $path=$this->path('limit',hash('sha256',$owner));$h=fopen($path,'c+');
        if(!$h||!flock($h,LOCK_EX))throw new RuntimeException('Controle de consultas indisponível.',503);
        try { chmod($path,0600);$until=(int)stream_get_contents($h);if($until>time())throw new RuntimeException('Aguarde antes de fazer outra consulta.',429);ftruncate($h,0);rewind($h);fwrite($h,(string)(time()+$seconds));fflush($h); }
        finally {flock($h,LOCK_UN);fclose($h);}
    }
    public function result(string $jobId,string $owner): array {
        $job=$this->get('job',MercantilClient::guid($jobId));
        if(!$job||!hash_equals((string)$job['owner'],$owner))throw new RuntimeException('Consulta não encontrada.',404);
        $callback=$this->get('callback',$job['remote_id']);
        if(!$callback)return ['job_id'=>$jobId,'status'=>'aguardando_retorno'];
        $cpf=preg_replace('/\D/','',(string)($callback['CpfCliente'] ?? $callback['cpfCliente'] ?? ''));
        if(str_pad($cpf,11,'0',STR_PAD_LEFT)!==$job['cpf'])throw new RuntimeException('Retorno incompatível com a consulta. Solicite conferência ao banco.',409);
        $finished=$callback['Concluido'] ?? $callback['concluido'] ?? $callback['PreSimulacaoResultado']['Concluido'] ?? true;
        return ['job_id'=>$jobId,'status'=>$finished===false?'processando':'recebido','data'=>$callback];
    }
}
