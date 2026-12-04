import type { BooksService } from "../books/types.js";
import type { AgentConfig } from "../config.js";
import { createJevClassifier } from "../signal/classifiers/jev.js";
import { createNearAiClassifier, createNearAiPricingCatalog } from "../signal/classifiers/nearai.js";
import { type SignalService, createSignalService } from "../signal/service.js";

export function createSignalWiring(config: AgentConfig, books: Pick<BooksService, "recordClassifierCost">): SignalService {
  const onCost = books.recordClassifierCost.bind(books);
  const { getRates } = createNearAiPricingCatalog(config.nearaiApiUrl);
  const nearAi = (name: string, model: string) =>
    createNearAiClassifier({
      name,
      model,
      apiKey: config.nearaiApiKey,
      apiUrl: config.nearaiApiUrl,
      getRates,
      onCost,
    });

  return createSignalService({
    classifiers: [
      createJevClassifier({
        apiKey: config.typesafeApiKey,
        apiUrl: config.typesafeApiUrl,
        model: config.typesafeModel,
        onCost,
      }),
      nearAi("nearai-a", config.nearaiModelA),
      nearAi("nearai-b", config.nearaiModelB),
    ],
  });
}
