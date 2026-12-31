// Funções que entendem e formatam texto.

const NUMEROS = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };
const TIRAR = /^(remover|remove|tirar|tira|cancelar|cancela)$/;
const COLOCAR = /^(quero|queria|coloca|colocar|bota|adiciona|adicionar|manda|mais)$/;
const NAO_SAO_PRODUTOS = /^(hora|horas|minuto|minutos|min|pessoa|pessoas|real|reais|dia|dias|vez|vezes)$/;

// "  Olá, QUERO X-Búrguer! " -> "ola, quero x burguer"
export function normalizar(texto) {
  return String(texto)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9,+\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatarPreco(centavos) {
  return `R$ ${(centavos / 100).toFixed(2).replace('.', ',')}`;
}

/**
 * Lê a frase palavra por palavra, da esquerda para a direita.
 * Devolve o que colocar, o que tirar, o que pediram "sem" e o que não existe no cardápio.
 * quantidade fica null quando a pessoa não disse um número.
 */
export function lerPedido(texto, cardapio) {
  // Apelidos maiores primeiro, para "suco de laranja" ganhar de "suco".
  const apelidos = cardapio
    .flatMap((item) => item.apelidos.map((apelido) => ({ item, palavras: apelido.split(' ') })))
    .sort((a, b) => b.palavras.length - a.palavras.length);
  const palavras = texto.replace(/[,+]/g, ' , ').split(/\s+/).filter(Boolean);
  const pedido = { colocar: [], tirar: [], sem: [], naoEncontrados: [] };
  let modo = 'colocar', quantidade = null, desconhecido = [];

  function fecharDesconhecido() {
    const nome = desconhecido.join(' ');
    if (quantidade !== null && nome && !NAO_SAO_PRODUTOS.test(desconhecido[0])) pedido.naoEncontrados.push(nome);
    quantidade = null;
    desconhecido = [];
  }

  for (let i = 0; i < palavras.length; i++) {
    const palavra = palavras[i];
    const achado = apelidos.find(({ palavras: p }) => p.every((parte, k) => palavras[i + k] === parte || (k === p.length - 1 && palavras[i + k] === `${parte}s`)));
    if (achado) {
      if (desconhecido.length) fecharDesconhecido();
      pedido[modo].push({ item: achado.item, quantidade });
      quantidade = null;
      i += achado.palavras.length - 1;
    } else if (palavra === 'sem' && palavras[i + 1]) {
      pedido.sem.push(palavras[i + 1]);
      i += 1;
    } else if (palavra === 'nao') {
      // "não quero", "não coloca": a palavra seguinte não pode virar o modo de volta.
      modo = 'tirar';
      if (COLOCAR.test(palavras[i + 1] ?? '')) i += 1;
      if (palavras[i + 1] === 'mais') i += 1;
    } else if (TIRAR.test(palavra)) {
      modo = 'tirar';
    } else if (COLOCAR.test(palavra)) {
      modo = 'colocar';
    } else if (/^\d+$/.test(palavra) || Object.hasOwn(NUMEROS, palavra)) {
      if (desconhecido.length) fecharDesconhecido();
      quantidade = NUMEROS[palavra] ?? Number(palavra);
    } else if (palavra === ',' || palavra === 'e') {
      fecharDesconhecido();
    } else if (quantidade !== null) {
      desconhecido.push(palavra);
    }
  }
  fecharDesconhecido();
  return pedido;
}
