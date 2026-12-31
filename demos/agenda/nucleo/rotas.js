// Liga cada endereço da API a uma ação do sistema. O terceiro item diz se precisa estar logado.
import { Recusado } from './sistema.js';

const numero = (v) => (v === undefined || v === null || v === '' ? null : Number(v));

const ROTAS = {
  'GET /api/vitrine': ['vitrine'],
  'GET /api/horarios': ['horarios', (q) => ({ data: q.data, servicoId: numero(q.servicoId), profissionalId: numero(q.profissionalId) })],
  'POST /api/reservar': ['reservar'],
  'POST /api/consultar': ['consultar'],
  'POST /api/cancelar': ['cancelarReserva'],
  'GET /api/painel/agenda': ['agendaDoDia', null, true],
  'POST /api/painel/bloquear': ['bloquear', null, true],
  'POST /api/painel/desbloquear': ['desbloquear', null, true],
  'POST /api/painel/status': ['mudarStatus', null, true],
  'GET /api/painel/lembretes': ['lembretes', null, true],
  'POST /api/painel/lembrete': ['lembreteEnviado', null, true],
  'GET /api/painel/financeiro': ['financeiro', null, true],
  'POST /api/painel/despesa': ['lancarDespesa', null, true],
  'POST /api/painel/apagar-despesa': ['apagarDespesa', null, true],
  'GET /api/painel/ajustes': ['ajustes', null, true],
  'POST /api/painel/servico': ['salvarServico', null, true],
  'POST /api/painel/profissional': ['salvarProfissional', null, true],
  'POST /api/painel/negocio': ['salvarNegocio', null, true],
  'POST /api/painel/modelo': ['trocarModelo', null, true],
};

export function tratar(sistema, { metodo, caminho, dados = {}, logado = false }) {
  const chave = `${metodo} ${caminho}`;
  if (!Object.hasOwn(ROTAS, chave)) return { status: 404, corpo: { erro: 'Endereço não encontrado.' } };
  const [acao, preparar, precisaLogin] = ROTAS[chave];
  if (precisaLogin && !logado) return { status: 401, corpo: { erro: 'Entre com a senha do painel.' } };
  try {
    return { status: 200, corpo: sistema[acao](preparar ? preparar(dados) : dados) };
  } catch (erro) {
    if (erro instanceof Recusado) return { status: erro.status, corpo: { erro: erro.message } };
    throw erro;
  }
}
