// Calcula quais horários estão livres. Função pura: mesma entrada, mesma saída.
import { diaDaSemana } from './tempo.js';

const encosta = (inicio, fim, outro) => inicio < outro.fim && fim > outro.inicio;

export function conflita(inicio, fim, ocupados) {
  return ocupados.some((outro) => encosta(inicio, fim, outro));
}

/**
 * ocupados: [{ inicio, fim, tipo }] do profissional naquele dia. tipo "reserva" ou "bloqueio".
 * Devolve [{ inicio, encaixe }]. "encaixe" marca horários colados em outra reserva,
 * que não deixam buraco na agenda.
 */
export function horariosLivres({ config, data, duracao, ocupados, agora }) {
  const expediente = config.expediente[diaDaSemana(data)];
  if (!expediente) return [];

  const [abre, fecha] = expediente;
  const cheios = config.almoco ? [...ocupados, { inicio: config.almoco[0], fim: config.almoco[1], tipo: 'almoco' }] : ocupados;
  const primeiro = data === agora.data ? agora.minuto + config.antecedencia : data < agora.data ? Infinity : 0;

  // Além da grade normal, oferece o minuto exato em que cada compromisso termina.
  const candidatos = new Set(cheios.map((o) => o.fim));
  for (let m = abre; m < fecha; m += config.intervalo) candidatos.add(m);

  const reservas = ocupados.filter((o) => o.tipo === 'reserva');
  return [...candidatos]
    .filter((inicio) => inicio >= abre && inicio >= primeiro && inicio + duracao <= fecha && !conflita(inicio, inicio + duracao, cheios))
    .sort((a, b) => a - b)
    .map((inicio) => ({ inicio, encaixe: reservas.some((r) => r.fim === inicio || r.inicio === inicio + duracao) }));
}
