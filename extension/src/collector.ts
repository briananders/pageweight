// Share one tested collector between the CLI and extension so their measurement contracts cannot drift.
export { buildAnalyzeResult, createNetworkCollector, finalizeNetworkCollector, handleCdpNetworkEvent, isAnalyzableUrl } from '../../src/network.ts';
export type { NetworkCollectorState } from '../../src/network.ts';
