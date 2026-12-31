// O cérebro do bot. Não sabe nada de tela, terminal ou WhatsApp:
// recebe a sessão atual e um texto, devolve a nova sessão e a resposta.
// Por isso dá para testar tudo sem abrir navegador e ligar em qualquer canal.

import { cardapio, restaurante } from './restaurante.js';
import { formatarPreco, lerPedido, normalizar } from './texto.js';

const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const MAXIMO_POR_ITEM = 20;
// Só cancela tudo quando a mensagem inteira é esse pedido. Assim "Rua Cancela, 45" continua sendo um endereço.
const CANCELAR_TUDO = /^(quero |pode )?(cancelar|cancela)( tudo)?( (o |meu |o meu )?pedido)?$/;

export function criarSessao() {
  return { etapa: 'conversa', itens: {}, entrega: null, endereco: null };
}

export function calcularTotal(sessao) {
  const produtos = cardapio.reduce((soma, item) => soma + item.preco * (sessao.itens[item.id] ?? 0), 0);
  const taxa = sessao.entrega ? restaurante.taxaEntrega : 0;
  return { produtos, taxa, total: produtos + taxa };
}

export function estaAberto(agora = new Date()) {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: restaurante.fusoHorario,
    weekday: 'short',
    hour: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(agora);
  const valor = (tipo) => partes.find((parte) => parte.type === tipo).value;
  const dia = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(valor('weekday'));
  const hora = Number(valor('hour'));
  const horario = restaurante.horarios[dia];
  return horario !== null && hora >= horario.abre && hora < horario.fecha;
}

export function responder(sessao, mensagem, agora = new Date()) {
  const texto = normalizar(mensagem);
  if (!texto) return { sessao, resposta: 'Não recebi nenhum texto. Pode escrever de novo?' };

  if (CANCELAR_TUDO.test(texto)) {
    return { sessao: criarSessao(), resposta: 'Pedido cancelado. Quando quiser, é só mandar "cardápio".' };
  }

  switch (sessao.etapa) {
    case 'tipoEntrega':
      return escolherEntrega(sessao, texto, mensagem);
    case 'endereco':
      return receberEndereco(sessao, mensagem);
    case 'confirmacao':
      return confirmar(sessao, texto);
    default:
      return conversar(sessao, texto, agora);
  }
}

function conversar(sessao, texto, agora) {
  const pedido = lerPedido(texto, cardapio);
  const itens = [...pedido.colocar, ...pedido.tirar].map(({ item }) => item);
  const querFinalizar = /\b(finalizar|fechar (o )?pedido|fechar (a )?conta|pagar)\b/.test(texto);
  const perguntouPreco = /\b(quanto|preco|precos|valor|custa)\b/.test(texto);
  const perguntouSeTem = /\b(tem|teria|vende|vendem|existe)\b/.test(texto);

  if (itens.length > 0) {
    if (perguntouPreco || perguntouSeTem) {
      const linhas = itens.map((item) => `${item.nome}: ${formatarPreco(item.preco)}`);
      return { sessao, resposta: `${perguntouSeTem ? 'Temos sim!\n' : ''}${linhas.join('\n')}\n\nPara pedir, diga a quantidade. Exemplo: "1 ${itens[0].apelidos[0]}".` };
    }
    const mudanca = mudarItens(sessao, pedido);
    return querFinalizar ? iniciarFechamento(mudanca.sessao, agora) : mudanca;
  }

  if (querFinalizar) return iniciarFechamento(sessao, agora);
  if (/\b(pix|cartao|dinheiro|pagamento|vale)\b/.test(texto)) return { sessao, resposta: `Aceitamos ${restaurante.pagamentos}. Você paga na entrega ou na retirada.` };
  if (/\b(entrega|entregam|delivery|taxa|frete)\b/.test(texto)) {
    return { sessao, resposta: `Entregamos sim! A taxa é ${formatarPreco(restaurante.taxaEntrega)}. Retirar no balcão é grátis.` };
  }
  if (/\b(horario|horarios|hora|horas|aberto|abre|abrem|fecha|fecham)\b/.test(texto)) return { sessao, resposta: textoHorarios(agora) };
  if (pedido.naoEncontrados.length > 0) {
    return { sessao, resposta: `Não achei ${pedido.naoEncontrados.map((nome) => `"${nome}"`).join(' nem ')} no cardápio. Mande "cardápio" para ver as opções.` };
  }
  if (/\b(carrinho|meu pedido|conta|total|quanto (deu|ficou|esta))\b/.test(texto)) return { sessao, resposta: textoPedido(sessao) };
  if (perguntouPreco || /\b(cardapio|menu|opcoes)\b/.test(texto)) return { sessao, resposta: textoCardapio() };
  if (/\b(cancelar|cancela)\b/.test(texto)) return { sessao, resposta: 'Quer cancelar o pedido inteiro? Mande "cancelar pedido". Para tirar um item, diga qual.' };
  if (/\bnao\b/.test(texto) && Object.keys(sessao.itens).length > 0) return { sessao, resposta: 'Certo! Se terminou, mande "finalizar".' };
  if (/\b(oi|ola|bom dia|boa tarde|boa noite|ajuda|opa)\b/.test(texto)) return { sessao, resposta: textoBoasVindas() };
  if (/\b(obrigado|obrigada|valeu)\b/.test(texto)) return { sessao, resposta: 'Eu que agradeço!' };

  return {
    sessao,
    resposta: 'Não entendi. Você pode pedir assim: "2 x-burguer e 1 coca". Ou mande "cardápio", "horário" ou "meu pedido".',
  };
}

