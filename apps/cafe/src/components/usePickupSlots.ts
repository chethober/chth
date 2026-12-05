import { useEffect, useState } from 'react';

export interface PickupSlot { at: string; label: string; remaining: number }

/** Today's open pickup slots, read from the API when the pickup flow opens. */
export function usePickupSlots(active: boolean): { enabled: boolean; slots: PickupSlot[]; loading: boolean } {
  const [state, setState] = useState<{ enabled: boolean; slots: PickupSlot[]; loading: boolean }>({ enabled: false, slots: [], loading: false });
  useEffect(() => {
    if (!active) return;
    let live = true;
    const load = () => {
      setState(s => ({ ...s, loading: true }));
      fetch('/api/pickup-slots')
        .then(r => r.json() as Promise<{ data?: { enabled?: boolean; slots?: PickupSlot[] } }>)
        .then(({ data }) => { if (live) setState({ enabled: data?.enabled === true, slots: Array.isArray(data?.slots) ? data.slots : [], loading: false }); })
        .catch(() => { if (live) setState(s => ({ ...s, loading: false })); });
    };
    load();
    return () => { live = false; };
  }, [active]);
  return state;
}
