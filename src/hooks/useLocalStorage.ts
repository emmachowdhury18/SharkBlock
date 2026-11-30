import { useEffect, useState } from "react";

export default function useLocalStorage(key, initialValue) {
  // 1. Initialize state using a function so it only reads from localStorage once on mount
  const [value, setValue] = useState(() => {
    try {
      const savedItem = window.localStorage.getItem(key);
      return savedItem ? JSON.parse(savedItem) : initialValue;
    } catch (error) {
      console.error('Error reading localStorage:', error);
      return initialValue;
    }
  });

  // 2. Update localStorage whenever the state changes
  useEffect(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      console.error('Error saving to localStorage:', error);
    }
  }, [key, value]);

  return [value, setValue];
}