// Aplica de uma vez o que a pessoa pediu para colocar e para tirar.
function mudarItens(sessao, pedido) {
  const novos = { ...sessao.itens };
  const avisos = [];

  for (const { item, quantidade } of pedido.tirar) {
    if (!novos[item.id]) {
      avisos.push(`${item.nome} não está no seu pedido.`);
    } else if (quantidade === null || quantidade >= novos[item.id]) {
      delete novos[item.id];
      avisos.push(`Tirei ${item.nome}.`);
    } else {
      novos[item.id] -= quantidade;
      avisos.push(`Tirei ${quantidade}x ${item.nome}.`);
    }
  }
  for (const { item, quantidade } of pedido.colocar) {
    const total = (novos[item.id] ?? 0) + (quantidade ?? 1);
    if (quantidade === 0) avisos.push(`A quantidade de ${item.nome} precisa ser 1 ou mais.`);
    else if (total > MAXIMO_POR_ITEM) avisos.push(`O máximo é ${MAXIMO_POR_ITEM} unidades de ${item.nome} por pedido.`);
    else novos[item.id] = total;
  }
  for (const nome of pedido.naoEncontrados) avisos.push(`Não achei "${nome}" no cardápio.`);
  if (pedido.sem.length > 0) avisos.push(`Não consigo anotar "sem ${pedido.sem.join(', sem ')}" por aqui. Avise na entrega ou no balcão.`);

  const novaSessao = { ...sessao, itens: novos };
  const partes = [avisos.join('\n'), textoPedido(novaSessao)].filter(Boolean);
  if (Object.keys(novos).length > 0) partes.push('Quer mais alguma coisa? Se não, mande "finalizar".');
  return { sessao: novaSessao, resposta: partes.join('\n\n') };
}

function iniciarFechamento(sessao, agora) {
  if (Object.keys(sessao.itens).length === 0) {
    return { sessao, resposta: 'Seu pedido está vazio. Mande "cardápio" para ver as opções.' };
  }
  if (!estaAberto(agora)) {
    return { sessao, resposta: `Estamos fechados agora, mas guardei seu pedido.\n\n${textoHorarios(agora)}` };
  }
  return { sessao: { ...sessao, etapa: 'tipoEntrega' }, resposta: 'Vai ser entrega ou retirada?' };
}

function escolherEntrega(sessao, texto, mensagem) {
  if (/\b(retirada|retirar|retiro|balcao|buscar)\b/.test(texto)) {
    const nova = { ...sessao, etapa: 'confirmacao', entrega: false, endereco: null };
    return { sessao: nova, resposta: textoConfirmacao(nova) };
  }
  if (/\b(entrega|entregar|delivery)\b/.test(texto)) {
    const nova = { ...sessao, etapa: 'endereco', entrega: true };
    // A pessoa pode já mandar o endereço junto: "entrega na Rua A, 10".
    const junto = /(?:entrega\w*|delivery)\s+(?:n[ao]|em|para|pra)\s+(.+)/i.exec(mensagem)?.[1];
    if (junto && enderecoCompleto(junto)) return receberEndereco(nova, junto);
    return { sessao: nova, resposta: 'Qual é o endereço? Mande rua, número e bairro.' };
  }
  return { sessao, resposta: 'Responda "entrega" ou "retirada", por favor.' };
}

