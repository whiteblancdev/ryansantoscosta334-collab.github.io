// Dados do restaurante. Para adaptar o bot a outro lugar, basta mudar este arquivo.
// Os preços ficam em centavos para evitar erro de arredondamento com números decimais.

export const restaurante = {
  nome: 'Lanches da Praça',
  taxaEntrega: 600,
  pagamentos: 'Pix, cartão e dinheiro',
  fusoHorario: 'America/Sao_Paulo',
  // Índice = dia da semana (0 = domingo). null = fechado. Horas no formato 24h.
  horarios: [
    { abre: 17, fecha: 22 },
    null,
    { abre: 18, fecha: 23 },
    { abre: 18, fecha: 23 },
    { abre: 18, fecha: 23 },
    { abre: 18, fecha: 24 },
    { abre: 17, fecha: 24 },
  ],
};

export const cardapio = [
  { id: 'x-burguer', nome: 'X-Burguer', preco: 1890, apelidos: ['x burguer', 'x burger', 'xburguer', 'cheeseburguer', 'hamburguer', 'hamburger'] },
  { id: 'x-salada', nome: 'X-Salada', preco: 2190, apelidos: ['x salada', 'xsalada'] },
  { id: 'x-bacon', nome: 'X-Bacon', preco: 2490, apelidos: ['x bacon', 'xbacon'] },
  { id: 'batata', nome: 'Batata frita', preco: 1590, apelidos: ['batata frita', 'batatas', 'batata', 'fritas'] },
  { id: 'refri', nome: 'Refrigerante lata', preco: 700, apelidos: ['refrigerante', 'refri', 'coca', 'guarana'] },
  { id: 'suco', nome: 'Suco de laranja', preco: 990, apelidos: ['suco de laranja', 'suco'] },
];
