// Telas do sistema. Todo texto entra por "el", que nunca interpreta HTML,
// então o nome de um cliente não consegue injetar código na página.
import { conectar, emDemonstracao, pedir, reiniciarDemo } from './api.js';
import { diaDaSemana, formatarHora, lerHora, somarDias } from './nucleo/tempo.js';

const $ = (id) => document.getElementById(id);
const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const TIPOS = { barbearia: 'Barbearia', salao: 'Salão', clinica: 'Clínica' };
const PAGAMENTOS = { pix: 'Pix', dinheiro: 'Dinheiro', cartao: 'Cartão' };
const SITUACOES = { marcado: 'Marcado', concluido: 'Concluído', faltou: 'Faltou', cancelado: 'Cancelado' };
const reais = (centavos) => (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dataLonga = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const maiuscula = (t) => t[0].toUpperCase() + t.slice(1);
const dataCurta = (d) => `${d.slice(8)}/${d.slice(5, 7)}`;
const lerReais = (t) => { const n = Number(String(t).replace(/[R$\s.]/g, '').replace(',', '.')); return Number.isFinite(n) && String(t).trim() ? Math.round(n * 100) : NaN; };

function el(tag, props = {}, ...filhos) {
  const no = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) no.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked') no[k] = v;
    else no.setAttribute(k, v === true ? '' : v);
  }
  no.append(...filhos.flat(9).filter((f) => f !== null && f !== undefined && f !== false));
  return no;
}
const botao = (texto, onclick, classe = '', extra = {}) => el('button', { type: 'button', class: `botao ${classe}`, onclick, ...extra }, texto);
const campo = (rotulo, props) => el('label', {}, rotulo, el('input', props));
const definicoes = (classe, pares) => el('dl', { class: classe }, pares.filter(Boolean).map(([a, b]) => el('div', {}, el('dt', {}, a), el('dd', {}, b))));
const trocar = (...nos) => $('conteudo').replaceChildren(...nos.flat().filter(Boolean));

let relogioRecado;
function recado(texto) { $('recado').textContent = texto; clearTimeout(relogioRecado); relogioRecado = setTimeout(() => ($('recado').textContent = ''), 4500); }

// Envia um formulário: trava o botão, mostra o erro no próprio formulário e destrava no fim.
function formulario(classe, filhos, textoBotao, aoEnviar) {
  const erro = el('p', { class: 'erro', role: 'alert' }), enviar = el('button', { class: 'botao forte' }, textoBotao);
  return el('form', { class: classe, novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    if (enviar.disabled) return;
    enviar.disabled = true; erro.textContent = '';
    try { await aoEnviar(Object.fromEntries(new FormData(e.target))); } catch (x) { if (x.status === 401 && location.hash.startsWith('#painel')) telaEntrar(); else erro.textContent = x.message; } finally { enviar.disabled = false; }
  } }, filhos, erro, enviar);
}
function abrirJanela(titulo, ...conteudo) {
  $('janela').replaceChildren(el('div', { class: 'formulario' }, el('h2', { id: 'titulo-janela' }, titulo), ...conteudo.flat(), botao('Fechar', () => $('janela').close())));
  if (!$('janela').open) $('janela').showModal();
}
$('janela').addEventListener('click', (e) => { if (e.target === $('janela')) $('janela').close(); });

// ---------- Reservar ----------
let vitrine, escolha;
const novaEscolha = () => ({ servico: null, profissional: null, data: null, inicio: null, nome: '', telefone: '' });

async function carregarVitrine() {
  vitrine = await pedir('GET', 'vitrine');
  document.body.dataset.tipo = vitrine.tipo;
  $('nome-negocio').textContent = vitrine.nome;
  $('endereco').textContent = vitrine.endereco;
  escolha = novaEscolha();
}

