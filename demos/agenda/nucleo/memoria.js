// Banco em memória com a mesma "tomada" do banco SQLite (src/banco.js).
// Usado nos testes e na demonstração que roda só no navegador.
export function criarBancoMemoria(inicial, aoMudar = () => {}) {
  const dados = inicial ?? { proximoId: 1, config: null, servicos: [], profissionais: [], agendamentos: [], bloqueios: [], despesas: [] };
  const combina = (linha, filtro) => Object.entries(filtro).every(([campo, valor]) => {
    if (campo === 'de') return linha.data >= valor;
    if (campo === 'ate') return linha.data <= valor;
    return linha[campo] === valor;
  });
  return {
    lerConfig: () => structuredClone(dados.config),
    salvarConfig(config) { dados.config = structuredClone(config); aoMudar(dados); },
    buscar: (tabela, filtro = {}) => dados[tabela].filter((l) => combina(l, filtro)).map((l) => ({ ...l })),
    inserir(tabela, linha) { const nova = { ...linha, id: dados.proximoId++ }; dados[tabela].push(nova); aoMudar(dados); return { ...nova }; },
    atualizar(tabela, id, campos) { const linha = dados[tabela].find((l) => l.id === id); if (linha) Object.assign(linha, campos); aoMudar(dados); return Boolean(linha); },
    apagar(tabela, id) { const i = dados[tabela].findIndex((l) => l.id === id); if (i >= 0) dados[tabela].splice(i, 1); aoMudar(dados); return i >= 0; },
  };
}
