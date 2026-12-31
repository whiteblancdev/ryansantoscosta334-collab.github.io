// Pontos de partida por tipo de negócio. Preços em centavos, duração em minutos.
const expediente = (semana, sabado) => [null, semana, semana, semana, semana, semana, sabado];

export const modelos = {
  barbearia: {
    config: { tipo: 'barbearia', nome: 'Barbearia Navalha & Prosa', endereco: 'Rua dos Ofícios, 210', expediente: [null, null, [540, 1200], [540, 1200], [540, 1200], [540, 1260], [480, 1080]], almoco: [720, 780] },
    servicos: [['Corte', 30, 4500], ['Barba', 30, 3500], ['Corte e barba', 60, 7000], ['Sobrancelha', 15, 1500]],
    profissionais: [['Caio', 50], ['Dênis', 50], ['Lú', 45]],
  },
  salao: {
    config: { tipo: 'salao', nome: 'Salão Bem Me Quero', endereco: 'Av. das Acácias, 88', expediente: [null, null, [540, 1140], [540, 1140], [540, 1140], [540, 1200], [480, 1080]], almoco: null },
    servicos: [['Corte feminino', 60, 9000], ['Escova', 45, 6000], ['Coloração', 120, 18000], ['Manicure', 45, 4000]],
    profissionais: [['Marta', 50], ['Yara', 45], ['Bia', 40]],
  },
  clinica: {
    config: { tipo: 'clinica', nome: 'Clínica Passo Leve', endereco: 'Rua do Bosque, 45, sala 12', expediente: expediente([480, 1080], [480, 720]), almoco: [720, 780] },
    servicos: [['Avaliação', 60, 20000], ['Consulta', 45, 16000], ['Retorno', 30, 0], ['Sessão de fisioterapia', 60, 12000]],
    profissionais: [['Dra. Helena', 60], ['Dr. Paulo', 60]],
  },
};

export const configBase = { fuso: 'America/Sao_Paulo', intervalo: 30, antecedencia: 60, diasAbertos: 45, reservasPorTelefone: 3 };