let pedidoHorarios = 0;
async function telaReservar() {
  const minha = ++pedidoHorarios, s = vitrine.servicos.find((x) => x.id === escolha.servico);
  let livres = null;
  if (s && escolha.data) {
    livres = await pedir('GET', 'horarios', { servicoId: s.id, profissionalId: escolha.profissional, data: escolha.data });
    if (minha !== pedidoHorarios) return; // a pessoa já clicou em outra coisa
    if (!livres.horarios.some((h) => h.inicio === escolha.inicio)) escolha.inicio = null;
  }
  const mudar = (campos) => async () => { guardarContato(); Object.assign(escolha, campos); await telaReservar().catch((e) => recado(e.message)); };
  const passo = (titulo, ...corpo) => el('section', { class: 'passo' }, el('h2', {}, titulo), ...corpo);
  const dias = Array.from({ length: vitrine.diasAbertos + 1 }, (_, i) => somarDias(vitrine.hoje, i));
  const rolagem = document.querySelector('.dias')?.scrollLeft ?? 0, focado = document.activeElement?.dataset?.chave;

  trocar(el('div', { class: 'reserva' },
    el('div', {},
      passo('Qual serviço?', el('div', { class: 'servicos' }, vitrine.servicos.map((x) => el('button', { type: 'button', 'data-chave': `s${x.id}`, 'aria-pressed': String(x.id === escolha.servico), onclick: mudar({ servico: x.id, data: escolha.data }) }, el('span', {}, x.nome), el('span', { class: 'suave' }, `${x.duracao} min`), el('strong', {}, x.preco ? reais(x.preco) : 'Grátis'))))),
      s && passo('Com quem?', el('div', { class: 'opcoes' }, [{ id: null, nome: 'Qualquer um' }, ...vitrine.profissionais].map((p) => el('button', { type: 'button', 'data-chave': `p${p.id}`, 'aria-pressed': String(p.id === escolha.profissional), onclick: mudar({ profissional: p.id }) }, p.nome)))),
      s && passo('Que dia?', el('div', { class: 'dias' }, dias.map((d) => el('button', { type: 'button', 'data-chave': `d${d}`, disabled: !vitrine.expediente[diaDaSemana(d)], 'aria-pressed': String(d === escolha.data), 'aria-label': dataLonga(d), onclick: mudar({ data: d }) }, el('span', {}, d === vitrine.hoje ? 'Hoje' : DIAS[diaDaSemana(d)].slice(0, 3)), el('strong', {}, d.slice(8)))))),
      livres && passo('Que horas?', livres.horarios.length
        ? [el('div', { class: 'opcoes' }, livres.horarios.map((h) => el('button', { type: 'button', 'data-chave': `h${h.inicio}`, class: h.encaixe ? 'encaixe' : null, 'aria-pressed': String(h.inicio === escolha.inicio), onclick: mudar({ inicio: h.inicio }) }, formatarHora(h.inicio)))),
          livres.horarios.some((h) => h.encaixe) && el('p', { class: 'nota' }, 'Com borda ', el('b', {}, 'verde'), ': melhor encaixe, logo antes ou depois de outro cliente.')]
        : [el('p', {}, 'Não há horário livre neste dia.'), livres.proximaData && el('p', { class: 'nota' }, botao(`Ver ${dataLonga(livres.proximaData)}`, mudar({ data: livres.proximaData })))]),
    ),
    el('aside', { class: 'resumo', 'aria-label': 'Resumo da reserva' }, el('h2', {}, 'Sua reserva'),
      s ? definicoes('', [['Serviço', s.nome], ['Profissional', vitrine.profissionais.find((p) => p.id === escolha.profissional)?.nome ?? 'Qualquer um'], escolha.data && ['Dia', dataLonga(escolha.data)], escolha.inicio !== null && ['Horário', `${formatarHora(escolha.inicio)} às ${formatarHora(escolha.inicio + s.duracao)}`], ['Valor', s.preco ? reais(s.preco) : 'Grátis']]) : el('p', { class: 'suave' }, 'Escolha um serviço para começar.'),
      escolha.inicio !== null && s && formulario('', [campo('Seu nome', { id: 'nome', name: 'nome', autocomplete: 'name', maxlength: 60, value: escolha.nome }), campo('WhatsApp com DDD', { id: 'telefone', name: 'telefone', type: 'tel', autocomplete: 'tel', placeholder: '(11) 98888-7777', maxlength: 20, value: escolha.telefone })], 'Confirmar reserva', async (d) => {
        guardarContato();
        try {
          const r = await pedir('POST', 'reservar', { servicoId: s.id, profissionalId: escolha.profissional, data: escolha.data, inicio: escolha.inicio, nome: d.nome, telefone: d.telefone });
          escolha = novaEscolha();
          telaConfirmada(r);
        } catch (e) { if (e.status === 409) { recado(e.message); await telaReservar(); } else throw e; }
      }),
    ),
  ));
  const faixaDias = document.querySelector('.dias');
  if (faixaDias) faixaDias.scrollLeft = rolagem;
  if (focado) document.querySelector(`[data-chave="${focado}"]`)?.focus({ preventScroll: true });
}
function guardarContato() { if ($('nome')) { escolha.nome = $('nome').value; escolha.telefone = $('telefone').value; } }
const cartaoReserva = (r) => definicoes('detalhes', [['Serviço', r.servico], ['Profissional', r.profissional], ['Dia', dataLonga(r.data)], ['Horário', formatarHora(r.inicio)], ['Valor', r.preco ? reais(r.preco) : 'Grátis'], ['Situação', SITUACOES[r.status]]]);

