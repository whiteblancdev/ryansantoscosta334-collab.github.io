// Preenche a demonstração com clientes inventados, sempre em volta da data de hoje.
import { conflita } from './nucleo/horarios.js';
import { agoraEm, diaDaSemana, somarDias } from './nucleo/tempo.js';

const NOMES = ['Rafael Lima', 'Joana Prado', 'Téo Martins', 'Bruna Alves', 'Igor Nunes', 'Cíntia Rocha', 'Davi Teles', 'Nara Luz', 'Otávio Reis', 'Lia Campos', 'Hugo Dias', 'Vera Pinho'];
const DESPESAS = { barbearia: [['Lâminas e toalhas', 18000], ['Conta de luz', 32000], ['Pomadas', 24500]], salao: [['Tintas e oxidantes', 46000], ['Conta de luz', 38000], ['Esmaltes', 12500]], clinica: [['Material descartável', 27000], ['Aluguel da sala', 180000], ['Conta de luz', 29000]] };

export function encherComExemplos(banco) {
  const config = banco.lerConfig(), hoje = agoraEm(config.fuso), servicos = banco.buscar('servicos'), equipe = banco.buscar('profissionais');
  let semente = 7; // sorteio fixo: a demonstração sai igual para todo mundo
  const sortear = (n) => { semente = (semente * 1103515245 + 12345) % 2147483648; return Math.floor(semente / 65536) % n; };
  let contador = 0;

  for (let d = -34; d <= 5; d++) {
    const data = somarDias(hoje.data, d), expediente = config.expediente[diaDaSemana(data)];
    if (!expediente) continue;
    for (const p of equipe) {
      const ocupados = config.almoco ? [{ inicio: config.almoco[0], fim: config.almoco[1] }] : [];
      let inicio = expediente[0] + 30 * sortear(3);
      const quantos = d > 1 ? 3 - Math.min(2, Math.floor(d / 2)) : 6;
      for (let i = 0; i < quantos; i++) {
        const s = servicos[sortear(servicos.length)], fim = inicio + s.duracao;
        if (fim > expediente[1]) break;
        if (!conflita(inicio, fim, ocupados)) {
          const passou = data < hoje.data || (data === hoje.data && fim <= hoje.minuto), faltou = passou && sortear(14) === 0, n = contador++;
          banco.inserir('agendamentos', {
            codigo: `DEMO${String(n).padStart(4, '0')}`, servicoId: s.id, profissionalId: p.id, data, inicio, fim, cliente: NOMES[n % NOMES.length],
            telefone: `119000${String(n).padStart(5, '0')}`, preco: s.preco, status: passou ? (faltou ? 'faltou' : 'concluido') : 'marcado',
            pagamento: passou && !faltou ? ['pix', 'pix', 'cartao', 'dinheiro'][sortear(4)] : null, lembrete: 0,
          });
        }
        inicio = fim + [0, 0, 30, 45, 60][sortear(5)];
        if (config.almoco && inicio < config.almoco[1] && inicio >= config.almoco[0] - 15) inicio = config.almoco[1];
      }
    }
  }
  DESPESAS[config.tipo].forEach(([descricao, valor], i) => { for (const m of [0, -30]) banco.inserir('despesas', { data: somarDias(hoje.data, m - i * 2), descricao, valor }); });
}
