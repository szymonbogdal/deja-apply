import { onMounted, ref, watch, type Ref } from 'vue';
import { loadSortOrder, saveSortOrder } from '@/platform/storage';

export function useSortOrder<T extends string>(list: string, labels: Record<T, string>): Ref<T> {
  const orders = Object.keys(labels) as T[];
  const order = ref(orders[0]!) as Ref<T>;
  onMounted(async () => {
    const stored = await loadSortOrder(list);
    if (orders.includes(stored as T)) order.value = stored as T;
    watch(order, (value) => void saveSortOrder(list, value));
  });
  return order;
}