function telaConfirmada(r) {
  trocar(el('div', { class: 'estreito' }, el('h2', {}, 'Reserva confirmada'), el('p', {}, 'Guarde este código. Com ele você consulta ou cancela.'), el('p', { class: 'codigo' }, r.codigo), cartaoReserva(r), botao('Fazer outra reserva', () => telaReservar())));
  $('conteudo').focus(); scrollTo(0, 0);
}
function telaMinhaReserva(r = null, codigo = '') {
  trocar(el('div', { class: 'estreito' }, el('h2', {}, 'Minha reserva'),
    formulario('formulario', campo('Código da reserva', { id: 'codigo', name: 'codigo', maxlength: 8, autocomplete: 'off', autocapitalize: 'characters', value: codigo }), 'Procurar', async (d) => telaMinhaReserva(await pedir('POST', 'consultar', d), d.codigo)),
    r && cartaoReserva(r),
    r?.podeCancelar && botao('Cancelar esta reserva', () => abrirJanela('Cancelar a reserva?', el('p', {}, `${r.servico}, ${dataLonga(r.data)}, às ${formatarHora(r.inicio)}. O horário volta a ficar livre para outras pessoas.`),
      botao('Sim, cancelar', async () => { try { const novo = await pedir('POST', 'cancelar', { codigo: r.codigo }); $('janela').close(); recado('Reserva cancelada.'); telaMinhaReserva(novo, r.codigo); } catch (e) { recado(e.message); } }, 'forte')))));
}

// ---------- Painel ----------
const ABAS = { painel: ['Agenda', telaAgenda], 'painel-lembretes': ['Lembretes', telaLembretes], 'painel-financeiro': ['Financeiro', telaFinanceiro], 'painel-ajustes': ['Ajustes', telaAjustes] };
let diaPainel, mesPainel;
const comAbas = (...nos) => trocar(el('nav', { class: 'abas', 'aria-label': 'Painel' }, Object.entries(ABAS).map(([id, [nome]]) => el('a', { href: `#${id}`, 'aria-current': location.hash === `#${id}` ? 'page' : null }, nome)), !emDemonstracao() && el('a', { href: '#reservar', onclick: () => pedir('POST', 'sair').catch(() => {}) }, 'Sair')), ...nos);

function telaEntrar() {
  trocar(el('div', { class: 'estreito' }, el('h2', {}, 'Painel do dono'), formulario('formulario', campo('Senha', { id: 'senha', name: 'senha', type: 'password', autocomplete: 'current-password' }), 'Entrar', async (d) => { try { await pedir('POST', 'entrar', d); } catch (e) { throw new Error(e.message); } await abrirTela(); })));
}

