<?php
declare(strict_types=1);

final class MercantilFailure extends RuntimeException {
    public function __construct(public readonly string $reason, public readonly int $upstream = 0) {
        $messages = ['invalid_client'=>'O Mercantil recusou as credenciais deste ambiente. Solicite a liberação ao banco.', 'unavailable'=>'Não foi possível conectar ao Mercantil.', 'invalid_response'=>'O Mercantil retornou uma resposta inesperada.', 'rejected'=>'A consulta foi recusada pelo Mercantil.', 'rate_limit'=>'O limite de consultas foi atingido. Aguarde antes de tentar novamente.'];
        parent::__construct($messages[$reason] ?? $messages['rejected'], $upstream === 429 ? 429 : 502);
    }
}

/** Only the query/pre-simulation operations in manual v1.2. No contracting/cancellation. */
final class MercantilClient {
    public const HOSTS = ['hml'=>'https://apigwhml.mercantil.com.br', 'prd'=>'https://apigw.mercantil.com.br'];
    private $transport;
    private ?array $token = null;
    public function __construct(private array $config, ?callable $transport = null) {
        if (!isset(self::HOSTS[$config['environment'] ?? ''])) throw new InvalidArgumentException('Ambiente Mercantil inválido.');
        foreach (['client_id','client_secret'] as $key) if (trim((string)($config[$key] ?? '')) === '') throw new RuntimeException('Configure as credenciais do Mercantil no servidor.',503);
        $this->transport = $transport ?? [self::class,'http'];
    }
    public static function guid(string $id): string {
        if (!preg_match('/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i',$id)) throw new InvalidArgumentException('Informe um identificador válido da API Mercantil.');
        return strtolower($id);
    }
    public static function cpf(string $input): string {
        $cpf = preg_replace('/\D/','',$input);
        if (strlen($cpf)!==11 || preg_match('/^(\d)\1{10}$/',$cpf)) throw new InvalidArgumentException('CPF inválido.');
        for ($i=9;$i<11;$i++) { $sum=0;for($j=0;$j<$i;$j++) $sum+=(int)$cpf[$j]*($i+1-$j);$digit=(11-$sum%11)%10;if($digit!==(int)$cpf[$i]) throw new InvalidArgumentException('CPF inválido.'); }
        return $cpf;
    }
    private function host(): string { return self::HOSTS[$this->config['environment']]; }
    public function authenticate(bool $force = false): void {
        if (!$force && $this->token && $this->token['until']>time()) return;
        $body=http_build_query(['grant_type'=>'client_credentials','client_id'=>$this->config['client_id'],'client_secret'=>$this->config['client_secret'],'scope'=>$this->config['scope'] ?? 'all'],'','&',PHP_QUERY_RFC3986);
        $r=($this->transport)('POST',$this->host().'/auth/oauth/v2/token',['Accept: application/json','Content-Type: application/x-www-form-urlencoded'],$body);
        if (($r['status'] ?? 0)!==200) throw new MercantilFailure(($r['json']['error'] ?? '')==='invalid_client'?'invalid_client':(($r['status'] ?? 0)===429?'rate_limit':'rejected'),(int)($r['status'] ?? 0));
        $token=$r['json']['access_token'] ?? null;
        if (!is_string($token) || $token==='' || preg_match('/[\r\n]/',$token)) throw new MercantilFailure('invalid_response');
        $this->token=['value'=>$token,'until'=>time()+max(0,min(86400,(int)($r['json']['expires_in'] ?? 0))-60)];
    }
    private function request(string $method,string $path,?array $body=null): array {
        $this->authenticate();
        $send=function()use($method,$path,$body){return ($this->transport)($method,$this->host().'/MB.API.CSN.PropostasExternasCP/'.$path,['Accept: application/json','Content-Type: application/json','Authorization: Bearer '.$this->token['value']],$body===null?null:json_encode($body,JSON_THROW_ON_ERROR));};
        $r=$send();
        // Never retry a POST: it could have already queued a pre-simulation.
        if (($r['status'] ?? 0)===401 && $method==='GET') { $this->authenticate(true);$r=$send(); }
        if (($r['status'] ?? 0)<200 || ($r['status'] ?? 0)>=300) throw new MercantilFailure(($r['status'] ?? 0)===429?'rate_limit':'rejected',(int)($r['status'] ?? 0));
        if (!is_array($r['json'] ?? null)) throw new MercantilFailure('invalid_response');
        return $r['json'];
    }
    public function preSimulate(string $cpf,string $benefit=''): array {
        if(PHP_INT_SIZE<8)throw new RuntimeException('A integração Mercantil exige PHP de 64 bits.',503);
        $payload=['Cpf'=>(int)self::cpf($cpf)];
        if ($benefit!=='') { if(!preg_match('/^\d{1,12}$/',$benefit))throw new InvalidArgumentException('Número de benefício inválido.');$payload['NumeroBeneficio']=(int)$benefit; }
        return $this->request('POST','api/Simulacoes/IniciarPreSimulacao',$payload);
    }
    public function details(string $id): array { return $this->request('GET','api/Propostas/'.self::guid($id).'/Detalhes'); }
    public function workflow(string $id): array { return $this->request('GET','api/Propostas/'.self::guid($id).'/FluxoEsteira'); }
    public function related(string $relationship): array { return $this->request('GET','api/Propostas?'.http_build_query(['RelacionamentoId'=>self::guid($relationship)])); }
    public static function http(string $method,string $url,array $headers,?string $body): array {
        if (!extension_loaded('curl')) throw new RuntimeException('Ative a extensao cURL do PHP para conectar ao Mercantil.',503);
        $ch=curl_init($url);$raw='';
        curl_setopt_array($ch,[CURLOPT_CUSTOMREQUEST=>$method,CURLOPT_HTTPHEADER=>$headers,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>30,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_WRITEFUNCTION=>static function($ch,$part)use(&$raw){if(strlen($raw)+strlen($part)>2097152)return 0;$raw.=$part;return strlen($part);}]);
        if($body!==null)curl_setopt($ch,CURLOPT_POSTFIELDS,$body);
        $ok=curl_exec($ch);$status=(int)curl_getinfo($ch,CURLINFO_HTTP_CODE);curl_close($ch);
        if($ok===false)throw new MercantilFailure('unavailable');
        return ['status'=>$status,'json'=>json_decode($raw,true)];
    }
}
