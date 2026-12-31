/**
 * Catálogo de permissões dos cargos. As regras de cada rota estão em access.js.
 * "Usuários e cargos" não aparece aqui de propósito: só o Administrador mexe nos acessos.
 */
export const SECTIONS = [
  { key: "match", label: "Match", hint: "Revisar as vagas do Mascote em cartões. Sem “Aprovar e publicar”, só arquiva.", levels: [["usar", "Pode usar"]] },
  { key: "painel", label: "Painel", hint: "Números gerais e evolução no Instagram.", levels: [["ver", "Ver"]] },
  { key: "vagas", label: "Biblioteca de vagas", hint: "Vagas cadastradas e importadas do Instagram.", levels: [["ver", "Ver"], ["editar", "Editar"]] },
  { key: "mascote", label: "Vagas do Mascote", hint: "Lista das vagas captadas pelo n8n.", levels: [["ver", "Ver"], ["editar", "Editar"]] },
  { key: "posts", label: "Outros posts", hint: "Avisos, dicas e divulgações.", levels: [["ver", "Ver"], ["editar", "Editar"]] },
  { key: "achadinhos", label: "Achadinhos", hint: "Ofertas de afiliados e posts prontos.", levels: [["ver", "Ver"], ["editar", "Editar"]] },
  { key: "modelos", label: "Modelos de IA", hint: "Prompts salvos de textos e artes.", levels: [["ver", "Ver"], ["editar", "Editar"]] },
  { key: "envios", label: "Agendamentos e histórico", hint: "Editar inclui cancelar envios. Enviar agora, reenviar e mudar um envio também pedem “Aprovar e publicar”.", levels: [["ver", "Ver"], ["editar", "Editar"]] },
  { key: "grupos", label: "Grupos do WhatsApp", hint: "Quais grupos recebem vagas e achadinhos.", levels: [["ver", "Ver"], ["editar", "Editar"]] },
  { key: "instagram", label: "Instagram", hint: "Contas, automação e perfis acompanhados.", levels: [["ver", "Ver"], ["editar", "Editar"]] },
  { key: "custos", label: "Custos de IA", hint: "Quanto a IA gastou.", levels: [["ver", "Ver"]] },
  { key: "configuracoes", label: "Configurações e chaves", hint: "Conexões, chaves de API, marca e rodapés. Dê só a quem é de confiança.", levels: [["editar", "Ver e alterar"]] },
];

export const RESOURCES = [
  { key: "publicar", label: "Aprovar e publicar", hint: "Aprovar vagas, publicar na hora e agendar. Sem isto, as vagas criadas ficam para revisão." },
  { key: "ia", label: "Usar a IA", hint: "Gerar textos e artes. Cada uso tem custo." },
  { key: "excluir", label: "Excluir em definitivo", hint: "Apagar itens da biblioteca, modelos, perfis e registros do histórico." },
];

export const ALL_PERMISSIONS = [
  ...SECTIONS.flatMap((s) => s.levels.map(([level]) => `${s.key}.${level}`)),
  ...RESOURCES.map((r) => r.key),
];

/** Só permissões que existem, sem repetir; quem edita uma seção também a vê. */
export function cleanPermissions(list) {
  const wanted = new Set(Array.isArray(list) ? list : []);
  for (const key of [...wanted]) if (String(key).endsWith(".editar")) wanted.add(String(key).replace(/editar$/, "ver"));
  return ALL_PERMISSIONS.filter((key) => wanted.has(key));
}

export function parsePermissions(json) {
  try {
    return cleanPermissions(JSON.parse(json || "[]"));
  } catch {
    return [];
  }
}

/** O usuário (sessão) tem pelo menos uma destas permissões? */
export const can = (admin, ...keys) => Boolean(admin) && (admin.isAdmin || keys.some((key) => admin.permissions.includes(key)));

/** Cargos criados na primeira vez, como ponto de partida: podem ser editados ou excluídos. */
export const STARTER_ROLES = [
  {
    name: "Editor",
    description: "Cria, revisa e publica o conteúdo. Não mexe em grupos, contas nem configurações.",
    permissions: [
      "match.usar", "painel.ver", "vagas.ver", "vagas.editar", "mascote.ver", "mascote.editar", "posts.ver", "posts.editar",
      "achadinhos.ver", "achadinhos.editar", "modelos.ver", "envios.ver", "envios.editar", "publicar", "ia",
    ],
  },
  { name: "Revisor do Match", description: "Só revisa e publica as vagas do Mascote pelo Match.", permissions: ["match.usar", "publicar"] },
  {
    name: "Somente leitura",
    description: "Acompanha o conteúdo e os números, sem alterar nada.",
    permissions: ["painel.ver", "vagas.ver", "mascote.ver", "posts.ver", "achadinhos.ver", "envios.ver"],
  },
];