const ALTURA = 1.4; // pixels por minuto
async function telaAgenda() {
  diaPainel ??= vitrine.hoje;
  const a = await pedir('GET', 'painel/agenda', { data: diaPainel }), expediente = vitrine.expediente[diaDaSemana(diaPainel)];
  const ir = (d) => () => { if (d) { diaPainel = d; telaAgenda().catch(falhou); } };
  const diaTodo = (b) => b.inicio === 0 && b.fim === 1440;
  const tudo = [...a.agendamentos, ...a.bloqueios.filter((b) => !diaTodo(b))];
  const abre = Math.floor(Math.min(expediente?.[0] ?? 540, ...tudo.map((x) => x.inicio)) / 60) * 60, fecha = Math.ceil(Math.max(expediente?.[1] ?? 1080, ...tudo.map((x) => x.fim)) / 60) * 60;
  const altura = `height:${(fecha - abre) * ALTURA}px`, lugar = (x) => `top:${(x.inicio - abre) * ALTURA + 1}px;height:${(x.fim - x.inicio) * ALTURA - 2}px`;

  comAbas(
    el('div', { class: 'barra' }, el('h2', {}, maiuscula(dataLonga(diaPainel))), botao('Anterior', ir(somarDias(diaPainel, -1))), botao('Hoje', ir(vitrine.hoje)), botao('Próximo', ir(somarDias(diaPainel, 1))), el('input', { type: 'date', id: 'dia', 'aria-label': 'Escolher dia', value: diaPainel, onchange: (e) => ir(e.target.value)() }), botao('Bloquear horário', () => janelaBloquear(a.profissionais), 'forte')),
    !expediente && el('p', { class: 'nota', style: 'margin:0 0 14px' }, 'O negócio está fechado neste dia.'),
    el('div', { class: 'grade', tabindex: 0, role: 'region', 'aria-label': 'Agenda do dia' }, el('div', { style: `grid-template-columns:58px repeat(${a.profissionais.length}, minmax(150px, 1fr))` },
      el('div', { class: 'horas' }, el('h3', {}), el('div', { class: 'trilho', style: altura }, Array.from({ length: (fecha - abre) / 60 }, (_, i) => el('span', { style: `top:${i * 60 * ALTURA + 2}px` }, formatarHora(abre + i * 60))))),
      a.profissionais.map((p) => el('div', { class: 'coluna' }, el('h3', {}, p.nome), el('div', { class: 'trilho', style: altura },
        a.almoco && expediente && el('div', { class: 'item almoco', style: lugar({ inicio: a.almoco[0], fim: a.almoco[1] }) }, 'Almoço'),
        a.bloqueios.filter((b) => b.profissionalId === p.id).map((b) => el('button', { type: 'button', class: 'item bloqueio', style: lugar(diaTodo(b) ? { inicio: abre, fim: fecha } : b), onclick: () => janelaBloqueio(b, p) }, el('span', {}, el('b', {}, diaTodo(b) ? 'Dia todo' : formatarHora(b.inicio)), ` ${b.motivo || 'Bloqueado'}`))),
        a.agendamentos.filter((x) => x.profissionalId === p.id).map((x) => el('button', { type: 'button', class: `item ${x.status}${x.fim - x.inicio < 30 ? ' curto' : ''}`, style: lugar(x), onclick: () => janelaAgendamento(x) }, el('span', {}, el('b', {}, formatarHora(x.inicio)), ` ${x.cliente}`), x.fim - x.inicio >= 30 && el('span', {}, x.servico))),
        a.agora.data === diaPainel && a.agora.minuto >= abre && a.agora.minuto <= fecha && el('div', { class: 'agora', style: `top:${(a.agora.minuto - abre) * ALTURA}px` }))))) ),
    el('p', { class: 'legenda' }, el('span', { style: '--cor:var(--marca-fraca)' }, 'Marcado'), el('span', { style: '--cor:light-dark(#dcefe2, #1f3a29)' }, 'Concluído'), el('span', { style: '--cor:var(--campo)' }, 'Faltou'), el('span', { style: '--cor:var(--bloqueio)' }, 'Bloqueado')),
  );
}
const falhou = (e) => (e.status === 401 ? telaEntrar() : recado(e.message));

