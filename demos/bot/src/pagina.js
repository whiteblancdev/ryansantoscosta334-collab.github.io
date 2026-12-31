// Liga o bot à página. Toda a regra do pedido está em bot.js; aqui só tem tela.
import { calcularTotal, criarSessao, responder } from './bot.js';
import { cardapio } from './restaurante.js';
import { formatarPreco } from './texto.js';

const ATALHOS = {
  conversa: ['Cardápio', 'Horário', '2 x-burguer e 1 coca', 'Finalizar'],
  tipoEntrega: ['Entrega', 'Retirada', 'Cancelar'],
  endereco: ['Rua das Flores, 120, Centro', 'Cancelar'],
  confirmacao: ['Sim', 'Não', 'Cancelar'],
};

// Datas fixas para a demonstração funcionar a qualquer hora do dia.
const QUARTA_ABERTO = new Date('2026-12-30T20:00:00-03:00');
const QUARTA_FECHADO = new Date('2026-12-30T10:00:00-03:00');

const $ = (id) => document.getElementById(id);
let sessao = criarSessao();

function mostrarMensagem(autor, texto) {
  const balao = document.createElement('p');
  balao.className = `balao ${autor}`;
  balao.textContent = texto; // textContent evita que alguém injete HTML pelo chat
  $('mensagens').append(balao);
  $('mensagens').scrollTop = $('mensagens').scrollHeight;
}

function atualizarComanda() {
  const linhas = cardapio
    .filter((item) => sessao.itens[item.id])
    .map((item) => {
      const linha = document.createElement('li');
      const nome = document.createElement('span');
      const preco = document.createElement('span');
      nome.textContent = `${sessao.itens[item.id]}x ${item.nome}`;
      preco.textContent = formatarPreco(item.preco * sessao.itens[item.id]);
      linha.append(nome, preco);
      return linha;
    });

  if (linhas.length === 0) {
    const vazia = document.createElement('li');
    vazia.className = 'vazia';
    vazia.textContent = 'Peça algo no chat e os itens aparecem aqui.';
    linhas.push(vazia);
  }
  $('itens').replaceChildren(...linhas);

  const { produtos, taxa, total } = calcularTotal(sessao);
  $('subtotal').textContent = formatarPreco(produtos);
  $('taxa').textContent = formatarPreco(taxa);
  $('total').textContent = formatarPreco(total);
}

function atualizarAtalhos() {
  const botoes = ATALHOS[sessao.etapa].map((texto) => {
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.textContent = texto;
    botao.addEventListener('click', () => enviar(texto));
    return botao;
  });
  $('atalhos').replaceChildren(...botoes);
}

function enviar(texto) {
  if (!texto.trim()) return;
  mostrarMensagem('cliente', texto);
  const agora = $('aberto').checked ? QUARTA_ABERTO : QUARTA_FECHADO;
  const resultado = responder(sessao, texto, agora);
  sessao = resultado.sessao;
  mostrarMensagem('bot', resultado.resposta);
  atualizarComanda();
  atualizarAtalhos();
}

$('formulario').addEventListener('submit', (evento) => {
  evento.preventDefault();
  enviar($('campo').value);
  $('campo').value = '';
  $('campo').focus();
});

mostrarMensagem('bot', responder(sessao, 'oi').resposta);
atualizarComanda();
atualizarAtalhos();
