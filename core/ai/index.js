const registry = require('./ai-providers.registry');
const llmClient = require('./ai-llm.client');
const settings = require('./ai-settings.service');
const queue = require('./ai-queue.service');

function createAiManager() {
  return {
    getProvidersRegistry: registry.getProvidersRegistry,
    getProvidersMap: registry.getProvidersMap,
    getProtocolsMap: registry.getProtocolsMap,
    callLlmJson: llmClient.callLlmJson,
    sanitizeTranslatedHtml: llmClient.sanitizeTranslatedHtml,
    getAiSettings: settings.getAiSettings,
    updateAiSettings: settings.updateAiSettings,
    ensureAiFeatureReady: settings.ensureAiFeatureReady,
    recordTokenUsage: settings.recordTokenUsage,
    fetchAvailableModels: settings.fetchAvailableModels,
    testConnection: settings.testConnection,
    hasHandler: (entityType) => typeof queue.hasJobHandler === 'function' ? queue.hasJobHandler(entityType) : true,
    registerHandler: queue.registerJobHandler,
    registerTitleResolver: queue.registerEntityTitleResolver,
    registerUntranslatedProvider: queue.registerUntranslatedProvider,
    translateFieldsWithChunking: queue.translateFieldsWithChunking,
    enqueueJobs: queue.enqueueJobs,
    executeEntityTranslation: queue.executeEntityTranslation,
    getJobsForEntity: queue.getJobsForEntity,
    listQueueJobs: queue.listQueueJobs,
    cancelJob: queue.cancelJob,
    retryJob: queue.retryJob,
    clearFinishedJobs: queue.clearFinishedJobs,
    getUntranslatedGrouped: queue.getUntranslatedGrouped,
    startQueueWorker: queue.startQueueWorker,
    stopQueueWorker: queue.stopQueueWorker
  };
}

module.exports = {
  createAiManager
};