function janelaAgendamento(x) {
  const mudar = (status, pagamento = null) => async () => { try { await pedir('POST', 'painel/status', { id: x.id, status, pagamento }); $('janela').close(); recado(status === 'concluido' ? `${reais(x.preco)} entraram no financeiro.` : 'Agenda atualizada.'); await telaAgenda(); } catch (e) { falhou(e); } };
  abrirJanela(x.cliente, definicoes('detalhes', [['Serviço', x.servico], ['Horário', `${formatarHora(x.inicio)} às ${formatarHora(x.fim)}`], ['Profissional', x.profissional], ['Telefone', x.telefone], ['Valor', reais(x.preco)], ['Situação', SITUACOES[x.status] + (x.pagamento ? `, ${PAGAMENTOS[x.pagamento]}` : '')]]),
    x.status === 'marcado'
      ? el('div', { class: 'acoes' }, el('h3', {}, 'Concluir com pagamento em'), el('div', { class: 'tres' }, Object.entries(PAGAMENTOS).map(([id, nome]) => botao(nome, mudar('concluido', id), 'forte'))), botao('Cliente faltou', mudar('faltou')), botao('Cancelar agendamento', () => abrirJanela('Cancelar este agendamento?', el('p', {}, `${x.cliente}, ${formatarHora(x.inicio)}. Avise o cliente: o sistema não manda mensagem sozinho.`), botao('Sim, cancelar', mudar('cancelado'), 'forte'))))
      : botao('Voltar para marcado', mudar('marcado')));
}
function janelaBloquear(profissionais) {
  abrirJanela('Bloquear horário', formulario('formulario', [
    el('label', {}, 'Profissional', el('select', { name: 'profissional', id: 'b-prof' }, el('option', { value: '' }, 'Toda a equipe'), profissionais.map((p) => el('option', { value: p.id, selected: p === profissionais[0] }, p.nome)))),
    el('label', { class: 'marcar' }, el('input', { type: 'checkbox', name: 'diaTodo', id: 'b-todo', onchange: (e) => { for (const id of ['b-ini', 'b-fim']) $(id).disabled = e.target.checked; } }), 'Dia inteiro (feriado, folga)'),
    campo('Dia', { type: 'date', name: 'data', id: 'b-dia', value: diaPainel }), campo('Das', { type: 'time', name: 'inicio', id: 'b-ini', value: '14:00' }), campo('Até', { type: 'time', name: 'fim', id: 'b-fim', value: '15:00' }), campo('Motivo (opcional)', { name: 'motivo', id: 'b-mot', maxlength: 60 }),
  ], 'Bloquear', async (d) => { await pedir('POST', 'painel/bloquear', { profissionalId: d.profissional ? Number(d.profissional) : null, data: d.data, inicio: d.diaTodo ? 0 : lerHora(d.inicio), fim: d.diaTodo ? 1440 : lerHora(d.fim), motivo: d.motivo }); $('janela').close(); diaPainel = d.data; recado('Horário bloqueado.'); await telaAgenda(); }));
}
function janelaBloqueio(b, p) {
  abrirJanela(b.motivo || 'Horário bloqueado', el('p', {}, `${p.nome}, ${b.inicio === 0 && b.fim === 1440 ? 'o dia inteiro' : `${formatarHora(b.inicio)} às ${formatarHora(b.fim)}`}.`), botao('Liberar horário', async () => { try { await pedir('POST', 'painel/desbloquear', { id: b.id }); $('janela').close(); recado('Horário liberado.'); await telaAgenda(); } catch (e) { falhou(e); } }, 'forte'));
}

async function telaLembretes() {
  const lista = await pedir('GET', 'painel/lembretes'), faltam = lista.filter((x) => !x.lembrete).length;
  const marcar = (x, enviado) => async () => { try { await pedir('POST', 'painel/lembrete', { id: x.id, enviado }); await telaLembretes(); } catch (e) { falhou(e); } };
  comAbas(el('div', { class: 'barra' }, el('h2', {}, faltam ? `${faltam} ${faltam === 1 ? 'lembrete para mandar' : 'lembretes para mandar'}` : 'Tudo avisado por hoje')),
    el('p', { class: 'nota', style: 'margin:0 0 16px' }, 'Clientes de hoje e amanhã. O botão abre o WhatsApp com a mensagem pronta: você só confere e envia.'),
    lista.length === 0 ? el('p', {}, 'Nenhum cliente marcado para hoje ou amanhã.') : el('div', { class: 'lista' }, [...lista].sort((a, b) => a.lembrete - b.lembrete).map((x) => el('div', {},
      el('time', {}, formatarHora(x.inicio), el('small', {}, x.data === vitrine.hoje ? 'hoje' : 'amanhã')),
      el('div', {}, el('strong', {}, x.cliente), el('p', { class: 'suave' }, `${x.servico} com ${x.profissional}`)),
      el('div', { class: 'acoes' }, x.lembrete ? [el('span', { style: 'color:var(--bom);font-weight:600;align-self:center' }, 'Avisado'), botao('Desfazer', marcar(x, false))] : [emDemonstracao() ? botao('Ver mensagem', () => abrirJanela('Mensagem pronta', el('p', {}, x.mensagem), el('p', { class: 'nota' }, 'Na demonstração os telefones são inventados. No sistema real, este botão abre o WhatsApp do cliente.'))) : el('a', { class: 'botao forte', href: x.link, target: '_blank', rel: 'noopener' }, 'Abrir WhatsApp'), botao('Marcar como avisado', marcar(x, true))])))));
}