function enderecoCompleto(texto) {
  return texto.trim().length >= 8 && /\d/.test(texto);
}

function receberEndereco(sessao, mensagem) {
  const endereco = mensagem.trim();
  if (!enderecoCompleto(endereco)) {
    return { sessao, resposta: 'Preciso do endereço com o número. Exemplo: Rua das Flores, 120, Centro.' };
  }
  const nova = { ...sessao, etapa: 'confirmacao', endereco };
  return { sessao: nova, resposta: textoConfirmacao(nova) };
}

function confirmar(sessao, texto) {
  const pedido = lerPedido(texto, cardapio);
  if (pedido.colocar.length + pedido.tirar.length > 0) {
    const { sessao: nova } = mudarItens(sessao, pedido);
    if (Object.keys(nova.itens).length === 0) return { sessao: criarSessao(), resposta: 'Seu pedido ficou vazio. Mande "cardápio" para recomeçar.' };
    return { sessao: nova, resposta: `Atualizei.\n\n${textoConfirmacao(nova)}` };
  }
  // O "não" vem primeiro: "não confirmo" também contém "confirmo".
  if (/\b(nao|mudar|alterar|voltar)\b/.test(texto)) {
    return {
      sessao: { ...sessao, etapa: 'conversa', entrega: null, endereco: null },
      resposta: 'Sem problema. O que você quer mudar? Pode pedir mais itens ou mandar "tirar 1 coca".',
    };
  }
  if (/\b(sim|confirmo|confirmar|confirma|isso|ok)\b/.test(texto)) {
    const { total } = calcularTotal(sessao);
    const aviso = sessao.entrega ? 'Saindo para entrega em cerca de 50 minutos.' : 'Pode retirar em cerca de 25 minutos.';
    return { sessao: criarSessao(), resposta: `Pedido confirmado! Total: ${formatarPreco(total)}.\n${aviso}` };
  }
  return { sessao, resposta: textoConfirmacao(sessao) };
}

function textoBoasVindas() {
  return `Oi! Aqui é o atendimento do ${restaurante.nome}.\nPosso mostrar o cardápio, dizer o horário e anotar seu pedido. O que vai ser?`;
}

function textoCardapio() {
  const linhas = cardapio.map((item) => `${item.nome}: ${formatarPreco(item.preco)}`);
  return `Nosso cardápio:\n${linhas.join('\n')}\n\nPara pedir, escreva por exemplo "2 x-salada e 1 suco".`;
}

function textoHorarios(agora) {
  const situacao = estaAberto(agora) ? 'Estamos abertos agora.' : 'Estamos fechados neste momento.';
  const linhas = restaurante.horarios.map((h, dia) => `${DIAS[dia]}: ${h ? `${h.abre}h às ${h.fecha === 24 ? '0' : h.fecha}h` : 'fechado'}`);
  return `${situacao}\n${linhas.join('\n')}`;
}

function textoPedido(sessao) {
  const linhas = cardapio
    .filter((item) => sessao.itens[item.id])
    .map((item) => `${sessao.itens[item.id]}x ${item.nome}: ${formatarPreco(item.preco * sessao.itens[item.id])}`);
  if (linhas.length === 0) return 'Seu pedido está vazio.';
  return `Seu pedido:\n${linhas.join('\n')}\nSubtotal: ${formatarPreco(calcularTotal(sessao).produtos)}`;
}

function textoConfirmacao(sessao) {
  const { taxa, total } = calcularTotal(sessao);
  const destino = sessao.entrega ? `Entrega em: ${sessao.endereco}\nTaxa: ${formatarPreco(taxa)}` : 'Retirada no balcão';
  return `${textoPedido(sessao)}\n${destino}\nTotal: ${formatarPreco(total)}\n\nPosso confirmar?`;
}
