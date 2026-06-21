import { useCallback, useMemo, useState } from "react";

export default function useUploadQueue(initialItems = []) {
  const [items, setItems] = useState(initialItems);

  const addItems = useCallback((nextItems = []) => {
    setItems((current) => [...current, ...nextItems]);
  }, []);

  const removeItemAt = useCallback((index) => {
    setItems((current) => current.filter((_, itemIndex) => itemIndex !== index));
  }, []);

  const clearQueue = useCallback(() => setItems([]), []);

  const summary = useMemo(
    () => ({
      total: items.length,
      images: items.filter((item) => item.category === "images").length,
      videos: items.filter((item) => item.category === "videos").length,
      files: items.filter((item) => item.category === "files").length,
    }),
    [items]
  );

  return { items, setItems, addItems, removeItemAt, clearQueue, summary };
}