function tabela(cabecalho, linhas, vazio) {
  if (!linhas.length) return el('p', { class: 'nota' }, vazio);
  return el('table', {}, el('thead', {}, el('tr', {}, cabecalho.map((c, i) => el('th', { class: i ? 'n' : null, scope: 'col' }, c)))), el('tbody', {}, linhas.map((l) => el('tr', {}, l.map((c, i) => el('td', { class: i ? 'n' : null }, c))))));
}
function graficoPorDia(porDia) {
  const maior = Math.max(...porDia.map((d) => d.total), 1), melhor = porDia.find((d) => d.total === maior), dica = el('span', { class: 'dica', hidden: true });
  const mostrar = (d, i) => () => { dica.hidden = false; dica.textContent = `${dataCurta(d.data)}: ${reais(d.total)}`; dica.style.left = `${Math.min(88, Math.max(12, (i + .5) / porDia.length * 100))}%`; };
  const esconder = () => { dica.hidden = true; };
  return el('section', {}, el('h3', {}, 'Recebido por dia'), el('p', { class: 'nota', style: 'margin-top:4px' }, melhor ? `Melhor dia: ${dataLonga(melhor.data)}, com ${reais(maior)}.` : 'Nada recebido neste mês ainda.'),
    el('div', { class: 'grafico' }, dica, el('div', { class: 'colunas' }, porDia.map((d, i) => el('button', { type: 'button', tabindex: d.total ? 0 : -1, 'aria-label': `${dataCurta(d.data)}: ${reais(d.total)}`, onpointerenter: mostrar(d, i), onpointerleave: esconder, onfocus: mostrar(d, i), onblur: esconder }, el('i', { style: `height:${d.total / maior * 100}%` })))), el('div', { class: 'eixo' }, el('span', {}, dataCurta(porDia[0].data)), el('span', {}, dataCurta(porDia[Math.floor(porDia.length / 2)].data)), el('span', {}, dataCurta(porDia.at(-1).data)))));
}
async function telaFinanceiro() {
  mesPainel ??= vitrine.hoje.slice(0, 7);
  const f = await pedir('GET', 'painel/financeiro', { mes: mesPainel });
  const numero = (rotulo, valor) => el('div', {}, el('span', {}, rotulo), el('strong', {}, valor));
  const nomeMes = new Date(`${mesPainel}-15T12:00:00Z`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  comAbas(
    el('div', { class: 'barra' }, el('h2', {}, `Financeiro de ${nomeMes}`), el('input', { type: 'month', id: 'mes', 'aria-label': 'Escolher mês', value: mesPainel, onchange: (e) => { if (/^\d{4}-\d{2}$/.test(e.target.value)) { mesPainel = e.target.value; telaFinanceiro().catch(falhou); } } })),
    el('div', { class: 'numeros' }, numero('Lucro do mês', reais(f.lucro)), numero('Recebido', reais(f.recebido)), numero('Comissões', reais(f.comissoes)), numero('Despesas', reais(f.gastos)), numero('A receber', reais(f.aReceber))),
    graficoPorDia(f.porDia),
    el('div', { class: 'duas' },
      el('section', {}, el('h3', {}, 'Por serviço'), tabela(['Serviço', 'Vezes', 'Total'], f.porServico.map((x) => [x.nome, x.quantidade, reais(x.total)]), 'Nenhum atendimento concluído.')),
      el('section', {}, el('h3', {}, 'Por profissional'), tabela(['Nome', 'Total', 'Comissão'], f.profissionais.map((x) => [x.nome, reais(x.total), reais(x.comissao)]), 'Nenhum atendimento concluído.')),
      el('section', {}, el('h3', {}, 'Por pagamento'), tabela(['Forma', 'Vezes', 'Total'], f.porPagamento.map((x) => [PAGAMENTOS[x.nome], x.quantidade, reais(x.total)]), 'Nenhum pagamento.'), el('p', { class: 'nota' }, `${f.atendimentos} atendimentos concluídos e ${f.faltas} ${f.faltas === 1 ? 'falta' : 'faltas'}.`)),
      el('section', {}, el('h3', {}, 'Despesas'), tabela(['Descrição', 'Valor', ''], f.despesas.map((d) => [`${dataCurta(d.data)} ${d.descricao}`, reais(d.valor), botao('Apagar', async () => { try { await pedir('POST', 'painel/apagar-despesa', { id: d.id }); await telaFinanceiro(); } catch (e) { falhou(e); } }, '', { 'aria-label': `Apagar ${d.descricao}` })]), 'Nenhuma despesa lançada.'),
        formulario('linha-form', [campo('Descrição', { name: 'descricao', id: 'd-desc', maxlength: 60 }), campo('Valor (R$)', { name: 'valor', id: 'd-valor', inputmode: 'decimal', placeholder: '120,00' }), campo('Dia', { type: 'date', name: 'data', id: 'd-dia', value: mesPainel === vitrine.hoje.slice(0, 7) ? vitrine.hoje : `${mesPainel}-01` })], 'Lançar', async (d) => { await pedir('POST', 'painel/despesa', { ...d, valor: lerReais(d.valor) }); await telaFinanceiro(); })),
    ),
  );
}

async function telaAjustes() {
  const a = await pedir('GET', 'painel/ajustes'), c = a.config, hora = (v) => (v === undefined ? '' : formatarHora(Math.min(v, 1439)));
  const editarServico = (s) => abrirJanela(s ? 'Editar serviço' : 'Novo serviço', formulario('formulario', [campo('Nome', { name: 'nome', id: 's-nome', maxlength: 40, value: s?.nome ?? '' }), campo('Duração em minutos', { name: 'duracao', id: 's-dur', type: 'number', min: 5, max: 480, step: 5, value: s?.duracao ?? 30 }), campo('Preço (R$)', { name: 'preco', id: 's-preco', inputmode: 'decimal', value: s ? (s.preco / 100).toFixed(2).replace('.', ',') : '' }), el('label', {}, 'Situação', el('select', { name: 'ativo', id: 's-ativo' }, el('option', { value: 1 }, 'Disponível'), el('option', { value: 0, selected: s && !s.ativo }, 'Pausado')))], 'Salvar', async (d) => { await pedir('POST', 'painel/servico', { id: s?.id ?? null, nome: d.nome, duracao: Number(d.duracao), preco: lerReais(d.preco), ativo: Number(d.ativo) }); await salvo(); }));
  const editarProfissional = (p) => abrirJanela(p ? 'Editar profissional' : 'Novo profissional', formulario('formulario', [campo('Nome', { name: 'nome', id: 'p-nome', maxlength: 40, value: p?.nome ?? '' }), campo('Comissão (%)', { name: 'comissao', id: 'p-com', type: 'number', min: 0, max: 100, value: p?.comissao ?? 50 }), el('label', {}, 'Situação', el('select', { name: 'ativo', id: 'p-ativo' }, el('option', { value: 1 }, 'Atendendo'), el('option', { value: 0, selected: p && !p.ativo }, 'Pausado')))], 'Salvar', async (d) => { await pedir('POST', 'painel/profissional', { id: p?.id ?? null, nome: d.nome, comissao: Number(d.comissao), ativo: Number(d.ativo) }); await salvo(); }));
  const salvo = async () => { $('janela').close(); const guardado = escolha; await carregarVitrine(); escolha = { ...novaEscolha(), nome: guardado.nome, telefone: guardado.telefone }; recado('Ajustes salvos.'); await telaAjustes(); };
  const faixa = (d, i) => { const x = lerHora(d[`abre${i}`]), y = lerHora(d[`fecha${i}`]); return x === null && y === null ? null : [x, y]; };

  comAbas(el('div', { class: 'duas' },
    el('section', {}, el('h3', {}, 'Serviços'), tabela(['Nome', 'Preço', ''], a.servicos.map((s) => [`${s.nome}, ${s.duracao} min${s.ativo ? '' : ' (pausado)'}`, reais(s.preco), botao('Editar', () => editarServico(s), '', { 'aria-label': `Editar ${s.nome}` })]), ''), el('p', { style: 'margin-top:12px' }, botao('Adicionar serviço', () => editarServico(null)))),
    el('section', {}, el('h3', {}, 'Equipe'), tabela(['Nome', 'Comissão', ''], a.profissionais.map((p) => [`${p.nome}${p.ativo ? '' : ' (pausado)'}`, `${p.comissao}%`, botao('Editar', () => editarProfissional(p), '', { 'aria-label': `Editar ${p.nome}` })]), ''), el('p', { style: 'margin-top:12px' }, botao('Adicionar profissional', () => editarProfissional(null)))),
    el('section', {}, el('h3', {}, 'Negócio e horários'), el('p', { class: 'nota', style: 'margin-bottom:12px' }, 'Deixe os dois horários vazios nos dias fechados.'),
      formulario('formulario', [campo('Nome', { name: 'nome', id: 'n-nome', maxlength: 60, value: c.nome }), campo('Endereço', { name: 'endereco', id: 'n-end', maxlength: 100, value: c.endereco }),
        el('div', { class: 'semana' }, [...DIAS, 'Almoço'].map((dia, i) => { const f = i < 7 ? c.expediente[i] : c.almoco; return el('div', {}, el('span', {}, dia), el('input', { type: 'time', name: `abre${i}`, id: `abre${i}`, 'aria-label': `${dia}: início`, value: hora(f?.[0]) }), el('input', { type: 'time', name: `fecha${i}`, id: `fecha${i}`, 'aria-label': `${dia}: fim`, value: hora(f?.[1]) })); }))],
      'Salvar horários', async (d) => { await pedir('POST', 'painel/negocio', { nome: d.nome, endereco: d.endereco, expediente: DIAS.map((_, i) => faixa(d, i)), almoco: faixa(d, 7) }); await salvo(); })),
    el('section', {}, el('h3', {}, 'Tipo de negócio'), el('p', { class: 'nota', style: 'margin-bottom:12px' }, emDemonstracao() ? 'Troca serviços, equipe e cores, e recomeça a demonstração.' : 'Só dá para trocar antes da primeira reserva.'),
      el('div', { class: 'opcoes' }, Object.entries(TIPOS).map(([id, nome]) => el('button', { type: 'button', 'aria-pressed': String(id === c.tipo), onclick: async () => { try { if (emDemonstracao()) reiniciarDemo(id); else await pedir('POST', 'painel/modelo', { tipo: id }); diaPainel = undefined; await carregarVitrine(); recado(`Modelo ${nome} carregado.`); await telaAjustes(); } catch (e) { falhou(e); } } }, nome)))),
  ));
}

// ---------- Navegação ----------
async function abrirTela() {
  const rota = location.hash.slice(1) || 'reservar', grupo = rota.startsWith('painel') ? 'painel' : rota;
  if ($('janela').open) $('janela').close();
  for (const a of document.querySelectorAll('.topo nav a')) a.toggleAttribute('aria-current', false), a.hash === `#${grupo}` && a.setAttribute('aria-current', 'page');
  try { await (ABAS[rota]?.[1] ?? (rota === 'minha-reserva' ? () => telaMinhaReserva() : telaReservar))(); } catch (e) { if (e.status === 401) telaEntrar(); else trocar(el('p', { class: 'erro' }, e.message), botao('Tentar de novo', abrirTela)); }
}
addEventListener('hashchange', () => { abrirTela(); scrollTo(0, 0); });

await conectar();
await carregarVitrine();
if (emDemonstracao()) { $('aviso-demo').hidden = false; $('aviso-demo').textContent = 'Demonstração com clientes fictícios. O que você mudar fica só neste navegador.'; }
await abrirTela();
