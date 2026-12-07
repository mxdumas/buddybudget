// Stockage persistant : demander au navigateur de ne pas effacer les données
// sous pression d'espace. Sans invite ; l'API peut manquer (on le tolère).

/** `undefined` : l'API manque ou a échoué. */
export type EtatPersistance = boolean | undefined;

/** À chaque lancement : demande la persistance tant qu'elle n'est pas accordée. */
export async function assurerStockagePersistant(): Promise<EtatPersistance> {
  const storage = navigator.storage;
  if (typeof storage?.persisted !== "function" || typeof storage.persist !== "function") return undefined;
  try {
    return (await storage.persisted()) || (await storage.persist());
  } catch {
    return undefined;
  }
}

/** L'état actuel, sans rien demander. */
export async function etatStockagePersistant(): Promise<EtatPersistance> {
  try {
    return typeof navigator.storage?.persisted === "function" ? await navigator.storage.persisted() : undefined;
  } catch {
    return undefined;
  }
}
