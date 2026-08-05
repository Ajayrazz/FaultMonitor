import { DtTree } from './treeTypes';

// Simple in-memory cache for DT trees
const treeCache = new Map<string, DtTree>();

export function getCachedTree(dtId: string): DtTree | undefined {
  return treeCache.get(dtId);
}

export function setCachedTree(dtId: string, tree: DtTree): void {
  treeCache.set(dtId, tree);
}

export function invalidateCachedTree(dtId: string): void {
  treeCache.delete(dtId);
}

export function clearTreeCache(): void {
  treeCache.clear();
}
