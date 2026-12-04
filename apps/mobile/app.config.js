// O site fica em matheus-vmattos.github.io/EstudaAIapp: o build da web
// recebe EXPO_BASE_URL=/EstudaAIapp. No celular e no desenvolvimento, vazio.
// ESTUDAAI_BUILD é o número do APK (o CI usa o número da execução): sobe a
// cada APK, e o app compara com o versao.json publicado para se atualizar.
const build = Number(process.env.ESTUDAAI_BUILD ?? 0)

module.exports = ({ config }) => ({
  ...config,
  android: { ...config.android, ...(build > 0 ? { versionCode: build } : {}) },
  extra: { ...config.extra, build },
  experiments: { ...config.experiments, baseUrl: process.env.EXPO_BASE_URL ?? '' }
})
