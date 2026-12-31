// Todas as regras do negócio. Recebe um banco e devolve as ações possíveis.
// Não sabe se está no servidor ou no navegador, nem se o banco é SQLite ou memória.
import { conflita, horariosLivres } from './horarios.js';
import { configBase, modelos } from './modelos.js';
import { agoraEm, dataValida, formatarHora, somarDias } from './tempo.js';

export class Recusado extends Error {
  constructor(mensagem, status = 400) { super(mensagem); this.status = status; }
}

const PAGAMENTOS = ['pix', 'dinheiro', 'cartao'];
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sem I, L, O, 0 e 1, que confundem

function gerarCodigo() {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => LETRAS[n % LETRAS.length]).join('');
}
function texto(valor, campo, minimo, maximo) {
  const limpo = typeof valor === 'string' ? valor.trim().replace(/\s+/g, ' ') : '';
  if (limpo.length < minimo || limpo.length > maximo) throw new Recusado(`${campo}: use de ${minimo} a ${maximo} letras.`);
  return limpo;
}
function inteiro(valor, campo, minimo, maximo) {
  if (!Number.isInteger(valor) || valor < minimo || valor > maximo) throw new Recusado(`${campo} inválido.`);
  return valor;
}
function telefone(valor) {
  const numeros = String(valor ?? '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
  if (!/^[1-9]\d{9,10}$/.test(numeros)) throw new Recusado('Informe o telefone com DDD. Exemplo: (11) 98888-7777.');
  return numeros;
}

export function criarSistema(banco, { relogio = () => new Date() } = {}) {
  const config = () => banco.lerConfig();
  const agora = () => agoraEm(config().fuso, relogio());
  const achar = (tabela, id, nome) => {
    const linha = Number.isInteger(id) ? banco.buscar(tabela, { id })[0] : null;
    if (!linha) throw new Recusado(`${nome} não encontrado.`, 404);
    return linha;
  };
  const exigirData = (data) => { if (!dataValida(data)) throw new Recusado('Data inválida.'); return data; };

  function ocupados(profissionalId, data) {
    return [
      ...banco.buscar('agendamentos', { profissionalId, data }).filter((a) => a.status !== 'cancelado').map((a) => ({ inicio: a.inicio, fim: a.fim, tipo: 'reserva' })),
      ...banco.buscar('bloqueios', { profissionalId, data }).map((b) => ({ inicio: b.inicio, fim: b.fim, tipo: 'bloqueio' })),
    ];
  }
  function equipe(profissionalId) {
    const ativos = banco.buscar('profissionais', { ativo: 1 });
    if (profissionalId === null) return ativos;
    const escolhido = ativos.find((p) => p.id === profissionalId);
    if (!escolhido) throw new Recusado('Profissional não encontrado.', 404);
    return [escolhido];
  }
  function servicoAtivo(id) {
    const servico = achar('servicos', id, 'Serviço');
    if (!servico.ativo) throw new Recusado('Este serviço não está disponível.');
    return servico;
  }
  function livresNoDia(servico, profissionais, data) {
    const c = config(), momento = agora(), juntos = new Map();
    for (const p of profissionais) {
      for (const h of horariosLivres({ config: c, data, duracao: servico.duracao, ocupados: ocupados(p.id, data), agora: momento })) {
        const atual = juntos.get(h.inicio) ?? { inicio: h.inicio, encaixe: false, quem: [] };
        atual.encaixe ||= h.encaixe;
        atual.quem.push({ id: p.id, encaixe: h.encaixe });
        juntos.set(h.inicio, atual);
      }
    }
    return [...juntos.values()].sort((a, b) => a.inicio - b.inicio);
  }
  function detalhar(a) {
    return { ...a, servico: banco.buscar('servicos', { id: a.servicoId })[0]?.nome ?? 'Serviço removido', profissional: banco.buscar('profissionais', { id: a.profissionalId })[0]?.nome ?? 'Profissional removido' };
  }
  function porCodigo(codigo) {
    const a = typeof codigo === 'string' ? banco.buscar('agendamentos', { codigo: codigo.trim().toUpperCase() })[0] : null;
    if (!a) throw new Recusado('Não achei nenhuma reserva com esse código.', 404);
    return a;
  }
  const jaComecou = (a) => { const m = agora(); return a.data < m.data || (a.data === m.data && a.inicio <= m.minuto); };
  const resumoCliente = (a) => { const { codigo, data, inicio, fim, status, preco, servico, profissional } = detalhar(a); return { codigo, data, inicio, fim, status, preco, servico, profissional, podeCancelar: status === 'marcado' && !jaComecou(a) }; };

  function carregarModelo(tipo) {
    const modelo = Object.hasOwn(modelos, tipo) ? modelos[tipo] : null;
    if (!modelo) throw new Recusado('Modelo desconhecido.');
    if (banco.buscar('agendamentos').length > 0) throw new Recusado('Só dá para trocar o modelo antes da primeira reserva.', 409);
    for (const tabela of ['servicos', 'profissionais', 'bloqueios']) for (const linha of banco.buscar(tabela)) banco.apagar(tabela, linha.id);
    banco.salvarConfig({ ...configBase, ...modelo.config });
    for (const [nome, duracao, preco] of modelo.servicos) banco.inserir('servicos', { nome, duracao, preco, ativo: 1 });
    for (const [nome, comissao] of modelo.profissionais) banco.inserir('profissionais', { nome, comissao, ativo: 1 });
  }
  if (!banco.lerConfig()) carregarModelo('barbearia');

  return {
    // ---------- Cliente ----------
    vitrine() {
      const { nome, endereco, tipo, expediente, diasAbertos } = config();
      return {
        nome, endereco, tipo, expediente, diasAbertos, hoje: agora().data,
        servicos: banco.buscar('servicos', { ativo: 1 }).map(({ id, nome, duracao, preco }) => ({ id, nome, duracao, preco })),
        profissionais: banco.buscar('profissionais', { ativo: 1 }).map(({ id, nome }) => ({ id, nome })),
      };
    },

    horarios({ servicoId, profissionalId = null, data }) {
      exigirData(data);
      const servico = servicoAtivo(servicoId), quem = equipe(profissionalId);
      const limite = somarDias(agora().data, config().diasAbertos);
      const lista = (dia) => (dia > limite ? [] : livresNoDia(servico, quem, dia)).map(({ inicio, encaixe }) => ({ inicio, encaixe }));
      const horarios = lista(data);
      let proximaData = null;
      if (horarios.length === 0) {
        for (let dia = somarDias(data < agora().data ? agora().data : data, 1); dia <= limite && !proximaData; dia = somarDias(dia, 1)) if (lista(dia).length > 0) proximaData = dia;
      }
      return { horarios, proximaData };
    },

    reservar({ servicoId, profissionalId = null, data, inicio, nome, telefone: fone }) {
      exigirData(data);
      const servico = servicoAtivo(servicoId), profissionais = equipe(profissionalId);
      const cliente = texto(nome, 'Nome', 2, 60), numero = telefone(fone), c = config(), hoje = agora().data;
      if (data > somarDias(hoje, c.diasAbertos)) throw new Recusado('Esta data ainda não está aberta para reservas.');

      const futuras = banco.buscar('agendamentos', { telefone: numero, status: 'marcado', de: hoje });
      if (futuras.length >= c.reservasPorTelefone) throw new Recusado(`Este telefone já tem ${c.reservasPorTelefone} reservas marcadas.`, 409);

      // Confere de novo na hora de gravar: outra pessoa pode ter pego o horário.
      const vaga = livresNoDia(servico, profissionais, data).find((h) => h.inicio === inicio);
      if (!vaga) throw new Recusado('Esse horário acabou de ser ocupado. Escolha outro.', 409);

      // "Qualquer um": prefere quem não fica com buraco na agenda e, no empate, quem tem menos clientes no dia.
      const carga = (id) => banco.buscar('agendamentos', { profissionalId: id, data }).filter((a) => a.status !== 'cancelado').length;
      const [escolhido] = vaga.quem.map((q) => ({ ...q, carga: carga(q.id) })).sort((a, b) => b.encaixe - a.encaixe || a.carga - b.carga || a.id - b.id);

      return resumoCliente(banco.inserir('agendamentos', {
        codigo: gerarCodigo(), servicoId, profissionalId: escolhido.id, data, inicio, fim: inicio + servico.duracao,
        cliente, telefone: numero, preco: servico.preco, status: 'marcado', pagamento: null, lembrete: 0,
      }));
    },

    consultar: ({ codigo }) => resumoCliente(porCodigo(codigo)),
    cancelarReserva({ codigo }) {
      const a = porCodigo(codigo);
      if (a.status !== 'marcado' || jaComecou(a)) throw new Recusado('Esta reserva não pode mais ser cancelada.', 409);
      banco.atualizar('agendamentos', a.id, { status: 'cancelado' });
      return resumoCliente({ ...a, status: 'cancelado' });
    },

    // ---------- Dono ----------
    agendaDoDia({ data }) {
      exigirData(data);
      return {
        profissionais: banco.buscar('profissionais', { ativo: 1 }),
        agendamentos: banco.buscar('agendamentos', { data }).filter((a) => a.status !== 'cancelado').map(detalhar).sort((a, b) => a.inicio - b.inicio),
        bloqueios: banco.buscar('bloqueios', { data }),
        agora: agora(),
        almoco: config().almoco,
      };
    },

    // profissionalId nulo bloqueia a equipe toda (feriado, reunião geral).
    bloquear({ profissionalId = null, data, inicio, fim, motivo = '' }) {
      exigirData(data);
      const quem = profissionalId === null ? banco.buscar('profissionais', { ativo: 1 }) : [achar('profissionais', profissionalId, 'Profissional')];
      const razao = motivo ? texto(motivo, 'Motivo', 1, 60) : '';
      inteiro(inicio, 'Início', 0, 1439); inteiro(fim, 'Fim', 1, 1440);
      if (fim <= inicio) throw new Recusado('O fim precisa ser depois do início.');
      // Confere todo mundo antes de gravar, para nunca bloquear só metade da equipe.
      const comCliente = quem.filter((p) => conflita(inicio, fim, ocupados(p.id, data).filter((o) => o.tipo === 'reserva')));
      if (comCliente.length) throw new Recusado(`Já existe cliente marcado nesse período com ${comCliente.map((p) => p.nome).join(' e ')}. Cancele ou remarque antes.`, 409);
      return quem.map((p) => banco.inserir('bloqueios', { profissionalId: p.id, data, inicio, fim, motivo: razao }));
    },
    desbloquear({ id }) { achar('bloqueios', id, 'Bloqueio'); banco.apagar('bloqueios', id); return { ok: true }; },

    mudarStatus({ id, status, pagamento = null }) {
      const a = achar('agendamentos', id, 'Agendamento');
      if (!['marcado', 'concluido', 'faltou', 'cancelado'].includes(status)) throw new Recusado('Situação inválida.');
      if (status === 'concluido' && !PAGAMENTOS.includes(pagamento)) throw new Recusado('Escolha a forma de pagamento.');
      if (a.status === 'cancelado' && status !== 'cancelado' && conflita(a.inicio, a.fim, ocupados(a.profissionalId, a.data))) throw new Recusado('O horário já foi ocupado por outra reserva.', 409);
      banco.atualizar('agendamentos', id, { status, pagamento: status === 'concluido' ? pagamento : null });
      return detalhar({ ...a, status, pagamento });
    },

    lembretes() {
      const c = config(), m = agora(), amanha = somarDias(m.data, 1);
      return banco.buscar('agendamentos', { status: 'marcado', de: m.data, ate: amanha })
        .filter((a) => !jaComecou(a))
        .sort((a, b) => a.data.localeCompare(b.data) || a.inicio - b.inicio)
        .map(detalhar)
        .map((a) => {
          const mensagem = `Oi, ${a.cliente.split(' ')[0]}! Lembrete do seu horário na ${c.nome}: ${a.servico} ${a.data === m.data ? 'hoje' : 'amanhã'}, às ${formatarHora(a.inicio)}, com ${a.profissional}. Se não puder vir, cancele com o código ${a.codigo}.`;
          return { id: a.id, cliente: a.cliente, data: a.data, inicio: a.inicio, servico: a.servico, profissional: a.profissional, lembrete: a.lembrete, mensagem, link: `https://wa.me/55${a.telefone}?text=${encodeURIComponent(mensagem)}` };
        });
    },
    lembreteEnviado({ id, enviado }) { achar('agendamentos', id, 'Agendamento'); banco.atualizar('agendamentos', id, { lembrete: enviado ? 1 : 0 }); return { ok: true }; },

    financeiro({ mes }) {
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes ?? '')) throw new Recusado('Mês inválido.');
      const periodo = { de: `${mes}-01`, ate: `${mes}-31` };
      const todos = banco.buscar('agendamentos', periodo).map(detalhar), feitos = todos.filter((a) => a.status === 'concluido');
      const despesas = banco.buscar('despesas', periodo).sort((a, b) => b.data.localeCompare(a.data) || b.id - a.id);
      const soma = (lista, campo = 'preco') => lista.reduce((total, x) => total + x[campo], 0);
      const agrupar = (chave) => [...Map.groupBy(feitos, (a) => a[chave])].map(([nome, lista]) => ({ nome, quantidade: lista.length, total: soma(lista) })).sort((a, b) => b.total - a.total);

      const equipeToda = banco.buscar('profissionais');
      const profissionais = agrupar('profissionalId').map(({ nome: id, ...resto }) => {
        const p = equipeToda.find((x) => x.id === id);
        return { ...resto, nome: p?.nome ?? 'Removido', comissao: Math.round(resto.total * (p?.comissao ?? 0) / 100) };
      });
      const recebido = soma(feitos), gastos = soma(despesas, 'valor'), comissoes = soma(profissionais, 'comissao');
      const dias = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5)), 0)).getUTCDate();
      return {
        recebido, gastos, comissoes, lucro: recebido - gastos - comissoes,
        aReceber: soma(todos.filter((a) => a.status === 'marcado')), atendimentos: feitos.length, faltas: todos.filter((a) => a.status === 'faltou').length,
        porDia: Array.from({ length: dias }, (_, i) => { const data = `${mes}-${String(i + 1).padStart(2, '0')}`; return { data, total: soma(feitos.filter((a) => a.data === data)) }; }),
        porServico: agrupar('servico'), porPagamento: agrupar('pagamento'), profissionais, despesas,
      };
    },
    lancarDespesa({ data, descricao, valor }) { return banco.inserir('despesas', { data: exigirData(data), descricao: texto(descricao, 'Descrição', 2, 60), valor: inteiro(valor, 'Valor', 1, 100_000_000) }); },
    apagarDespesa({ id }) { achar('despesas', id, 'Despesa'); banco.apagar('despesas', id); return { ok: true }; },

    ajustes: () => ({ config: config(), servicos: banco.buscar('servicos'), profissionais: banco.buscar('profissionais') }),
    salvarServico({ id = null, nome, duracao, preco, ativo = 1 }) {
      const dados = { nome: texto(nome, 'Nome', 2, 40), duracao: inteiro(duracao, 'Duração', 5, 480), preco: inteiro(preco, 'Preço', 0, 10_000_000), ativo: ativo ? 1 : 0 };
      if (id === null) return banco.inserir('servicos', dados);
      achar('servicos', id, 'Serviço'); banco.atualizar('servicos', id, dados); return { id, ...dados };
    },
    salvarProfissional({ id = null, nome, comissao, ativo = 1 }) {
      const dados = { nome: texto(nome, 'Nome', 2, 40), comissao: inteiro(comissao, 'Comissão', 0, 100), ativo: ativo ? 1 : 0 };
      if (id === null) return banco.inserir('profissionais', dados);
      achar('profissionais', id, 'Profissional'); banco.atualizar('profissionais', id, dados); return { id, ...dados };
    },
    salvarNegocio({ nome, endereco, expediente, almoco }) {
      const faixa = (f) => f === null || (Array.isArray(f) && f.length === 2 && f.every(Number.isInteger) && f[0] >= 0 && f[1] <= 1440 && f[0] < f[1]);
      if (!Array.isArray(expediente) || expediente.length !== 7 || !expediente.every(faixa) || !faixa(almoco)) throw new Recusado('Confira os horários de funcionamento.');
      banco.salvarConfig({ ...config(), nome: texto(nome, 'Nome', 2, 60), endereco: texto(endereco, 'Endereço', 0, 100), expediente, almoco });
      return config();
    },
    trocarModelo({ tipo }) { carregarModelo(tipo); return { ok: true }; },
  };
}
