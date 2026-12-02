<?php
declare(strict_types=1);

final class CalendarRules {
    public const STATUSES = [
        ['id'=>'aguardando_documentos','label'=>'Aguardando documentos','description'=>'Cliente ainda precisa encaminhar a documentação necessária.','tone'=>'orange'],
        ['id'=>'aguardando_saldo','label'=>'Aguardando saldo chegar','description'=>'A operação aguarda a chegada ou atualização do saldo para prosseguir.','tone'=>'purple'],
        ['id'=>'aguardando_boletos','label'=>'Aguardando boletos','description'=>'A operação aguarda a emissão ou disponibilização dos boletos.','tone'=>'orange'],
        ['id'=>'proposta_digitada','label'=>'Proposta digitada','description'=>'A proposta já foi digitada no sistema.','tone'=>'blue'],
        ['id'=>'aguardando_margem','label'=>'Aguardando liberação de margem','description'=>'A operação aguarda a liberação da margem para continuar.','tone'=>'purple'],
        ['id'=>'contrato_pago','label'=>'Contrato pago','description'=>'O contrato teve o pagamento realizado.','tone'=>'green'],
        ['id'=>'cliente_desistiu','label'=>'Cliente desistiu','description'=>'O cliente optou por não continuar com a operação.','tone'=>'red'],
    ];
    public static function status(mixed $value): ?string {
        if($value===null||$value==='')return null;
        if(!is_string($value)||!in_array($value,array_column(self::STATUSES,'id'),true))throw new RuntimeException('Selecione um status válido para o cliente.',400);
        return $value;
    }
    public static function role(array $u): string { return strtolower(trim((string)($u['role'] ?? ''))); }
    public static function scope(array $viewer,array $users): array {
        $id=(string)$viewer['id'];$index=array_column($users,null,'id');$visible=[$id=>true];
        if(in_array(self::role($viewer),['master','fundador'],true))return array_fill_keys(array_map('strval',array_column($users,'id')),true);
        if(!in_array(self::role($viewer),['gerente','gerencia','supervisor','sup_backoffice'],true))return $visible;
        foreach($users as $target) {
            $cursor=$target;$seen=[(string)$target['id']=>true];$descendant=false;$cycle=false;
            while(!empty($cursor['admin_id'])) {
                $parent=(string)$cursor['admin_id'];
                if(isset($seen[$parent])){$cycle=true;break;}$seen[$parent]=true;
                if($parent===$id)$descendant=true;
                if(!isset($index[$parent]))break;$cursor=$index[$parent];
            }
            if($descendant&&!$cycle)$visible[(string)$target['id']]=true;
        }
        return $visible;
    }
    public static function date(string $value): string {
        $d=DateTimeImmutable::createFromFormat('!Y-m-d',$value,new DateTimeZone('America/Sao_Paulo'));
        if(!$d||$d->format('Y-m-d')!==$value)throw new RuntimeException('Informe uma data válida.',400);
        return $value;
    }
    public static function event(array $data): array {
        $title=trim((string)($data['title'] ?? ''));$notes=trim((string)($data['notes'] ?? ''));
        if($title===''||strlen($title)>240||strlen($notes)>12000)throw new RuntimeException('Preencha o título (até 240 bytes) e reduza as anotações para até 12.000 bytes.',400);
        $date=self::date((string)($data['event_date'] ?? ''));$time=trim((string)($data['event_time'] ?? ''));
        if($time!==''&&!preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d$/D',$time))throw new RuntimeException('Informe um horário válido.',400);
        $color=(string)($data['color'] ?? 'blue');if(!in_array($color,['blue','orange','green','purple'],true))throw new RuntimeException('Cor inválida.',400);
        return ['title'=>$title,'notes'=>$notes,'event_date'=>$date,'event_time'=>$time?:null,'color'=>$color];
    }
    public static function month(string $month): array {
        $start=self::date($month.'-01');$end=(new DateTimeImmutable($start))->modify('+1 month')->format('Y-m-d');return [$start,$end];
    }
}

final class CalendarStore {
    public const DEFAULT_CATEGORIES = [
        ['id'=>'boleto','name'=>'Solicitação de boleto','color'=>'orange'],
        ['id'=>'paga','name'=>'Proposta paga','color'=>'green'],
        ['id'=>'outros','name'=>'Outros','color'=>'blue'],
    ];
    public function __construct(private PDO $pdo) {}
    public function user(string $id): ?array { $q=$this->pdo->prepare('SELECT id,name,role,active,admin_id FROM users WHERE id=?');$q->execute([$id]);return $q->fetch(PDO::FETCH_ASSOC)?:null; }
    public function users(): array { return $this->pdo->query('SELECT id,name,role,active,admin_id FROM users ORDER BY name,id')->fetchAll(PDO::FETCH_ASSOC); }
    public function people(array $viewer): array {
        $users=$this->users();$scope=CalendarRules::scope($viewer,$users);$people=[];
        foreach($users as $u)if(isset($scope[(string)$u['id']]))$people[]=['id'=>(string)$u['id'],'name'=>$u['name'],'role'=>$u['role'],'active'=>(bool)$u['active']];
        return $people;
    }
    public function authorize(array $viewer,string $owner,bool $write=false): void {
        if($write&&(string)$viewer['id']!==$owner)throw new RuntimeException('Você pode editar somente o próprio calendário.',403);
        if(!isset(CalendarRules::scope($viewer,$this->users())[$owner]))throw new RuntimeException('Sem acesso a este calendário.',403);
    }
    public function events(array $viewer,string $owner,string $month): array {
        $this->authorize($viewer,$owner);[$start,$end]=CalendarRules::month($month);
        $q=$this->pdo->prepare('SELECT id,title,notes,event_date,event_time,color,category_id,client_status,version,updated_at FROM calendar_events WHERE owner_id=? AND event_date>=? AND event_date<? AND deleted_at IS NULL ORDER BY event_date,event_time,id');$q->execute([$owner,$start,$end]);return $q->fetchAll(PDO::FETCH_ASSOC);
    }
    public function categories(array $viewer,string $owner): array {
        $this->authorize($viewer,$owner);$q=$this->pdo->prepare('SELECT id,name,color FROM calendar_categories WHERE owner_id=? ORDER BY name,id');$q->execute([$owner]);
        return [...self::DEFAULT_CATEGORIES,...$q->fetchAll(PDO::FETCH_ASSOC)];
    }
    public function addCategory(array $viewer,array $body): string {
        $name=trim((string)($body['name'] ?? ''));$color=(string)($body['color'] ?? 'blue');
        if($name===''||strlen($name)>120)throw new RuntimeException('Informe o nome do filtro (até 120 bytes).',400);
        if(!in_array($color,['blue','orange','green','purple'],true))throw new RuntimeException('Cor inválida.',400);
        $fold=static fn(string $s): string=>function_exists('mb_strtolower')?mb_strtolower($s,'UTF-8'):strtolower($s);
        foreach($this->categories($viewer,(string)$viewer['id']) as $category)if($fold($category['name'])===$fold($name))throw new RuntimeException('Você já possui um filtro com esse nome.',409);
        $id=bin2hex(random_bytes(16));$q=$this->pdo->prepare('INSERT INTO calendar_categories(id,owner_id,name,name_key,color) VALUES (?,?,?,?,?)');
        try{$q->execute([$id,(string)$viewer['id'],$name,hash('sha256',$fold($name)),$color]);}catch(PDOException $e){if((string)$e->getCode()==='23000')throw new RuntimeException('Você já possui um filtro com esse nome.',409);throw $e;}
        return $id;
    }
    public function save(array $viewer,array $body): string {
        $owner=(string)$viewer['id'];$this->authorize($viewer,$owner,true);$e=CalendarRules::event($body);$id=(string)($body['id'] ?? '');
        $category=trim((string)($body['category_id'] ?? ''));
        if($id!==''&&!array_key_exists('category_id',$body)){$q=$this->pdo->prepare('SELECT category_id FROM calendar_events WHERE id=? AND owner_id=? AND deleted_at IS NULL');$q->execute([$id,$owner]);$category=(string)($q->fetchColumn()?:'');}
        if($category!==''){
            $found=null;foreach($this->categories($viewer,$owner) as $c)if($c['id']===$category)$found=$c;
            if(!$found)throw new RuntimeException('Selecione um filtro do seu calendário.',400);
            $e['color']=$found['color'];
        }
        $e['category_id']=$category?:null;
        $status=$body['client_status'] ?? null;
        if($id!==''&&!array_key_exists('client_status',$body)){$q=$this->pdo->prepare('SELECT client_status FROM calendar_events WHERE id=? AND owner_id=? AND deleted_at IS NULL');$q->execute([$id,$owner]);$status=$q->fetchColumn()?:null;}
        $e['client_status']=CalendarRules::status($status);
        if($id==='') {
            $id=bin2hex(random_bytes(16));$q=$this->pdo->prepare('INSERT INTO calendar_events(id,owner_id,title,notes,event_date,event_time,color,category_id,client_status) VALUES (?,?,?,?,?,?,?,?,?)');$q->execute([$id,$owner,...array_values($e)]);
        }else{
            if(!preg_match('/^[a-f0-9]{32}$/D',$id))throw new RuntimeException('Anotação inválida.',400);
            $q=$this->pdo->prepare('UPDATE calendar_events SET title=?,notes=?,event_date=?,event_time=?,color=?,category_id=?,client_status=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND owner_id=? AND version=? AND deleted_at IS NULL');$q->execute([...array_values($e),$id,$owner,(int)($body['version'] ?? 0)]);
            if($q->rowCount()!==1)throw new RuntimeException('A anotação mudou ou não está disponível. Atualize o calendário.',409);
        }
        return $id;
    }
    public function remove(array $viewer,array $body): void {
        $q=$this->pdo->prepare('UPDATE calendar_events SET deleted_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP,version=version+1 WHERE id=? AND owner_id=? AND version=? AND deleted_at IS NULL');$q->execute([(string)($body['id'] ?? ''),(string)$viewer['id'],(int)($body['version'] ?? 0)]);
        if($q->rowCount()!==1)throw new RuntimeException('A anotação mudou ou não está disponível. Atualize o calendário.',409);
    }
}
