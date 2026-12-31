// Datas viajam como texto "2026-12-30" e horários como minutos desde a meia-noite (9h30 = 570).
// Assim nenhuma conta depende do fuso do computador de quem está usando.

export function agoraEm(fuso, instante = new Date()) {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(instante).map((p) => [p.type, p.value]),
  );
  return { data: `${partes.year}-${partes.month}-${partes.day}`, minuto: Number(partes.hour) * 60 + Number(partes.minute) };
}

export function dataValida(texto) {
  if (typeof texto !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const data = new Date(`${texto}T12:00:00Z`);
  return !Number.isNaN(data.getTime()) && data.toISOString().slice(0, 10) === texto;
}

export function somarDias(data, dias) {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

export const diaDaSemana = (data) => new Date(`${data}T12:00:00Z`).getUTCDay();
export const formatarHora = (minuto) => `${String(Math.floor(minuto / 60)).padStart(2, '0')}:${String(minuto % 60).padStart(2, '0')}`;

export function lerHora(texto) {
  const partes = /^(\d{2}):(\d{2})$/.exec(texto ?? '');
  if (!partes || Number(partes[1]) > 24 || Number(partes[2]) > 59) return null;
  return Number(partes[1]) * 60 + Number(partes[2]);
}
