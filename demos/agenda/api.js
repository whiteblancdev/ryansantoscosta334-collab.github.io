// Fala com o servidor. Se não houver servidor (GitHub Pages, por exemplo),
// liga a demonstração: o mesmo sistema roda aqui no navegador, com dados fictícios.
import { criarBancoMemoria } from './nucleo/memoria.js';
import { tratar } from './nucleo/rotas.js';
import { criarSistema } from './nucleo/sistema.js';
import { encherComExemplos } from './exemplos.js';

const CHAVE = 'agenda-demo-v1';
let demo = null;

export const emDemonstracao = () => demo !== null;

function criarDemo(tipo) {
  const banco = criarBancoMemoria(null, (dados) => { try { localStorage.setItem(CHAVE, JSON.stringify(dados)); } catch {} });
  const sistema = criarSistema(banco);
  sistema.trocarModelo({ tipo });
  encherComExemplos(banco, sistema);
  return sistema;
}
export function reiniciarDemo(tipo) { demo = criarDemo(tipo); }

export async function conectar() {
  try {
    const r = await fetch('api/vitrine');
    if (r.ok && (r.headers.get('content-type') ?? '').includes('json')) return;
  } catch {}
  let salvo = null;
  try { salvo = JSON.parse(localStorage.getItem(CHAVE)); } catch {}
  if (salvo?.config && salvo.agendamentos?.some((a) => a.data >= new Date().toISOString().slice(0, 10))) {
    demo = criarSistema(criarBancoMemoria(salvo, (dados) => { try { localStorage.setItem(CHAVE, JSON.stringify(dados)); } catch {} }));
  } else reiniciarDemo('barbearia');
}

export async function pedir(metodo, caminho, dados = {}) {
  let status, corpo;
  if (demo) ({ status, corpo } = tratar(demo, { metodo, caminho: `/api/${caminho}`, dados, logado: true }));
  else {
    const busca = metodo === 'GET' && Object.keys(dados).length ? `?${new URLSearchParams(Object.entries(dados).filter(([, v]) => v !== null))}` : '';
    let r;
    try { r = await fetch(`api/${caminho}${busca}`, metodo === 'POST' ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(dados) } : {}); } catch { throw new Error('Sem conexão com o servidor. Tente de novo.'); }
    status = r.status;
    corpo = await r.json().catch(() => ({ erro: 'Resposta inválida do servidor.' }));
  }
  if (status !== 200) throw Object.assign(new Error(corpo.erro), { status });
  return corpo;
}
