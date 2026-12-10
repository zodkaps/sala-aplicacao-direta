-- Testa as regras do banco fingindo ser cada papel
-- ================================================
-- Rode no SQL Editor quando mexer no 01_esquema.sql. Cria contas, pessoas,
-- materiais, fotos e movimentações de mentira, testa o que cada papel consegue
-- e o que o banco recusa, e termina SEMPRE com um erro de propósito: é ele que
-- desfaz tudo o que o teste criou. Nada fica no banco.
--
-- Leia a mensagem do erro: "TUDO CERTO: N verificações" ou "FALHOU: …".

do $$
declare
  u_admin uuid := gen_random_uuid();
  u_op    uuid := gen_random_uuid();
  u_con   uuid := gen_random_uuid();
  u_pen   uuid := gen_random_uuid();
  pasta   text := to_char(now(), 'YYYY/MM/');
  f_ent   text := pasta || gen_random_uuid() || '.jpg';
  f_sai   text := pasta || gen_random_uuid() || '.jpg';
  f_mais  text := pasta || gen_random_uuid() || '.jpg';
  f_adm   text := pasta || gen_random_uuid() || '.jpg';
  f_solta text := pasta || gen_random_uuid() || '.jpg';
  f_ass   text := pasta || gen_random_uuid() || '.jpg';
  ass     text := 'M10 10l20 5 30 -5 40 10';   -- uma assinatura (traço) válida
  m_correia bigint;
  p_mec   bigint;
  p_alm   bigint;
  m_graxa bigint;
  mv_sai  bigint;
  f_433   bigint;
  m_filtro bigint;
  p_sem_uso bigint;
  m_rep   bigint;
  m_cer   bigint;
  mv_j    bigint;
  f_j1    text := pasta || gen_random_uuid() || '.jpg';
  f_j2    text := pasta || gen_random_uuid() || '.jpg';
  n       bigint;
  t       text;
  v       numeric;
  ok      int := 0;
