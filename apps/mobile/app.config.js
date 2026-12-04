// O site fica em matheus-vmattos.github.io/EstudaAIapp: o build da web
// recebe EXPO_BASE_URL=/EstudaAIapp. No celular e no desenvolvimento, vazio.
module.exports = ({ config }) => ({
  ...config,
  experiments: { ...config.experiments, baseUrl: process.env.EXPO_BASE_URL ?? '' }
})
