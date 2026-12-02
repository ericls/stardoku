import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { INITIAL_INVENTORY, Inventory, Item, spendItem } from '@/core/items';
import { loadInventory, saveInventory } from '@/services/storage';

interface ItemsContextValue {
  inventory: Inventory;
  loaded: boolean;
  /** Uses one `item` and saves at once; false if there was none left. */
  spend: (item: Item) => boolean;
  /** Reads the inventory from storage again (after progress is erased). */
  reload: () => Promise<void>;
}

const ItemsContext = createContext<ItemsContextValue>({
  inventory: INITIAL_INVENTORY,
  loaded: false,
  spend: () => false,
  reload: async () => {},
});

/** The player's saved items for story mode, shared by every story level (practice games bring their own). */
export function ItemsProvider({ children }: { children: ReactNode }) {
  const [inventory, setInventory] = useState(INITIAL_INVENTORY);
  const [loaded, setLoaded] = useState(false);
  const current = useRef(INITIAL_INVENTORY);

  const take = useCallback((saved: Inventory) => {
    current.current = saved;
    setInventory(saved);
    setLoaded(true);
  }, []);

  useEffect(() => {
    let alive = true;
    loadInventory().then((saved) => alive && take(saved));
    return () => {
      alive = false;
    };
  }, [take]);

  const reload = useCallback(async () => take(await loadInventory()), [take]);

  const spend = useCallback((item: Item) => {
    const next = spendItem(current.current, item);
    if (!next) return false;
    current.current = next;
    setInventory(next);
    void saveInventory(next);
    return true;
  }, []);

  const value = useMemo(() => ({ inventory, loaded, spend, reload }), [inventory, loaded, spend, reload]);
  return <ItemsContext.Provider value={value}>{children}</ItemsContext.Provider>;
}

export function useItems(): ItemsContextValue {
  return useContext(ItemsContext);
}