begin
  -- ── as contas de mentira (o gatilho tem de criar o perfil pendente) ──
  insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data) values
    ('00000000-0000-0000-0000-000000000000', u_admin, 'authenticated', 'authenticated', 't-admin@teste.invalid', '{"nome":"T Admin"}'),
    ('00000000-0000-0000-0000-000000000000', u_op,    'authenticated', 'authenticated', 't-op@teste.invalid',    '{"nome":"T Operador"}'),
    ('00000000-0000-0000-0000-000000000000', u_con,   'authenticated', 'authenticated', 't-con@teste.invalid',   '{"nome":"T Consulta"}'),
    ('00000000-0000-0000-0000-000000000000', u_pen,   'authenticated', 'authenticated', 't-pen@teste.invalid',   '{"nome":"  T Pendente  "}');

  select count(*) into n from public.perfis
   where id in (u_admin, u_op, u_con, u_pen) and papel = 'pendente';
  if n <> 4 then raise exception using errcode = 'TFAIL', message = 'FALHOU: conta nova sem perfil pendente (' || n || ')'; end if;
  select nome into t from public.perfis where id = u_pen;
  if t <> 'T Pendente' then raise exception using errcode = 'TFAIL', message = 'FALHOU: nome do perfil veio "' || t || '"'; end if;
  ok := ok + 2;

  update public.perfis set papel = 'admin'    where id = u_admin;
  update public.perfis set papel = 'operador' where id = u_op;
  update public.perfis set papel = 'consulta' where id = u_con;

  -- uma frota (o número e a placa saem num jeito só)
  insert into public.frotas (numero, placa, descricao) values ('  t-433 ', 'abc-1d23', ' Cavalo T ') returning id into f_433;
  select numero || '|' || placa || '|' || descricao into t from public.frotas where id = f_433;
  if t <> 'T-433|ABC1D23|Cavalo T' then raise exception using errcode = 'TFAIL', message = 'FALHOU: frota gravada como ' || t; end if;
  ok := ok + 1;

  -- as fotos "enviadas" (no bucket, com dono)
  insert into storage.objects (bucket_id, name, owner_id) values
    ('fotos', f_ent, u_op::text), ('fotos', f_sai, u_op::text),
    ('fotos', f_mais, u_op::text), ('fotos', f_adm, u_admin::text), ('fotos', f_ass, u_op::text),
    ('fotos', f_j1, u_op::text), ('fotos', f_j2, u_op::text);

  -- ════════════════ operador ════════════════
  perform set_config('request.jwt.claims', json_build_object('sub', u_op, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);

  insert into public.pessoas (nome, matricula) values ('T Mecânico', 'T1') returning id into p_mec;
  insert into public.pessoas (nome) values ('T Almoxarife') returning id into p_alm;
  insert into public.materiais (descricao, unidade, codigo, referencia) values ('T Graxa', 'KG', 'T900', 'REF-T 123') returning id into m_graxa;
  insert into public.materiais (descricao, unidade, foto) values ('T Filtro', 'UN', pasta || gen_random_uuid() || '.jpg') returning id into m_filtro;
  ok := ok + 1;
  begin
    insert into public.materiais (descricao, unidade, foto) values ('T Ruim', 'UN', '../qualquer.jpg');
    raise exception using errcode = 'TFAIL', message = 'FALHOU: foto de material com caminho estranho entrou';
  exception when check_violation then ok := ok + 1;
  end;

  insert into public.movimentacoes (tipo, material_id, quantidade, foto, responsavel_id, entregue_por, assinatura)
  values ('entrada', m_graxa, 10, f_ent, p_alm, '  ', ass);
  -- a saída manda uma pessoa como acompanhante: o banco a tira (quem acompanha é a conta)
  insert into public.movimentacoes (tipo, material_id, quantidade, foto, retirante_id, responsavel_id, frota_id, destino, assinatura)
  values ('saida', m_graxa, 3, f_sai, p_mec, p_alm, f_433, 'Eixo traseiro', ass) returning id into mv_sai;

  select registrado_por::text || '|' || coalesce(entregue_por, 'nulo') into t
    from public.movimentacoes where foto = f_ent;
  if t <> u_op::text || '|nulo' then raise exception using errcode = 'TFAIL', message = 'FALHOU: registrado_por/limpeza: ' || t; end if;
  select saldo into v from public.estoque where id = m_graxa;
  if v <> 7 then raise exception using errcode = 'TFAIL', message = 'FALHOU: saldo depois de entrada 10 e saída 3 = ' || v; end if;
  select retirante || '|' || coalesce(responsavel, '-') || '|' || coalesce(acompanhou, '-') || '|' || registrado_por_nome
         || '|' || assinada into t from public.historico where id = mv_sai;
  if t is distinct from 'T Mecânico|-|T Operador|T Operador|true' then
    raise exception using errcode = 'TFAIL', message = 'FALHOU: histórico (quem acompanhou é a conta): ' || coalesce(t, 'nulo');
  end if;
  select coalesce(mv.assinatura, '-') || '|' || coalesce(h.acompanhou, '-') || '|' || h.assinada into t
    from public.movimentacoes mv join public.historico h on h.id = mv.id where mv.foto = f_ent;
  if t is distinct from '-|-|false' then raise exception using errcode = 'TFAIL', message = 'FALHOU: entrada com assinatura: ' || coalesce(t, 'nulo'); end if;
  select frota || '|' || referencia || '|' || codigo into t from public.historico where id = mv_sai;
  if t <> 'T-433|REF-T 123|T900' then raise exception using errcode = 'TFAIL', message = 'FALHOU: frota/referência no histórico: ' || t; end if;
  select referencia into t from public.estoque where id = m_graxa;
  if t is distinct from 'REF-T 123' then raise exception using errcode = 'TFAIL', message = 'FALHOU: referência no estoque'; end if;
  ok := ok + 6;

  -- a assinatura de quem retirou: obrigatória, no formato, e até 40 mil caracteres
  begin
    insert into public.movimentacoes (tipo, material_id, quantidade, foto, retirante_id)
    values ('saida', m_graxa, 1, f_mais, p_mec);
    raise exception using errcode = 'TFAIL', message = 'FALHOU: saída sem assinatura entrou';
  exception when sqlstate 'P0001' then
    get stacked diagnostics t = message_text;
    if t not like '%assinatura%' then raise exception using errcode = 'TFAIL', message = 'FALHOU: recusa errada: ' || t; end if;
    ok := ok + 1;
  end;
  begin
    insert into public.movimentacoes (tipo, material_id, quantidade, foto, retirante_id, assinatura)
    values ('saida', m_graxa, 1, f_mais, p_mec, 'M10 10l5 5"/><script>alert(1)</script>');
    raise exception using errcode = 'TFAIL', message = 'FALHOU: assinatura fora do formato entrou';
  exception when check_violation then ok := ok + 1;
  end;
  begin
    insert into public.movimentacoes (tipo, material_id, quantidade, foto, retirante_id, assinatura)
    values ('saida', m_graxa, 1, f_mais, p_mec, 'M1 1l' || repeat('1 1 ', 10000) || '1 1');
    raise exception using errcode = 'TFAIL', message = 'FALHOU: assinatura com mais de 40 mil caracteres entrou';
  exception when check_violation then ok := ok + 1;
  end;
  insert into public.materiais (descricao, unidade) values ('T Correia', 'UN') returning id into m_correia;
  insert into public.movimentacoes (tipo, material_id, quantidade, foto, retirante_id, destino, assinatura)
  values ('saida', m_correia, 1, f_ass, p_mec, 'Oficina', 'M1 1l' || repeat('1 1 ', 7000) || '1 1') returning id into n;
  if not (select assinada from public.historico where id = n) then
    raise exception using errcode = 'TFAIL', message = 'FALHOU: assinatura longa (28 mil caracteres) não gravou';
  end if;
  ok := ok + 1;
  begin
    insert into public.movimentacoes (tipo, material_id, quantidade, foto)
    values ('entrada', m_graxa, 1, f_mais);
    raise exception using errcode = 'TFAIL', message = 'FALHOU: entrada sem quem recebeu entrou';
  exception when sqlstate 'P0001' or check_violation then ok := ok + 1;
  end;

  begin
    insert into public.movimentacoes (tipo, material_id, quantidade, foto, responsavel_id, frota_id)
    values ('entrada', m_graxa, 1, f_mais, p_alm, f_433);
    raise exception using errcode = 'TFAIL', message = 'FALHOU: entrada com frota entrou';
  exception when check_violation then ok := ok + 1;
  end;

  begin
    insert into public.frotas (numero) values ('T-999');
    raise exception using errcode = 'TFAIL', message = 'FALHOU: operador cadastrou frota';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  begin
    insert into public.movimentacoes (tipo, material_id, quantidade, foto, responsavel_id, assinatura)
    values ('saida', m_graxa, 1, f_mais, p_alm, ass);
    raise exception using errcode = 'TFAIL', message = 'FALHOU: saída sem quem retirou entrou';
  exception when check_violation then ok := ok + 1;
  end;

  begin
    insert into public.movimentacoes (tipo, material_id, quantidade, foto, retirante_id, responsavel_id, assinatura)
    values ('saida', m_graxa, 1, f_solta, p_mec, p_alm, ass);
    raise exception using errcode = 'TFAIL', message = 'FALHOU: saída com foto que não está no bucket entrou';
  exception when sqlstate 'P0001' then ok := ok + 1;
  end;

  begin
    insert into public.movimentacoes (tipo, material_id, quantidade, foto, retirante_id, responsavel_id, assinatura)
    values ('saida', m_graxa, 1, f_adm, p_mec, p_alm, ass);
    raise exception using errcode = 'TFAIL', message = 'FALHOU: saída com foto enviada por outra pessoa entrou';
  exception when sqlstate 'P0001' then ok := ok + 1;
  end;

  begin
    insert into public.movimentacoes (tipo, material_id, quantidade, foto, retirante_id, responsavel_id, assinatura)
    values ('saida', m_graxa, 1, f_sai, p_mec, p_alm, ass);
    raise exception using errcode = 'TFAIL', message = 'FALHOU: a mesma foto serviu para dois registros';
  exception when unique_violation then ok := ok + 1;
  end;

  begin
    insert into public.movimentacoes (tipo, material_id, quantidade, foto, retirante_id, responsavel_id, assinatura)
    values ('saida', m_graxa, 0, f_mais, p_mec, p_alm, ass);
    raise exception using errcode = 'TFAIL', message = 'FALHOU: quantidade zero entrou';
  exception when check_violation then ok := ok + 1;
  end;

  begin
    insert into public.movimentacoes (tipo, material_id, quantidade, foto, retirante_id, responsavel_id, registrado_por, assinatura)
    values ('saida', m_graxa, 1, f_mais, p_mec, p_alm, u_admin, ass);
    raise exception using errcode = 'TFAIL', message = 'FALHOU: operador assinou como outra pessoa';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  begin
    update public.movimentacoes set quantidade = 1 where id = mv_sai;
    raise exception using errcode = 'TFAIL', message = 'FALHOU: operador editou uma movimentação';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  begin
    delete from public.movimentacoes where id = mv_sai;
    raise exception using errcode = 'TFAIL', message = 'FALHOU: operador apagou uma movimentação';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  update public.pessoas set nome = 'Trocado' where id = p_mec;
  get diagnostics n = row_count;
  if n <> 0 then raise exception using errcode = 'TFAIL', message = 'FALHOU: operador editou o cadastro de pessoa'; end if;
  ok := ok + 1;

  begin
    perform public.cancelar_movimentacao(mv_sai, 'operador tentando');
    raise exception using errcode = 'TFAIL', message = 'FALHOU: operador cancelou um registro';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  begin
    perform public.definir_acesso(u_op, 'admin');
    raise exception using errcode = 'TFAIL', message = 'FALHOU: operador se fez administrador';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  begin
    perform * from public.listar_acessos();
    raise exception using errcode = 'TFAIL', message = 'FALHOU: operador viu a lista de acessos';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  begin
    perform email from public.perfis;
    raise exception using errcode = 'TFAIL', message = 'FALHOU: operador leu e-mail dos perfis';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  begin
    update public.perfis set papel = 'admin' where id = u_op;
    raise exception using errcode = 'TFAIL', message = 'FALHOU: operador trocou o próprio papel';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- a lista de contas não fica à mostra: o operador só vê a própria
  select count(*) into n from public.perfis;
  if n <> 1 then raise exception using errcode = 'TFAIL', message = 'FALHOU: operador vê ' || n || ' contas'; end if;
  ok := ok + 1;

  begin
    insert into public.movimentacoes (tipo, material_id, quantidade, contado) values ('ajuste', m_graxa, 0, 50);
    raise exception using errcode = 'TFAIL', message = 'FALHOU: operador fez vistoria';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    insert into public.movimentacoes (tipo, material_id, quantidade, responsavel_id) values ('entrada', m_graxa, 1, p_alm);
    raise exception using errcode = 'TFAIL', message = 'FALHOU: entrada sem foto entrou';
  exception when sqlstate 'P0001' or check_violation then ok := ok + 1;
  end;
  begin
    perform public.apagar_movimentacao(mv_sai, 'operador tentando');
    raise exception using errcode = 'TFAIL', message = 'FALHOU: operador apagou um registro';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  delete from public.pessoas where id = p_alm;
  get diagnostics n = row_count;
  if n <> 0 then raise exception using errcode = 'TFAIL', message = 'FALHOU: operador apagou cadastro de pessoa'; end if;
  ok := ok + 1;

  -- fotos: envia com nome certo; nome fora do padrão, não; e não apaga
  insert into storage.objects (bucket_id, name, owner_id)
  values ('fotos', pasta || gen_random_uuid() || '-p.jpg', u_op::text);
  ok := ok + 1;
  begin
    insert into storage.objects (bucket_id, name, owner_id) values ('fotos', 'qualquer/coisa.jpg', u_op::text);
    raise exception using errcode = 'TFAIL', message = 'FALHOU: foto com nome fora do padrão entrou';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    delete from storage.objects where bucket_id = 'fotos' and name = f_ent;
  exception when others then null;  -- recusar com erro também serve
  end;
  perform set_config('role', 'postgres', true);
  if not exists (select 1 from storage.objects where bucket_id = 'fotos' and name = f_ent) then
    raise exception using errcode = 'TFAIL', message = 'FALHOU: operador apagou uma foto';
  end if;
  ok := ok + 1;

  -- ════════════════ consulta ════════════════
  perform set_config('request.jwt.claims', json_build_object('sub', u_con, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);

  select count(*) into n from public.historico where material_id = m_graxa;
  if n <> 2 then raise exception using errcode = 'TFAIL', message = 'FALHOU: consulta vê ' || n || ' movimentações'; end if;
  select count(*) into n from storage.objects where bucket_id = 'fotos' and name in (f_ent, f_sai);
  if n <> 2 then raise exception using errcode = 'TFAIL', message = 'FALHOU: consulta não vê as fotos'; end if;
  ok := ok + 2;

  begin
    insert into public.pessoas (nome) values ('T Intruso');
    raise exception using errcode = 'TFAIL', message = 'FALHOU: consulta cadastrou pessoa';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    insert into public.movimentacoes (tipo, material_id, quantidade, foto, retirante_id, responsavel_id, assinatura)
    values ('saida', m_graxa, 1, f_mais, p_mec, p_alm, ass);
    raise exception using errcode = 'TFAIL', message = 'FALHOU: consulta registrou saída';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    insert into storage.objects (bucket_id, name, owner_id)
    values ('fotos', pasta || gen_random_uuid() || '.jpg', u_con::text);
    raise exception using errcode = 'TFAIL', message = 'FALHOU: consulta enviou foto';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- ════════════════ pendente ════════════════
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', u_pen, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);

  select (select count(*) from public.pessoas) + (select count(*) from public.materiais)
       + (select count(*) from public.historico) + (select count(*) from public.estoque)
       + (select count(*) from public.frotas)
       + (select count(*) from storage.objects where bucket_id = 'fotos') into n;
  if n <> 0 then raise exception using errcode = 'TFAIL', message = 'FALHOU: pendente enxerga ' || n || ' linhas'; end if;
  select count(*) into n from public.perfis;
  if n <> 1 then raise exception using errcode = 'TFAIL', message = 'FALHOU: pendente vê ' || n || ' perfis'; end if;
  ok := ok + 2;
  begin
    insert into public.pessoas (nome) values ('T Intruso');
    raise exception using errcode = 'TFAIL', message = 'FALHOU: pendente cadastrou pessoa';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- ════════════════ administrador ════════════════
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', u_admin, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);

  update public.pessoas set funcao = 'Mecânico' where id = p_mec;
  get diagnostics n = row_count;
  if n <> 1 then raise exception using errcode = 'TFAIL', message = 'FALHOU: admin não editou o cadastro'; end if;
  ok := ok + 1;

  -- frotas: o administrador cadastra e desativa; frota desativada não recebe saída
  insert into public.frotas (numero) values ('t-500');
  begin
    insert into public.frotas (numero) values ('T-500 ');
    raise exception using errcode = 'TFAIL', message = 'FALHOU: frota repetida entrou';
  exception when unique_violation then ok := ok + 1;
  end;
  update public.frotas set ativo = false where id = f_433;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', u_op, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin
    insert into public.movimentacoes (tipo, material_id, quantidade, foto, retirante_id, responsavel_id, frota_id, assinatura)
    values ('saida', m_graxa, 1, f_mais, p_mec, p_alm, f_433, ass);
    raise exception using errcode = 'TFAIL', message = 'FALHOU: saída para frota desativada entrou';
  exception when sqlstate 'P0001' then
    get stacked diagnostics t = message_text;
    if t not like '%frota%' then raise exception using errcode = 'TFAIL', message = 'FALHOU: recusa errada: ' || t; end if;
    ok := ok + 1;
  end;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', u_admin, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);

  begin
    perform public.cancelar_movimentacao(mv_sai, 'oi');
    raise exception using errcode = 'TFAIL', message = 'FALHOU: cancelou sem motivo';
  exception when sqlstate 'P0001' then ok := ok + 1;
  end;
  perform public.cancelar_movimentacao(mv_sai, 'Registrado em dobro, teste');
  select saldo into v from public.estoque where id = m_graxa;
  if v <> 10 then raise exception using errcode = 'TFAIL', message = 'FALHOU: saldo depois de cancelar = ' || v; end if;
  select cancelada_por_nome into t from public.historico where id = mv_sai;
  if t is distinct from 'T Admin' then raise exception using errcode = 'TFAIL', message = 'FALHOU: cancelamento sem autor'; end if;
  ok := ok + 2;
  begin
    perform public.cancelar_movimentacao(mv_sai, 'de novo, teste');
    raise exception using errcode = 'TFAIL', message = 'FALHOU: cancelou duas vezes';
  exception when sqlstate 'P0001' then ok := ok + 1;
  end;

  -- vistoria: o saldo vira o contado e a diferença fica registrada (sem pessoa nem frota)
  insert into public.movimentacoes (tipo, material_id, quantidade, contado, retirante_id, frota_id)
  values ('ajuste', m_graxa, 999, 12, p_mec, f_433) returning id into n;
  select quantidade || '|' || saldo_antes || '|' || coalesce(retirante_id::text, '-') || '|' || coalesce(frota_id::text, '-')
    into t from public.movimentacoes where id = n;
  if t <> '2.000|10.000|-|-' then raise exception using errcode = 'TFAIL', message = 'FALHOU: vistoria gravou ' || t; end if;
  select saldo into v from public.estoque where id = m_graxa;
  if v <> 12 then raise exception using errcode = 'TFAIL', message = 'FALHOU: saldo depois da vistoria = ' || v; end if;
  insert into public.movimentacoes (tipo, material_id, quantidade, contado) values ('ajuste', m_graxa, 0, 12);
  select tipo || '|' || quantidade || '|' || registrado_por_nome into t from public.historico
   where material_id = m_graxa order by id desc limit 1;
  if t <> 'ajuste|0.000|T Admin' then raise exception using errcode = 'TFAIL', message = 'FALHOU: vistoria que confere: ' || t; end if;
  ok := ok + 3;

  -- apagar de vez: só com motivo, e fica a cópia em apagados
  begin
    perform public.apagar_movimentacao(mv_sai, 'oi');
    raise exception using errcode = 'TFAIL', message = 'FALHOU: apagou sem motivo';
  exception when sqlstate 'P0001' then ok := ok + 1;
  end;
  select public.apagar_movimentacao(id, 'registro de teste') into t from public.movimentacoes where foto = f_ent;
  if t <> f_ent then raise exception using errcode = 'TFAIL', message = 'FALHOU: apagar devolveu ' || coalesce(t, 'nada'); end if;
  if exists (select 1 from public.movimentacoes where foto = f_ent) then
    raise exception using errcode = 'TFAIL', message = 'FALHOU: o registro apagado continua lá';
  end if;
  select tabela || '|' || motivo || '|' || (apagado_por = u_admin) || '|' || (dados ->> 'foto') into t
    from public.apagados order by id desc limit 1;
  if t <> 'movimentacoes|registro de teste|true|' || f_ent then raise exception using errcode = 'TFAIL', message = 'FALHOU: cópia do apagado: ' || t; end if;
  select saldo into v from public.estoque where id = m_graxa;
  if v <> 2 then raise exception using errcode = 'TFAIL', message = 'FALHOU: saldo depois de apagar a entrada = ' || v; end if;
  ok := ok + 4;

  -- apagar cadastro: o que tem movimentação não sai; o que não tem, sai
  begin
    delete from public.pessoas where id = p_mec;
    raise exception using errcode = 'TFAIL', message = 'FALHOU: apagou pessoa com movimentação';
  exception when foreign_key_violation then ok := ok + 1;
  end;
  insert into public.pessoas (nome) values ('T Sem Uso') returning id into p_sem_uso;
  delete from public.pessoas where id = p_sem_uso;
  get diagnostics n = row_count;
  delete from public.materiais where id = m_filtro;
  get diagnostics v = row_count;
  if n <> 1 or v <> 1 then raise exception using errcode = 'TFAIL', message = 'FALHOU: admin não apagou cadastro sem uso'; end if;
  select count(*) into n from public.apagados where tabela in ('pessoas', 'materiais') and apagado_por = u_admin;
  if n <> 2 then raise exception using errcode = 'TFAIL', message = 'FALHOU: cópias de cadastro apagado = ' || n; end if;
  ok := ok + 2;

  -- ── juntar cadastro repetido ──
  -- o operador cadastra o mesmo material duas vezes e registra em cada um
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', u_op, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  insert into public.materiais (descricao, unidade, referencia) values ('T Tubo certo', 'UN', 'T-REF-1') returning id into m_cer;
  insert into public.materiais (descricao, unidade, referencia) values ('T Tubo repetido', 'un', 'T-999') returning id into m_rep;
  insert into public.movimentacoes (tipo, material_id, quantidade, foto, responsavel_id) values ('entrada', m_cer, 2, f_j1, p_alm);
  insert into public.movimentacoes (tipo, material_id, quantidade, foto, retirante_id, destino, assinatura)
  values ('saida', m_rep, 1, f_j2, p_mec, 'Matriz', ass) returning id into mv_j;
  begin
    perform public.juntar_materiais(m_rep, m_cer, 'operador tentando');
    raise exception using errcode = 'TFAIL', message = 'FALHOU: operador juntou cadastros';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    insert into public.juncoes (repetido_id, certo_id, repetido, motivo) values (m_rep, m_cer, '{}', 'operador tentando');
    raise exception using errcode = 'TFAIL', message = 'FALHOU: operador gravou uma junção direto';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', u_admin, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin
    perform public.juntar_materiais(m_rep, m_cer, 'oi');
    raise exception using errcode = 'TFAIL', message = 'FALHOU: juntou sem motivo';
  exception when sqlstate 'P0001' then ok := ok + 1;
  end;
  begin
    perform public.juntar_materiais(m_cer, m_cer, 'ele mesmo, teste');
    raise exception using errcode = 'TFAIL', message = 'FALHOU: juntou um cadastro com ele mesmo';
  exception when sqlstate 'P0001' then ok := ok + 1;
  end;
  begin
    perform public.juntar_materiais(m_rep, m_graxa, 'unidade diferente, teste');  -- a graxa é KG
    raise exception using errcode = 'TFAIL', message = 'FALHOU: juntou unidades diferentes';
  exception when sqlstate 'P0001' then
    get stacked diagnostics t = message_text;
    if t not like '%unidades%' then raise exception using errcode = 'TFAIL', message = 'FALHOU: recusa errada: ' || t; end if;
    ok := ok + 1;
  end;
  -- repetido com vistoria: recusa (o saldo do certo ficaria errado)
  insert into public.movimentacoes (tipo, material_id, quantidade, contado) values ('ajuste', m_rep, 0, 0) returning id into n;
  begin
    perform public.juntar_materiais(m_rep, m_cer, 'repetido com vistoria, teste');
    raise exception using errcode = 'TFAIL', message = 'FALHOU: juntou repetido com vistoria';
  exception when sqlstate 'P0001' then
    get stacked diagnostics t = message_text;
    if t not like '%vistoria%' then raise exception using errcode = 'TFAIL', message = 'FALHOU: recusa errada: ' || t; end if;
    ok := ok + 1;
  end;
  perform public.apagar_movimentacao(n, 'vistoria de teste');
  -- certo com vistoria depois da saída do repetido: a contagem já acertou, recusa
  insert into public.movimentacoes (tipo, material_id, quantidade, contado) values ('ajuste', m_cer, 0, 2) returning id into n;
  begin
    perform public.juntar_materiais(m_rep, m_cer, 'vistoria no meio, teste');
    raise exception using errcode = 'TFAIL', message = 'FALHOU: juntou com vistoria do certo depois da saída';
  exception when sqlstate 'P0001' then
    get stacked diagnostics t = message_text;
    if t not like '%teve vistoria em%' then raise exception using errcode = 'TFAIL', message = 'FALHOU: recusa errada: ' || t; end if;
    ok := ok + 1;
  end;
  -- a vistoria do certo foi antes da saída: aí junta
  perform set_config('role', 'postgres', true);
  update public.movimentacoes set registrado_em = registrado_em - interval '1 hour' where id = n;
  perform set_config('role', 'authenticated', true);
  select public.juntar_materiais(m_rep, m_cer, ' Cadastrado duas vezes, teste ') into n;
  if n <> 1 then raise exception using errcode = 'TFAIL', message = 'FALHOU: juntar devolveu ' || n; end if;
  if exists (select 1 from public.materiais where id = m_rep) then
    raise exception using errcode = 'TFAIL', message = 'FALHOU: o repetido continua no cadastro';
  end if;
  select saldo into v from public.estoque where id = m_cer;
  if v <> 1 then raise exception using errcode = 'TFAIL', message = 'FALHOU: saldo do certo depois de juntar = ' || v; end if;
  select material || '|' || retirante || '|' || acompanhou || '|' || assinada || '|' || foto || '|' || destino into t
    from public.historico where id = mv_j;
  if t is distinct from 'T Tubo certo|T Mecânico|T Operador|true|' || f_j2 || '|Matriz' then
    raise exception using errcode = 'TFAIL', message = 'FALHOU: a saída juntada mudou: ' || coalesce(t, 'nulo');
  end if;
  select (registrado_por = u_op) and assinatura = ass into strict t from public.movimentacoes where id = mv_j;
  if t <> 'true' then raise exception using errcode = 'TFAIL', message = 'FALHOU: a saída juntada perdeu quem registrou ou a assinatura'; end if;
  select certo_id || '|' || (movimentacoes = array[mv_j]) || '|' || (repetido ->> 'descricao') || '|' || (repetido ->> 'referencia')
         || '|' || motivo || '|' || (feita_por = u_admin) || '|' || feita_por_nome
    into t from public.juncoes where repetido_id = m_rep;
  if t is distinct from m_cer || '|true|T Tubo repetido|T-999|Cadastrado duas vezes, teste|true|T Admin' then
    raise exception using errcode = 'TFAIL', message = 'FALHOU: registro da junção: ' || coalesce(t, 'nulo');
  end if;
  select count(*) into n from public.apagados
   where tabela = 'materiais' and dados ->> 'id' = m_rep::text and motivo like 'Juntado com o cadastro ' || m_cer || ' (T Tubo certo)%';
  if n <> 1 then raise exception using errcode = 'TFAIL', message = 'FALHOU: cópia do repetido em apagados = ' || n; end if;
  begin
    perform public.juntar_materiais(m_rep, m_cer, 'de novo, teste');
    raise exception using errcode = 'TFAIL', message = 'FALHOU: juntou duas vezes';
  exception when sqlstate 'P0001' then ok := ok + 1;
  end;
  ok := ok + 7;
  -- quem consulta lê a junção (a ficha e a etiqueta QR usam); quem está pendente, não
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', u_con, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  select count(*) into n from public.juncoes where repetido_id = m_rep and movimentacoes @> array[mv_j];
  if n <> 1 then raise exception using errcode = 'TFAIL', message = 'FALHOU: consulta não lê a junção'; end if;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', u_pen, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  select count(*) into n from public.juncoes;
  if n <> 0 then raise exception using errcode = 'TFAIL', message = 'FALHOU: pendente lê ' || n || ' junções'; end if;
  ok := ok + 2;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', u_admin, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);

  select count(*) into n from public.listar_acessos() a where a.email like '%@teste.invalid';
  if n <> 4 then raise exception using errcode = 'TFAIL', message = 'FALHOU: listar_acessos trouxe ' || n; end if;
  ok := ok + 1;
  perform set_config('role', 'postgres', true);
  update auth.users set email = 't-op-novo@teste.invalid' where id = u_op;
  select email into t from public.perfis where id = u_op;
  if t is distinct from 't-op-novo@teste.invalid' then
    raise exception using errcode = 'TFAIL', message = 'FALHOU: o e-mail trocado não chegou ao perfil: ' || coalesce(t, 'nulo');
  end if;
  ok := ok + 1;
  perform set_config('role', 'authenticated', true);
  perform public.definir_acesso(u_pen, 'consulta', 'T Liberado');
  begin
    perform public.definir_acesso(u_admin, 'operador');
    raise exception using errcode = 'TFAIL', message = 'FALHOU: admin tirou o próprio acesso';
  exception when sqlstate 'P0001' then ok := ok + 1;
  end;
  begin
    perform public.definir_acesso(u_pen, 'chefe');
    raise exception using errcode = 'TFAIL', message = 'FALHOU: papel inventado entrou';
  exception when sqlstate 'P0001' then ok := ok + 1;
  end;

  update public.materiais set ativo = false where id = m_graxa;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', u_op, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin
    insert into public.movimentacoes (tipo, material_id, quantidade, foto, retirante_id, responsavel_id, assinatura)
    values ('saida', m_graxa, 1, f_mais, p_mec, p_alm, ass);
    raise exception using errcode = 'TFAIL', message = 'FALHOU: saída de material desativado entrou';
  exception when sqlstate 'P0001' then ok := ok + 1;
  end;

  perform set_config('role', 'postgres', true);
  select nome || '|' || papel into t from public.perfis where id = u_pen;
  if t <> 'T Liberado|consulta' then raise exception using errcode = 'TFAIL', message = 'FALHOU: definir_acesso gravou ' || t; end if;
  if not exists (select 1 from auth.users where id = u_pen and email_confirmed_at is not null) then
    raise exception using errcode = 'TFAIL', message = 'FALHOU: liberar não confirmou o e-mail';
  end if;
  ok := ok + 2;

  -- ════════════════ sem conta (a chave pública sozinha) ════════════════
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
  begin
    perform count(*) from public.pessoas;
    raise exception using errcode = 'TFAIL', message = 'FALHOU: sem conta leu pessoas';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    perform count(*) from public.historico;
    raise exception using errcode = 'TFAIL', message = 'FALHOU: sem conta leu o histórico';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    perform * from public.listar_acessos();
    raise exception using errcode = 'TFAIL', message = 'FALHOU: sem conta chamou listar_acessos';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    perform count(*) from public.juncoes;
    raise exception using errcode = 'TFAIL', message = 'FALHOU: sem conta leu as junções';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    perform public.juntar_materiais(1, 2, 'sem conta tentando');
    raise exception using errcode = 'TFAIL', message = 'FALHOU: sem conta chamou juntar_materiais';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  perform set_config('role', 'postgres', true);

  raise exception using errcode = 'TFAIL', message = 'TUDO CERTO: ' || ok || ' verificações (e nada ficou no banco)';
end $$;
